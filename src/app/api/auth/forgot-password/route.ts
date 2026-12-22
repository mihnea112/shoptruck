import { NextResponse } from "next/server";
import { sendEmail } from "@/lib/email/sender";
import { limited, sameOrigin, siteUrl } from "@/lib/auth/password-reset";
import { supabaseAdmin } from "@/lib/supabase/admin";

const json = (data: object, status = 200) =>
  NextResponse.json(data, { status, headers: { "cache-control": "no-store" } });

// Același răspuns indiferent dacă adresa are cont sau nu, ca să nu se poată afla cine are cont.
const SENT = { ok: true, message: "Dacă există un cont cu această adresă, ți-am trimis un email cu linkul de resetare." };

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ ok: false, error: "Cerere respinsă (origine invalidă)." }, 403);

  const body = await req.json().catch(() => null);
  const email = String(body?.email ?? "").trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ ok: false, error: "Scrie o adresă de email validă." }, 400);
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (limited(`ip:${ip}`, 10, 3_600_000) || limited(`email:${email}`, 3, 3_600_000)) {
    return json({ ok: false, error: "Prea multe încercări. Încearcă din nou peste o oră." }, 429);
  }

  try {
    const { data, error } = await supabaseAdmin().auth.admin.generateLink({ type: "recovery", email });
    const token = data?.properties?.hashed_token;
    if (error || !token) return json(SENT); // adresă fără cont

    const link = `${siteUrl(req)}/reset-password?token_hash=${encodeURIComponent(token)}`;
    await sendEmail({
      to: email,
      subject: "Resetare parolă ShopTruck",
      text: `Ai cerut resetarea parolei.\n\nDeschide linkul ca să alegi o parolă nouă:\n${link}\n\nLinkul e valabil o oră și merge o singură dată. Dacă nu ai cerut tu, ignoră mesajul.`,
      html: `<p>Ai cerut resetarea parolei.</p><p><a href="${link}">Alege o parolă nouă</a></p><p>Linkul e valabil o oră și merge o singură dată. Dacă nu ai cerut tu, ignoră mesajul.</p>`,
    });
  } catch (e) {
    console.error("Forgot password failed:", e);
  }
  return json(SENT);
}
