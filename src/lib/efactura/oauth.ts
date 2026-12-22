import "server-only";
import { sql } from "@/lib/db";
import { decryptPII, encryptPII } from "@/lib/crypto/pii";
import { getOAuthConfig } from "./config";

const ANAF_AUTH_BASE = "https://logincert.anaf.ro/anaf-oauth2/v1";

export function getAuthorizeUrl(state: string) {
  const { clientId, redirectUri } = getOAuthConfig();
  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    state,
    token_content_type: "jwt",
  });
  return `${ANAF_AUTH_BASE}/authorize?${params.toString()}`;
}

type TokenRow = {
  access_token: string | null;
  refresh_token: string | null;
  expires_at: string | null;
};

async function readToken(): Promise<TokenRow | null> {
  const rows = (await sql`SELECT access_token, refresh_token, expires_at FROM efactura_oauth_token WHERE id = true`) as any[];
  if (!rows[0]) return null;
  return { ...rows[0], access_token: decryptPII(rows[0].access_token), refresh_token: decryptPII(rows[0].refresh_token) };
}

async function saveToken(accessToken: string, refreshToken: string, expiresInSeconds: number) {
  const expiresAt = new Date(Date.now() + Math.max(expiresInSeconds - 60, 30) * 1000).toISOString();
  await sql`
    INSERT INTO efactura_oauth_token (id, access_token, refresh_token, expires_at, updated_at)
    VALUES (true, ${encryptPII(accessToken)}, ${encryptPII(refreshToken)}, ${expiresAt}::timestamptz, now())
    ON CONFLICT (id) DO UPDATE SET
      access_token = EXCLUDED.access_token,
      refresh_token = EXCLUDED.refresh_token,
      expires_at = EXCLUDED.expires_at,
      updated_at = now()
  `;
}

/** ANAF wants the client credentials as a Basic auth header and token_content_type in the body. */
async function requestToken(params: Record<string, string>) {
  const { clientId, clientSecret } = getOAuthConfig();
  const res = await fetch(`${ANAF_AUTH_BASE}/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
    },
    body: new URLSearchParams({ ...params, token_content_type: "jwt" }),
    signal: AbortSignal.timeout(30_000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.access_token) {
    // never include the body: it can carry tokens
    throw new Error(`Autorizarea ANAF a eșuat (HTTP ${res.status}${data?.error ? `, ${data.error}` : ""}). Reconectează ANAF.`);
  }
  return data as { access_token: string; refresh_token?: string; expires_in?: number };
}

/** Exchange the one-time authorization code (from the ANAF login redirect) for tokens. */
export async function exchangeCodeForToken(code: string) {
  const data = await requestToken({
    grant_type: "authorization_code",
    code,
    redirect_uri: getOAuthConfig().redirectUri,
  });
  if (!data.refresh_token) throw new Error("ANAF nu a trimis refresh token.");
  await saveToken(data.access_token, data.refresh_token, Number(data.expires_in) || 3600);
}

async function refreshAccessToken(refreshToken: string) {
  const data = await requestToken({ grant_type: "refresh_token", refresh_token: refreshToken });
  await saveToken(data.access_token, data.refresh_token || refreshToken, Number(data.expires_in) || 3600);
  return data.access_token;
}

/** Returns a valid access token, refreshing it first if it's expired or close to expiring. */
export async function getAccessToken(): Promise<string> {
  const token = await readToken();
  if (!token?.refresh_token) {
    throw new Error("ANAF nu este conectat. Apasă „Conectează ANAF” în pagina Facturi.");
  }
  const stillValid = token.access_token && token.expires_at && new Date(token.expires_at).getTime() > Date.now();
  if (stillValid) return token.access_token!;
  return refreshAccessToken(token.refresh_token);
}

export async function isConnected(): Promise<boolean> {
  const token = await readToken();
  return Boolean(token?.refresh_token);
}
