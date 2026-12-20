"use client";

import Link from "next/link";
import { use, useState } from "react";
import { Status, button, card, date, dateTime, field, lei, primary, useCrm } from "../../shared";

const TYPES: Record<string, string> = { CALL: "Apel", VISIT: "Vizită", EMAIL: "Email", NOTE: "Notiță" };

type Data = {
  client: { name: string; tax_id: string | null; city: string | null; county: string | null; phone: string | null; email: string | null };
  activities: { id: string; type: string; notes: string; created_at: string; agent: string | null }[];
  tasks: { id: string; title: string; due_at: string; overdue: boolean }[];
  offers: { id: string; status: string; created_at: string; total: number }[];
};

export default function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, error, busy, send } = useCrm<Data>(`/api/admin/crm/clients/${id}`);
  const [type, setType] = useState("CALL");
  const [notes, setNotes] = useState("");
  const [title, setTitle] = useState("");
  const [dueAt, setDueAt] = useState("");

  async function addActivity(e: React.FormEvent) {
    e.preventDefault();
    if (await send("activities", "POST", { partnerId: id, type, notes })) setNotes("");
  }

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (await send("tasks", "POST", { partnerId: id, title, dueAt: new Date(dueAt).toISOString() })) {
      setTitle("");
      setDueAt("");
    }
  }

  return (
    <>
      <Status error={error} loading={!data} />
      {data && (
        <>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{data.client.name}</h1>
            <p className="text-sm text-slate-700">
              {[data.client.tax_id, data.client.city, data.client.county, data.client.email].filter(Boolean).join(" · ")}
            </p>
            {data.client.phone && <a href={`tel:${data.client.phone}`} className="text-sm font-semibold text-slate-900 underline">{data.client.phone}</a>}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className={`${card} space-y-3`}>
              <h2 className="font-bold text-slate-900">Istoric discuții</h2>
              <form onSubmit={addActivity} className="space-y-2">
                <select className={field} value={type} onChange={(e) => setType(e.target.value)}>
                  {Object.entries(TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <textarea className={`${field} w-full`} rows={3} required placeholder="Ce ați discutat?" value={notes} onChange={(e) => setNotes(e.target.value)} />
                <button className={primary} disabled={busy}>Notează</button>
              </form>
              <ul className="divide-y divide-slate-200 text-sm text-slate-900">
                {data.activities.map((a) => (
                  <li key={a.id} className="py-2">
                    <strong>{TYPES[a.type]}</strong> · {dateTime(a.created_at)} · {a.agent}
                    <span className="block whitespace-pre-wrap">{a.notes}</span>
                  </li>
                ))}
              </ul>
            </section>

            <div className="space-y-4">
              <section className={`${card} space-y-3`}>
                <h2 className="font-bold text-slate-900">Pasul următor</h2>
                <form onSubmit={addTask} className="flex flex-wrap gap-2">
                  <input className={field} required placeholder="Ce ai de făcut" value={title} onChange={(e) => setTitle(e.target.value)} />
                  <input className={field} required type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
                  <button className={primary} disabled={busy}>Programează</button>
                </form>
                <ul className="divide-y divide-slate-200 text-sm text-slate-900">
                  {data.tasks.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 py-2">
                      <span>
                        {t.title}
                        <span className={`block ${t.overdue ? "font-semibold text-red-700" : "text-slate-700"}`}>{dateTime(t.due_at)}</span>
                      </span>
                      <button type="button" className={button} disabled={busy} onClick={() => send("tasks", "PATCH", { id: t.id })}>Rezolvat</button>
                    </li>
                  ))}
                </ul>
              </section>

              <section className={card}>
                <h2 className="font-bold text-slate-900">Oferte</h2>
                <ul className="divide-y divide-slate-200 text-sm text-slate-900">
                  {data.offers.length === 0 && <li className="py-2 text-slate-700">Nicio ofertă.</li>}
                  {data.offers.map((o) => (
                    <li key={o.id} className="py-2">
                      <Link href={`/admin/oferte/${o.id}`} className="hover:underline">{date(o.created_at)} · {lei(o.total)} · {o.status}</Link>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        </>
      )}
    </>
  );
}
