import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireHrApi } from "@/lib/hr-auth";
import { canManageUser, type Role } from "@/lib/roles";
import { toDateKey } from "@/lib/holidays";
import { writeAuditLog } from "@/lib/audit-log";

/** Izinkan (`allowed: true`) atau batalkan lintas kantor seorang karyawan untuk satu tanggal (YYYY-MM-DD, WIB). */
export async function PUT(request: NextRequest) {
  const auth = await requireHrApi("hr:manage");
  if (auth.error) return auth.error;
  const session = auth.session!;

  const { userId, date: day, allowed } = await request.json();
  const date = new Date(`${day}T00:00:00+07:00`);
  if (typeof userId !== "string" || typeof day !== "string" || Number.isNaN(date.getTime()) || toDateKey(date) !== day) {
    return NextResponse.json({ error: "Tanggal tidak valid" }, { status: 400 });
  }
  if (typeof allowed !== "boolean") {
    return NextResponse.json({ error: "allowed harus true/false" }, { status: 400 });
  }
  if (day < toDateKey(new Date())) {
    return NextResponse.json({ error: "Tanggal sudah lewat" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { nik: userId }, select: { name: true, role: true } });
  if (!user) return NextResponse.json({ error: "Karyawan tidak ditemukan" }, { status: 404 });
  if (!canManageUser(session.role, user.role as Role)) {
    return NextResponse.json({ error: "Tidak bisa mengubah karyawan ini" }, { status: 403 });
  }

  if (allowed) {
    await prisma.crossOfficeDay.upsert({
      where: { userId_date: { userId, date } },
      create: { userId, date, createdBy: session.nik },
      update: {},
    });
  } else {
    await prisma.crossOfficeDay.deleteMany({ where: { userId, date } });
  }

  await writeAuditLog({
    actorId: session.nik,
    actorName: session.name,
    action: "UPDATE_CROSS_OFFICE_DAY",
    entity: "User",
    entityId: userId,
    details: `${user.name}: lintas kantor ${day} ${allowed ? "diizinkan" : "dibatalkan"}`,
  });
  return NextResponse.json({ ok: true });
}
