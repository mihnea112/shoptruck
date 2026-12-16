"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { Category, CONSENT_EVENT, readPreferences } from "@/lib/consent";

type Script = { id: string; code: string; position: "head" | "body_start" | "body_end"; cookie_category: Category };

/** Loads the tag manager scripts the visitor consented to. Never on admin pages. */
export function ScriptInjector() {
  const isAdmin = usePathname()?.startsWith("/admin") ?? false;
  const injected = useRef(new Set<string>());

  useEffect(() => {
    if (isAdmin) return;
    let scripts: Script[] = [];
    let active = true;

    function inject() {
      const prefs = readPreferences();
      for (const s of scripts) {
        if (injected.current.has(s.id)) continue;
        if (s.cookie_category !== "necessary" && !prefs?.[s.cookie_category]) continue;
        injected.current.add(s.id);
        const fragment = document.createRange().createContextualFragment(s.code);
        if (s.position === "head") document.head.appendChild(fragment);
        else if (s.position === "body_start") document.body.prepend(fragment);
        else document.body.appendChild(fragment);
      }
    }

    fetch("/api/public/scripts")
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        scripts = data.items || [];
        inject();
      })
      .catch(() => {});

    window.addEventListener(CONSENT_EVENT, inject);
    return () => {
      active = false;
      window.removeEventListener(CONSENT_EVENT, inject);
    };
  }, [isAdmin]);

  return null;
}
