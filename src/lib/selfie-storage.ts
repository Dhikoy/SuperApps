import { randomUUID } from "crypto";
import fs from "fs/promises";
import path from "path";
import { readPhoto } from "@/lib/asset-photo";

const SELFIE_ROOT = path.join(process.cwd(), "data", "selfies");

function parseDataUrl(dataUrl: string) {
  const match = dataUrl.match(/^data:(image\/\w+);base64,(.+)$/);
  if (!match) throw new Error("Format foto tidak valid");
  const ext = match[1] === "image/png" ? "png" : "jpg";
  return { buffer: Buffer.from(match[2], "base64"), ext };
}

export async function saveSelfieImage(
  dataUrl: string,
  opts: { userNik: string; kind: "in" | "out"; date?: Date }
): Promise<string> {
  if (!dataUrl.startsWith("data:image/")) {
    return dataUrl;
  }

  const { buffer, ext } = parseDataUrl(dataUrl);
  const date = opts.date ?? new Date();
  const dateKey = date.toISOString().slice(0, 10);
  const dir = path.join(SELFIE_ROOT, opts.userNik);
  await fs.mkdir(dir, { recursive: true });

  const filename = `${dateKey}-${opts.kind}.${ext}`;
  const fullPath = path.join(dir, filename);
  await fs.writeFile(fullPath, buffer);

  return `/api/selfies/${opts.userNik}/${filename}`;
}

/** Bukti koreksi presensi — disajikan & dibatasi aksesnya oleh /api/selfies. */
export async function saveEvidencePhoto(file: File, userNik: string): Promise<string> {
  const { buffer, ext } = await readPhoto(file);
  const dir = path.join(SELFIE_ROOT, userNik);
  await fs.mkdir(dir, { recursive: true });
  const filename = `bukti-${randomUUID()}.${ext}`;
  await fs.writeFile(path.join(dir, filename), buffer);
  return `/api/selfies/${userNik}/${filename}`;
}

export async function deleteEvidencePhoto(relativePath: string) {
  const full = resolveSelfiePath(relativePath);
  if (full) await fs.unlink(full).catch(() => {});
}

/** Hanya "<nik>/<file>": pemilik foto = folder pertama, jadi tidak boleh keluar dari folder itu. */
const SELFIE_FILE = /^[\w-]+\/[\w-]+\.(jpg|jpeg|png|webp)$/;

export function resolveSelfiePath(relativePath: string): string | null {
  const cleaned = relativePath.replace(/^\/api\/selfies\//, "");
  return SELFIE_FILE.test(cleaned) ? path.join(SELFIE_ROOT, cleaned) : null;
}
