import Link from "next/link";
import { MainHeader } from "@/components/layout/MainHeader";
import { MainFooter } from "@/components/layout/MainFooter";

import { headers } from "next/headers";

type HomeProduct = {
  id: string;
  slug: string;
  name: string;
  sku: string | null;
  inStock: boolean;
  price_gross: number;
  image_url: string | null;
};

function ceilToLeu(n: number) {
  return Math.ceil(n);
}

function normalizeTaxRate(rate: number) {
  return rate <= 1 ? rate : rate / 100;
}

function formatRON(n: number) {
  return new Intl.NumberFormat("ro-RO", {
    style: "currency",
    currency: "RON",
    maximumFractionDigits: 0,
  }).format(n);
}

type PublicProductsResponse = {
  ok: boolean;
  items?: Array<{
    id: string;
    slug: string;
    name: string;
    sku?: string | null;
    stock_available?: number | string | null;
    price_gross?: number | string | null;
    primary_image_url?: string | null;
    image_url?: string | null;
  }>;
};

async function getBaseUrl() {
  // Next.js dynamic APIs are async in recent versions
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host");
  const proto = h.get("x-forwarded-proto") || "http";

  // Prefer explicit env in prod if provided
  const envBase =
    process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || "";
  if (envBase) return envBase.replace(/\/$/, "");

  if (!host) return "http://localhost:3000";
  return `${proto}://${host}`;
}

type HomeCategory = {
  id: string;
  slug: string;
  name: string;
  product_count: number;
  image_url?: string | null;
};

async function getCategories(): Promise<HomeCategory[]> {
  const base = await getBaseUrl();
  const res = await fetch(`${base}/api/public/categories`, {
    next: { revalidate: 300 },
    headers: { accept: "application/json" },
  });
  const data = await res.json().catch(() => ({}));
  if (!data?.ok || !Array.isArray(data.items)) return [];
  // Top-level categories that have products (counts include sub-categories), biggest first,
  // "Alte produse" last
  return data.items
    .filter((c: any) => !c.parent_id && Number(c.product_count) > 0)
    .sort((a: any, b: any) => (a.name === "Alte produse" ? 1 : b.name === "Alte produse" ? -1 : b.product_count - a.product_count))
    .slice(0, 8);
}

async function getLatestProducts(limit = 4): Promise<HomeProduct[]> {
  const base = await getBaseUrl();
  const res = await fetch(
    `${base}/api/public/products?limit=${encodeURIComponent(String(limit))}`,
    {
      // cached for 60s; change to `cache: "no-store"` if you want always-fresh
      next: { revalidate: 60 },
      headers: { accept: "application/json" },
    },
  );

  const data = (await res.json().catch(() => ({}))) as PublicProductsResponse;
  if (!res.ok || !data?.ok) return [];

  const items = Array.isArray(data.items) ? data.items : [];

  return items.slice(0, limit).map((p) => {
    const price = p.price_gross == null ? 0 : Number(p.price_gross);
    const image = (p.primary_image_url ?? p.image_url ?? null) as string | null;

    return {
      id: String(p.id),
      slug: String(p.slug),
      name: String(p.name),
      sku: p.sku ? String(p.sku) : null,
      inStock: Number(p.stock_available) > 0,
      price_gross: Number.isFinite(price) ? price : 0,
      image_url: image,
    };
  });
}

const mono = "font-[ui-monospace,SFMono-Regular,Menlo,monospace] tabular-nums";
const wrap = "w-full px-4 sm:px-6 lg:px-8";

/** Category names are stored in capitals; show them in sentence case. */
function categoryName(name: string) {
  if (name !== name.toUpperCase() || name.length <= 4) return name;
  return name.charAt(0) + name.slice(1).toLocaleLowerCase("ro-RO");
}

function price(n: number) {
  return n > 0 ? formatRON(n) : "Preț la cerere";
}

