import type { PayrollCalculationMode, OvertimeType } from "@/generated/prisma/client";
import { getPeriodRange } from "@/lib/period";
import { formatWorkDays, getDefaultPolicy, type PayrollPolicyConfig } from "@/lib/payroll-policy";
import { isNationalHoliday, toDateKey } from "@/lib/holidays";
import { resolvePenaltyDeduction, type PenaltyPayrollResult, type PenaltyPayrollState } from "@/lib/penalty";
import { calcBpjsContribution, type BpjsRates } from "@/lib/bpjs";
import { calcPph21Monthly } from "@/lib/pph21";
import { isWorkDay, iterateJakartaDates, rollingRestDays } from "@/lib/workdays";

/** Biaya transfer gaji (online), ditanggung perusahaan: ditambahkan ke gaji. */
export const PAYROLL_ADMIN_FEE = 2_500;
/** Tarif lembur per jam = gaji pokok ÷ 173 (semua PT, sesuai format HR). */
export const OVERTIME_DIVISOR = 173;
/** Uang makan karyawan BMCG: Rp400.000 untuk 26 hari masuk, dibayar per hari masuk. */
export const BMCG_MEAL = { amount: 400_000, days: 26 };

export const DEDUCTION_KEYS = ["absence", "bpjsKes", "bpjsTk", "pph21", "penalty", "manual"] as const;
export type DeductionKey = (typeof DEDUCTION_KEYS)[number];

export type PayrollDeduction = {
  key: DeductionKey;
  label: string;
  amount: number;
  /** Dinyatakan tidak valid oleh HR: tampil di preview, tidak mengurangi gaji */
  waived: boolean;
  detail: string | null;
};

export type PayrollApproval = {
  status: "PENDING" | "APPROVED" | "CHANGED";
  by: string | null;
  at: string | null;
};

export type AttendanceSummary = {
  totalHadir: number;
  totalTerlambat: number;
  totalMasuk: number;
  hariKerjaAktual: number;
};

export type OvertimeSummary = {
  totalHours: number;
  weekdayHours: number;
  holidayHours: number;
  tunjanganLembur: number;
};

export type PayrollLineItem = {
  nik: string;
  name: string;
  userId: string;
  company: string | null;
  gajiPokok: number;
  policy: PayrollPolicyConfig | null;
  attendance: AttendanceSummary;
  overtime: OvertimeSummary;
  tarifDasar: number;
  gajiPeriod: number;
  penalty: PenaltyPayrollResult;
  /** mealAllowance di sini sudah termasuk uang makan BMCG otomatis (lihat `meal`) */
  adjustment: PayrollAdjustmentAmounts;
  /** Uang makan BMCG: `auto` dipakai kecuali HR mengisi nominal manual */
  meal: { bmcg: boolean; days: number; auto: number; manual: boolean };
  /** Hari kerja standar: 22 untuk 5 hari kerja, 26 untuk 6 hari/shift */
  standardWorkDays: number;
  /** Hari masuk: otomatis dari presensi, atau diisi manual HR. paidOff = tanggal merah/periode pendek yang tetap dibayar (hanya hitungan otomatis) */
  workDays: { auto: number; used: number; manual: boolean; paidOff: number };
  absence: { days: number; dailyRate: number; exempt: boolean; dates: { date: string; status: string }[] };
  /** Upah harian untuk hari masuk di atas standar; hanya payroll lama yang sudah disetujui */
  extraPay: number;
  adminFee: number;
  /** Total sebelum potongan */
  grossPay: number;
  deductions: PayrollDeduction[];
  /** Potongan yang berlaku (tanpa yang dibatalkan HR) */
  totalDeductions: number;
  /** Gaji diterima = grossPay − totalDeductions */
  totalGaji: number;
  approval: PayrollApproval;
  calculationMode: PayrollCalculationMode | null;
};

export type PayrollAdjustmentAmounts = {
  allowance: number;
  mealAllowance: number;
  deduction: number;
  note: string | null;
  workDaysOverride?: number | null;
  waived?: DeductionKey[];
  approvedTotal?: number | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  bmcgMeal?: boolean;
};

