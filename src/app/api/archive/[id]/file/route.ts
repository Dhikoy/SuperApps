import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/roles";
import { writeAuditLog } from "@/lib/audit-log";
import { readArchiveFile, removeArchiveFile, saveArchiveFile, type ArchiveFileKind } from "@/lib/archive-file";

type Params = { params: Promise<{ id: string }> };

const parseKind = (v: unknown): ArchiveFileKind | null => (v === "original" || v === "signed" ? v : null);

/** Unduh file asli / versi TTD. `?inline=1` untuk dibuka di browser (PDF/gambar). */
export async function GET(request: NextRequest, { params }: Params) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.role, "archive:view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;
  const kind = parseKind(request.nextUrl.searchParams.get("kind") ?? "original");
  const doc = await prisma.archiveDocument.findUnique({ where: { id } });
  const stored = kind === "signed" ? doc?.signedFileName : doc?.fileName;
  if (!doc || !kind || !stored) return NextResponse.json({ error: "File tidak ditemukan" }, { status: 404 });

  const file = await readArchiveFile(stored);
  if (!file) return NextResponse.json({ error: "File tidak ditemukan" }, { status: 404 });
  const ext = stored.split(".").pop();
  const base = doc.docNumber.replace(/[^A-Za-z0-9]+/g, "-");
  const filename = `${base}${kind === "signed" ? "-TTD" : ""}.${ext}`;
  const inline = request.nextUrl.searchParams.get("inline") === "1";
  return new NextResponse(new Uint8Array(file.buffer), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

/** Unggah / ganti file asli atau versi bertanda tangan (TTD). */
export async function POST(request: NextRequest, { params }: Params) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.role, "archive:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;
  const form = await request.formData().catch(() => null);
  const kind = parseKind(form?.get("kind"));
  const file = form?.get("file");
  if (!kind || !(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Pilih file" }, { status: 400 });
  }
  const doc = await prisma.archiveDocument.findUnique({ where: { id }, select: { docNumber: true } });
  if (!doc) return NextResponse.json({ error: "Dokumen tidak ditemukan" }, { status: 404 });

  let stored: string;
  try {
    stored = await saveArchiveFile(id, kind, file);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Gagal mengunggah" }, { status: 400 });
  }
  const original = file.name.slice(0, 200);
  await prisma.archiveDocument.update({
    where: { id },
    data:
      kind === "signed"
        ? { signedFileName: stored, signedOriginalName: original, signedAt: new Date() }
        : { fileName: stored, fileOriginalName: original },
  });
  await writeAuditLog({
    actorId: session.nik,
    actorName: session.name,
    action: kind === "signed" ? "UPLOAD_ARCHIVE_SIGNED" : "UPLOAD_ARCHIVE_FILE",
    entity: "ArchiveDocument",
    entityId: id,
    details: `${doc.docNumber} · ${original}`,
  });
  return NextResponse.json({ ok: true });
}

/** Hapus versi TTD (mis. salah unggah). */
export async function DELETE(request: NextRequest, { params }: Params) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.role, "archive:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;
  const doc = await prisma.archiveDocument
    .update({ where: { id }, data: { signedFileName: null, signedOriginalName: null, signedAt: null } })
    .catch(() => null);
  if (!doc) return NextResponse.json({ error: "Dokumen tidak ditemukan" }, { status: 404 });
  await removeArchiveFile(id, "signed");
  await writeAuditLog({
    actorId: session.nik,
    actorName: session.name,
    action: "DELETE_ARCHIVE_SIGNED",
    entity: "ArchiveDocument",
    entityId: id,
    details: doc.docNumber,
  });
  return NextResponse.json({ ok: true });
}
