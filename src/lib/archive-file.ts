import fs from "fs/promises";
import path from "path";

const ROOT = path.join(process.cwd(), "data", "archive-documents");
const MAX_BYTES = 15 * 1024 * 1024;
const NAME = /^[A-Za-z0-9]+-(original|signed)\.(pdf|jpg|png|webp|docx|xlsx)$/;

export type ArchiveFileKind = "original" | "signed";

const EXT_BY_TYPE: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};
const TYPE_BY_EXT = Object.fromEntries(Object.entries(EXT_BY_TYPE).map(([t, e]) => [e, t]));

function looksValid(buffer: Buffer, ext: string) {
  if (ext === "pdf") return buffer.subarray(0, 4).toString("ascii") === "%PDF";
  if (ext === "jpg") return buffer[0] === 0xff && buffer[1] === 0xd8;
  if (ext === "png") return buffer[0] === 0x89 && buffer[1] === 0x50;
  if (ext === "webp") return buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
  return buffer[0] === 0x50 && buffer[1] === 0x4b; // docx/xlsx = zip "PK"
}

/** Simpan file arsip; menimpa file lama dengan jenis (asli/TTD) yang sama. */
export async function saveArchiveFile(id: string, kind: ArchiveFileKind, file: File) {
  if (!/^[A-Za-z0-9]+$/.test(id)) throw new Error("Dokumen tidak valid");
  if (file.size <= 0 || file.size > MAX_BYTES) throw new Error("File maksimal 15 MB");
  const ext = EXT_BY_TYPE[file.type];
  if (!ext) throw new Error("Unggah PDF, gambar (JPG/PNG/WebP), Word (.docx), atau Excel (.xlsx)");
  const buffer = Buffer.from(await file.arrayBuffer());
  if (!looksValid(buffer, ext)) throw new Error("Isi file tidak sesuai jenisnya");
  await fs.mkdir(ROOT, { recursive: true });
  await removeArchiveFile(id, kind);
  const filename = `${id}-${kind}.${ext}`;
  await fs.writeFile(path.join(ROOT, filename), buffer);
  return filename;
}

export async function readArchiveFile(filename: string) {
  if (!NAME.test(filename)) return null;
  try {
    const buffer = await fs.readFile(path.join(ROOT, filename));
    return { buffer, contentType: TYPE_BY_EXT[filename.split(".").pop()!] };
  } catch {
    return null;
  }
}

export async function removeArchiveFile(id: string, kind: ArchiveFileKind) {
  for (const ext of Object.keys(TYPE_BY_EXT)) {
    await fs.rm(path.join(ROOT, `${id}-${kind}.${ext}`), { force: true });
  }
}
