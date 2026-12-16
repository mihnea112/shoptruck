"use client";

import { useCallback, useEffect, useState } from "react";

type Warehouse = { id: string; name: string; code: string };
type Product = { id: string; sku: string; name: string; available: string | number };
type Line = { productId: string; sku: string; name: string; available: number; qty: string };
type Transfer = {
  id: string;
  qty: string | number;
  notes: string | null;
  created_at: string;
  from_name: string;
  to_name: string;
  sku: string;
  product_name: string;
};

const field =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-600 outline-none focus:border-[#feab1f] disabled:bg-slate-100";

export function TransferuriClient() {
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [sources, setSources] = useState<Warehouse[]>([]);
  const [history, setHistory] = useState<Transfer[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [notes, setNotes] = useState("");
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Product[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/transferuri", { cache: "no-store" });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error);
      setWarehouses(data.warehouses);
      setSources(data.sources);
      setHistory(data.history);
    } catch (e: any) {
      setMessage({ ok: false, text: e?.message || "Eroare la încărcare." });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Search the source warehouse's available stock
  useEffect(() => {
    setResults([]);
    if (!from || q.trim().length < 2) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/transferuri?from=${from}&q=${encodeURIComponent(q.trim())}`, {
          signal: ctrl.signal,
        });
        const data = await res.json();
        if (data.ok) setResults(data.products);
      } catch {
        /* aborted */
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [from, q]);

  function addLine(p: Product) {
    setLines((prev) =>
      prev.some((l) => l.productId === p.id)
        ? prev
        : [...prev, { productId: p.id, sku: p.sku, name: p.name, available: Number(p.available), qty: "1" }],
    );
    setQ("");
  }

  const valid =
    from && to && from !== to && lines.length > 0 &&
    lines.every((l) => Number(l.qty) > 0 && Number(l.qty) <= l.available);

  async function submit() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/transferuri", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          from,
          to,
          notes,
          items: lines.map((l) => ({ productId: l.productId, qty: Number(l.qty) })),
        }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error);
      setMessage({ ok: true, text: `Transfer efectuat: ${data.count} produs(e).` });
      setLines([]);
      setNotes("");
      await load();
    } catch (e: any) {
      setMessage({ ok: false, text: e?.message || "Eroare la transfer." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Transferuri</h1>
        <p className="text-sm text-slate-700">Mută marfă dintr-un depozit în altul.</p>
      </div>

      {message && (
        <div className={`rounded-lg px-4 py-3 text-sm ${message.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}`}>
          {message.text}
        </div>
      )}

      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold text-slate-900">
            Din depozit
            <select
              className={`${field} mt-1 font-normal`}
              value={from}
              disabled={busy}
              onChange={(e) => {
                setFrom(e.target.value);
                setLines([]);
                setQ("");
              }}
            >
              <option value="">Alege…</option>
              {sources.map((w) => (
                <option key={w.id} value={w.id}>{w.name} ({w.code})</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold text-slate-900">
            În depozit
            <select className={`${field} mt-1 font-normal`} value={to} disabled={busy} onChange={(e) => setTo(e.target.value)}>
              <option value="">Alege…</option>
              {warehouses.filter((w) => w.id !== from).map((w) => (
                <option key={w.id} value={w.id}>{w.name} ({w.code})</option>
              ))}
            </select>
          </label>
        </div>

        <div className="relative">
          <input
            className={field}
            value={q}
            disabled={!from || busy}
            onChange={(e) => setQ(e.target.value)}
            placeholder={from ? "Caută produs după cod sau nume…" : "Alege întâi depozitul sursă"}
          />
          {results.length > 0 && (
            <div className="absolute z-10 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
              {results.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addLine(p)}
                  className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-slate-50"
                >
                  <span className="text-slate-900"><strong>{p.sku}</strong> {p.name}</span>
                  <span className="shrink-0 text-slate-700">disponibil: {Number(p.available)}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {lines.map((l) => (
          <div key={l.productId} className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-3 text-sm">
            <div className="min-w-0 flex-1 text-slate-900">
              <strong>{l.sku}</strong> {l.name}
              <div className="text-xs text-slate-700">disponibil: {l.available}</div>
            </div>
            <input
              type="number"
              min="0"
              max={l.available}
              step="any"
              aria-label={`Cantitate ${l.sku}`}
              className={`${field} !w-28 ${Number(l.qty) > l.available || !(Number(l.qty) > 0) ? "!border-red-500" : ""}`}
              value={l.qty}
              disabled={busy}
              onChange={(e) =>
                setLines((prev) => prev.map((x) => (x.productId === l.productId ? { ...x, qty: e.target.value } : x)))
              }
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => setLines((prev) => prev.filter((x) => x.productId !== l.productId))}
              className="font-semibold text-red-600 hover:underline"
            >
              Șterge
            </button>
          </div>
        ))}

        <input className={field} value={notes} disabled={busy} onChange={(e) => setNotes(e.target.value)} placeholder="Notă (opțional)" />

        <button
          type="button"
          onClick={submit}
          disabled={!valid || busy}
          className="rounded-full bg-[#feab1f] px-5 py-2 text-sm font-bold text-slate-900 hover:bg-[#e09800] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? "Se transferă…" : "Transferă"}
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-bold text-slate-900">Ultimele transferuri</h2>
        {history.length === 0 ? (
          <p className="text-sm text-slate-700">Niciun transfer încă.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-900">
              <thead className="text-xs uppercase text-slate-700">
                <tr>
                  <th className="py-2 pr-3">Data</th>
                  <th className="py-2 pr-3">Produs</th>
                  <th className="py-2 pr-3">Cant.</th>
                  <th className="py-2 pr-3">Din → În</th>
                  <th className="py-2">Notă</th>
                </tr>
              </thead>
              <tbody>
                {history.map((t) => (
                  <tr key={t.id} className="border-t border-slate-200 align-top">
                    <td className="whitespace-nowrap py-2 pr-3">{new Date(t.created_at).toLocaleDateString("ro-RO")}</td>
                    <td className="py-2 pr-3"><strong>{t.sku}</strong> {t.product_name}</td>
                    <td className="py-2 pr-3">{Number(t.qty)}</td>
                    <td className="py-2 pr-3">{t.from_name} → {t.to_name}</td>
                    <td className="py-2">{t.notes || "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
