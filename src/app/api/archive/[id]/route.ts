import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/roles";
import { writeAuditLog } from "@/lib/audit-log";
import { removeArchiveFile } from "@/lib/archive-file";

type Params = { params: Promise<{ id: string }> };

/** Ubah perihal / catatan. Nomor, jenis, PT, dan tanggal tetap (sudah jadi identitas dokumen). */
export async function PATCH(request: NextRequest, { params }: Params) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.role, "archive:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  const data: { title?: string; notes?: string | null } = {};
  if (typeof body.title === "string") {
    const title = body.title.trim().slice(0, 200);
    if (title.length < 3) return NextResponse.json({ error: "Perihal minimal 3 huruf" }, { status: 400 });
    data.title = title;
  }
  if (typeof body.notes === "string") data.notes = body.notes.trim().slice(0, 1000) || null;

  const doc = await prisma.archiveDocument.update({ where: { id }, data }).catch(() => null);
  if (!doc) return NextResponse.json({ error: "Dokumen tidak ditemukan" }, { status: 404 });
  await writeAuditLog({
    actorId: session.nik,
    actorName: session.name,
    action: "UPDATE_ARCHIVE_DOCUMENT",
    entity: "ArchiveDocument",
    entityId: id,
    details: doc.docNumber,
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.role, "archive:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;
  const doc = await prisma.archiveDocument.delete({ where: { id } }).catch(() => null);
  if (!doc) return NextResponse.json({ error: "Dokumen tidak ditemukan" }, { status: 404 });
  await removeArchiveFile(id, "original");
  await removeArchiveFile(id, "signed");
  await writeAuditLog({
    actorId: session.nik,
    actorName: session.name,
    action: "DELETE_ARCHIVE_DOCUMENT",
    entity: "ArchiveDocument",
    entityId: id,
    details: `${doc.docNumber} · ${doc.title}`,
  });
  return NextResponse.json({ ok: true });
}
