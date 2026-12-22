import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/lib/auth";
import { hasPermission, type Role } from "@/lib/roles";
import { buildDailyAttendanceReport } from "@/lib/daily-attendance-report";
import { getCalendarMonthRange } from "@/lib/period";
import { getDefaultPolicy } from "@/lib/payroll-policy";
import { getJakartaTodayEnd, getJakartaTodayStart } from "@/lib/timezone";
import { isWorkDay } from "@/lib/workdays";
import { timeToMinutes } from "@/lib/attendance-time";

export type Period = { year: number; month: number };

const TOP = 10;
const canSeeAll = (session: SessionUser) => hasPermission(session.role, "attendance:view");
const periodLabel = ({ year, month }: Period) =>
  new Date(Date.UTC(year, month - 1, 15)).toLocaleDateString("id-ID", { month: "long", year: "numeric" });
const dayLabel = (date: Date) =>
  date.toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short" });

/** Menit telat dari jam masuk dibanding jam shift; 0 bila datanya tidak lengkap. */
export function lateMinutes(clockIn: string | null, standardClockIn: string | null | undefined) {
  if (!clockIn || !standardClockIn) return 0;
  return Math.max(0, timeToMinutes(clockIn) - timeToMinutes(standardClockIn));
}

type PersonRow = { userId: string; name: string; company: string | null; minutes?: number; date?: Date };
export type PersonTally = { name: string; company: string | null; count: number; minutes: number; dates: Date[] };

/** Hitung per orang, urut dari yang paling sering lalu paling lama. */
export function tallyByPerson(rows: PersonRow[]): PersonTally[] {
  const byUser = new Map<string, PersonTally>();
  for (const row of rows) {
    const t = byUser.get(row.userId) ?? { name: row.name, company: row.company, count: 0, minutes: 0, dates: [] };
    t.count += 1;
    t.minutes += row.minutes ?? 0;
    if (row.date) t.dates.push(row.date);
    byUser.set(row.userId, t);
  }
  return [...byUser.values()].sort((a, b) => b.count - a.count || b.minutes - a.minutes || a.name.localeCompare(b.name));
}

