"use client";

import { useCallback, useEffect, useState } from "react";
import { ScriptsSection } from "./scripts";

type Rate = { id: string; name: string; rate: string };

const field =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-600 outline-none focus:border-[#feab1f]";
const primary =
  "rounded-full bg-[#feab1f] px-4 py-2 text-sm font-bold text-slate-900 hover:bg-[#e09800] disabled:opacity-60";

const toPercent = (rate: string) => String(Number((Number(rate) * 100).toFixed(2)));

export function SetariClient() {
  const [rates, setRates] = useState<Rate[]>([]);
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [percent, setPercent] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/tax-rates", { cache: "no-store" });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error);
      setRates(data.items);
    } catch (e: any) {
      setError(e?.message || "Eroare la încărcare.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function reset() {
    setEditId(null);
    setName("");
    setPercent("");
  }

  async function send(url: string, init: RequestInit) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, init);
      const data = await res.json();
      if (!data.ok) throw new Error(data.error);
      reset();
      await load();
    } catch (e: any) {
      setError(e?.message || "Eroare la salvare.");
    } finally {
      setBusy(false);
    }
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    const current = rates.find((r) => r.id === editId);
    if (
      current &&
      Number(toPercent(current.rate)) !== Number(percent.replace(",", ".")) &&
      !confirm("Schimbarea cotei modifică prețurile cu TVA ale tuturor produselor care o folosesc. Continui?")
    ) {
      return;
    }
    send("/api/admin/tax-rates", {
      method: editId ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: editId, name, percent }),
    });
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Setări magazin</h1>
        <p className="text-sm text-slate-700">Configurări generale.</p>
      </div>

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-base font-bold text-slate-900">TVA</h2>
        {error && <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        <ul className="divide-y divide-slate-200">
          {rates.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm text-slate-900">
              <span>
                <strong>{r.name}</strong> · {toPercent(r.rate)}%
              </span>
              <span className="flex gap-3">
                <button
                  type="button"
                  disabled={busy}
                  className="font-semibold text-slate-900 hover:underline"
                  onClick={() => {
                    setEditId(r.id);
                    setName(r.name);
                    setPercent(toPercent(r.rate));
                  }}
                >
                  Editează
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="font-semibold text-red-600 hover:underline"
                  onClick={() => {
                    if (confirm(`Ștergi cota „${r.name}”?`)) send(`/api/admin/tax-rates?id=${r.id}`, { method: "DELETE" });
                  }}
                >
                  Șterge
                </button>
              </span>
            </li>
          ))}
        </ul>

        <form onSubmit={save} className="flex flex-wrap gap-2 border-t border-slate-200 pt-3">
          <input className={`${field} min-w-44 flex-1`} placeholder="Nume (ex. TVA 11%)" value={name} onChange={(e) => setName(e.target.value)} required />
          <input className={`${field} w-28`} placeholder="Cotă %" inputMode="decimal" value={percent} onChange={(e) => setPercent(e.target.value)} required />
          <button type="submit" disabled={busy} className={primary}>
            {editId ? "Salvează" : "Adaugă cota"}
          </button>
          {editId && (
            <button type="button" onClick={reset} className={field}>Renunță</button>
          )}
        </form>
      </section>

      <ScriptsSection />
    </div>
  );
}
