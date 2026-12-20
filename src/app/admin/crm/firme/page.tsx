"use client";

import Link from "next/link";
import { useState } from "react";
import { Status, button, card, date, field, primary, useCrm } from "../shared";

const STATUSES: Record<string, string> = { NEW: "Nouă", CONTACTED: "Contactată", INTERESTED: "Interesată", REJECTED: "Refuz" };

type Lead = {
  id: string; cui: string | null; name: string; registered_on: string | null; county: string | null; locality: string | null;
  address: string | null; caen: string[]; status: string; agent_id: string | null; phone: string | null; notes: string | null; partner_id: string | null;
};
type Data = { counties: string[]; items: Lead[]; total: number; isAdmin: boolean; agents: { id: string; name: string }[] };

export default function LeadsPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [county, setCounty] = useState("");
  const [unassigned, setUnassigned] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [bulkAgent, setBulkAgent] = useState("");
  const url = `/api/admin/crm/leads?q=${encodeURIComponent(q)}&status=${status}&county=${encodeURIComponent(county)}${unassigned ? "&assigned=none" : ""}`;
  const { data, error, busy, send } = useCrm<Data>(url);

  // selecția rămâne doar pe firmele afișate acum
  const shown = new Set(data?.items.map((f) => f.id));
  const selected = picked.filter((id) => shown.has(id));

  async function assignSelected() {
    if (await send("leads", "PATCH", { ids: selected, agentId: bulkAgent })) setPicked([]);
  }

  function save(e: React.FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault();
    send("leads", "PATCH", { id, ...Object.fromEntries(new FormData(e.currentTarget)) });
  }

  return (
    <>
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Firme noi</h1>
        <p className="text-sm text-slate-700">Sursa: date deschise ONRC (data.gov.ro, CC BY 4.0). Telefonul se completează manual.</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <input className={field} placeholder="Caută nume, CUI, localitate" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={field} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Toate statusurile</option>
          {Object.entries({ ...STATUSES, CLIENT: "Client" }).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select className={field} value={county} onChange={(e) => setCounty(e.target.value)}>
          <option value="">Toate județele</option>
          {data?.counties.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        {data?.isAdmin && (
          <label className="flex items-center gap-2 text-sm text-slate-900">
            <input type="checkbox" checked={unassigned} onChange={(e) => setUnassigned(e.target.checked)} />
            Doar nealocate
          </label>
        )}
      </div>
      {data?.isAdmin && data.items.length > 0 && (
        <div className={`${card} flex flex-wrap items-center gap-3 text-sm text-slate-900`}>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={selected.length === data.items.length}
              onChange={(e) => setPicked(e.target.checked ? data.items.filter((f) => !f.partner_id).map((f) => f.id) : [])}
            />
            Selectează cele afișate
          </label>
          <span>{selected.length} selectate</span>
          <select className={field} value={bulkAgent} onChange={(e) => setBulkAgent(e.target.value)}>
            <option value="">Fără agent</option>
            {data.agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <button type="button" className={primary} disabled={busy || selected.length === 0} onClick={assignSelected}>
            Alocă selectatele
          </button>
        </div>
      )}
      <Status error={error} loading={!data} />
      {data && (
        <>
          <p className="text-sm text-slate-700">
            {data.total > data.items.length ? `${data.items.length} din ${data.total} firme` : `${data.total} firme`}
          </p>
          {data.items.map((f) => (
            <section key={f.id} className={`${card} space-y-2 text-sm text-slate-900`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  {data.isAdmin && !f.partner_id && (
                    <input
                      type="checkbox"
                      aria-label={`Selectează ${f.name}`}
                      className="mr-2"
                      checked={picked.includes(f.id)}
                      onChange={(e) => setPicked(e.target.checked ? [...picked, f.id] : picked.filter((id) => id !== f.id))}
                    />
                  )}
                  <h2 className="inline font-bold">{f.name}</h2>
                  <p className="text-slate-700">
                    {[f.cui && `CUI ${f.cui}`, f.address, f.locality, f.county].filter(Boolean).join(" · ")}
                  </p>
                  <p className="text-slate-700">Înființată {date(f.registered_on)} · CAEN {f.caen.join(", ")}</p>
                </div>
                {data.isAdmin && (
                  <select className={field} disabled={busy} value={f.agent_id ?? ""} onChange={(e) => send("leads", "PATCH", { id: f.id, agentId: e.target.value })}>
                    <option value="">Fără agent</option>
                    {data.agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                )}
              </div>
              {f.partner_id ? (
                <Link href={`/admin/crm/clienti/${f.partner_id}`} className="font-semibold underline">Deschide fișa de client</Link>
              ) : (
                <form key={`${f.status}|${f.phone}|${f.notes}`} onSubmit={(e) => save(e, f.id)} className="flex flex-wrap gap-2">
                  <select name="status" className={field} defaultValue={f.status}>
                    {Object.entries(STATUSES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                  <input name="phone" type="tel" className={field} placeholder="Telefon" defaultValue={f.phone ?? ""} />
                  <input name="notes" className={`${field} min-w-64 flex-1`} placeholder="Notițe" defaultValue={f.notes ?? ""} />
                  <button className={primary} disabled={busy}>Salvează</button>
                  <button type="button" className={button} disabled={busy} onClick={() => confirm(`Adaugi „${f.name}” la clienți?`) && send("leads", "POST", { id: f.id })}>
                    Fă client
                  </button>
                </form>
              )}
            </section>
          ))}
        </>
      )}
    </>
  );
}
