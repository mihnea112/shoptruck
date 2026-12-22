"use client";

import { useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { MainHeader } from "@/components/layout/MainHeader";
import { MainFooter } from "@/components/layout/MainFooter";

const input =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-600 outline-none focus:border-[#feab1f]";

export default function ResetClient({ tokenHash: initialToken }: { tokenHash: string }) {
  const [tokenHash, setTokenHash] = useState(initialToken);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) return setError("Parolele nu coincid.");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tokenHash, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setError(data?.error ?? "A apărut o eroare. Încearcă din nou.");
        if (data?.tokenHash) setTokenHash(data.tokenHash); // linkul vechi s-a consumat
      } else setDone(true);
    } catch {
      setError("A apărut o eroare. Încearcă din nou.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <MainHeader />
      <PageHeader title="Parolă nouă" subtitle="Alege o parolă nouă pentru contul tău" />
      <main className="flex flex-1 items-center justify-center px-6 py-14 lg:px-10 xl:px-16">
        <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6">
          {done ? (
            <div className="space-y-3 text-sm text-slate-900">
              <p>Parola a fost schimbată. Te poți autentifica cu ea.</p>
              <Link href="/login" className="font-semibold underline">Mergi la autentificare</Link>
            </div>
          ) : !tokenHash ? (
            <div className="space-y-3 text-sm text-slate-900">
              <p>Linkul nu este valid.</p>
              <Link href="/forgot-password" className="font-semibold underline">Cere un link nou</Link>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs text-slate-600">Parolă nouă</label>
                <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" autoComplete="new-password" placeholder="minim 8 caractere" className={input} required minLength={8} />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-600">Repetă parola</label>
                <input value={confirm} onChange={(e) => setConfirm(e.target.value)} type="password" autoComplete="new-password" className={input} required minLength={8} />
              </div>
              {error ? (
                <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700">
                  {error}{" "}
                  {error.includes("link") && !error.includes("parol") ? <Link href="/forgot-password" className="font-semibold underline">Cere un link nou</Link> : null}
                </div>
              ) : null}
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-full bg-[#feab1f] px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-[#feab1f]/90 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {loading ? "Se salvează..." : "Salvează parola"}
              </button>
            </form>
          )}
        </div>
      </main>
      <MainFooter />
    </div>
  );
}