export const EMPTY_ADJUSTMENT: PayrollAdjustmentAmounts = {
  allowance: 0,
  mealAllowance: 0,
  deduction: 0,
  note: null,
};

export function parseWaived(raw: string | null | undefined): DeductionKey[] {
  return (raw ?? "").split(",").filter((k): k is DeductionKey => (DEDUCTION_KEYS as readonly string[]).includes(k));
}

/** Aturan lama (31 hari → 22, 30 → 21, Februari → 20). Hanya untuk payroll yang sudah disetujui dengan aturan itu. */
export function legacyStandardWorkDays(policy: PayrollPolicyConfig, periodDays: number) {
  if (policy.workDaysPattern !== "MON_FRI") return policy.standardWorkDays;
  return periodDays >= 31 ? 22 : periodDays === 30 ? 21 : 20;
}

/**
 * Hari libur dalam satu periode. 5 hari kerja: Sabtu, Minggu, dan tanggal merah. 6 hari kerja: libur mingguan
 * bergilir; `presentDates` mulai dari Senin minggu pertama, supaya libur sebelum periode tidak dihitung lagi.
 */
export function countRestDays(
  period: { start: Date; end: Date },
  policy: PayrollPolicyConfig,
  presentDates: Date[],
  holidayDates: Set<string>
) {
  if (policy.workDaysPattern === "MON_FRI") {
    const holidays = policy.useNationalHoliday ? holidayDates : new Set<string>();
    return iterateJakartaDates(period.start, period.end).filter((day) => !isWorkDay(day, "MON_FRI", holidays)).length;
  }
  const present = new Set(presentDates.map(toDateKey));
  const first = toDateKey(period.start);
  return [...rollingRestDays(period, "MON_SUN", (day) => !present.has(toDateKey(day)))].filter((key) => key >= first).length;
}

export function summarizeAttendance(
  records: { status: string }[]
): AttendanceSummary {
  const totalHadir = records.filter((a) => a.status === "HADIR").length;
  const totalTerlambat = records.filter((a) => a.status === "TERLAMBAT").length;
  return {
    totalHadir,
    totalTerlambat,
    totalMasuk: records.length,
    hariKerjaAktual: totalHadir + totalTerlambat,
  };
}

export function calcOvertimePay(
  gajiPokok: number,
  policy: PayrollPolicyConfig,
  entries: { hours: number; type: OvertimeType }[]
): OvertimeSummary {
  const hourlyRate = gajiPokok / policy.salaryDivisor;
  let weekdayHours = 0;
  let holidayHours = 0;
  let tunjanganLembur = 0;

  for (const entry of entries) {
    if (entry.type === "HOLIDAY") {
      holidayHours += entry.hours;
      tunjanganLembur += hourlyRate * (policy.overtimeHoliday ?? 2) * entry.hours;
    } else {
      weekdayHours += entry.hours;
      tunjanganLembur += hourlyRate * (policy.overtimeWeekday ?? 1) * entry.hours;
    }
  }

  return {
    totalHours: weekdayHours + holidayHours,
    weekdayHours,
    holidayHours,
    tunjanganLembur: Math.round(tunjanganLembur),
  };
}

export const isOvertimeType = (value: unknown): value is OvertimeType => value === "WEEKDAY" || value === "HOLIDAY";

export function resolveOvertimeType(
  date: Date,
  holidayDates: Set<string>,
  explicit?: OvertimeType
): OvertimeType {
  if (explicit) return explicit;
  return isNationalHoliday(date, holidayDates) ? "HOLIDAY" : "WEEKDAY";
}

