// Importă firme nou înființate din datele deschise ONRC (data.gov.ro, licență CC BY 4.0).
//
//   node scripts/import-onrc.mjs <folder> [--judete=Timiș,Maramureș] [--caen=4941,4939] [--de-la=2026-01-01] [--dry-run]
//
// Folderul trebuie să conțină, din același set „firme-ZZ-LL-AAAA” și „nomenclatoare-ZZ-LL-AAAA”:
//   od_firme.csv, od_caen_autorizat.csv, od_stare_firma.csv, n_stare_firma.csv
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import postgres from "postgres";

const args = process.argv.slice(2);
const flag = (name, fallback) => args.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
const dir = args.find((a) => !a.startsWith("--"));
if (!dir) throw new Error("Folosire: node scripts/import-onrc.mjs <folder> [--dry-run]");

const plain = (s) => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const counties = new Set(flag("judete", "Timiș,Maramureș").split(",").map(plain));
// transport marfă și persoane, construcții de drumuri, pregătire teren, închiriere utilaje
const caen = new Set(flag("caen", "4941,4939,4211,4312,7732").split(","));
const lastYear = new Date();
lastYear.setFullYear(lastYear.getFullYear() - 1);
const since = flag("de-la", lastYear.toISOString().slice(0, 10));
if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) throw new Error("--de-la trebuie să fie AAAA-LL-ZZ");

/** Citește un CSV ONRC (separator ^, fără ghilimele) linie cu linie. */
async function each(file, required, onRow) {
  const full = fs.readdirSync(dir).find((f) => f.toLowerCase() === file);
  if (!full) throw new Error(`Lipsește ${file} din ${dir}`);
  let header;
  for await (const line of readline.createInterface({ input: fs.createReadStream(path.join(dir, full)), crlfDelay: Infinity })) {
    const cells = line.split("^");
    if (!header) {
      header = cells.map((c) => c.replace(/^\uFEFF/, "").trim().toUpperCase());
      const missing = required.filter((c) => !header.includes(c));
      if (missing.length) throw new Error(`${file}: lipsesc coloanele ${missing.join(", ")}`);
      continue;
    }
    onRow(Object.fromEntries(header.map((h, i) => [h, (cells[i] ?? "").trim()])));
  }
}

// 1. firme din județele alese, înmatriculate după data dată
const firms = new Map();
await each("od_firme.csv", ["DENUMIRE", "CUI", "COD_INMATRICULARE", "DATA_INMATRICULARE", "ADR_JUDET"], (r) => {
  const [d, m, y] = r.DATA_INMATRICULARE.split(" ")[0].split("/"); // uneori are și ora
  const registered = y ? `${y}-${m}-${d}` : "";
  if (!r.COD_INMATRICULARE || registered < since || !counties.has(plain(r.ADR_JUDET))) return;
  firms.set(r.COD_INMATRICULARE, {
    reg_code: r.COD_INMATRICULARE,
    cui: r.CUI && r.CUI !== "0" ? r.CUI : null,
    name: r.DENUMIRE,
    registered_on: registered,
    county: r.ADR_JUDET,
    locality: r.ADR_LOCALITATE || null,
    address: [r.ADR_DEN_STRADA, r.ADR_NR_STRADA].filter(Boolean).join(" ") || null,
    caen: new Set(),
  });
});
console.log(`Firme în județele alese de la ${since}: ${firms.size}`);

// 2. doar cele autorizate pe codurile CAEN alese
await each("od_caen_autorizat.csv", ["COD_INMATRICULARE", "COD_CAEN_AUTORIZAT"], (r) => {
  if (caen.has(r.COD_CAEN_AUTORIZAT)) firms.get(r.COD_INMATRICULARE)?.caen.add(r.COD_CAEN_AUTORIZAT);
});

// 3. doar cele în funcțiune (codul se ia din nomenclator, nu se presupune)
const active = new Set();
await each("n_stare_firma.csv", ["COD", "DENUMIRE"], (r) => {
  if (plain(r.DENUMIRE) === "functiune") active.add(r.COD);
});
if (!active.size) throw new Error("Nu am găsit starea „funcțiune” în n_stare_firma.csv");
const working = new Set();
await each("od_stare_firma.csv", ["COD_INMATRICULARE", "COD"], (r) => {
  if (active.has(r.COD)) working.add(r.COD_INMATRICULARE);
});

const leads = [...firms.values()]
  .filter((f) => f.caen.size && working.has(f.reg_code))
  .map((f) => ({ ...f, caen: [...f.caen].sort() }));
console.log(`Firme potrivite (CAEN + în funcțiune): ${leads.length}`);

if (args.includes("--dry-run")) {
  console.log(leads.slice(0, 5));
  process.exit(0);
}

if (!process.env.DATABASE_URL) {
  for (const file of [".env.local", ".env"]) if (fs.existsSync(file)) process.loadEnvFile(file);
}
const sql = postgres(process.env.DATABASE_URL, { ssl: process.env.PGSSL === "off" ? false : "require", prepare: false, max: 1 });
let added = 0;
for (let i = 0; i < leads.length; i += 500) {
  // la reimport se actualizează doar datele ONRC; agentul, statusul și notițele rămân
  const rows = await sql`
    INSERT INTO crm_lead ${sql(leads.slice(i, i + 500))}
    ON CONFLICT (reg_code) DO UPDATE SET cui = EXCLUDED.cui, name = EXCLUDED.name, county = EXCLUDED.county,
      locality = EXCLUDED.locality, address = EXCLUDED.address, caen = EXCLUDED.caen
    RETURNING (xmax = 0) AS inserted
  `;
  added += rows.filter((r) => r.inserted).length;
}
console.log(`Adăugate: ${added}, actualizate: ${leads.length - added}`);
await sql.end();
