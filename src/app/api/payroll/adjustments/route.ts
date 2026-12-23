import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/roles";
import { formatPeriodLabel } from "@/lib/period";
import { writeAuditLog } from "@/lib/audit-log";
import { parseWaived } from "@/lib/payroll";
import { loadPolicy } from "@/lib/payroll-data";
import type { Prisma } from "@/generated/prisma/client";

function parsePeriod(year: unknown, month: unknown) {
  const y = Number(year);
  const m = Number(month);
  if (!Number.isInteger(y) || y < 2000 || y > 2100 || !Number.isInteger(m) || m < 1 || m > 12) return null;
  return { year: y, month: m };
}

function parseAmount(value: unknown) {
  if (value === null || value === undefined || value === "") return 0;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.role, "payroll:view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const period = parsePeriod(request.nextUrl.searchParams.get("year"), request.nextUrl.searchParams.get("month"));
  if (!period) return NextResponse.json({ error: "Periode tidak valid" }, { status: 400 });

  const rows = await prisma.payrollAdjustment.findMany({ where: period });
  return NextResponse.json(rows);
}

export async function PUT(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.role, "payroll:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const period = parsePeriod(body.year, body.month);
  if (!period) return NextResponse.json({ error: "Periode tidak valid" }, { status: 400 });
  const userId = typeof body.userId === "string" ? body.userId : "";
  // Partial update: hanya field yang dikirim yang diubah
  const data: Prisma.PayrollAdjustmentUncheckedUpdateInput = { updatedBy: session.nik };
  const changes: string[] = [];
  for (const key of ["allowance", "mealAllowance", "deduction"] as const) {
    if (!(key in body)) continue;
    const amount = parseAmount(body[key]);
    if (amount === null) return NextResponse.json({ error: "Nominal harus angka ≥ 0" }, { status: 400 });
    data[key] = amount;
    changes.push(`${key} ${amount}`);
  }
  if ("note" in body) {
    data.note = typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 300) : null;
  }
  if ("workDaysOverride" in body) {
    const v = body.workDaysOverride;
    if (v === null || v === "") data.workDaysOverride = null;
    else if (Number.isInteger(Number(v)) && Number(v) >= 0) data.workDaysOverride = Number(v);
    else return NextResponse.json({ error: "Hari masuk harus angka bulat ≥ 0" }, { status: 400 });
    changes.push(`hari masuk ${data.workDaysOverride ?? "otomatis"}`);
  }
  if ("waived" in body) {
    if (!Array.isArray(body.waived)) return NextResponse.json({ error: "waived harus array" }, { status: 400 });
    const waived = parseWaived(body.waived.join(","));
    data.waivedDeductions = waived.join(",");
    changes.push(`potongan tidak valid: ${waived.join(", ") || "-"}`);
  }

  const user = await prisma.user.findUnique({ where: { nik: userId }, select: { nik: true, name: true, company: true } });
  if (!user) return NextResponse.json({ error: "Karyawan tidak ditemukan" }, { status: 404 });
  if (data.workDaysOverride) {
    const maxDays = (await loadPolicy(user.company))?.standardWorkDays ?? 26;
    if (Number(data.workDaysOverride) > maxDays) {
      return NextResponse.json({ error: `Hari masuk harus 0–${maxDays}` }, { status: 400 });
    }
  }

  let row: Awaited<ReturnType<typeof prisma.payrollAdjustment.upsert>> | null = await prisma.payrollAdjustment.upsert({
    where: { userId_year_month: { userId, ...period } },
    create: { ...(data as Prisma.PayrollAdjustmentUncheckedCreateInput), userId, ...period },
    update: data,
  });
  const empty =
    !row.allowance && !row.mealAllowance && !row.deduction && !row.note &&
    row.workDaysOverride == null && !row.waivedDeductions && row.approvedTotal == null;
  if (empty) {
    await prisma.payrollAdjustment.delete({ where: { id: row.id } });
    row = null;
  }

  await writeAuditLog({
    actorId: session.nik,
    actorName: session.name,
    action: "UPDATE_PAYROLL_ADJUSTMENT",
    entity: "PayrollAdjustment",
    entityId: userId,
    details: `${user.name} · ${formatPeriodLabel(period.year, period.month)} · ${changes.join(", ") || "keterangan"}`,
  });

  return NextResponse.json({ ok: true, adjustment: row });
}
