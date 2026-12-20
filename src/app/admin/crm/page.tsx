"use client";

import Link from "next/link";
import { Status, button, card, dateTime, useCrm } from "./shared";

type Data = {
  tasks: { id: string; title: string; due_at: string; partner_id: string; partner_name: string; overdue: boolean }[];
  stats: { calls: number; visits: number };
};

export default function MyDayPage() {
  const { data, error, busy, send } = useCrm<Data>("/api/admin/crm/today");

  return (
    <>
      <h1 className="text-2xl font-bold text-slate-900">Ziua mea</h1>
      <Status error={error} loading={!data} />
      {data && (
        <>
          <p className="text-sm text-slate-900">
            Azi: <strong>{data.stats.calls}</strong> apeluri, <strong>{data.stats.visits}</strong> vizite.
          </p>
          <ul className={`${card} divide-y divide-slate-200`}>
            {data.tasks.length === 0 && <li className="text-sm text-slate-700">Nimic programat în următoarele 7 zile.</li>}
            {data.tasks.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm text-slate-900">
                <span>
                  <Link href={`/admin/crm/clienti/${t.partner_id}`} className="font-semibold hover:underline">{t.partner_name}</Link>
                  <span className="block">{t.title}</span>
                  <span className={t.overdue ? "font-semibold text-red-700" : "text-slate-700"}>
                    {t.overdue ? "Restant · " : ""}{dateTime(t.due_at)}
                  </span>
                </span>
                <button type="button" className={button} disabled={busy} onClick={() => send("tasks", "PATCH", { id: t.id })}>Rezolvat</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
