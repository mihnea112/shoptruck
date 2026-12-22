import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requireStaff } from "@/lib/auth/api";
import { exchangeCodeForToken } from "@/lib/efactura/oauth";

export async function GET(req: Request) {
  await requireStaff(req, ["admin"]);

  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const error = searchParams.get("error");

  const redirectTo = (ok: boolean, msg?: string) =>
    NextResponse.redirect(
      new URL(
        `/admin/facturi?efactura=${ok ? "connected" : "error"}${msg ? `&msg=${encodeURIComponent(msg)}` : ""}`,
        req.url
      )
    );

  if (error) return redirectTo(false, error);
  if (!code) return redirectTo(false, "cod lipsa");

  const expected = (await cookies()).get("anaf_oauth_state")?.value;
  if (!expected || expected !== searchParams.get("state")) {
    return redirectTo(false, "Sesiunea de autorizare a expirat. Incearca din nou.");
  }

  try {
    await exchangeCodeForToken(code);
    return redirectTo(true);
  } catch (e: any) {
    return redirectTo(false, e?.message || "eroare necunoscuta");
  }
}