export function buildPayrollLineItem(input: {
  nik: string;
  name: string;
  userId: string;
  company: string | null;
  gajiPokok: number;
  attendances: { status: string; date?: Date }[];
  overtimes: { hours: number; type: OvertimeType }[];
  /** Panjang periode cut-off (hari) */
  periodDays: number;
  /** Hari libur di periode ini (lihat countRestDays); null = aturan lama */
  restDays?: number | null;
  /** Baru bergabung di tengah periode: dibayar per hari masuk, libur tidak ikut dibayar */
  joinedMidPeriod?: boolean;
  policyOverride?: PayrollPolicyConfig | null;
  penalty?: PenaltyPayrollState | null;
  adjustment?: PayrollAdjustmentAmounts | null;
  /** HR memilih karyawan ini tidak dipotong karena hari tidak masuk */
  noAbsenceCut?: boolean;
  /** Ditandai HR kerja di BMCG: uang makan otomatis */
  bmcgMeal?: boolean;
  bpjs?: (BpjsRates & { bpjsKes: string | null; bpjsTk: string | null }) | null;
  ptkpStatus?: string | null;
}): PayrollLineItem {
  const policy = input.policyOverride ?? getDefaultPolicy(input.company);
  const attendance = summarizeAttendance(input.attendances);
  const penalty = resolvePenaltyDeduction(input.penalty);
  const saved = input.adjustment ?? EMPTY_ADJUSTMENT;
  const waived = new Set(saved.waived ?? []);
  const hasSalary = Boolean(policy) && input.gajiPokok > 0;
  const gajiPokok = hasSalary ? input.gajiPokok : 0;

  const legacy = input.restDays == null;
  const standard = !hasSalary ? 0 : !legacy ? policy!.standardWorkDays : legacyStandardWorkDays(policy!, input.periodDays);
  const manual = saved.workDaysOverride != null;
  const days = manual ? saved.workDaysOverride! : attendance.hariKerjaAktual;
  // Format finance: gaji pokok ÷ 22 (6 hari kerja ÷ 26) × hari masuk, paling banyak 22/26 hari
  const used = legacy ? days : Math.min(days, standard);
  // Isian HR dibayar apa adanya. Hitungan otomatis: hari kerja periode ini kurang dari standar (tanggal merah/periode pendek): masuk penuh tetap dibayar penuh.
  // Sebanding hari masuk, supaya karyawan baru/jarang masuk tidak dapat hari gratis.
  const gap =
    legacy || manual || input.joinedMidPeriod ? 0 : Math.max(0, standard - (input.periodDays - input.restDays!));
  const paidOff = Math.max(0, Math.min(standard - used, Math.round((gap * used) / (standard - gap || 1))));
  const dailyRate = standard ? gajiPokok / standard : 0;
  const missingDays = Math.max(0, standard - used - paidOff);
  const workDays = { auto: attendance.hariKerjaAktual, used, manual, paidOff };
  const extraPay = legacy && policy?.calculationMode === "DAILY" ? Math.round(dailyRate * Math.max(0, used - standard)) : 0;

  // Payroll yang sudah disetujui memakai tanda BMCG saat disetujui, bukan tanda karyawan sekarang
  const bmcg = hasSalary && Boolean(saved.approvedTotal != null ? saved.bmcgMeal : input.bmcgMeal);
  // Tidak dipotong absen (atau potongannya dibatalkan HR) = uang makan juga penuh
  const mealDays = input.noAbsenceCut || waived.has("absence") ? BMCG_MEAL.days : Math.min(used + paidOff, BMCG_MEAL.days);
  const autoMeal = bmcg ? Math.round((BMCG_MEAL.amount / BMCG_MEAL.days) * mealDays) : 0;
  const manualMeal = saved.mealAllowance > 0;
  const adjustment = manualMeal ? saved : { ...saved, mealAllowance: autoMeal };

  const absenceDates = input.attendances
    .filter((a) => a.date && (a.status === "IZIN" || a.status === "ALPHA"))
    .map((a) => ({ date: toDateKey(a.date!), status: a.status }))
    .sort((x, y) => x.date.localeCompare(y.date));

  const overtime = hasSalary
    ? calcOvertimePay(gajiPokok, { ...policy!, salaryDivisor: OVERTIME_DIVISOR }, input.overtimes)
    : { totalHours: 0, weekdayHours: 0, holidayHours: 0, tunjanganLembur: 0 };

  const deductions: PayrollDeduction[] = [];
  const add = (key: DeductionKey, label: string, amount: number, detail: string | null = null) => {
    if (amount > 0) deductions.push({ key, label, amount: Math.round(amount), waived: waived.has(key), detail });
  };
  if (!input.noAbsenceCut) {
    add(
      "absence",
      `Tidak masuk ${missingDays} hari`,
      dailyRate * missingDays,
      `Masuk ${formatWorkDays(workDays, standard)} hari kerja${manual ? " (diisi manual HR)" : ""} × Rp${Math.round(dailyRate).toLocaleString("id-ID")}/hari`
    );
  }
  const absenceCut = deductions.find((d) => d.key === "absence" && !d.waived)?.amount ?? 0;
  const gajiPeriod = Math.round(gajiPokok - absenceCut + extraPay);

  if (hasSalary && input.bpjs) {
    const bpjs = calcBpjsContribution(gajiPokok, input.bpjs);
    if (input.bpjs.bpjsKes?.trim()) add("bpjsKes", "BPJS Kesehatan", bpjs.kesEmployee, `${input.bpjs.kesEmployee}% × gaji pokok`);
    if (input.bpjs.bpjsTk?.trim()) add("bpjsTk", "BPJS Ketenagakerjaan", bpjs.tkEmployee, `${input.bpjs.tkEmployee}% × gaji pokok`);
  }
  const taxable = gajiPeriod + overtime.tunjanganLembur + adjustment.allowance + adjustment.mealAllowance;
  if (input.ptkpStatus && taxable > 0) {
    add("pph21", "PPh 21", calcPph21Monthly(taxable, input.ptkpStatus).pphBulanan, `PTKP ${input.ptkpStatus}`);
  }
  add("penalty", "Potongan penalti", penalty.amount, penalty.slipLabel);
  add("manual", "Potongan lain", adjustment.deduction, adjustment.note);

  const earnings = gajiPokok + extraPay + overtime.tunjanganLembur + adjustment.allowance + adjustment.mealAllowance;
  const totalDeductions = deductions.filter((d) => !d.waived).reduce((sum, d) => sum + d.amount, 0);
  // Tidak ada gaji yang ditransfer = tidak ada biaya transfer
  const adminFee = hasSalary && (legacy || earnings > totalDeductions) ? PAYROLL_ADMIN_FEE : 0;
  const grossPay = earnings + adminFee;
  const totalGaji = Math.round(grossPay - totalDeductions);

  const approval: PayrollApproval =
    adjustment.approvedTotal == null
      ? { status: "PENDING", by: null, at: null }
      : {
          status: Math.abs(adjustment.approvedTotal - totalGaji) < 1 ? "APPROVED" : "CHANGED",
          by: adjustment.approvedBy ?? null,
          at: adjustment.approvedAt ?? null,
        };

  // Payroll yang disetujui dengan aturan lama tetap memakai hitungan lamanya
  if (approval.status === "CHANGED" && !legacy) {
    const before = buildPayrollLineItem({ ...input, restDays: null });
    if (before.approval.status === "APPROVED") return before;
  }

  return {
    nik: input.nik,
    name: input.name,
    userId: input.userId,
    company: input.company,
    gajiPokok: input.gajiPokok,
    policy,
    attendance,
    overtime,
    tarifDasar: Math.round(dailyRate),
    gajiPeriod,
    penalty,
    adjustment,
    meal: { bmcg, days: mealDays, auto: autoMeal, manual: manualMeal },
    standardWorkDays: standard,
    workDays,
    absence: { days: missingDays, dailyRate: Math.round(dailyRate), exempt: Boolean(input.noAbsenceCut), dates: absenceDates },
    extraPay,
    adminFee,
    grossPay,
    deductions,
    totalDeductions,
    totalGaji,
    approval,
    calculationMode: policy?.calculationMode ?? null,
  };
}

export { getPeriodRange, toDateKey };
