"use client";

import { useEffect, useState } from "react";

type Move = {
  id: string;
  created_at: string;
  qty_delta: string;
  on_hand_before: string;
  on_hand_after: string;
  value_net: string | null;
  warehouse_name: string;
  sku: string;
  product_name: string;
  is_transfer: boolean;
};

const field =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-600 outline-none focus:border-[#feab1f]";

export function MiscariStocClient() {
  const [filters, setFilters] = useState({ warehouse: "", q: "", dir: "", from: "", to: "" });
  const [page, setPage] = useState(0);
  const [warehouses, setWarehouses] = useState<{ id: string; name: string }[]>([]);
  const [items, setItems] = useState<Move[]>([]);
  const [totals, setTotals] = useState({ qty_in: "0", qty_out: "0" });
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ ...filters, page: String(page) });
        const res = await fetch(`/api/admin/miscari-stoc?${params}`, { signal: ctrl.signal, cache: "no-store" });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error);
        setWarehouses(data.warehouses);
        setItems(data.items);
        setTotals(data.totals);
        setHasMore(data.hasMore);
        setError(null);
      } catch (e: any) {
        if (ctrl.signal.aborted) return;
        setError(e?.message || "Eroare la încărcare.");
      }
      setLoading(false);
    }, 250);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [filters, page]);

  function set(key: keyof typeof filters, value: string) {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(0);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Mișcări stoc</h1>
        <p className="text-sm text-slate-700">Toate intrările și ieșirile din depozite.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <input className={`${field} min-w-52 flex-1`} placeholder="Cod sau nume produs…" value={filters.q} onChange={(e) => set("q", e.target.value)} />
        <select className={field} aria-label="Depozit" value={filters.warehouse} onChange={(e) => set("warehouse", e.target.value)}>
          <option value="">Toate depozitele</option>
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>{w.name}</option>
          ))}
        </select>
        <select className={field} aria-label="Tip" value={filters.dir} onChange={(e) => set("dir", e.target.value)}>
          <option value="">Intrări și ieșiri</option>
          <option value="in">Doar intrări</option>
          <option value="out">Doar ieșiri</option>
        </select>
        <input type="date" aria-label="De la data" className={field} value={filters.from} onChange={(e) => set("from", e.target.value)} />
        <input type="date" aria-label="Până la data" className={field} value={filters.to} onChange={(e) => set("to", e.target.value)} />
      </div>

      <div className="flex gap-4 text-sm text-slate-900">
        <span>Intrări: <strong className="text-green-700">+{Number(totals.qty_in)}</strong></span>
        <span>Ieșiri: <strong className="text-red-700">−{Number(totals.qty_out)}</strong></span>
      </div>

      {error && <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm text-slate-900">
          <thead className="bg-slate-50 text-xs uppercase text-slate-700">
            <tr>
              <th className="px-3 py-2">Data</th>
              <th className="px-3 py-2">Produs</th>
              <th className="px-3 py-2">Depozit</th>
              <th className="px-3 py-2">Tip</th>
              <th className="px-3 py-2 text-right">Cantitate</th>
              <th className="px-3 py-2 text-right">Stoc înainte → după</th>
              <th className="px-3 py-2 text-right" title="Calculată cu prețul de achiziție actual">Valoare achiziție</th>
            </tr>
          </thead>
          <tbody>
            {items.map((m) => {
              const delta = Number(m.qty_delta);
              return (
                <tr key={m.id} className="border-t border-slate-200 align-top">
                  <td className="whitespace-nowrap px-3 py-2">{new Date(m.created_at).toLocaleString("ro-RO", { dateStyle: "short", timeStyle: "short" })}</td>
                  <td className="px-3 py-2"><strong>{m.sku}</strong> {m.product_name}</td>
                  <td className="px-3 py-2">{m.warehouse_name}</td>
                  <td className="px-3 py-2">{m.is_transfer ? "Transfer" : delta > 0 ? "Intrare" : "Ieșire"}</td>
                  <td className={`px-3 py-2 text-right font-semibold ${delta > 0 ? "text-green-700" : "text-red-700"}`}>
                    {delta > 0 ? "+" : ""}{delta}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">{Number(m.on_hand_before)} → {Number(m.on_hand_after)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    {m.value_net == null ? "–" : `${Number(m.value_net).toLocaleString("ro-RO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} lei`}
                  </td>
                </tr>
              );
            })}
            {items.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-slate-700">
                  {loading ? "Se încarcă…" : "Nicio mișcare găsită."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end gap-2">
        <button type="button" className={`${field} disabled:opacity-50`} disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>Înapoi</button>
        <button type="button" className={`${field} disabled:opacity-50`} disabled={!hasMore || loading} onClick={() => setPage(page + 1)}>Înainte</button>
      </div>
    </div>
  );
}
