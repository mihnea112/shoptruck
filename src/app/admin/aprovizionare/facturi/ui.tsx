"use client";

import { Fragment, useEffect, useState } from "react";
import { PAYMENT_OPTIONS } from "@/lib/partner-options";

type Invoice = {
  id: string;
  document_number: string | null;
  supplier_name: string | null;
  note: string | null;
  payment_due: string | null;
  payment_method: string | null;
  created_at: string;
  items_count: number;
  total_value: string;
};

type Item = { id: string; code: string; name: string; quantity: string; buy_price: string };

const PAGE = 50;

const lei = (v: number) =>
  `${v.toLocaleString("ro-RO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} lei`;

/** Supplier invoices, taken from the goods receptions (Recepție marfă). */
export function FacturiFurnizorClient() {
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, Item[]>>({});

  useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ q: q.trim(), limit: String(limit) });
        const res = await fetch(`/api/admin/depozit/receptie-marfa?${params}`, { signal: ctrl.signal, cache: "no-store" });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error);
        setInvoices(data.items);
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
  }, [q, limit]);

  async function toggle(id: string) {
    if (openId === id) return setOpenId(null);
    setOpenId(id);
    if (details[id]) return;
    try {
      const res = await fetch(`/api/admin/depozit/receptie-marfa/${id}`, { cache: "no-store" });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error);
      setDetails((d) => ({ ...d, [id]: data.items }));
    } catch (e: any) {
      setError(e?.message || "Eroare la încărcare.");
      setOpenId(null);
    }
  }

  async function savePayment(inv: Invoice, change: Partial<Pick<Invoice, "payment_due" | "payment_method">>) {
    const next = { ...inv, ...change };
    setInvoices((list) => list.map((i) => (i.id === inv.id ? next : i)));
    try {
      const res = await fetch(`/api/admin/depozit/receptie-marfa/${inv.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentDue: next.payment_due, paymentMethod: next.payment_method }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error);
      setError(null);
    } catch (e: any) {
      setInvoices((list) => list.map((i) => (i.id === inv.id ? inv : i)));
      setError(e?.message || "Eroare la salvare.");
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Facturi furnizor</h1>
        <p className="text-sm text-slate-700">Facturile introduse la Recepție marfă. Valorile sunt fără TVA.</p>
      </div>

      <input
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-600 outline-none focus:border-[#feab1f]"
        placeholder="Caută după număr factură, furnizor sau notă…"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setLimit(PAGE);
        }}
      />

      {error && <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm text-slate-900">
          <thead className="bg-slate-50 text-xs uppercase text-slate-700">
            <tr>
              <th className="px-3 py-2">Nr. factură</th>
              <th className="px-3 py-2">Furnizor</th>
              <th className="px-3 py-2">Data recepției</th>
              <th className="px-3 py-2">Termen de plată</th>
              <th className="px-3 py-2">Modalitate de plată</th>
              <th className="px-3 py-2 text-right">Produse</th>
              <th className="px-3 py-2 text-right">Valoare fără TVA</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => (
              <Fragment key={inv.id}>
                <tr className="cursor-pointer border-t border-slate-200 hover:bg-slate-50" onClick={() => toggle(inv.id)}>
                  <td className="px-3 py-2 font-semibold">
                    <button type="button" aria-expanded={openId === inv.id} className="text-left">
                      {openId === inv.id ? "▾" : "▸"} {inv.document_number || "Fără număr"}
                    </button>
                  </td>
                  <td className="px-3 py-2">{inv.supplier_name || "–"}</td>
                  <td className="whitespace-nowrap px-3 py-2">{new Date(inv.created_at).toLocaleDateString("ro-RO")}</td>
                  <td className="whitespace-nowrap px-3 py-2">
                    {inv.payment_due ? inv.payment_due.split("-").reverse().join(".") : "–"}
                  </td>
                  <td className="px-3 py-2">{inv.payment_method || "–"}</td>
                  <td className="px-3 py-2 text-right">{inv.items_count}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-semibold">{lei(Number(inv.total_value))}</td>
                </tr>
                {openId === inv.id && (
                  <tr className="bg-slate-50">
                    <td colSpan={7} className="px-3 py-3">
                      <div className="mb-3 flex flex-wrap gap-4">
                        <label className="text-xs font-semibold text-slate-700">
                          Termen de plată
                          <input
                            type="date"
                            value={inv.payment_due || ""}
                            onChange={(e) => savePayment(inv, { payment_due: e.target.value || null })}
                            className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal text-slate-900"
                          />
                        </label>
                        <label className="text-xs font-semibold text-slate-700">
                          Modalitate de plată
                          <select
                            value={inv.payment_method || ""}
                            onChange={(e) => savePayment(inv, { payment_method: e.target.value || null })}
                            className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal text-slate-900"
                          >
                            <option value="">— Nesetată —</option>
                            {PAYMENT_OPTIONS.map((o) => (
                              <option key={o} value={o}>{o}</option>
                            ))}
                          </select>
                        </label>
                      </div>
                      {inv.note && <p className="mb-2 text-slate-800">Notă: {inv.note}</p>}
                      {!details[inv.id] ? (
                        <p className="text-slate-700">Se încarcă…</p>
                      ) : (
                        <ul className="space-y-1">
                          {details[inv.id].map((it) => (
                            <li key={it.id} className="flex flex-wrap justify-between gap-3">
                              <span><strong>{it.code}</strong> {it.name}</span>
                              <span className="whitespace-nowrap">
                                {Number(it.quantity)} × {lei(Number(it.buy_price))} = {lei(Number(it.quantity) * Number(it.buy_price))}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            {invoices.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-slate-700">
                  {loading ? "Se încarcă…" : "Nicio factură găsită."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {invoices.length === limit && limit < 200 && (
        <button
          type="button"
          onClick={() => setLimit(Math.min(limit + PAGE, 200))}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
        >
          Încarcă mai multe
        </button>
      )}
    </div>
  );
}
