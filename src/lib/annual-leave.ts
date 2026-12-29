import { prisma } from "@/lib/prisma";
import { toDateKey } from "@/lib/holidays";
import { ANNUAL_LEAVE_TYPES, isAnnualLeave } from "@/lib/leave-shared";
import { loadWorkDays } from "@/lib/payroll-data";
import { iterateJakartaDates } from "@/lib/workdays";

type LeaveRange = { startDate: Date; endDate: Date };

/** Hari yang memotong jatah, per tahun (WIB): Sabtu, Minggu, dan tanggal merah tidak ikut. */
export function annualLeaveDays(leaves: LeaveRange[], isWorkDay: (day: Date) => boolean) {
  const byYear = new Map<number, number>();
  for (const leave of leaves) {
    for (const day of iterateJakartaDates(leave.startDate, leave.endDate)) {
      if (!isWorkDay(day)) continue;
      const year = Number(toDateKey(day).slice(0, 4));
      byYear.set(year, (byYear.get(year) ?? 0) + 1);
    }
  }
  return byYear;
}

/** Peringatan bila hari yang diminta melewati sisa jatah tahunnya; null bila masih cukup. */
export function overQuotaWarning(requested: Map<number, number>, used: Map<number, number>, quota: number) {
  const over = [...requested].flatMap(([year, days]) => {
    const left = Math.max(0, quota - (used.get(year) ?? 0));
    return days > left ? [`${days} hari kerja diajukan, sisa jatah ${year} ${left} hari (lebih ${days - left} hari)`] : [];
  });
  return over.length ? `Melebihi jatah cuti tahunan: ${over.join("; ")}` : null;
}

/** Jatah dan pemakaian cuti tahunan yang sudah disetujui. `exceptId`: pengajuan yang tidak ikut dihitung. */
export async function loadAnnualLeave(nik: string, exceptId?: string) {
  const [user, leaves, workDaysOf] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { nik }, select: { company: true, annualLeaveQuota: true } }),
    prisma.leaveRequest.findMany({
      where: { userId: nik, approvalStatus: "APPROVED", leaveType: { in: ANNUAL_LEAVE_TYPES }, id: { not: exceptId } },
      select: { startDate: true, endDate: true },
    }),
    loadWorkDays(),
  ]);
  const { isWorkDay } = workDaysOf(user.company);
  return { quota: user.annualLeaveQuota, used: annualLeaveDays(leaves, isWorkDay), isWorkDay };
}

export async function annualLeaveWarning(leave: LeaveRange & { id?: string; userId: string; leaveType: string }) {
  if (!isAnnualLeave(leave.leaveType)) return null;
  const { quota, used, isWorkDay } = await loadAnnualLeave(leave.userId, leave.id);
  return overQuotaWarning(annualLeaveDays([leave], isWorkDay), used, quota);
}
