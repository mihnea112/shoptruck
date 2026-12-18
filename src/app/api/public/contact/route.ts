import { NextResponse } from "next/server";
import { sendEmail } from "@/lib/email/sender";

const TO = process.env.CONTACT_TO_EMAIL || "office@autotruck.ro";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// Best-effort limit per server instance: 5 messages per address in 10 minutes
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 600_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 5;
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const field = (key: string, max: number) => String(body?.[key] ?? "").trim().slice(0, max);

  // Hidden field that only bots fill in
  if (field("website", 100)) return NextResponse.json({ ok: true });

  const name = field("name", 100).replace(/[\r\n]+/g, " ");
  const email = field("email", 200);
  const phone = field("phone", 40);
  const vin = field("vin", 40);
  const message = field("message", 4000);

  if (!name || !message || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) {
    return NextResponse.json({ ok: false, error: "Completează numele, un email valid și mesajul." }, { status: 400 });
  }
  if (limited(req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local")) {
    return NextResponse.json({ ok: false, error: "Prea multe mesaje. Încearcă din nou mai târziu." }, { status: 429 });
  }

  const lines = [`Nume: ${name}`, `Email: ${email}`, `Telefon: ${phone || "-"}`, `Serie șasiu: ${vin || "-"}`, "", message];
  const sent = await sendEmail({
    to: TO,
    replyTo: email,
    subject: `Mesaj de pe site: ${name}`,
    text: lines.join("\n"),
    html: `<p style="white-space:pre-wrap">${esc(lines.join("\n"))}</p>`,
  }).catch(() => false); // sendEmail logs and rethrows

  if (!sent) {
    return NextResponse.json({ ok: false, error: "Mesajul nu a putut fi trimis. Sună-ne la 0256 244 136." }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
