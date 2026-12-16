"use client";

import { useCallback, useEffect, useState } from "react";
import { CATEGORIES } from "@/lib/consent";

type Script = {
  id?: string;
  name: string;
  code: string;
  position: string;
  cookie_category: string;
  is_active: boolean;
};

const POSITIONS = [
  { value: "head", label: "<head>" },
  { value: "body_start", label: "început <body>" },
  { value: "body_end", label: "sfârșit <body>" },
];

const EMPTY: Script = { name: "", code: "", position: "head", cookie_category: "analytics", is_active: true };

// Replace the XXXX placeholders with your own ID
const TEMPLATES: Script[] = [
  {
    ...EMPTY,
    name: "Google Tag Manager",
    code: `<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','GTM-XXXXXXX');</script>`,
  },
  {
    ...EMPTY,
    name: "Google Analytics 4",
    code: `<script async src="https://www.googletagmanager.com/gtag/js?id=G-XXXXXXXXXX"></script>\n<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-XXXXXXXXXX');</script>`,
  },
  {
    ...EMPTY,
    name: "Meta Pixel",
    cookie_category: "marketing",
    code: `<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','XXXXXXXXXXXXXXX');fbq('track','PageView');</script>`,
  },
];

const field =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-600 outline-none focus:border-[#feab1f]";
const button = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 hover:bg-slate-50 disabled:opacity-60";

export function ScriptsSection() {
  const [scripts, setScripts] = useState<Script[]>([]);
  const [editing, setEditing] = useState<Script | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/scripts", { cache: "no-store" });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error);
      setScripts(data.items);
    } catch (e: any) {
      setError(e?.message || "Eroare la încărcare.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function send(url: string, init: RequestInit) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, init);
      const data = await res.json();
      if (!data.ok) throw new Error(data.error);
      setEditing(null);
      await load();
    } catch (e: any) {
      setError(e?.message || "Eroare la salvare.");
    } finally {
      setBusy(false);
    }
  }

  const save = (s: Script) =>
    send("/api/admin/scripts", {
      method: s.id ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(s),
    });

  const set = (patch: Partial<Script>) => setEditing((s) => (s ? { ...s, ...patch } : s));

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <div>
        <h2 className="text-base font-bold text-slate-900">Tag manager și cookie-uri</h2>
        <p className="text-sm text-slate-700">
          Scripturile se încarcă în magazin doar dacă vizitatorul acceptă categoria lor. Nu rulează în administrare.
        </p>
      </div>
      {error && <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {CATEGORIES.map((c) => (
        <div key={c.value}>
          <div className="text-sm font-semibold text-slate-900">{c.label}</div>
          <ul className="divide-y divide-slate-200">
            {scripts.filter((s) => s.cookie_category === c.value).map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm text-slate-900">
                <span>
                  {s.name} <span className="text-slate-700">· {POSITIONS.find((p) => p.value === s.position)?.label}{s.is_active ? "" : " · inactiv"}</span>
                </span>
                <span className="flex gap-3">
                  <button type="button" disabled={busy} className="font-semibold hover:underline" onClick={() => save({ ...s, is_active: !s.is_active })}>
                    {s.is_active ? "Dezactivează" : "Activează"}
                  </button>
                  <button type="button" className="font-semibold hover:underline" onClick={() => setEditing(s)}>Editează</button>
                  <button
                    type="button"
                    disabled={busy}
                    className="font-semibold text-red-600 hover:underline"
                    onClick={() => confirm(`Ștergi „${s.name}”?`) && send(`/api/admin/scripts?id=${s.id}`, { method: "DELETE" })}
                  >
                    Șterge
                  </button>
                </span>
              </li>
            ))}
          </ul>
          {!scripts.some((s) => s.cookie_category === c.value) && <p className="text-xs text-slate-700">Niciun script.</p>}
        </div>
      ))}

      {editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save(editing);
          }}
          className="space-y-2 border-t border-slate-200 pt-3"
        >
          <input className={field} placeholder="Nume" required value={editing.name} onChange={(e) => set({ name: e.target.value })} />
          <div className="grid gap-2 sm:grid-cols-2">
            <select className={field} aria-label="Categorie cookie" value={editing.cookie_category} onChange={(e) => set({ cookie_category: e.target.value })}>
              {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
            <select className={field} aria-label="Poziție" value={editing.position} onChange={(e) => set({ position: e.target.value })}>
              {POSITIONS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </div>
          <textarea className={`${field} font-mono`} rows={8} placeholder="<script>…</script>" required value={editing.code} onChange={(e) => set({ code: e.target.value })} />
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="rounded-full bg-[#feab1f] px-4 py-2 text-sm font-bold text-slate-900 disabled:opacity-60">Salvează</button>
            <button type="button" className={button} onClick={() => setEditing(null)}>Renunță</button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-3">
          <button type="button" className={button} onClick={() => setEditing(EMPTY)}>+ Script nou</button>
          {TEMPLATES.map((t) => (
            <button key={t.name} type="button" className={button} onClick={() => setEditing(t)}>{t.name}</button>
          ))}
        </div>
      )}
    </section>
  );
}
