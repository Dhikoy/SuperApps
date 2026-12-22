import fs from "fs/promises";
import path from "path";
import { readPhoto } from "@/lib/asset-photo";

const AVATAR_ROOT = path.join(process.cwd(), "data", "avatars");
const AVATAR_NAME = /^[A-Za-z0-9]+-\d+\.(jpg|png|webp)$/;

/** URL foto profil; null = tampilkan inisial. Nama file berisi waktu unggah, jadi aman di-cache lama. */
export function avatarUrl(avatarPath: string | null | undefined): string | null {
  return avatarPath ? `/api/avatars/${encodeURIComponent(avatarPath)}` : null;
}

export function resolveAvatar(filename: string): string | null {
  if (!AVATAR_NAME.test(filename)) return null;
  const root = path.resolve(AVATAR_ROOT);
  const full = path.resolve(root, filename);
  const relative = path.relative(root, full);
  if (relative.startsWith("..") || path.isAbsolute(relative)) return null;
  return full;
}

export async function saveAvatar(nik: string, file: File) {
  if (!/^[A-Za-z0-9]+$/.test(nik)) throw new Error("NIK tidak valid");
  const { buffer, ext } = await readPhoto(file);
  await fs.mkdir(AVATAR_ROOT, { recursive: true });
  const filename = `${nik}-${Date.now()}.${ext}`;
  await fs.writeFile(path.join(AVATAR_ROOT, filename), buffer);
  return filename;
}

export async function deleteAvatar(filename: string | null | undefined) {
  const full = filename ? resolveAvatar(filename) : null;
  if (full) await fs.unlink(full).catch(() => {});
}
