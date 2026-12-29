import { prisma } from "@/lib/prisma";
import { avatarUrl } from "@/lib/avatar";
import { formatDateId, formatJobTitle, serializeUserProfile } from "@/lib/user-profile";
import { getCalendarMonthRange } from "@/lib/period";
import { iterateJakartaDates } from "@/lib/workdays";
import { loadAnnualLeave } from "@/lib/annual-leave";
import { isAnnualLeave } from "@/lib/leave-shared";


export type AttendanceDay = {
  clockIn: string | null;
  clockOut: string | null;
  status: "HADIR" | "TERLAMBAT" | "IZIN" | "ALPHA" | null;
  /** Jenis izin/cuti yang disetujui pada hari ini. */
  leave: string | null;
};

export type StaffProfile = {
  nik: string;
  name: string;
  department: string | null;
  jobTitle: string | null;
  status: string;
  avatarUrl: string | null;
  /** Rincian yang muncul saat kartu profil dibuka; null = belum diisi. Rekening sengaja tidak ikut. */
  details: { label: string; value: string | null }[];
};

export type LeaveYearSummary = {
  year: number;
  totalUsed: number;
  annualUsed: number;
  annualQuota: number;
  remainingAnnual: number;
  byType: { type: string; days: number }[];
};

export type StaffViolation = {
  date: string;
  label: string;
};

export type StaffDashboardData = {
  profile: StaffProfile;
  violations: StaffViolation[];
  calendars: {
    year: number;
    month: number;
    days: Record<number, AttendanceDay>;
  }[];
  /** YYYY-MM-DD hari ini (WIB), untuk menandai kalender. */
  today: string;
  leaveSummaries: LeaveYearSummary[];
  lateThisMonth: number;
};

function contractStatusLabel(type: string | undefined): string {
  if (type === "PKWTT") return "tetap";
  if (type === "PKWT") return "kontrak";
  if (type === "MAGANG") return "magang";
  return "aktif";
}

const jakartaDateKey = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(d);

/** Hari izin/cuti disetujui per jenis dalam satu tahun (WIB). Cuti tahunan hanya hari kerja, sama dengan potongan jatahnya. */
export function leaveDaysByType(
  leaves: { leaveType: string; startDate: Date; endDate: Date }[],
  year: number,
  isWorkDay: (day: Date) => boolean
): Map<string, number> {
  const byType = new Map<string, number>();
  for (const leave of leaves) {
    for (const day of iterateJakartaDates(leave.startDate, leave.endDate)) {
      if (isAnnualLeave(leave.leaveType) && !isWorkDay(day)) continue;
      if (jakartaDateKey(day).startsWith(`${year}-`)) {
        byType.set(leave.leaveType, (byType.get(leave.leaveType) ?? 0) + 1);
      }
    }
  }
  return byType;
}

function buildMonthDays(
  year: number,
  month: number,
  attendances: { date: Date; clockInTime: string | null; clockOutTime: string | null; status: AttendanceDay["status"] }[],
  leaves: { leaveType: string; startDate: Date; endDate: Date }[]
): Record<number, AttendanceDay> {
  const prefix = `${year}-${String(month).padStart(2, "0")}-`;
  const days: Record<number, AttendanceDay> = {};
  for (const att of attendances) {
    const key = jakartaDateKey(att.date);
    if (!key.startsWith(prefix)) continue;
    const day = Number(key.slice(8));
    if (!days[day] || att.clockInTime) {
      days[day] = { clockIn: att.clockInTime, clockOut: att.clockOutTime, status: att.status, leave: null };
    }
  }
  for (const leave of leaves) {
    for (const d of iterateJakartaDates(leave.startDate, leave.endDate)) {
      const key = jakartaDateKey(d);
      if (!key.startsWith(prefix)) continue;
      const day = Number(key.slice(8));
      days[day] = { ...(days[day] ?? { clockIn: null, clockOut: null, status: null }), leave: leave.leaveType };
    }
  }
  return days;
}

