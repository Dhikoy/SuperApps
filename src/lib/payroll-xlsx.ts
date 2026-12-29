import ExcelJS from "exceljs";
import { OVERTIME_DIVISOR, type DeductionKey, type PayrollLineItem } from "@/lib/payroll";

/** Kolom A–T sama urutan dan rumusnya dengan sheet PAYROLL finance; U ke kanan rincian tambahan dari web. */
const COLUMNS: [header: string, width: number][] = [
  ["No", 5],
  ["Periode (Bln-Thn)", 12],
  ["PT", 9],
  ["Nama Karyawan", 30],
  ["Jabatan", 24],
  ["Gaji Pokok", 14],
  ["Hari Kerja", 8],
  ["Jumlah Hari Kerja (sesuaikan)", 13],
  ["Estimasi Gaji Real", 15],
  ["Jumlah Lembur Hari Biasa", 11],
  ["Jumlah Lembur Hari Libur", 11],
  ["Tarif Lembur Hari Biasa", 13],
  ["Tarif Lembur Hari Libur", 13],
  ["Lemburan Biasa", 13],
  ["Lemburan Hari Libur", 13],
  ["Insentif/Tunjangan", 14],
  ["Uang makan (Bakso Malang)", 14],
  ["Potongan", 13],
  ["Biaya Admin (Online)", 11],
  ["Total Diterima", 16],
  ["BPJS Kesehatan", 13],
  ["BPJS Ketenagakerjaan", 15],
  ["PPh 21", 12],
  ["Penalti", 12],
  ["Potongan Lain", 13],
  ["No. Rekening", 26],
  ["Status", 13],
];
const DEDUCTION_COLUMNS: DeductionKey[] = ["bpjsKes", "bpjsTk", "pph21", "penalty", "manual"];
const FIRST_ROW = 4;
const MONEY = "#,##0";

const APPROVAL_LABEL = { APPROVED: "Disetujui", CHANGED: "Berubah", PENDING: "Belum disetujui" } as const;

export type PayrollXlsxPerson = { jobTitle: string | null; bankAccount: string | null };

/** Hari yang dibayar: hari masuk + libur dibayar, atau penuh bila tidak dipotong absen. */
export function paidDays(item: PayrollLineItem) {
  if (item.extraPay > 0) return item.workDays.used;
  const cut = item.deductions.some((d) => d.key === "absence" && !d.waived);
  return item.standardWorkDays - (cut ? item.absence.days : 0);
}

export async function payrollXlsx(
  items: PayrollLineItem[],
  period: { year: number; month: number; label: string },
  people: Map<string, PayrollXlsxPerson>
) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("PAYROLL", { views: [{ state: "frozen", xSplit: 4, ySplit: FIRST_ROW - 1 }] });
  ws.columns = COLUMNS.map(([, width]) => ({ width }));

  ws.getCell("A1").value = `PAYROLL — ${period.label}`;
  ws.getCell("A1").font = { bold: true, size: 14 };
  ws.getCell("A2").value =
    "Dari SuperApps BCI. Kolom A–T mengikuti format finance; Potongan = jumlah kolom U–Y. Jumlah hari sudah termasuk libur yang dibayar.";
  ws.getCell("A2").font = { color: { argb: "FF64748B" } };

  const header = ws.getRow(FIRST_ROW - 1);
  header.values = COLUMNS.map(([label]) => label);
  header.font = { bold: true };
  header.height = 45;
  header.eachCell((cell) => {
    cell.alignment = { wrapText: true, vertical: "middle", horizontal: "center" };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
    cell.border = { bottom: { style: "thin", color: { argb: "FFCBD5E1" } } };
  });

  const sorted = [...items].sort(
    (a, b) => (a.company ?? "").localeCompare(b.company ?? "") || a.name.localeCompare(b.name)
  );
  // Rumus ditulis bersama hasilnya, supaya angka tetap tampil di aplikasi yang tidak menghitung ulang (mis. pratinjau HP)
  sorted.forEach((item, i) => {
    const r = FIRST_ROW + i;
    const person = people.get(item.nik);
    const weekdayRate = item.policy?.overtimeWeekday ?? 1;
    const holidayRate = item.policy?.overtimeHoliday ?? 2;
    const hourly = item.gajiPokok / OVERTIME_DIVISOR;
    const cuts = DEDUCTION_COLUMNS.map((key) => item.deductions.find((d) => d.key === key && !d.waived)?.amount ?? 0);
    ws.getRow(r).values = [
      i + 1,
      new Date(Date.UTC(period.year, period.month - 1, 1)),
      item.company ?? "-",
      item.name,
      person?.jobTitle ?? "",
      item.gajiPokok,
      item.standardWorkDays,
      paidDays(item),
      { formula: `IF(G${r}=0,0,ROUND(F${r}/G${r}*H${r},0))`, result: item.standardWorkDays ? item.gajiPeriod : 0 },
      item.overtime.weekdayHours,
      item.overtime.holidayHours,
      { formula: `F${r}/${OVERTIME_DIVISOR}*${weekdayRate}`, result: hourly * weekdayRate },
      { formula: `F${r}/${OVERTIME_DIVISOR}*${holidayRate}`, result: hourly * holidayRate },
      { formula: `J${r}*L${r}`, result: item.overtime.weekdayHours * hourly * weekdayRate },
      { formula: `K${r}*M${r}`, result: item.overtime.holidayHours * hourly * holidayRate },
      item.adjustment.allowance,
      item.adjustment.mealAllowance,
      { formula: `SUM(U${r}:Y${r})`, result: cuts.reduce((a, b) => a + b, 0) },
      item.adminFee,
      { formula: `I${r}+ROUND(N${r}+O${r},0)+P${r}+Q${r}-R${r}+S${r}`, result: item.totalGaji },
      ...cuts,
      person?.bankAccount ?? "",
      APPROVAL_LABEL[item.approval.status],
    ];
  });

  const last = FIRST_ROW + sorted.length - 1;
  const totalRow = last + 1;
  const sum = (col: string) => {
    let result = 0;
    for (let r = FIRST_ROW; r <= last; r++) {
      const v = ws.getCell(`${col}${r}`).value;
      result += Number(v && typeof v === "object" && "result" in v ? v.result : v) || 0;
    }
    return { formula: `SUM(${col}${FIRST_ROW}:${col}${last})`, result };
  };
  if (sorted.length) {
    ws.getCell(`D${totalRow}`).value = "TOTAL PAYROLL";
    for (const col of ["I", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y"]) {
      ws.getCell(`${col}${totalRow}`).value = sum(col);
    }
    ws.getRow(totalRow).font = { bold: true };

    [...new Set(sorted.map((i) => i.company ?? "-"))].forEach((company, i) => {
      const r = totalRow + 2 + i;
      ws.getCell(`D${r}`).value = `Gaji ${company}`;
      ws.getCell(`T${r}`).value = {
        formula: `SUMIF(C${FIRST_ROW}:C${last},"${company.replace(/"/g, '""')}",T${FIRST_ROW}:T${last})`,
        result: sorted.filter((s) => (s.company ?? "-") === company).reduce((a, s) => a + s.totalGaji, 0),
      };
      ws.getRow(r).font = { bold: true };
    });
  }

  ws.getColumn("B").numFmt = "mmm-yy";
  for (const col of ["F", "I", "L", "M", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y"]) {
    ws.getColumn(col).numFmt = MONEY;
  }
  // Nomor rekening tetap teks, supaya angka 0 di depan dan digit panjang tidak berubah
  ws.getColumn("Z").numFmt = "@";
  return Buffer.from(await wb.xlsx.writeBuffer());
}
