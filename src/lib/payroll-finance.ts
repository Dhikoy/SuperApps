import { prisma } from "@/lib/prisma";
import type { DeductionKey } from "@/lib/payroll";
import { loadPayrollItems } from "@/lib/payroll-data";
import { calcBpjsContribution } from "@/lib/bpjs";
import {
  assertAccount,
  EMPTY_PAYROLL_BREAKDOWN,
  payrollNetPay,
  syncPayrollJournal,
  type PayrollBreakdown,
} from "@/lib/accounting/journal";

export async function calculatePayrollTotal(year: number, month: number, company?: string) {
  const items = await loadPayrollItems(year, month, { company });
  const totalAmount = items.reduce((s, i) => s + i.totalGaji, 0);
  const penaltyWarnings = items
    .filter((item) => item.penalty.warning)
    .map((item) => `${item.name}: ${item.penalty.warning}`);

  const breakdown: PayrollBreakdown = { ...EMPTY_PAYROLL_BREAKDOWN };
  for (const item of items) {
    const applied = (key: DeductionKey) => item.deductions.find((d) => d.key === key && !d.waived)?.amount ?? 0;
    if (item.calculationMode === "DAILY") breakdown.dailyWage += item.gajiPeriod;
    else breakdown.salary += item.gajiPeriod;
    breakdown.overtime += item.overtime.tunjanganLembur;
    breakdown.allowance += item.adjustment.allowance + item.adjustment.mealAllowance;
    breakdown.adminFee += item.adminFee;
    breakdown.penalty += applied("penalty");
    breakdown.deduction += applied("manual");
    breakdown.bpjsKesEmployee += applied("bpjsKes");
    breakdown.bpjsTkEmployee += applied("bpjsTk");
    breakdown.pph21 += applied("pph21");
    // Iuran BPJS bagian perusahaan tetap dibebankan untuk peserta terdaftar
    const enrollment = item.bpjsRates;
    if (enrollment && item.gajiPokok > 0) {
      const bpjs = calcBpjsContribution(item.gajiPokok, enrollment);
      if (enrollment.bpjsKes?.trim()) breakdown.bpjsKesEmployer += bpjs.kesEmployer;
      if (enrollment.bpjsTk?.trim()) breakdown.bpjsTkEmployer += bpjs.tkEmployer;
    }
  }

  return { items, totalAmount, employeeCount: items.length, penaltyWarnings, breakdown };
}

export async function postPayrollToFinance(
  year: number,
  month: number,
  company: string,
  postedBy: string,
  cashAccountInput?: string | null
) {
  const { items, totalAmount, employeeCount, penaltyWarnings, breakdown } = await calculatePayrollTotal(year, month, company);
  // BPJS karyawan & PPh 21 sudah masuk rincian potongan tiap karyawan, jadi selalu ditahan
  const withholding = true;

  if (totalAmount <= 0) {
    throw new Error("Total payroll 0 — set gaji pokok karyawan terlebih dahulu");
  }
  const unapproved = items.filter((i) => i.gajiPokok > 0 && i.approval.status !== "APPROVED");
  if (unapproved.length) {
    const names = unapproved.slice(0, 5).map((i) => i.name).join(", ");
    throw new Error(
      `${unapproved.length} karyawan belum disetujui atau berubah sejak disetujui (${names}${unapproved.length > 5 ? ", …" : ""}). Cek preview lalu setujui dulu.`
    );
  }

  const conflict = await prisma.payrollPosting.findFirst({
    where: { year, month, ...(company === "ALL" ? { company: { not: "ALL" } } : { company: "ALL" }) },
    select: { company: true },
  });
  if (conflict) {
    throw new Error(
      company === "ALL"
        ? `Periode ini sudah diposting per perusahaan (${conflict.company}) — posting ALL akan menghitung gaji dua kali`
        : "Periode ini sudah diposting untuk ALL — posting per perusahaan akan menghitung gaji dua kali"
    );
  }

  const data = { totalAmount, employeeCount, postedBy, withholding, breakdown: JSON.stringify(breakdown) };
  const posting = await prisma.$transaction(async (tx) => {
    const cashAccount = await assertAccount(tx, cashAccountInput, { label: "Dibayar dari", cash: true });
    const row = await tx.payrollPosting.upsert({
      where: { year_month_company: { year, month, company } },
      create: { year, month, company, cashAccount, ...data },
      update: { ...data, postedAt: new Date(), ...(cashAccount ? { cashAccount } : {}) },
    });
    await syncPayrollJournal(tx, row.id);
    return row;
  });
  return { posting, penaltyWarnings, breakdown, netPay: payrollNetPay(breakdown, withholding) };
}
