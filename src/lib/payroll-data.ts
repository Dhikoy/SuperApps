import { prisma } from "@/lib/prisma";
import { getDefaultPolicy, policyFromRecord, type PayrollPolicyConfig } from "@/lib/payroll-policy";
import { buildPayrollLineItem, countRestDays, parseWaived, type PayrollAdjustmentAmounts } from "@/lib/payroll";
import { getPeriodRange } from "@/lib/period";
import { loadPenaltyPayrollMap } from "@/lib/penalty-store";
import { isWorkDay, startOfWeek } from "@/lib/workdays";
import { toDateKey } from "@/lib/holidays";
import { avatarUrl } from "@/lib/avatar";
import { SALARY_ORDER, salaryAt, salaryHistory } from "@/lib/salary";

export type PolicyResolver = (company: string | null | undefined) => PayrollPolicyConfig | null;

/** Aturan dari tabel PayrollPolicy, jatuh ke DEFAULT_PAYROLL_POLICIES bila belum ada. */
export async function loadPolicyResolver(): Promise<PolicyResolver> {
  const rows = await prisma.payrollPolicy.findMany();
  const map = new Map(rows.map((row) => [row.company.toUpperCase(), policyFromRecord(row)]));
  return (company) => {
    if (!company) return null;
    return map.get(company.toUpperCase()) ?? getDefaultPolicy(company);
  };
}

export async function loadPolicy(company: string | null | undefined) {
  return (await loadPolicyResolver())(company);
}

/** Hari kerja per PT. `rolling` = libur bergilir (LBB): Sabtu/Minggu hari kerja biasa, liburnya tidak tercatat di sistem. */
export async function loadWorkDays() {
  const [resolvePolicy, holidays] = await Promise.all([
    loadPolicyResolver(),
    prisma.publicHoliday.findMany({ select: { date: true } }),
  ]);
  const holidayDates = new Set(holidays.map((h) => toDateKey(h.date)));
  return (company: string | null | undefined) => {
    const pattern = resolvePolicy(company)?.workDaysPattern ?? "MON_FRI";
    return { rolling: pattern === "MON_SUN", isWorkDay: (day: Date) => isWorkDay(day, pattern, holidayDates) };
  };
}

/**
 * Semua line item payroll satu periode. Dipakai halaman payroll, export, posting keuangan,
 * dan slip, supaya angka di mana pun sama.
 */
