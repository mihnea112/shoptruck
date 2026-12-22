/** Cele cifre ale unui CUI (fără „RO”, spații sau puncte), sau null dacă nu arată a CUI. */
export function cuiDigits(value: unknown): string | null {
  const s = String(value ?? "").toUpperCase().replace(/[\s.\-]/g, "").replace(/^RO/, "");
  return /^\d{2,10}$/.test(s) ? s : null;
}

/** Cum se salvează CUI-ul: majuscule, fără spații, cu „RO” dacă a fost scris. */
export function normalizeCui(value: unknown): string | null {
  const digits = cuiDigits(value);
  if (!digits) return null;
  return /^\s*RO/i.test(String(value)) ? `RO${digits}` : digits;
}

/** Mesaje clare pentru erorile Supabase la crearea contului (în loc de „Eroare la crearea contului”). */
export function mapSignUpError(err: { code?: string; message?: string; status?: number } | null | undefined) {
  const code = err?.code ?? "";
  const message = String(err?.message ?? "").toLowerCase();

  if (code === "user_already_exists" || message.includes("already registered") || message.includes("already exists")) {
    return { status: 409, error: "Există deja un cont cu acest email. Autentifică-te sau folosește „Ai uitat parola?”." };
  }
  if (code === "weak_password" || message.includes("password")) {
    return { status: 400, error: "Parola este prea slabă. Folosește minim 8 caractere, cu litere și cifre." };
  }
  if (code === "email_address_invalid" || message.includes("email address") || message.includes("invalid format")) {
    return { status: 400, error: "Adresa de email nu este acceptată. Verific-o sau folosește altă adresă." };
  }
  if (code.includes("rate_limit") || err?.status === 429) {
    return { status: 429, error: "Prea multe încercări. Așteaptă câteva minute și încearcă din nou." };
  }
  if (code === "signup_disabled") {
    return { status: 403, error: "Crearea de conturi este oprită momentan. Contactează-ne." };
  }
  return { status: 500, error: "Eroare la crearea contului. Încearcă din nou." };
}
