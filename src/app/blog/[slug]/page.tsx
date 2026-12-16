import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { sql } from "@/lib/db";
import { MainHeader } from "@/components/layout/MainHeader";
import { MainFooter } from "@/components/layout/MainFooter";
import { BlogContent } from "@/components/BlogContent";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

const getPost = cache(async (slug: string) => {
  const rows = (await sql`
    SELECT title, excerpt, content, cover_url, published_at FROM blog_post
    WHERE slug = ${slug} AND is_published = true LIMIT 1
  `) as any[];
  return rows[0];
});

export async function generateMetadata({ params }: Props) {
  const post = await getPost((await params).slug);
  if (!post) return {};
  return {
    title: `${post.title} · ShopTruck`,
    description: post.excerpt || undefined,
    openGraph: { title: post.title, description: post.excerpt || undefined, images: post.cover_url ? [post.cover_url] : [] },
  };
}

export default async function BlogPostPage({ params }: Props) {
  const post = await getPost((await params).slug);
  if (!post) notFound();

  return (
    <>
      <MainHeader />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
        <Link href="/blog" className="text-sm font-medium text-amber-700 hover:underline">← Toate articolele</Link>
        <h1 className="mt-4 text-3xl font-bold text-slate-900">{post.title}</h1>
        <div className="mt-2 text-sm text-slate-600">{new Date(post.published_at).toLocaleDateString("ro-RO")}</div>
        {post.cover_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={post.cover_url} alt="" className="mt-6 w-full rounded-2xl object-cover" />
        )}
        <article className="mt-8">
          <BlogContent content={post.content} />
        </article>
      </main>
      <MainFooter />
    </>
  );
}
