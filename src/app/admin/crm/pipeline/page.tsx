"use client";

import Link from "next/link";
import { useState } from "react";
import { Status, card, field, lei, primary, useCrm } from "../shared";

const STAGES: [string, string][] = [["NEW", "Nou"], ["CONTACTED", "Contactat"], ["OFFER", "Ofertat"], ["NEGOTIATION", "Negociere"], ["WON", "Câștigat"], ["LOST", "Pierdut"]];

type Data = {
  items: { id: string; title: string; value: number; stage: string; partner_id: string; partner_name: string; agent: string | null }[];
  clients: { id: string; name: string }[];
};

export default function PipelinePage() {
  const { data, error, busy, send } = useCrm<Data>("/api/admin/crm/opportunities");
  const [partnerId, setPartnerId] = useState("");
  const [title, setTitle] = useState("");
  const [value, setValue] = useState("");

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (await send("opportunities", "POST", { partnerId, title, value })) {
      setTitle("");
      setValue("");
    }
  }

  return (
    <>
      <h1 className="text-2xl font-bold text-slate-900">Pipeline</h1>
      <Status error={error} loading={!data} />
      {data && (
        <>
          <form onSubmit={add} className="flex flex-wrap gap-2">
            <select className={field} required value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
              <option value="">Alege clientul</option>
              {data.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input className={field} required placeholder="Ce vrea clientul" value={title} onChange={(e) => setTitle(e.target.value)} />
            <input className={field} type="number" min="0" step="0.01" placeholder="Valoare (lei)" value={value} onChange={(e) => setValue(e.target.value)} />
            <button className={primary} disabled={busy}>Adaugă</button>
          </form>
          <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
            {STAGES.map(([stage, label]) => {
              const items = data.items.filter((o) => o.stage === stage);
              return (
                <section key={stage} className="space-y-2">
                  <h2 className="text-sm font-bold text-slate-900">
                    {label} ({items.length})
                    <span className="block font-normal text-slate-700">{lei(items.reduce((s, o) => s + o.value, 0))}</span>
                  </h2>
                  {items.map((o) => (
                    <div key={o.id} className={`${card} space-y-1 text-sm text-slate-900`}>
                      <Link href={`/admin/crm/clienti/${o.partner_id}`} className="font-semibold hover:underline">{o.partner_name}</Link>
                      <div>{o.title}</div>
                      <div className="text-slate-700">{lei(o.value)} · {o.agent}</div>
                      <select className={`${field} w-full`} disabled={busy} value={o.stage} onChange={(e) => send("opportunities", "PATCH", { id: o.id, stage: e.target.value })}>
                        {STAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    </div>
                  ))}
                </section>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