function dedupeViolations(
  violations: { date: Date; status: string }[]
): StaffViolation[] {
  const seen = new Set<string>();
  const result: StaffViolation[] = [];
  for (const v of violations) {
    const date = v.date.toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" });
    const key = `${date}:${v.status}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      date,
      label: v.status === "TERLAMBAT" ? "Terlambat" : "Alpha",
    });
  }
  return result;
}

/** Data kartu profil (dipakai di Dashboard dan halaman Profil). */
export async function buildStaffProfile(nik: string): Promise<StaffProfile> {
  const user = await prisma.user.findUnique({
    where: { nik },
    select: {
      nik: true,
      name: true,
      jobTitle: true,
      company: true,
      joinDate: true,
      birthDate: true,
      phone: true,
      homeAddress: true,
      avatarPath: true,
      supervisor: { select: { name: true } },
      department: { select: { name: true } },
      contracts: {
        where: { status: "ACTIVE" },
        orderBy: { startDate: "desc" },
        take: 1,
        select: { type: true },
      },
    },
  });
  if (!user) {
    throw new Error("User not found");
  }
  const personal = serializeUserProfile(user);
  return {
    nik: user.nik,
    name: user.name,
    department: user.department?.name ?? null,
    jobTitle: formatJobTitle(user.jobTitle),
    status: contractStatusLabel(user.contracts[0]?.type),
    avatarUrl: avatarUrl(user.avatarPath),
    details: [
      { label: "Perusahaan", value: user.company },
      { label: "Atasan", value: user.supervisor?.name ?? null },
      { label: "Tanggal bergabung", value: personal.joinDate && formatDateId(personal.joinDate) },
      { label: "Tanggal lahir", value: personal.birthDate && formatDateId(personal.birthDate) },
      { label: "No. HP", value: personal.phone },
      { label: "Alamat", value: personal.homeAddress },
    ],
  };
}

export async function buildStaffDashboardData(nik: string): Promise<StaffDashboardData> {
  const now = new Date();
  const currentYear = Number(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric" }).format(now)
  );
  const currentMonth = Number(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", month: "2-digit" }).format(now)
  );

  const prevMonth = currentMonth === 1 ? 12 : currentMonth - 1;
  const prevYear = currentMonth === 1 ? currentYear - 1 : currentYear;

  const monthRanges = [
    { year: currentYear, month: currentMonth },
    { year: prevYear, month: prevMonth },
  ];

  const rangeStart = getCalendarMonthRange(prevYear, prevMonth).start;
  const rangeEnd = getCalendarMonthRange(currentYear, currentMonth).end;

  const [annual, profile, attendances, leaves, violations] = await Promise.all([
    loadAnnualLeave(nik),
    buildStaffProfile(nik),
    prisma.attendance.findMany({
      where: {
        userId: nik,
        date: { gte: rangeStart, lte: rangeEnd },
      },
      select: { date: true, clockInTime: true, clockOutTime: true, status: true },
      orderBy: { date: "asc" },
    }),
    prisma.leaveRequest.findMany({
      where: {
        userId: nik,
        approvalStatus: "APPROVED",
      },
      select: { leaveType: true, startDate: true, endDate: true },
    }),
    prisma.attendance.findMany({
      where: {
        userId: nik,
        status: { in: ["TERLAMBAT", "ALPHA"] },
        date: { gte: rangeStart, lte: rangeEnd },
      },
      select: { date: true, status: true },
      orderBy: { date: "desc" },
      take: 8,
    }),
  ]);

  const calendars = monthRanges.map(({ year, month }) => ({
    year,
    month,
    days: buildMonthDays(year, month, attendances, leaves),
  }));

  const leaveSummaries: LeaveYearSummary[] = [currentYear, currentYear - 1].map((year) => {
    const byType = leaveDaysByType(leaves, year, annual.isWorkDay);
    const annualUsed = annual.used.get(year) ?? 0;
    return {
      year,
      totalUsed: [...byType.values()].reduce((a, b) => a + b, 0),
      annualUsed,
      annualQuota: annual.quota,
      remainingAnnual: Math.max(0, annual.quota - annualUsed),
      byType: [...byType].map(([type, days]) => ({ type, days })).sort((a, b) => b.days - a.days),
    };
  });

  return {
    profile,
    violations: dedupeViolations(violations),
    calendars,
    today: jakartaDateKey(now),
    leaveSummaries,
    lateThisMonth: (() => {
      const { start, end } = getCalendarMonthRange(currentYear, currentMonth);
      return attendances.filter((a) => a.status === "TERLAMBAT" && a.date >= start && a.date <= end).length;
    })(),
  };
}
