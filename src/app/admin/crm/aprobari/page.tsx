"use client";

import Link from "next/link";
import { Status, button, card, date, lei, primary, useCrm } from "../shared";

const LABELS: Record<string, string> = { PENDING: "În așteptare", APPROVED: "Aprobată", REJECTED: "Respinsă" };

type Data = {
  isAdmin: boolean;
  items: { id: string; created_at: string; total: number; client: string; agent: string | null; status: string | null }[];
};

export default function ApprovalsPage() {
  const { data, error, busy, send } = useCrm<Data>("/api/admin/crm/approvals");

  return (
    <>
      <h1 className="text-2xl font-bold text-slate-900">Aprobări oferte</h1>
      <Status error={error} loading={!data} />
      {data && (
        <ul className={`${card} divide-y divide-slate-200`}>
          {data.items.length === 0 && <li className="text-sm text-slate-700">Nicio ofertă.</li>}
          {data.items.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm text-slate-900">
              <span>
                <Link href={`/admin/oferte/${o.id}`} className="font-semibold hover:underline">{o.client}</Link>
                <span className="block text-slate-700">{date(o.created_at)} · {lei(o.total)} · {o.agent}</span>
              </span>
              <span className="flex items-center gap-2">
                <strong>{o.status ? LABELS[o.status] : ""}</strong>
                {o.status === "PENDING" && data.isAdmin && (
                  <>
                    <button type="button" className={primary} disabled={busy} onClick={() => send("approvals", "PATCH", { offerId: o.id, status: "APPROVED" })}>Aprobă</button>
                    <button type="button" className={button} disabled={busy} onClick={() => send("approvals", "PATCH", { offerId: o.id, status: "REJECTED" })}>Respinge</button>
                  </>
                )}
                {(!o.status || o.status === "REJECTED") && (
                  <button type="button" className={button} disabled={busy} onClick={() => send("approvals", "POST", { offerId: o.id })}>Cere aprobare</button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
