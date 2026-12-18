"use client";

import { useState } from "react";

const input =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 outline-none focus:border-slate-900 focus:ring-2 focus:ring-[#feab1f]";
const label = "block text-sm font-medium text-slate-800";

export function ContactForm() {
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setStatus("sending");
    setError("");
    try {
      const res = await fetch("/api/public/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) throw new Error(data?.error || "Mesajul nu a putut fi trimis.");
      form.reset();
      setStatus("sent");
    } catch (err: any) {
      setError(err?.message || "Mesajul nu a putut fi trimis.");
      setStatus("idle");
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
      <label className={label}>
        Nume
        <input name="name" required maxLength={100} autoComplete="name" className={`${input} mt-1`} />
      </label>
      <label className={label}>
        Email
        <input name="email" type="email" required maxLength={200} autoComplete="email" className={`${input} mt-1`} />
      </label>
      <label className={label}>
        Telefon (opțional)
        <input name="phone" type="tel" maxLength={40} autoComplete="tel" className={`${input} mt-1`} />
      </label>
      <label className={label}>
        Serie de șasiu (opțional)
        <input name="vin" maxLength={40} className={`${input} mt-1`} />
      </label>
      <label className={`${label} sm:col-span-2`}>
        Mesaj
        <textarea name="message" required rows={6} maxLength={4000} className={`${input} mt-1`} />
      </label>
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />

      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <button type="submit" disabled={status === "sending"} className="min-h-12 cursor-pointer rounded-lg bg-[#feab1f] px-6 text-sm font-semibold text-slate-950 transition-colors hover:bg-[#ffbd4d] disabled:cursor-not-allowed disabled:opacity-60">
          {status === "sending" ? "Se trimite..." : "Trimite mesajul"}
        </button>
        <p aria-live="polite" className={`text-sm font-medium ${error ? "text-red-700" : "text-green-800"}`}>
          {error || (status === "sent" ? "Mesajul a fost trimis. Îți răspundem pe email." : "")}
        </p>
      </div>
    </form>
  );
}
