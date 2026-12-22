import { inflateRawSync } from "zlib";

const MAX_ENTRY_BYTES = 50 * 1024 * 1024;

/** Reads the files of a plain ZIP archive (stored or deflated), which is all ANAF sends. */
export function unzip(buf: Buffer): { name: string; data: Buffer }[] {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) throw new Error("Arhivă ZIP invalidă.");

  const files: { name: string; data: Buffer }[] = [];
  const count = buf.readUInt16LE(end + 10);
  let p = buf.readUInt32LE(end + 16);

  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("Arhivă ZIP invalidă.");
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const skip = buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);

    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + size);
    if (method !== 0 && method !== 8) throw new Error("Arhivă ZIP cu o compresie necunoscută.");
    if (!name.endsWith("/")) {
      files.push({ name, data: method === 8 ? inflateRawSync(raw, { maxOutputLength: MAX_ENTRY_BYTES }) : raw });
    }
    p += 46 + nameLen + skip;
  }
  return files;
}

export const isZip = (buf: Buffer) => buf.length > 4 && buf.readUInt32LE(0) === 0x04034b50;
