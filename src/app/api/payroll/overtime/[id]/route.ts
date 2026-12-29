import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/roles";
import { isOvertimeType } from "@/lib/payroll";
import { writeAuditLog } from "@/lib/audit-log";

const overtimeInclude = { user: { select: { name: true, userId: true, company: true } } } as const;

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.role, "payroll:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const { approvalStatus, type } = await request.json();

  // Ganti tarif ×1/×2 saja, status persetujuan tidak berubah
  if (type !== undefined) {
    if (!isOvertimeType(type)) return NextResponse.json({ error: "Tarif lembur tidak valid" }, { status: 400 });
    const updated = await prisma.overtime.update({ where: { id }, data: { type }, include: overtimeInclude });
    await writeAuditLog({
      actorId: session.nik,
      actorName: session.name,
      action: "UPDATE_OVERTIME_TYPE",
      entity: "Overtime",
      entityId: id,
      details: `${updated.user.name}: ${updated.hours} jam menjadi ${type === "HOLIDAY" ? "×2" : "×1"}`,
    });
    return NextResponse.json(updated);
  }

  if (!["APPROVED", "REJECTED"].includes(approvalStatus)) {
    return NextResponse.json({ error: "Status tidak valid" }, { status: 400 });
  }

  const overtime = await prisma.overtime.update({
    where: { id },
    data: {
      approvalStatus,
      approvedBy: session.nik,
      approvedAt: new Date(),
    },
    include: overtimeInclude,
  });

  void import("@/lib/telegram/notify").then(({ notifyOvertimeDecided }) =>
    notifyOvertimeDecided({
      userId: overtime.userId,
      approved: approvalStatus === "APPROVED",
      hours: overtime.hours,
      date: overtime.date,
    })
  );

  return NextResponse.json(overtime);
}
