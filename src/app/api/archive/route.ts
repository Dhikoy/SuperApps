import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/roles";
import { writeAuditLog } from "@/lib/audit-log";
import { ARCHIVE_CATEGORIES, normalizeArchiveNumber } from "@/lib/archive";
import { nextArchiveNumber, parseArchiveDate } from "@/lib/archive-server";
import { saveArchiveFile } from "@/lib/archive-file";

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.role, "archive:view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const year = Number(request.nextUrl.searchParams.get("year"));
  const where = Number.isInteger(year) && year > 2000
    ? { docDate: { gte: new Date(`${year}-01-01T00:00:00+07:00`), lt: new Date(`${year + 1}-01-01T00:00:00+07:00`) } }
    : {};
  // shortcut: semua dokumen setahun dikirim sekaligus (filter & ringkasan di browser); paginasi kalau sudah ribuan per tahun
  const items = await prisma.archiveDocument.findMany({ where, orderBy: [{ docDate: "desc" }, { createdAt: "desc" }] });
  return NextResponse.json({ items, canManage: hasPermission(session.role, "archive:manage") });
}

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.role, "archive:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Form tidak valid" }, { status: 400 });

  const category = String(form.get("category") ?? "").toUpperCase();
  const companyCode = String(form.get("company") ?? "").toUpperCase();
  const title = String(form.get("title") ?? "").trim().slice(0, 200);
  const notes = String(form.get("notes") ?? "").trim().slice(0, 1000) || null;
  const docDate = parseArchiveDate(form.get("docDate"));
  const manualNumber = String(form.get("docNumber") ?? "").trim();
  const file = form.get("file");

  if (!ARCHIVE_CATEGORIES[category]) return NextResponse.json({ error: "Pilih jenis dokumen" }, { status: 400 });
  if (title.length < 3) return NextResponse.json({ error: "Perihal minimal 3 huruf" }, { status: 400 });
  if (!docDate) return NextResponse.json({ error: "Tanggal dokumen tidak valid" }, { status: 400 });
  const company = await prisma.company.findUnique({ where: { code: companyCode }, select: { code: true } });
  if (!company) return NextResponse.json({ error: "PT tidak ditemukan" }, { status: 400 });

  let docNumber: string;
  let sequence: number | null = null;
  if (manualNumber) {
    const normalized = normalizeArchiveNumber(manualNumber);
    if (!normalized) return NextResponse.json({ error: "Nomor manual hanya boleh huruf, angka, / . -" }, { status: 400 });
    docNumber = normalized;
  } else {
    ({ docNumber, sequence } = await nextArchiveNumber(category, company.code, docDate));
  }

  const exists = await prisma.archiveDocument.findUnique({ where: { docNumber }, select: { id: true } });
  if (exists) return NextResponse.json({ error: `Nomor ${docNumber} sudah dipakai` }, { status: 409 });

  const doc = await prisma.archiveDocument.create({
    data: {
      docNumber,
      sequence,
      category,
      company: company.code,
      title,
      notes,
      docDate,
      createdBy: session.nik,
      createdByName: session.name,
    },
  });

  if (file instanceof File && file.size > 0) {
    try {
      const fileName = await saveArchiveFile(doc.id, "original", file);
      await prisma.archiveDocument.update({
        where: { id: doc.id },
        data: { fileName, fileOriginalName: file.name.slice(0, 200) },
      });
    } catch (e) {
      // Tanpa file yang valid, batalkan supaya nomor tidak terpakai sia-sia
      await prisma.archiveDocument.delete({ where: { id: doc.id } });
      return NextResponse.json({ error: e instanceof Error ? e.message : "Gagal mengunggah file" }, { status: 400 });
    }
  }

  await writeAuditLog({
    actorId: session.nik,
    actorName: session.name,
    action: "CREATE_ARCHIVE_DOCUMENT",
    entity: "ArchiveDocument",
    entityId: doc.id,
    details: `${docNumber} · ${title}`,
  });

  return NextResponse.json({ ok: true, id: doc.id, docNumber });
}
