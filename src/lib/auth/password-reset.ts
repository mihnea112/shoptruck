import "server-only";

/** Cerere din browserul nostru (Origin = Host), ca la crearea contului. */
export function sameOrigin(req: Request) {
  if (process.env.NODE_ENV !== "production") return true;
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Adresa site-ului pentru linkul din email. Vine din setări, nu din antetele cererii (altfel linkul ar putea fi falsificat). */
export function siteUrl(req: Request) {
  const configured = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || process.env.SITE_URL;
  if (configured) return configured.replace(/\/+$/, "");
  if (process.env.NODE_ENV !== "production") return new URL(req.url).origin;
  throw new Error("Lipsește NEXT_PUBLIC_SITE_URL.");
}

// Limită pe instanță de server: câte cereri în fereastra dată, pe cheie
const hits = new Map<string, number[]>();
export function limited(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  return recent.length > max;
}

export function okPassword(pw: string) {
  return pw.length >= 8 && pw.length <= 500;
}
