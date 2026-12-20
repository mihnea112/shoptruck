"use client";

import { useState } from "react";
import { Status, button, card, field, lei, useCrm } from "../shared";

type Row = {
  id: string; name: string; calls: number; visits: number; offers: number; won: number; lost: number;
  won_value: number; pipeline: number; overdue: number; target_calls: number; target_offers: number; target_value: number;
};
type Data = { month: string; isAdmin: boolean; rows: Row[] };

const of = (value: string | number, target: number, format: (n: number) => string = String) => (target ? `${value} din ${format(target)}` : value);

export default function ResultsPage() {
  const [month, setMonth] = useState("");
  const { data, error, busy, send } = useCrm<Data>(`/api/admin/crm/dashboard?month=${month}`);

  function saveTarget(e: React.FormEvent<HTMLFormElement>, agentId: string) {
    e.preventDefault();
    send("dashboard", "PUT", { agentId, month: data?.month, ...Object.fromEntries(new FormData(e.currentTarget)) });
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Rezultate</h1>
        <input type="month" className={field} value={month || data?.month || ""} onChange={(e) => setMonth(e.target.value)} />
      </div>
      <Status error={error} loading={!data} />
      {data?.rows.map((r) => (
        <section key={`${r.id}-${data.month}`} className={`${card} space-y-3 text-sm text-slate-900`}>
          <h2 className="font-bold">{r.name}</h2>
          <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              ["Apeluri", of(r.calls, r.target_calls)],
              ["Vizite", r.visits],
              ["Oferte", of(r.offers, r.target_offers)],
              ["Vânzări câștigate", of(lei(r.won_value), r.target_value, lei)],
              ["Conversie", r.won + r.lost ? `${Math.round((100 * r.won) / (r.won + r.lost))}%` : "—"],
              ["Pipeline deschis", lei(r.pipeline)],
              ["Follow-up-uri restante", r.overdue],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-slate-700">{label}</dt>
                <dd className="text-lg font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          {data.isAdmin && (
            <form onSubmit={(e) => saveTarget(e, r.id)} className="flex flex-wrap items-end gap-2">
              <label>Țintă apeluri<input name="calls" type="number" min="0" defaultValue={r.target_calls} className={`${field} block w-32`} /></label>
              <label>Țintă oferte<input name="offers" type="number" min="0" defaultValue={r.target_offers} className={`${field} block w-32`} /></label>
              <label>Țintă vânzări (lei)<input name="value" type="number" min="0" step="0.01" defaultValue={r.target_value} className={`${field} block w-40`} /></label>
              <button className={button} disabled={busy}>Salvează ținta</button>
            </form>
          )}
        </section>
      ))}
    </>
  );
}
