"use client";

import Link from "next/link";
import { useState } from "react";
import { Status, card, date, field, lei, useCrm } from "../shared";

type Data = {
  isAdmin: boolean;
  agents: { id: string; name: string }[];
  items: { id: string; name: string; city: string | null; phone: string | null; agent_id: string | null; last_contact: string | null; last_sale: string | null; total_sales: number }[];
};

export function ClientList({ reactivation = false }: { reactivation?: boolean }) {
  const [q, setQ] = useState("");
  const [days, setDays] = useState(90);
  const url = `/api/admin/crm/clients?q=${encodeURIComponent(q)}${reactivation ? `&inactive=${days}` : ""}`;
  const { data, error, busy, send } = useCrm<Data>(url);

  return (
    <>
      <h1 className="text-2xl font-bold text-slate-900">{reactivation ? "Reactivare" : "Clienți"}</h1>
      <div className="flex flex-wrap items-center gap-3">
        <input className={field} placeholder="Caută nume, CUI, oraș" value={q} onChange={(e) => setQ(e.target.value)} />
        {reactivation && (
          <select className={field} value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {[60, 90, 180, 365].map((d) => <option key={d} value={d}>Fără factură de {d} zile</option>)}
          </select>
        )}
      </div>
      <Status error={error} loading={!data} />
      {data && (
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full text-left text-sm text-slate-900">
            <thead>
              <tr className="border-b border-slate-200">
                {["Client", "Telefon", "Ultimul contact", "Ultima factură", "Total facturat", "Agent"].map((h) => <th key={h} className="p-2">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {data.items.map((c) => (
                <tr key={c.id} className="border-b border-slate-100">
                  <td className="p-2">
                    <Link href={`/admin/crm/clienti/${c.id}`} className="font-semibold hover:underline">{c.name}</Link>
                    <span className="block text-slate-700">{c.city}</span>
                  </td>
                  <td className="p-2">{c.phone ? <a href={`tel:${c.phone}`} className="hover:underline">{c.phone}</a> : "—"}</td>
                  <td className="p-2">{date(c.last_contact)}</td>
                  <td className="p-2">{date(c.last_sale)}</td>
                  <td className="p-2">{lei(c.total_sales)}</td>
                  <td className="p-2">
                    {data.isAdmin ? (
                      <select className={field} disabled={busy} value={c.agent_id ?? ""} onChange={(e) => send("clients", "PATCH", { partnerId: c.id, agentId: e.target.value })}>
                        <option value="">Fără agent</option>
                        {data.agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                      </select>
                    ) : "Tu"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.items.length === 0 && (
            <p className="p-2 text-sm text-slate-700">
              {reactivation ? "Niciun client cu facturi mai vechi de această perioadă." : "Niciun client."}
            </p>
          )}
        </div>
      )}
    </>
  );
}
