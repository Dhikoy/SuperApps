import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/roles";
import { writeAuditLog } from "@/lib/audit-log";
import { getPeriodRange, getPeriodShortLabel } from "@/lib/period";

/** Gaji pokok baru, berlaku mulai periode (year, month) dan seterusnya. Gaji lama tetap tersimpan sebagai riwayat. */
export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.role, "payroll:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const userId = typeof body?.userId === "string" ? body.userId : "";
  const gajiPokok = Number(body?.gajiPokok);
  const year = Number(body?.year);
  const month = Number(body?.month);
  if (!userId || !Number.isFinite(gajiPokok) || gajiPokok <= 0) {
    return NextResponse.json({ error: "Karyawan dan gaji pokok wajib diisi" }, { status: 400 });
  }
  if (!Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12) {
    return NextResponse.json({ error: "Periode mulai berlaku tidak valid" }, { status: 400 });
  }
  const user = await prisma.user.findUnique({ where: { nik: userId }, select: { name: true } });
  if (!user) return NextResponse.json({ error: "Karyawan tidak ditemukan" }, { status: 404 });

  const salary = await prisma.userSalary.create({
    data: { userId, gajiPokok, effectiveFrom: getPeriodRange(year, month).start },
  });

  const since = getPeriodShortLabel(year, month);
  await writeAuditLog({
    actorId: session.nik,
    actorName: session.name,
    action: "SET_SALARY",
    entity: "UserSalary",
    entityId: userId,
    details: `gaji pokok ${gajiPokok.toLocaleString("id-ID")} mulai ${since}`,
  });

  return NextResponse.json(
    { ...salary, message: `Gaji pokok ${user.name} disimpan, berlaku mulai ${since}.` },
    { status: 201 }
  );
}
