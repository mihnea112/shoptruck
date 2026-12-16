export const CATEGORIES = [
  { value: "necessary", label: "Necesare", description: "Autentificare, coș. Se încarcă întotdeauna." },
  { value: "functional", label: "Funcționale", description: "Preferințe și funcții suplimentare." },
  { value: "analytics", label: "Analitice", description: "Statistici de utilizare." },
  { value: "marketing", label: "Marketing", description: "Publicitate și remarketing." },
] as const;

export type Category = (typeof CATEGORIES)[number]["value"];
export type Preferences = Record<Category, boolean>;

/** "accepted" / "declined"; also read by the welcome game. */
export const CONSENT_KEY = "shoptruck_cookie_consent";
export const PREFS_KEY = "shoptruck_cookie_prefs";
export const CONSENT_EVENT = "shoptruck:consent";
export const OPEN_SETTINGS_EVENT = "shoptruck:cookie-settings";

export function readPreferences(): Preferences | null {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? (JSON.parse(raw) as Preferences) : null;
  } catch {
    return null;
  }
}
