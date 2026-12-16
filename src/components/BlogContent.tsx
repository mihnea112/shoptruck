import React from "react";

/*
 * Small, safe formatter for blog text: ## / ### headings, "- " lists,
 * **bold**, [link](url), ![alt](image-url). Never renders raw HTML.
 */

const safeUrl = (url: string) => (/^(https?:\/\/|mailto:|tel:|\/(?!\/))/i.test(url) ? url : null);

function inline(text: string): React.ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|!?\[[^\]]*\]\([^)\s]+\))/g).map((part, i) => {
    if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={i}>{part.slice(2, -2)}</strong>;
    const m = part.match(/^(!?)\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (!m) return part;
    const url = safeUrl(m[3]);
    if (!url) return m[2];
    return m[1] ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img key={i} src={url} alt={m[2]} className="my-2 max-w-full rounded-xl" />
    ) : (
      <a key={i} href={url} className="font-medium text-amber-700 underline">{m[2]}</a>
    );
  });
}

export function BlogContent({ content }: { content: string }) {
  const blocks = content.replace(/\r/g, "").split(/\n{2,}|\n(?=#{2,3} )|(?<=^#{2,3} .*)\n/m);
  return (
    <div className="space-y-4 text-base leading-relaxed text-slate-800">
      {blocks.map((block, i) => {
        const b = block.trim();
        if (!b) return null;
        if (b.startsWith("### ")) return <h3 key={i} className="pt-2 text-lg font-semibold text-slate-900">{inline(b.slice(4))}</h3>;
        if (b.startsWith("## ")) return <h2 key={i} className="pt-4 text-xl font-bold text-slate-900">{inline(b.slice(3))}</h2>;
        const lines = b.split("\n");
        if (lines.every((l) => l.startsWith("- "))) {
          return (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {lines.map((l, j) => <li key={j}>{inline(l.slice(2))}</li>)}
            </ul>
          );
        }
        return <p key={i} className="whitespace-pre-line">{inline(b)}</p>;
      })}
    </div>
  );
}
