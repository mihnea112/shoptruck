"use client";

import { useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { MainHeader } from "@/components/layout/MainHeader";
import { MainFooter } from "@/components/layout/MainFooter";

export default function ForgotClient() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) setError(data?.error ?? "A apărut o eroare. Încearcă din nou.");
      else setSent(data.message);
    } catch {
      setError("A apărut o eroare. Încearcă din nou.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <MainHeader />
      <PageHeader title="Ai uitat parola?" subtitle="Îți trimitem un link ca să alegi o parolă nouă" />
      <main className="flex flex-1 items-center justify-center px-6 py-14 lg:px-10 xl:px-16">
        <div className="w-full max-w-xl">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            {sent ? (
              <p className="text-sm text-slate-900">{sent}</p>
            ) : (
              <form onSubmit={onSubmit} className="space-y-4">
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
                {error ? (
                  <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700">{error}</div>
                ) : null}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-full bg-[#feab1f] px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-[#feab1f]/90 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {loading ? "Se trimite..." : "Trimite linkul"}
                </button>
              </form>
            )}
            <div className="pt-4">
              <Link href="/login" className="text-xs font-medium text-slate-700 transition hover:text-amber-800">
                ← Înapoi la autentificare
              </Link>
            </div>
          </div>
        </div>
      </main>
      <MainFooter />
    </div>
  );
}
