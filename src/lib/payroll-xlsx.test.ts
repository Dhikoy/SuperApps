import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { buildPayrollLineItem } from "@/lib/payroll";
import { paidDays, payrollXlsx } from "@/lib/payroll-xlsx";

const hadir = (n: number) => Array.from({ length: n }, () => ({ status: "HADIR" }));
const base = { userId: "a", periodDays: 30, restDays: 8, overtimes: [] };

describe("payrollXlsx", () => {
  const items = [
    buildPayrollLineItem({
      ...base, nik: "2", name: "Budi", company: "LBB", gajiPokok: 2_600_000, attendances: [], restDays: 4,
      adjustment: { allowance: 0, mealAllowance: 0, deduction: 0, note: null, workDaysOverride: 13 },
    }),
    buildPayrollLineItem({
      ...base, nik: "1", name: "Ani", company: "BCI", gajiPokok: 5_000_000, attendances: hadir(20),
      overtimes: [{ hours: 3, type: "WEEKDAY" }, { hours: 2.5, type: "HOLIDAY" }],
      adjustment: { allowance: 150_000, mealAllowance: 0, deduction: 75_000, note: "kasbon" },
      ptkpStatus: "TK/0",
    }),
    buildPayrollLineItem({ ...base, nik: "3", name: "Cici", company: "BCI", gajiPokok: 3_000_000, attendances: hadir(5), noAbsenceCut: true }),
    buildPayrollLineItem({ ...base, nik: "4", name: "Dodi", company: "BCI", gajiPokok: 0, attendances: [] }),
  ];

  it("kolom finance dan rumusnya menghasilkan total yang sama dengan web", async () => {
    const people = new Map([["1", { jobTitle: "Staff", bankAccount: "0012345678901234567" }]]);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await payrollXlsx(items, { year: 2026, month: 12, label: "Desember" }, people)) as never);
    const ws = wb.getWorksheet("PAYROLL")!;
    const num = (cell: string) => Number(ws.getCell(cell).result ?? ws.getCell(cell).value ?? 0);

    // Urut PT lalu nama: Ani, Cici, Dodi, Budi
    expect([4, 5, 6, 7].map((r) => ws.getCell(`D${r}`).value)).toEqual(["Ani", "Cici", "Dodi", "Budi"]);
    for (const [r, nik] of [[4, "1"], [5, "3"], [6, "4"], [7, "2"]] as const) {
      const item = items.find((i) => i.nik === nik)!;
      // Hitung ulang rumus dari isian, seperti Excel
      const [F, G, H, J, K] = ["F", "G", "H", "J", "K"].map((c) => num(c + r));
      const real = G ? Math.round((F / G) * H) : 0;
      const overtime = Math.round((F / 173) * J + (F / 173) * 2 * K);
      const cuts = ["U", "V", "W", "X", "Y"].reduce((s, c) => s + num(c + r), 0);
      expect(num(`I${r}`)).toBe(real);
      expect(num(`T${r}`)).toBe(real + overtime + num(`P${r}`) + num(`Q${r}`) - cuts + num(`S${r}`));
      expect(num(`T${r}`)).toBe(item.totalGaji);
    }
    expect(ws.getCell("Z4").value).toBe("0012345678901234567");
    expect(num("T8")).toBe(items.reduce((s, i) => s + i.totalGaji, 0));
    expect([ws.getCell("D10").value, ws.getCell("D11").value]).toEqual(["Gaji BCI", "Gaji LBB"]);
    expect(num("T10") + num("T11")).toBe(num("T8"));
  });

  it("hari yang dibayar: isian HR apa adanya, bebas potongan absen penuh", () => {
    expect(items.map(paidDays)).toEqual([13, 20, 22, 0]);
  });
});
