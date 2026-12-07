import { describe, expect, it } from "vitest";
import { summarizeAttendance, buildPayrollLineItem, standardWorkDaysFor, PAYROLL_ADMIN_FEE } from "@/lib/payroll";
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

  it("standard work days: 31→22, 30→21, Feb→20, LBB 26", () => {
    const bci = getDefaultPolicy("BCI")!;
    expect(standardWorkDaysFor(bci, 31)).toBe(22);
    expect(standardWorkDaysFor(bci, 30)).toBe(21);
    expect(standardWorkDaysFor(bci, 28)).toBe(20);
    expect(standardWorkDaysFor(getDefaultPolicy("LBB")!, 30)).toBe(26);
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
    expect(item.workDays).toEqual({ auto: 10, used: 22, manual: true });
    expect(item.totalDeductions).toBe(0);
  });

  it("LBB daily pays extra days above 26", () => {
    const item = buildPayrollLineItem({ ...base, company: "LBB", gajiPokok: 2_600_000, attendances: hadir(28) });
    expect(item.extraPay).toBe(200_000);
    expect(item.totalGaji).toBe(2_800_000 + PAYROLL_ADMIN_FEE);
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