export default async function HomePage() {
  const products = await getLatestProducts(12);
  const categories = await getCategories();

  // One product is featured in the hero; the grid shows the others
  const featured = products.find((p) => p.image_url && p.inStock) ?? products.find((p) => p.image_url);
  const latest = products.filter((p) => p.id !== featured?.id).slice(0, 4);

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <MainHeader />

      <main className="flex-1">
        <section className="bg-[#17191c] text-white">
          <div className={`${wrap} grid gap-10 py-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-center lg:py-20`}>
            <div>
              <h1 className="max-w-2xl text-balance text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
                Piese pentru camioane, găsite după <span className="text-[#feab1f]">cod</span>
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-200">
                Produse originale și aftermarket, cu ajutor de la oameni care lucrează cu camioane.
              </p>

              <Link href="/catalog" className="mt-8 inline-flex min-h-12 items-center rounded-lg bg-[#feab1f] px-6 text-sm font-semibold text-slate-950 transition-colors hover:bg-[#ffbd4d]">
                Vezi catalogul
              </Link>
            </div>

            {featured && (
              <Link href={`/produs/${featured.slug}`} className="group block w-full max-w-md justify-self-center overflow-hidden rounded-2xl bg-white text-slate-900 lg:justify-self-end">
                <div className="aspect-[4/3] overflow-hidden p-6">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={featured.image_url!} alt={featured.name} className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.02]" />
                </div>
                {/* parts-label: the code is what people match against the old part */}
                <div className="border-t-2 border-dashed border-slate-300 p-5">
                  {featured.sku && <div className={`${mono} text-2xl font-semibold`}>{featured.sku}</div>}
                  <div className="mt-1 text-sm text-slate-700">{featured.name}</div>
                  <div className="mt-3 text-lg font-semibold">
                    {price(featured.price_gross)}
                    {featured.price_gross > 0 && <span className="ml-2 text-xs font-medium text-slate-600">cu TVA</span>}
                  </div>
                </div>
              </Link>
            )}
          </div>

          <div className="border-t border-white/10">
            <ul className={`${wrap} grid gap-x-8 gap-y-2 py-5 text-sm text-slate-200 sm:grid-cols-3`}>
              <li>Identificăm produsul după seria de șasiu</li>
              <li>Stoc în România, livrare rapidă</li>
              <li>Prețuri speciale pentru flote B2B</li>
            </ul>
          </div>
        </section>

        <section className={`${wrap} py-14 lg:py-20`}>
          <div className="mb-8 flex flex-wrap items-baseline justify-between gap-4">
            <h2 className="text-2xl font-semibold tracking-tight">Produse recente</h2>
            <Link href="/catalog" className="inline-flex min-h-11 items-center text-sm font-semibold text-slate-900 underline decoration-[#feab1f] decoration-2 underline-offset-4">
              Vezi tot catalogul
            </Link>
          </div>

          {latest.length === 0 ? (
            <p className="text-sm text-slate-700">Nu există produse momentan.</p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {latest.map((p) => (
                <li key={p.id}>
                  <Link href={`/produs/${p.slug}`} className="group flex h-full flex-col rounded-xl border border-slate-200 p-4 transition-colors hover:border-slate-900">
                    <div className="mb-4 aspect-[4/3]">
                      {p.image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.image_url} alt="" loading="lazy" className="h-full w-full object-contain" />
                      ) : (
                        <div className="flex h-full items-center justify-center rounded-lg bg-slate-100 text-sm text-slate-600">Fără imagine</div>
                      )}
                    </div>
                    {p.sku && <div className={`${mono} text-sm font-semibold`}>{p.sku}</div>}
                    <h3 className="mt-1 text-sm leading-snug text-slate-800">{p.name}</h3>
                    <div className="mt-auto flex items-end justify-between gap-2 pt-4">
                      <span className="text-lg font-semibold">{price(p.price_gross)}</span>
                      <span className={`text-xs font-semibold ${p.inStock ? "text-green-700" : "text-slate-600"}`}>
                        {p.inStock ? "În stoc" : "Verifică stocul"}
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="border-t border-slate-200 bg-slate-50">
          <div className={`${wrap} py-14 lg:py-20`}>
            <h2 className="mb-8 text-2xl font-semibold tracking-tight">Categorii principale</h2>
            {categories.length === 0 ? (
              <p className="text-sm text-slate-700">Nicio categorie disponibilă momentan.</p>
            ) : (
              <ul className="grid gap-x-12 sm:grid-cols-2">
                {categories.map((c) => (
                  <li key={c.id} className="border-t border-slate-300">
                    <Link href={`/catalog?categoryId=${c.id}`} className="flex min-h-16 items-center gap-4 py-3 transition-colors hover:bg-white">
                      {c.image_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c.image_url} alt="" loading="lazy" className="h-12 w-12 rounded-lg bg-white object-contain" />
                      )}
                      <span className="flex-1 text-base font-semibold">{categoryName(c.name)}</span>
                      <span className={`${mono} text-sm text-slate-700`}>{c.product_count.toLocaleString("ro-RO")}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="bg-[#feab1f] text-slate-950">
          <div className={`${wrap} flex flex-col gap-6 py-12 lg:flex-row lg:items-center lg:justify-between`}>
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">Nu știi codul piesei?</h2>
              <p className="mt-2 max-w-xl text-base">Trimite-ne seria de șasiu și identificăm piesa pentru tine.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <a href="tel:0256244136" className="inline-flex min-h-12 items-center rounded-lg bg-slate-950 px-6 text-sm font-semibold text-white hover:bg-slate-800">
                Sună la 0256 244 136
              </a>
              <a href="mailto:office@autotruck.ro?subject=Identificare%20pies%C4%83%20dup%C4%83%20seria%20de%20%C8%99asiu" className="inline-flex min-h-12 items-center rounded-lg border border-slate-950 px-6 text-sm font-semibold hover:bg-slate-950/10">
                Trimite seria pe email
              </a>
            </div>
          </div>
        </section>
      </main>

      <MainFooter />
    </div>
  );
}
