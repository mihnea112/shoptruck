import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/api";
import { getAuthorizeUrl } from "@/lib/efactura/oauth";
import { getOAuthConfig } from "@/lib/efactura/config";

/**
 * Kicks off the one-time ANAF OAuth2 authorization. The admin needs their qualified
 * digital certificate available in the browser to complete ANAF's login screen.
 */
export async function GET(req: Request) {
  await requireStaff(req, ["admin"]);

  const { clientId, clientSecret, redirectUri } = getOAuthConfig();
  if (!clientId || !clientSecret || !redirectUri) {
    const url = new URL("/admin/facturi", req.url);
    url.searchParams.set("efactura", "error");
    url.searchParams.set("msg", "Lipsesc ANAF_CLIENT_ID, ANAF_CLIENT_SECRET sau ANAF_REDIRECT_URI din configurare.");
    return NextResponse.redirect(url);
  }

  // The callback only accepts a login that this browser started
  const state = crypto.randomUUID();
  const res = NextResponse.redirect(getAuthorizeUrl(state));
  res.cookies.set("anaf_oauth_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/admin/efactura",
    maxAge: 600,
  });
  return res;
}
