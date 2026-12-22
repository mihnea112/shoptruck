"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { MainHeader } from "@/components/layout/MainHeader";
import { MainFooter } from "@/components/layout/MainFooter";

type Kind = "individual" | "company";

export default function SignupClient({
  initialNext,
}: {
  initialNext: string | null;
}) {
  const router = useRouter();

  const [kind, setKind] = useState<Kind>("individual");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Individual
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");

  // Company
  const [companyName, setCompanyName] = useState("");
  const [vatId, setVatId] = useState("");
  const [regNo, setRegNo] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const payload: any = {
      kind,
      email,
      password,
      mode: "cookie",
    };

    if (kind === "individual") {
      payload.firstName = firstName;
      payload.lastName = lastName;
      payload.phone = phone || undefined;
    } else {
      payload.companyName = companyName;
      payload.vatId = vatId;
      payload.regNo = regNo || undefined;
      payload.contactName = contactName;
      payload.contactPhone = contactPhone || undefined;
      payload.contactEmail = contactEmail || undefined;
    }

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setError(data?.error ?? "Înregistrare eșuată. Încearcă din nou.");
        return;
      }

      const redirectTo = initialNext ?? data.redirectTo ?? "/account";
      router.push(redirectTo);
      router.refresh();
    } catch {
      setError("A apărut o eroare. Încearcă din nou.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <MainHeader />

      <PageHeader title="Creează cont" subtitle="Alege tipul de client și completează datele" />

      <main className="flex flex-1 items-center justify-center px-6 py-14 lg:px-10 xl:px-16">
        <div className="w-full max-w-xl">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <form onSubmit={onSubmit} className="space-y-4">
              {/* Kind switch */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setKind("individual")}
                  className={`rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                    kind === "individual"
                      ? "border-[#feab1f] bg-[#feab1f]/10 text-[#feab1f]"
                      : "border-slate-300 text-slate-700 hover:border-slate-500"
                  }`}
                >
                  Persoană fizică
                </button>
                <button
                  type="button"
                  onClick={() => setKind("company")}
                  className={`rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                    kind === "company"
                      ? "border-[#feab1f] bg-[#feab1f]/10 text-[#feab1f]"
                      : "border-slate-300 text-slate-700 hover:border-slate-500"
                  }`}
                >
                  Persoană juridică
                </button>
              </div>

              {/* Common */}
              <div className="space-y-1">
                <label className="text-xs text-slate-600">Email</label>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  autoComplete="email"
                  placeholder="ex: nume@email.ro"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-600 outline-none focus:border-[#feab1f]"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-600">Parolă</label>
                <input
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  type="password"
                  autoComplete="new-password"
                  placeholder="minim 8 caractere"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-600 outline-none focus:border-[#feab1f]"
                  required
                />
              </div>

              {/* Individual fields */}
              {kind === "individual" ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs text-slate-600">Nume</label>
                      <input
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#feab1f]"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-slate-600">Prenume</label>
                      <input
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#feab1f]"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs text-slate-600">
                      Telefon (opțional)
                    </label>
                    <input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="ex: 07xx xxx xxx"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-600 outline-none focus:border-[#feab1f]"
                    />
                  </div>
                </>
              ) : (
                <>
                  {/* Company fields */}
                  <div className="space-y-1">
                    <label className="text-xs text-slate-600">Nume firmă</label>
                    <input
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#feab1f]"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs text-slate-600">
                        CUI
                      </label>
                      <input
                        value={vatId}
                        onChange={(e) => setVatId(e.target.value)}
                        required
                        placeholder="ex: RO12345678"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#feab1f]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-slate-600">
                        Nr. Reg. Com. (opțional)
                      </label>
                      <input
                        value={regNo}
                        onChange={(e) => setRegNo(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#feab1f]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs text-slate-600">
                        Persoană contact
                      </label>
                      <input
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        required
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#feab1f]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-slate-600">
                        Telefon contact (opțional)
                      </label>
                      <input
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#feab1f]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs text-slate-600">
                      Email contact (opțional)
                    </label>
                    <input
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      type="email"
                      placeholder="Dacă e gol, folosim emailul contului"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-600 outline-none focus:border-[#feab1f]"
                    />
                  </div>
                </>
              )}

              {error ? (
                <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-full bg-[#feab1f] px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-[#feab1f]/90 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {loading ? "Se creează contul..." : "Creează cont"}
              </button>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <Link
                  href="/login"
                  className="text-xs font-medium text-slate-700 hover:text-amber-800 transition"
                >
                  Ai deja cont? Autentifică-te →
                </Link>

                <Link
                  href="/"
                  className="text-xs font-medium text-slate-700 hover:text-amber-800 transition"
                >
                  ← Înapoi la magazin
                </Link>
              </div>
            </form>
          </div>

          <div className="mt-6 text-center text-xs text-slate-600">
            Prin creare cont accepți politica de confidențialitate și termenii
            de utilizare.
          </div>
        </div>
      </main>

      <MainFooter />
    </div>
  );
}
