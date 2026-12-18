import Link from "next/link";
import { sql } from "@/lib/db";
import { PageHeader } from "@/components/layout/PageHeader";
import { MainHeader } from "@/components/layout/MainHeader";
import { MainFooter } from "@/components/layout/MainFooter";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Blog · ShopTruck",
  description: "Noutăți și sfaturi despre piese și întreținerea camioanelor.",
};

export default async function BlogPage() {
  let posts: any[] = [];
  try {
    posts = (await sql`
      SELECT slug, title, excerpt, cover_url, published_at FROM blog_post
      WHERE is_published = true ORDER BY published_at DESC
    `) as any[];
  } catch (e) {
    console.error("[blog]", e);
  }

  return (
    <>
      <MainHeader />
      <PageHeader title="Blog" />
      <main className="w-full px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
        {posts.length === 0 ? (
          <p className="text-slate-700">Niciun articol încă.</p>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {posts.map((p) => (
              <Link key={p.slug} href={`/blog/${p.slug}`} className="overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:shadow-lg">
                {p.cover_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.cover_url} alt="" className="h-44 w-full object-cover" />
                )}
                <div className="space-y-2 p-4">
                  <div className="text-xs text-slate-600">{new Date(p.published_at).toLocaleDateString("ro-RO")}</div>
                  <h2 className="text-lg font-semibold text-slate-900">{p.title}</h2>
                  {p.excerpt && <p className="text-sm text-slate-700">{p.excerpt}</p>}
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
      <MainFooter />
    </>
  );
}
