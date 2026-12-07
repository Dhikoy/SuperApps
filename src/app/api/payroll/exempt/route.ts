import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/roles";
import { writeAuditLog } from "@/lib/audit-log";

/** HR menandai karyawan yang gajinya tidak dipotong karena hari tidak masuk (berlaku permanen). */
export async function PATCH(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.role, "payroll:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const userId = typeof body.userId === "string" ? body.userId : "";
  if (typeof body.exempt !== "boolean") return NextResponse.json({ error: "exempt harus true/false" }, { status: 400 });

  const user = await prisma.user.findUnique({ where: { nik: userId }, select: { name: true } });
  if (!user) return NextResponse.json({ error: "Karyawan tidak ditemukan" }, { status: 404 });
  await prisma.user.update({ where: { nik: userId }, data: { payrollNoAbsenceCut: body.exempt } });

  await writeAuditLog({
    actorId: session.nik,
    actorName: session.name,
    action: "UPDATE_PAYROLL_EXEMPT",
    entity: "User",
    entityId: userId,
    details: `${user.name}: ${body.exempt ? "tidak dipotong" : "dipotong"} karena tidak masuk`,
  });

  return NextResponse.json({ ok: true });
}
