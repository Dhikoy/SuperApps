import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/roles";
import { formatPeriodLabel } from "@/lib/period";
import { loadPayrollItems } from "@/lib/payroll-data";
import { writeAuditLog } from "@/lib/audit-log";

/** Setujui (snapshot total diterima) atau batalkan persetujuan payroll per karyawan. */
export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.role, "payroll:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const year = Number(body.year);
  const month = Number(body.month);
  if (!Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12) {
    return NextResponse.json({ error: "Periode tidak valid" }, { status: 400 });
  }
  const userIds = Array.isArray(body.userIds) ? body.userIds.filter((id: unknown) => typeof id === "string") : [];
  if (!userIds.length) return NextResponse.json({ error: "Pilih karyawan" }, { status: 400 });
  const approve = body.approve !== false;

  const wanted = new Set<string>(userIds);
  const items = (await loadPayrollItems(year, month)).filter((i) => wanted.has(i.nik) && i.gajiPokok > 0);
  const now = new Date();
  await prisma.$transaction(
    items.map((item) => {
      const data = approve
        ? { approvedTotal: item.totalGaji, approvedBy: session.name, approvedAt: now, bmcgMeal: item.meal.bmcg }
        : { approvedTotal: null, approvedBy: null, approvedAt: null };
      return prisma.payrollAdjustment.upsert({
        where: { userId_year_month: { userId: item.nik, year, month } },
        create: { userId: item.nik, year, month, updatedBy: session.nik, ...data },
        update: { ...data, updatedBy: session.nik },
      });
    })
  );

  await writeAuditLog({
    actorId: session.nik,
    actorName: session.name,
    action: approve ? "APPROVE_PAYROLL" : "UNAPPROVE_PAYROLL",
    entity: "PayrollAdjustment",
    details: `${formatPeriodLabel(year, month)} · ${items.length} karyawan: ${items.slice(0, 10).map((i) => i.name).join(", ")}${items.length > 10 ? ", …" : ""}`,
  });

  return NextResponse.json({ ok: true, count: items.length });
}
