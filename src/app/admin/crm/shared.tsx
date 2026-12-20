"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

export const field =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-600 outline-none focus:border-[#feab1f]";
export const button = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 hover:bg-slate-50 disabled:opacity-60";
export const primary = "rounded-full bg-[#feab1f] px-4 py-2 text-sm font-bold text-slate-900 hover:bg-[#e09800] disabled:opacity-60";
export const card = "rounded-xl border border-slate-200 bg-white p-4";

export const lei = (n: number) => `${Math.round(n).toLocaleString("ro-RO")} lei`;
export const date = (v: string | null) => (v ? new Date(v).toLocaleDateString("ro-RO") : "—");
export const dateTime = (v: string) => new Date(v).toLocaleString("ro-RO", { dateStyle: "short", timeStyle: "short" });

const TABS = [
  ["/admin/crm", "Ziua mea"],
  ["/admin/crm/firme", "Firme noi"],
  ["/admin/crm/clienti", "Clienți"],
  ["/admin/crm/pipeline", "Pipeline"],
  ["/admin/crm/aprobari", "Aprobări"],
  ["/admin/crm/panou", "Rezultate"],
  ["/admin/crm/reactivare", "Reactivare"],
];

export function CrmTabs() {
  const path = usePathname();
  return (
    <nav className="flex flex-wrap gap-2">
      {TABS.map(([href, label]) => {
        const active = href === "/admin/crm" ? path === href : path.startsWith(href);
        return (
          <Link key={href} href={href} className={active ? primary : button}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Încarcă date de la un endpoint și trimite modificări, cu reîncărcare. */
export function useCrm<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await fetch(url, { cache: "no-store", signal });
        const body = await res.json();
        if (!body.ok) throw new Error(body.error);
        setData(body);
        setError(null);
      } catch (e: any) {
        if (e?.name !== "AbortError") setError(e?.message || "Eroare la încărcare.");
      }
    },
    [url],
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  /** Întoarce true dacă s-a salvat. */
  async function send(endpoint: string, method: string, payload: object) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/crm/${endpoint}`, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!body.ok) throw new Error(body.error);
      await load();
      return true;
    } catch (e: any) {
      setError(e?.message || "Eroare.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { data, error, busy, send };
}

export function Status({ error, loading }: { error: string | null; loading: boolean }) {
  if (error) return <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>;
  return loading ? <p className="text-sm text-slate-700">Se încarcă…</p> : null;
}
