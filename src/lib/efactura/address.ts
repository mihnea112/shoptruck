/** Address rules from CIUS-RO: ISO 3166-2:RO county codes, and SECTOR1..SECTOR6 as the city in Bucharest. */

export const COUNTIES: { code: string; name: string; seat: string }[] = [
  { code: "AB", name: "Alba", seat: "Alba Iulia" },
  { code: "AR", name: "Arad", seat: "Arad" },
  { code: "AG", name: "Argeș", seat: "Pitești" },
  { code: "BC", name: "Bacău", seat: "Bacău" },
  { code: "BH", name: "Bihor", seat: "Oradea" },
  { code: "BN", name: "Bistrița-Năsăud", seat: "Bistrița" },
  { code: "BT", name: "Botoșani", seat: "Botoșani" },
  { code: "BV", name: "Brașov", seat: "Brașov" },
  { code: "BR", name: "Brăila", seat: "Brăila" },
  { code: "B", name: "București", seat: "București" },
  { code: "BZ", name: "Buzău", seat: "Buzău" },
  { code: "CS", name: "Caraș-Severin", seat: "Reșița" },
  { code: "CL", name: "Călărași", seat: "Călărași" },
  { code: "CJ", name: "Cluj", seat: "Cluj-Napoca" },
  { code: "CT", name: "Constanța", seat: "Constanța" },
  { code: "CV", name: "Covasna", seat: "Sfântu Gheorghe" },
  { code: "DB", name: "Dâmbovița", seat: "Târgoviște" },
  { code: "DJ", name: "Dolj", seat: "Craiova" },
  { code: "GL", name: "Galați", seat: "Galați" },
  { code: "GR", name: "Giurgiu", seat: "Giurgiu" },
  { code: "GJ", name: "Gorj", seat: "Târgu Jiu" },
  { code: "HR", name: "Harghita", seat: "Miercurea Ciuc" },
  { code: "HD", name: "Hunedoara", seat: "Deva" },
  { code: "IL", name: "Ialomița", seat: "Slobozia" },
  { code: "IS", name: "Iași", seat: "Iași" },
  { code: "IF", name: "Ilfov", seat: "Buftea" },
  { code: "MM", name: "Maramureș", seat: "Baia Mare" },
  { code: "MH", name: "Mehedinți", seat: "Drobeta-Turnu Severin" },
  { code: "MS", name: "Mureș", seat: "Târgu Mureș" },
  { code: "NT", name: "Neamț", seat: "Piatra Neamț" },
  { code: "OT", name: "Olt", seat: "Slatina" },
  { code: "PH", name: "Prahova", seat: "Ploiești" },
  { code: "SM", name: "Satu Mare", seat: "Satu Mare" },
  { code: "SJ", name: "Sălaj", seat: "Zalău" },
  { code: "SB", name: "Sibiu", seat: "Sibiu" },
  { code: "SV", name: "Suceava", seat: "Suceava" },
  { code: "TR", name: "Teleorman", seat: "Alexandria" },
  { code: "TM", name: "Timiș", seat: "Timișoara" },
  { code: "TL", name: "Tulcea", seat: "Tulcea" },
  { code: "VS", name: "Vaslui", seat: "Vaslui" },
  { code: "VL", name: "Vâlcea", seat: "Râmnicu Vâlcea" },
  { code: "VN", name: "Vrancea", seat: "Focșani" },
];

const norm = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

function countyCode(county: string, city: string): string | null {
  const c = norm(county).replace(/^(judetul|judet|jud|municipiul)/, "").replace(/^ro(?=[a-z]{1,2}$)/, "");
  if (c) {
    const hit = COUNTIES.find((x) => norm(x.code) === c || norm(x.name) === c);
    if (hit) return hit.code;
  }
  const t = norm(city).replace(/^(municipiul|orasul|oras|mun)/, "");
  if (!t) return null;
  if (/^(bucuresti|bucharest)/.test(t) || /^sector(ul)?[1-6]$/.test(t)) return "B";
  return COUNTIES.find((x) => norm(x.seat) === t)?.code ?? null;
}

/** ISO 3166-1 alpha-2 code from a code or a Romanian/English country name; empty means Romania. */
export function countryCode(country?: string | null): string | null {
  const raw = (country || "").trim();
  if (!raw) return "RO";
  if (/^[a-z]{2}$/i.test(raw)) return raw.toUpperCase();
  const wanted = norm(raw);
  const names = ["ro", "en"].map((l) => new Intl.DisplayNames([l], { type: "region", fallback: "none" }));
  for (let a = 65; a <= 90; a++) {
    for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b);
      // Intl maps retired codes to current names (DD is also "Germany"); keep only canonical ones
      if (new Intl.Locale(`und-${code}`).region !== code) continue;
      if (names.some((n) => norm(n.of(code) || "") === wanted)) return code;
    }
  }
  return null;
}

export type UblAddress = { street: string; city: string; postalCode?: string; county?: string; country: string };

export function resolveAddress(a: {
  street?: string | null;
  city?: string | null;
  postalCode?: string | null;
  county?: string | null;
  country?: string | null;
}): { ok: true; address: UblAddress } | { ok: false; error: string } {
  const street = (a.street || "").trim();
  const city = (a.city || "").trim();
  const postalCode = (a.postalCode || "").trim() || undefined;
  const country = countryCode(a.country);

  if (!country) return { ok: false, error: `Țara „${a.country}” nu este recunoscută.` };
  if (!street) return { ok: false, error: "Lipsește adresa (strada) clientului." };
  if (!city) return { ok: false, error: "Lipsește localitatea clientului." };
  if (country !== "RO") return { ok: true, address: { street, city, postalCode, country } };

  const code = countyCode(a.county || "", city);
  if (!code) return { ok: false, error: `Lipsește județul clientului (localitatea „${city}”).` };
  if (code !== "B") return { ok: true, address: { street, city, postalCode, county: `RO-${code}`, country } };

  // Bucharest postal codes are 0Sxxxx, where S is the sector
  const sector =
    `${city} ${street}`.match(/sect(?:or(?:ul)?)?\.?\s*([1-6])\b/i)?.[1] ?? postalCode?.match(/^0([1-6])\d{4}$/)?.[1];
  if (!sector) return { ok: false, error: "Pentru București lipsește sectorul din adresa clientului (sau codul poștal)." };
  return { ok: true, address: { street, city: `SECTOR${sector}`, postalCode, county: "RO-B", country } };
}
