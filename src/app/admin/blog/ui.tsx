"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BlogContent } from "@/components/BlogContent";

type Post = {
  id?: string;
  slug: string;
  title: string;
  excerpt: string | null;
  content: string;
  cover_url: string | null;
  is_published: boolean;
};

const EMPTY: Post = { slug: "", title: "", excerpt: "", content: "", cover_url: "", is_published: false };

const field =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-600 outline-none focus:border-[#feab1f]";
const button = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 hover:bg-slate-50 disabled:opacity-60";
const primary = "rounded-full bg-[#feab1f] px-4 py-2 text-sm font-bold text-slate-900 hover:bg-[#e09800] disabled:opacity-60";

async function uploadImage(file: File): Promise<string> {
  const res = await fetch("/api/admin/blog/upload", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ext: file.name.split(".").pop() }),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error);
  const put = await fetch(data.signedUrl, { method: "PUT", headers: { "content-type": file.type }, body: file });
  if (!put.ok) throw new Error(`Încărcare eșuată (${put.status}).`);
  return data.publicUrl;
}

export function BlogAdmin() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [editing, setEditing] = useState<Post | null>(null);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/blog", { cache: "no-store" });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error);
      setPosts(data.items);
    } catch (e: any) {
      setError(e?.message || "Eroare la încărcare.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const set = (patch: Partial<Post>) => setEditing((p) => (p ? { ...p, ...patch } : p));

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e: any) {
      setError(e?.message || "Eroare.");
    } finally {
      setBusy(false);
    }
  }

  async function call(url: string, init: RequestInit) {
    const res = await fetch(url, init);
    const data = await res.json();
    if (!data.ok) throw new Error(data.error);
    setEditing(null);
    await load();
  }

  const save = (published: boolean) =>
    run(() =>
      call("/api/admin/blog", {
        method: editing?.id ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...editing, is_published: published }),
      }),
    );

  /** Insert formatting at the cursor, wrapping the selected text. */
  function insert(before: string, after = "", placeholder = "") {
    const el = textarea.current;
    if (!el || !editing) return;
    const { selectionStart: a, selectionEnd: b, value } = el;
    const selected = value.slice(a, b) || placeholder;
    set({ content: value.slice(0, a) + before + selected + after + value.slice(b) });
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + before.length, a + before.length + selected.length);
    });
  }

  function pickImage(onUrl: (url: string) => void) {
    return (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.currentTarget.files?.[0];
      e.currentTarget.value = "";
      if (file) run(async () => onUrl(await uploadImage(file)));
    };
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Blog</h1>
          <p className="text-sm text-slate-700">Articolele publicate apar pe pagina /blog.</p>
        </div>
        {!editing && (
          <button type="button" className={primary} onClick={() => { setEditing(EMPTY); setPreview(false); }}>
            + Articol nou
          </button>
        )}
      </div>

      {error && <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {editing ? (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <input className={field} placeholder="Titlu" value={editing.title} onChange={(e) => set({ title: e.target.value })} />
          <input className={field} placeholder="Adresă (opțional, se generează din titlu)" value={editing.slug} onChange={(e) => set({ slug: e.target.value })} />
          <textarea className={field} rows={2} placeholder="Rezumat scurt, afișat în lista de articole" value={editing.excerpt ?? ""} onChange={(e) => set({ excerpt: e.target.value })} />

          <div className="flex flex-wrap items-center gap-3 text-sm text-slate-900">
            <label className={`${button} cursor-pointer`}>
              {editing.cover_url ? "Schimbă coperta" : "Adaugă copertă"}
              <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={pickImage((url) => set({ cover_url: url }))} />
            </label>
            {editing.cover_url && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={editing.cover_url} alt="Copertă" className="h-16 rounded-lg object-cover" />
                <button type="button" className="font-semibold text-red-600" onClick={() => set({ cover_url: "" })}>Șterge</button>
              </>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} disabled={preview} onClick={() => insert("\n\n## ", "\n\n", "Subtitlu")}>Subtitlu</button>
            <button type="button" className={button} disabled={preview} onClick={() => insert("**", "**", "text")}><strong>B</strong></button>
            <button type="button" className={button} disabled={preview} onClick={() => insert("\n\n- ", "\n", "element")}>Listă</button>
            <button type="button" className={button} disabled={preview} onClick={() => insert("[", "](https://)", "text link")}>Link</button>
            <label className={`${button} cursor-pointer`}>
              Imagine
              <input type="file" accept="image/*" className="hidden" disabled={busy || preview} onChange={pickImage((url) => insert(`\n\n![`, `](${url})\n\n`, "descriere"))} />
            </label>
            <button type="button" className={`${button} ml-auto`} onClick={() => setPreview((v) => !v)}>
              {preview ? "Înapoi la text" : "Previzualizare"}
            </button>
          </div>

          {preview ? (
            <div className="min-h-64 rounded-lg border border-slate-200 p-4"><BlogContent content={editing.content} /></div>
          ) : (
            <textarea ref={textarea} className={field} rows={18} placeholder="Scrie articolul aici. Lasă un rând liber între paragrafe." value={editing.content} onChange={(e) => set({ content: e.target.value })} />
          )}

          <div className="flex flex-wrap gap-2">
            <button type="button" className={primary} disabled={busy} onClick={() => save(true)}>
              {editing.is_published ? "Salvează" : "Publică"}
            </button>
            <button type="button" className={button} disabled={busy} onClick={() => save(false)}>
              {editing.is_published ? "Retrage (ciornă)" : "Salvează ciornă"}
            </button>
            <button type="button" className={button} onClick={() => confirm("Renunți la modificările nesalvate?") && setEditing(null)}>Renunță</button>
          </div>
        </div>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {posts.length === 0 && <li className="p-4 text-sm text-slate-700">Niciun articol încă.</li>}
          {posts.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-slate-900">
              <span>
                <strong>{p.title}</strong>
                <span className="block text-xs text-slate-700">{p.is_published ? `Publicat · /blog/${p.slug}` : "Ciornă"}</span>
              </span>
              <span className="flex gap-3">
                {p.is_published && <a href={`/blog/${p.slug}`} target="_blank" className="font-semibold hover:underline">Vezi</a>}
                <button type="button" className="font-semibold hover:underline" onClick={() => { setEditing(p); setPreview(false); }}>Editează</button>
                <button
                  type="button"
                  disabled={busy}
                  className="font-semibold text-red-600 hover:underline"
                  onClick={() => confirm(`Ștergi „${p.title}”?`) && run(() => call(`/api/admin/blog?id=${p.id}`, { method: "DELETE" }))}
                >
                  Șterge
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