export async function loadPayrollItems(
  year: number,
  month: number,
  filter: { company?: string; nik?: string; excludeSuperAdmin?: boolean } = {}
) {
  const { start, end } = getPeriodRange(year, month);
  const periodDays = Math.round((end.getTime() - start.getTime()) / 86_400_000);
  const users = await prisma.user.findMany({
    where: {
      ...(filter.company && filter.company !== "ALL" ? { company: filter.company } : {}),
      ...(filter.nik ? { nik: filter.nik } : {}),
      ...(filter.excludeSuperAdmin ? { role: { not: "SUPER_ADMIN" as const } } : {}),
    },
    select: {
      nik: true,
      name: true,
      userId: true,
      company: true,
      joinDate: true,
      payrollNoAbsenceCut: true,
      attendanceExempt: true,
      bmcgMeal: true,
      avatarPath: true,
      // Dari awal minggu untuk menghitung libur mingguan; yang dibayar tetap hanya hari dalam periode
      attendances: { where: { date: { gte: startOfWeek(start), lte: end } }, select: { status: true, date: true } },
      overtimes: {
        where: { date: { gte: start, lte: end }, approvalStatus: "APPROVED" },
        select: { hours: true, type: true },
      },
      salaries: { orderBy: [...SALARY_ORDER], select: { gajiPokok: true, effectiveFrom: true } },
      bpjsEnrollment: true,
      pph21Profile: { select: { ptkpStatus: true } },
      // Untuk rincian potongan tidak masuk: cuti/izin/sakit yang disetujui di periode ini
      leaveRequests: {
        where: { approvalStatus: "APPROVED", startDate: { lte: end }, endDate: { gte: start } },
        select: { leaveType: true, startDate: true, endDate: true, documentAttachment: true, documentViaHrd: true },
        orderBy: { startDate: "asc" },
      },
    },
    orderBy: { name: "asc" },
  });

  const [resolvePolicy, adjustmentMap, penaltyMap, holidays] = await Promise.all([
    loadPolicyResolver(),
    loadPayrollAdjustmentMap(year, month, filter.nik ? [filter.nik] : undefined),
    loadPenaltyPayrollMap(year, month),
    prisma.publicHoliday.findMany({ where: { date: { gte: start, lte: end } }, select: { date: true } }),
  ]);
  const holidayDates = new Set(holidays.map((h) => toDateKey(h.date)));

  return users.map((u) => {
    const policy = resolvePolicy(u.company);
    const present = u.attendances.filter((a) => a.status === "HADIR" || a.status === "TERLAMBAT");
    return {
      ...buildPayrollLineItem({
        nik: u.nik,
        name: u.name,
        userId: u.userId,
        company: u.company,
        gajiPokok: salaryAt(u.salaries, end),
        attendances: u.attendances.filter((a) => a.date >= start),
        overtimes: u.overtimes,
        periodDays,
        restDays: policy && countRestDays({ start, end }, policy, present.map((a) => a.date), holidayDates),
        joinedMidPeriod: Boolean(u.joinDate && toDateKey(u.joinDate) > toDateKey(start)),
        policyOverride: policy,
        penalty: penaltyMap.get(u.nik) ?? null,
        adjustment: adjustmentMap.get(u.nik) ?? null,
        // Bebas absen = tidak ada kewajiban hadir, jadi tidak ada potongan tidak masuk
        noAbsenceCut: u.payrollNoAbsenceCut || u.attendanceExempt,
        bmcgMeal: u.bmcgMeal,
        bpjs: u.bpjsEnrollment,
        ptkpStatus: u.pph21Profile?.ptkpStatus ?? null,
      }),
      bpjsRates: u.bpjsEnrollment,
      attendanceExempt: u.attendanceExempt,
      avatarUrl: avatarUrl(u.avatarPath),
      salaryHistory: salaryHistory(u.salaries),
      /** Tanda BMCG karyawan sekarang; bisa beda dari meal.bmcg bila payroll sudah disetujui */
      bmcgMeal: u.bmcgMeal,
      leaves: u.leaveRequests.map((l) => ({
        leaveType: l.leaveType,
        start: l.startDate.toISOString(),
        end: l.endDate.toISOString(),
        doctorNote: l.documentAttachment ? "uploaded" : l.documentViaHrd ? "via-hrd" : null,
      })),
    };
  });
}

/** Line item payroll satu karyawan (slip web/Telegram). */
export async function loadUserPayrollItem(userNik: string, year: number, month: number) {
  const [item] = await loadPayrollItems(year, month, { nik: userNik });
  return item ? { user: { nik: item.nik, name: item.name, company: item.company, userId: item.userId }, item } : null;
}

export async function loadPayrollAdjustmentMap(
  year: number,
  month: number,
  userIds?: string[]
): Promise<Map<string, PayrollAdjustmentAmounts>> {
  const rows = await prisma.payrollAdjustment.findMany({
    where: { year, month, ...(userIds ? { userId: { in: userIds } } : {}) },
  });
  return new Map(
    rows.map((row) => [
      row.userId,
      {
        allowance: row.allowance,
        mealAllowance: row.mealAllowance,
        deduction: row.deduction,
        note: row.note,
        workDaysOverride: row.workDaysOverride,
        waived: parseWaived(row.waivedDeductions),
        approvedTotal: row.approvedTotal,
        approvedBy: row.approvedBy,
        approvedAt: row.approvedAt?.toISOString() ?? null,
        bmcgMeal: row.bmcgMeal,
      },
    ])
  );
}
