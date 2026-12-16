import { NextResponse } from "next/server";
import { ApiError, requireMarketing } from "@/lib/auth/api";
import { supabaseAdmin } from "@/lib/supabase/admin";

const EXTENSIONS = ["jpg", "jpeg", "png", "webp", "gif"];

// Returns a signed upload URL plus the public URL the image will have
export async function POST(req: Request) {
  try {
    await requireMarketing(req);
    const body = await req.json().catch(() => ({}));
    const ext = String(body?.ext || "").toLowerCase();
    if (!EXTENSIONS.includes(ext)) throw new ApiError(400, "Acceptăm doar JPG, PNG, WEBP sau GIF.");

    const storage = supabaseAdmin().storage.from("product-images");
    const path = `blog/${crypto.randomUUID()}.${ext}`;
    const { data, error } = await storage.createSignedUploadUrl(path);
    if (error) throw new ApiError(400, error.message);
    return NextResponse.json({ ok: true, signedUrl: data.signedUrl, publicUrl: storage.getPublicUrl(path).data.publicUrl });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || "Eroare." }, { status: e?.status ?? 500 });
  }
}