const formatMinutes = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} jam ${m % 60} mnt` : `${m} mnt`);

function monthRange(period: Period) {
  return getCalendarMonthRange(period.year, period.month);
}

/** Siapa yang wajib absen hari ini tapi belum clock in (tidak cuti/izin, hari kerja PT-nya). */
export async function answerBelumAbsen(session: SessionUser) {
  const today = getJakartaTodayStart();
  if (!canSeeAll(session)) {
    const own = await prisma.attendance.findUnique({ where: { userId_date: { userId: session.nik, date: today } } });
    return own?.clockInTime
      ? `Anda sudah clock in hari ini pukul ${own.clockInTime} (${own.status}).`
      : "Anda belum absen hari ini. Buka menu Clock In untuk presensi.";
  }

  const holiday = await prisma.publicHoliday.findFirst({
    where: { date: { gte: today, lte: getJakartaTodayEnd() } },
  });
  if (holiday) return `Hari ini libur nasional (${holiday.name}), tidak ada kewajiban absen.`;

  const [report, users, policies] = await Promise.all([
    buildDailyAttendanceReport(new Date()),
    prisma.user.findMany({ select: { nik: true, role: true } }),
    prisma.payrollPolicy.findMany({ select: { company: true, workDaysPattern: true } }),
  ]);
  const roleOf = new Map(users.map((u) => [u.nik, u.role as Role]));
  const patternOf = (company: string | null) =>
    (policies.find((p) => p.company === company)?.workDaysPattern ??
      (company ? getDefaultPolicy(company)?.workDaysPattern : null) ??
      "MON_FRI") as "MON_FRI" | "MON_SUN";

  const missing = report.rows.filter(
    (r) =>
      r.status === "BELUM_ABSEN" &&
      hasPermission(roleOf.get(r.nik) ?? "STAFF", "attendance:clock") &&
      isWorkDay(today, patternOf(r.company), new Set())
  );
  const s = report.summary;
  const summary =
    `Hadir ${s.hadir} · Telat ${s.terlambat} · Izin/cuti ${s.izin} · Belum absen ${missing.length}` +
    (s.bebasAbsen ? ` · Bebas absen ${s.bebasAbsen}` : "");
  if (missing.length === 0) return `Semua karyawan yang wajib masuk hari ini sudah absen.\n${summary}`;

  const byCompany = new Map<string, string[]>();
  for (const r of missing) byCompany.set(r.company ?? "-", [...(byCompany.get(r.company ?? "-") ?? []), r.name]);
  const lines = [...byCompany.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([company, names]) => `${company} (${names.length}): ${names.join(", ")}`);
  return `Belum absen hari ini — ${missing.length} orang:\n${lines.join("\n")}\n\n${summary}`;
}

/** Sudah clock in hari ini tapi belum clock out. */
export async function answerBelumPulang(session: SessionUser) {
  const all = canSeeAll(session);
  const rows = await prisma.attendance.findMany({
    where: {
      date: getJakartaTodayStart(),
      clockInTime: { not: null },
      clockOutTime: null,
      ...(all ? {} : { userId: session.nik }),
    },
    include: { user: { select: { name: true, company: true } } },
    orderBy: { clockInTime: "asc" },
  });
  if (!all) {
    return rows.length
      ? `Anda belum clock out hari ini (masuk ${rows[0].clockInTime}).`
      : "Tidak ada clock out yang tertunda untuk Anda hari ini.";
  }
  if (rows.length === 0) return "Semua yang sudah masuk hari ini juga sudah clock out.";
  const list = rows.map((r) => `${r.user.name} (${r.user.company ?? "-"}) masuk ${r.clockInTime}`);
  return `Belum clock out hari ini — ${rows.length} orang:\n${list.join("\n")}`;
}

/** Peringkat paling sering telat dalam sebulan, dengan total menit telat. */
export async function answerTelat(session: SessionUser, period: Period) {
  if (!canSeeAll(session)) return answerRekapSaya(session, period);
  const { start, end } = monthRange(period);
  const rows = await prisma.attendance.findMany({
    where: { date: { gte: start, lte: end }, status: "TERLAMBAT" },
    include: {
      user: { select: { name: true, company: true, workSchedule: { select: { standardClockIn: true } } } },
      jamKerja: { select: { standardClockIn: true } },
    },
  });
  if (rows.length === 0) return `Tidak ada yang telat pada ${periodLabel(period)}.`;

  const ranked = tallyByPerson(
    rows.map((r) => ({
      userId: r.userId,
      name: r.user.name,
      company: r.user.company,
      minutes: lateMinutes(r.clockInTime, r.jamKerja?.standardClockIn ?? r.user.workSchedule?.standardClockIn),
    }))
  );
  const list = ranked
    .slice(0, TOP)
    .map((t, i) => `${i + 1}. ${t.name} (${t.company ?? "-"}) — ${t.count}× telat, total ${formatMinutes(t.minutes)}`);
  const more = ranked.length > TOP ? `\n…dan ${ranked.length - TOP} orang lainnya.` : "";
  return `Paling sering telat — ${periodLabel(period)}:\n${list.join("\n")}${more}\n\nTotal ${rows.length} kali telat oleh ${ranked.length} orang.`;
}

/** Siapa saja yang alpha dalam sebulan, beserta tanggalnya. */
export async function answerAlpha(session: SessionUser, period: Period) {
  if (!canSeeAll(session)) return answerRekapSaya(session, period);
  const { start, end } = monthRange(period);
  const rows = await prisma.attendance.findMany({
    where: { date: { gte: start, lte: end }, status: "ALPHA" },
    include: { user: { select: { name: true, company: true } } },
    orderBy: { date: "asc" },
  });
  if (rows.length === 0) return `Tidak ada yang alpha pada ${periodLabel(period)}.`;

  const ranked = tallyByPerson(
    rows.map((r) => ({ userId: r.userId, name: r.user.name, company: r.user.company, date: r.date }))
  );
  const list = ranked
    .slice(0, TOP * 2)
    .map((t, i) => `${i + 1}. ${t.name} (${t.company ?? "-"}) — ${t.count}× (${t.dates.map(dayLabel).join(", ")})`);
  return `Alpha — ${periodLabel(period)}:\n${list.join("\n")}\n\nTotal ${rows.length} hari alpha oleh ${ranked.length} orang.`;
}

/** Ringkasan presensi milik penanya sendiri dalam sebulan. */
export async function answerRekapSaya(session: SessionUser, period: Period) {
  if (!hasPermission(session.role, "attendance:clock")) return "Akun Anda tidak memakai presensi.";
  const { start, end } = monthRange(period);
  const rows = await prisma.attendance.findMany({
    where: { userId: session.nik, date: { gte: start, lte: end } },
    include: {
      jamKerja: { select: { standardClockIn: true } },
      user: { select: { workSchedule: { select: { standardClockIn: true } } } },
    },
  });
  if (rows.length === 0) return `Belum ada data presensi Anda pada ${periodLabel(period)}.`;

  const count = (status: string) => rows.filter((r) => r.status === status).length;
  const late = rows.filter((r) => r.status === "TERLAMBAT");
  const lateTotal = late.reduce(
    (sum, r) => sum + lateMinutes(r.clockInTime, r.jamKerja?.standardClockIn ?? r.user.workSchedule?.standardClockIn),
    0
  );
  const alphaDates = rows.filter((r) => r.status === "ALPHA").map((r) => dayLabel(r.date));
  return [
    `Rekap presensi Anda — ${periodLabel(period)}:`,
    `Hadir tepat waktu: ${count("HADIR")} hari`,
    `Telat: ${late.length} kali${late.length ? ` (total ${formatMinutes(lateTotal)})` : ""}`,
    `Izin/cuti: ${count("IZIN")} hari`,
    `Alpha: ${alphaDates.length} hari${alphaDates.length ? ` (${alphaDates.join(", ")})` : ""}`,
  ].join("\n");
}
