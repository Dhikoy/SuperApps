import { describe, expect, it } from "vitest";
import { summarizeAttendance, buildPayrollLineItem, countRestDays, legacyStandardWorkDays, PAYROLL_ADMIN_FEE } from "@/lib/payroll";
import { getDefaultPolicy } from "@/lib/payroll-policy";
import { timeToMinutes, resolveAttendanceStatus } from "@/lib/attendance-time";

const hadir = (n: number) => Array.from({ length: n }, () => ({ status: "HADIR" }));
const base = { nik: "1", name: "A", userId: "a", overtimes: [], periodDays: 31 };

describe("payroll", () => {
  it("summarizes attendance correctly", () => {
    const summary = summarizeAttendance([
      { status: "HADIR" },
      { status: "HADIR" },
      { status: "TERLAMBAT" },
      { status: "IZIN" },
      { status: "ALPHA" },
    ]);
    expect(summary.totalHadir).toBe(2);
    expect(summary.totalTerlambat).toBe(1);
    expect(summary.hariKerjaAktual).toBe(3);
  });

  it("aturan lama hari kerja: 31→22, 30→21, Feb→20, LBB 26", () => {
    const bci = getDefaultPolicy("BCI")!;
    expect(legacyStandardWorkDays(bci, 31)).toBe(22);
    expect(legacyStandardWorkDays(bci, 30)).toBe(21);
    expect(legacyStandardWorkDays(bci, 28)).toBe(20);
    expect(legacyStandardWorkDays(getDefaultPolicy("LBB")!, 30)).toBe(26);
  });

  describe("5 hari kerja: 22 hari (26 Nov – 25 Des 2026, Natal hari Jumat)", () => {
    const period = { start: new Date("2026-11-26T00:00:00+07:00"), end: new Date("2026-12-25T23:59:59+07:00") };
    const adj = { allowance: 0, mealAllowance: 0, deduction: 0, note: null };
    const pay = (days: number, extra: object = {}) =>
      buildPayrollLineItem({
        ...base, periodDays: 30, company: "BCI", gajiPokok: 4_400_000, attendances: hadir(days),
        restDays: countRestDays(period, getDefaultPolicy("BCI")!, [], new Set(["2026-12-25"])),
        ...extra,
      });

    it("tanggal merah tidak memotong, tidak masuk dipotong 1/22", () => {
      expect(pay(21).workDays.paidOff).toBe(1);
      expect([pay(21).standardWorkDays, pay(21).totalDeductions]).toEqual([22, 0]);
      expect([pay(22).workDays.paidOff, pay(22).totalDeductions]).toEqual([0, 0]);
      expect(pay(20).totalDeductions).toBe(200_000);
      expect(pay(4).deductions[0]).toMatchObject({ key: "absence", label: "Tidak masuk 18 hari", amount: 3_600_000 });
      expect(pay(0).totalGaji).toBe(0);
    });

    it("isian HR dan karyawan baru dibayar per hari masuk seperti format finance, paling banyak 22", () => {
      const manual = (workDaysOverride: number) => pay(14, { adjustment: { ...adj, workDaysOverride } });
      expect(manual(17).totalGaji).toBe(3_400_000 + PAYROLL_ADMIN_FEE);
      expect([manual(21).totalDeductions, manual(22).totalDeductions]).toEqual([200_000, 0]);
      expect([manual(25).workDays.used, manual(25).totalGaji]).toEqual([22, 4_400_000 + PAYROLL_ADMIN_FEE]);
      expect(pay(17, { joinedMidPeriod: true }).totalDeductions).toBe(1_000_000);
    });

    it("PT baru tanpa aturan sendiri dihitung seperti 5 hari kerja, bukan Rp0", () => {
      const item = pay(0, { company: "ZEN", gajiPokok: 4_500_000, adjustment: { ...adj, workDaysOverride: 4 } });
      expect(item.standardWorkDays).toBe(22);
      expect(item.totalGaji).toBe(4_500_000 - 3_681_818 + PAYROLL_ADMIN_FEE);
      expect(pay(4, { company: null }).totalGaji).toBe(0);
    });

    it("payroll yang disetujui dengan aturan 21 hari tidak berubah", () => {
      const old = pay(19, { restDays: null }).totalGaji;
      const item = pay(19, { adjustment: { ...adj, approvedTotal: old } });
      expect([item.approval.status, item.standardWorkDays, item.totalGaji]).toEqual(["APPROVED", 21, old]);
    });
  });

  it("full attendance: no absence cut, admin fee added", () => {
    const item = buildPayrollLineItem({ ...base, company: "BCI", gajiPokok: 8_800_000, attendances: hadir(22) });
    expect(item.deductions).toEqual([]);
    expect(item.totalGaji).toBe(8_800_000 + PAYROLL_ADMIN_FEE);
  });

  it("cuts missing days, unless exempt or waived", () => {
    const input = { ...base, company: "BCI", gajiPokok: 8_800_000, attendances: hadir(20) };
    const cut = buildPayrollLineItem(input);
    expect(cut.deductions[0]).toMatchObject({ key: "absence", amount: 800_000, waived: false });
    expect(cut.grossPay - cut.totalGaji).toBe(800_000);

    expect(buildPayrollLineItem({ ...input, noAbsenceCut: true }).deductions).toEqual([]);

    const waived = buildPayrollLineItem({
      ...input,
      adjustment: { allowance: 0, mealAllowance: 0, deduction: 0, note: null, waived: ["absence"] },
    });
    expect(waived.deductions[0].waived).toBe(true);
    expect(waived.totalGaji).toBe(8_800_000 + PAYROLL_ADMIN_FEE);
  });

  it("HR override replaces attendance day count", () => {
    const item = buildPayrollLineItem({
      ...base,
      company: "BCI",
      gajiPokok: 8_800_000,
      attendances: hadir(10),
      adjustment: { allowance: 0, mealAllowance: 0, deduction: 0, note: null, workDaysOverride: 22 },
    });
    expect(item.workDays).toEqual({ auto: 10, used: 22, manual: true, paidOff: 0 });
    expect(item.totalDeductions).toBe(0);
  });

  it("LBB paling banyak 26 hari; upah hari lebih hanya untuk payroll lama yang sudah disetujui", () => {
    const item = buildPayrollLineItem({ ...base, company: "LBB", gajiPokok: 2_600_000, attendances: hadir(28) });
    expect(item.extraPay).toBe(200_000);
    expect(item.totalGaji).toBe(2_800_000 + PAYROLL_ADMIN_FEE);
    const now = buildPayrollLineItem({ ...base, company: "LBB", gajiPokok: 2_600_000, attendances: hadir(28), restDays: 4 });
    expect([now.workDays.used, now.totalGaji]).toEqual([26, 2_600_000 + PAYROLL_ADMIN_FEE]);
  });

  it("uang makan BMCG: 400rb per 26 hari, dipotong per hari tidak masuk", () => {
    const input = { ...base, company: "LBB", gajiPokok: 2_600_000, bmcgMeal: true };
    const meal = (extra: object) => buildPayrollLineItem({ ...input, attendances: hadir(26), ...extra });
    const adj = { allowance: 0, mealAllowance: 0, deduction: 0, note: null };

    expect(meal({}).adjustment.mealAllowance).toBe(400_000);
    expect(meal({}).totalGaji).toBe(3_000_000 + PAYROLL_ADMIN_FEE);
    expect(meal({ attendances: hadir(25) }).adjustment.mealAllowance).toBe(384_615);
    expect(meal({ attendances: [] }).adjustment.mealAllowance).toBe(0);
    expect(meal({ attendances: hadir(28) }).adjustment.mealAllowance).toBe(400_000);
    expect(meal({ bmcgMeal: false }).adjustment.mealAllowance).toBe(0);
    expect(meal({ attendances: hadir(20), noAbsenceCut: true }).adjustment.mealAllowance).toBe(400_000);
    // Isian manual HR menggantikan hitungan otomatis
    expect(meal({ adjustment: { ...adj, mealAllowance: 250_000 } }).adjustment.mealAllowance).toBe(250_000);
  });

  describe("6 hari kerja, periode pendek (26 Feb – 25 Mar 2027, 28 hari)", () => {
    const at = (day: string) => new Date(`${day}T00:00:00+07:00`);
    const period = { start: at("2027-02-26"), end: at("2027-03-25") };
    // Senin 22 Feb – Kamis 25 Mar; libur tiap Rabu
    const days = Array.from({ length: 32 }, (_, i) => new Date(at("2027-02-22").getTime() + i * 86_400_000));
    const shift = (off: number[]) => days.filter((d) => !off.includes(d.getTime()));
    const wednesdays = ["2027-02-24", "2027-03-03", "2027-03-10", "2027-03-17", "2027-03-24"].map((d) => at(d).getTime());
    const pay = (present: Date[], extra: object = {}) =>
      buildPayrollLineItem({
        ...base, periodDays: 28, company: "LBB", gajiPokok: 2_600_000, bmcgMeal: true,
        attendances: present.filter((d) => d >= period.start).map((date) => ({ status: "HADIR", date })),
        restDays: countRestDays(period, getDefaultPolicy("LBB")!, present, new Set()),
        ...extra,
      });
    const adj = { allowance: 0, mealAllowance: 0, deduction: 0, note: null };

    it("masuk penuh dibayar penuh, bolos sehari dipotong 1/26", () => {
      const full = pay(shift(wednesdays));
      expect([full.workDays.used, full.workDays.paidOff, full.standardWorkDays, full.meal.days]).toEqual([24, 2, 26, 26]);
      expect(full.totalGaji).toBe(3_000_000 + PAYROLL_ADMIN_FEE);

      const absent = pay(shift([...wednesdays, at("2027-03-12").getTime()]));
      expect(absent.deductions[0]).toMatchObject({ key: "absence", amount: 100_000 });
      expect(absent.adjustment.mealAllowance).toBe(384_615);
    });

    it("tidak masuk sama sekali atau baru bergabung tidak dapat hari gratis", () => {
      expect(pay([]).totalGaji).toBe(0);
      expect(pay(days.slice(-5)).totalGaji).toBe(500_000 + 76_923 + PAYROLL_ADMIN_FEE);
    });

    it("isian manual HR dibayar apa adanya dari 26", () => {
      expect(pay([], { adjustment: { ...adj, workDaysOverride: 24 } }).totalDeductions).toBe(200_000);
      expect(pay([], { adjustment: { ...adj, workDaysOverride: 26 } }).totalDeductions).toBe(0);
    });

    it("payroll yang sudah disetujui dengan hitungan lama tidak berubah", () => {
      const old = pay(shift(wednesdays), { restDays: null }).totalGaji;
      const item = pay(shift(wednesdays), { adjustment: { ...adj, approvedTotal: old, bmcgMeal: true } });
      expect([item.approval.status, item.totalGaji]).toEqual(["APPROVED", old]);
    });
  });

  it("payroll yang sudah disetujui tidak ikut berubah saat tanda BMCG diganti", () => {
    const adj = { allowance: 0, mealAllowance: 0, deduction: 0, note: null };
    const input = { ...base, company: "LBB", gajiPokok: 2_600_000, attendances: hadir(26) };
    const before = buildPayrollLineItem(input).totalGaji;
    const marked = buildPayrollLineItem({ ...input, bmcgMeal: true, adjustment: { ...adj, approvedTotal: before, bmcgMeal: false } });
    expect(marked.approval.status).toBe("APPROVED");

    const withMeal = buildPayrollLineItem({ ...input, bmcgMeal: true }).totalGaji;
    const unmarked = buildPayrollLineItem({ ...input, bmcgMeal: false, adjustment: { ...adj, approvedTotal: withMeal, bmcgMeal: true } });
    expect(unmarked.approval.status).toBe("APPROVED");
  });

  it("approval: pending, approved, changed", () => {
    const input = { ...base, company: "BCI", gajiPokok: 8_800_000, attendances: hadir(22) };
    const adj = (approvedTotal: number | null) => ({ allowance: 0, mealAllowance: 0, deduction: 0, note: null, approvedTotal });
    expect(buildPayrollLineItem(input).approval.status).toBe("PENDING");
    const total = buildPayrollLineItem(input).totalGaji;
    expect(buildPayrollLineItem({ ...input, adjustment: adj(total) }).approval.status).toBe("APPROVED");
    expect(buildPayrollLineItem({ ...input, adjustment: adj(total - 1000) }).approval.status).toBe("CHANGED");
  });
});

describe("attendance-time", () => {
  it("detects late clock in", () => {
    expect(resolveAttendanceStatus("09:35", "09:00")).toBe("TERLAMBAT");
    expect(resolveAttendanceStatus("08:55", "09:00")).toBe("HADIR");
  });

  it("parses time to minutes", () => {
    expect(timeToMinutes("09:30")).toBe(570);
  });
});
