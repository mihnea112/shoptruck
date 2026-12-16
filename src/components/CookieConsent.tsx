"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  CATEGORIES, CONSENT_EVENT, CONSENT_KEY, OPEN_SETTINGS_EVENT, PREFS_KEY,
  Preferences, readPreferences,
} from "@/lib/consent";

const NONE: Preferences = { necessary: true, functional: false, analytics: false, marketing: false };
const ALL: Preferences = { necessary: true, functional: true, analytics: true, marketing: true };

const secondary =
  "rounded-full border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 transition cursor-pointer";
const primary =
  "rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-300 transition cursor-pointer";

export function CookieConsent() {
  const [visible, setVisible] = useState(false);
  const [details, setDetails] = useState(false);
  const [prefs, setPrefs] = useState<Preferences>(NONE);

  useEffect(() => {
    const stored = readPreferences();
    if (stored) setPrefs(stored);
    else setVisible(true);

    const open = () => {
      setPrefs(readPreferences() ?? NONE);
      setDetails(true);
      setVisible(true);
    };
    window.addEventListener(OPEN_SETTINGS_EVENT, open);
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, open);
  }, []);

  function save(next: Preferences) {
    const previous = readPreferences();
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      localStorage.setItem(CONSENT_KEY, next.functional ? "accepted" : "declined");
    } catch {}
    setPrefs(next);
    setVisible(false);
    fetch("/api/public/consent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ preferences: next }),
    }).catch(() => {});

    // Already-loaded scripts can't be unloaded, so reload when consent is withdrawn
    if (previous && CATEGORIES.some((c) => previous[c.value] && !next[c.value])) {
      window.location.reload();
    } else {
      window.dispatchEvent(new Event(CONSENT_EVENT));
    }
  }

  if (!visible) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 p-4 sm:p-6">
      <div className="mx-auto max-h-[80vh] max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-lg sm:p-6">
        <p className="text-sm text-slate-800">
          🍪 Acest site folosește cookie-uri pentru a îmbunătăți experiența de navigare. Citește{" "}
          <Link href="/cookies" className="font-medium text-amber-700 underline">Politica de cookie-uri</Link>{" "}
          și{" "}
          <Link href="/privacy" className="font-medium text-amber-700 underline">Politica de confidențialitate</Link>.
        </p>

        {details && (
          <div className="mt-4 divide-y divide-slate-200">
            {CATEGORIES.map((c) => (
              <label key={c.value} className="flex items-start justify-between gap-4 py-2 text-sm text-slate-900">
                <span>
                  <strong>{c.label}</strong>
                  <span className="block text-xs text-slate-700">{c.description}</span>
                </span>
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-amber-500"
                  checked={prefs[c.value]}
                  disabled={c.value === "necessary"}
                  onChange={(e) => setPrefs((p) => ({ ...p, [c.value]: e.target.checked }))}
                />
              </label>
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button onClick={() => setDetails((d) => !d)} className={`${secondary} mr-auto`}>
            {details ? "Ascunde detaliile" : "Setări"}
          </button>
          <button onClick={() => save(NONE)} className={secondary}>Refuz</button>
          {details && <button onClick={() => save(prefs)} className={secondary}>Salvează alegerea</button>}
          <button onClick={() => save(ALL)} className={primary}>Accept toate</button>
        </div>
      </div>
    </div>
  );
}
