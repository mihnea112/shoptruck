import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { okPassword, sameOrigin } from "@/lib/auth/password-reset";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { mapSignUpError } from "@/lib/validators/account";

const json = (data: object, status = 200) =>
  NextResponse.json(data, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ ok: false, error: "Cerere respinsă (origine invalidă)." }, 403);

  const body = await req.json().catch(() => null);
  const tokenHash = String(body?.tokenHash ?? "");
  const password = String(body?.password ?? "");
  if (!tokenHash || tokenHash.length > 500) return json({ ok: false, error: "Link invalid. Cere unul nou." }, 400);
  if (!okPassword(password)) return json({ ok: false, error: "Parola trebuie să aibă cel puțin 8 caractere." }, 400);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return json({ ok: false, error: "Configurare Supabase invalidă." }, 500);

  // Linkul se consumă aici (nu la deschiderea paginii), deci nu-l strică scanerele de email
  const supabase = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" });
  if (error || !data.user || !data.session) {
    return json({ ok: false, error: "Linkul a expirat sau a fost deja folosit. Cere unul nou." }, 400);
  }

  const admin = supabaseAdmin();
  const { error: updateError } = await admin.auth.admin.updateUserById(data.user.id, { password });
  if (updateError) {
    const mapped = mapSignUpError(updateError);
    console.error("Reset password failed:", updateError.code, updateError.message);
    if (mapped.status !== 400) return json({ ok: false, error: "Parola nu a putut fi schimbată. Cere un link nou." }, 500);
    // Linkul s-a consumat deja, așa că dăm unul nou ca omul să poată încerca altă parolă
    const retry = data.user.email
      ? await admin.auth.admin.generateLink({ type: "recovery", email: data.user.email })
      : null;
    return json({ ok: false, error: mapped.error, tokenHash: retry?.data?.properties?.hashed_token ?? null }, 400);
  }

  // Deconectează sesiunile vechi
  await admin.auth.admin.signOut(data.session.access_token, "global").catch(() => {});
  return json({ ok: true });
}
