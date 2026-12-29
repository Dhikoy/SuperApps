/** Terbaru dulu; dua gaji untuk periode yang sama: yang terakhir disimpan (koreksi) yang dipakai. */
export const SALARY_ORDER = [{ effectiveFrom: "desc" }, { createdAt: "desc" }] as const;

type SalaryRow = { gajiPokok: number; effectiveFrom: Date };

/**
 * Gaji pokok yang berlaku pada tanggal itu. `rows` harus urut SALARY_ORDER.
 * Sebelum gaji pertama berlaku, dipakai gaji pertama supaya karyawan tidak terhitung Rp0.
 */
export function salaryAt(rows: SalaryRow[], date: Date): number {
  const first = rows.at(-1);
  if (!first) return 0;
  const until = date > first.effectiveFrom ? date : first.effectiveFrom;
  return rows.find((row) => row.effectiveFrom <= until)!.gajiPokok;
}

/** Riwayat untuk ditampilkan: gaji yang sudah dikoreksi di periode yang sama tidak ikut. */
export function salaryHistory(rows: SalaryRow[]) {
  return rows
    .filter((row, i) => i === 0 || row.effectiveFrom.getTime() !== rows[i - 1].effectiveFrom.getTime())
    .map((row) => ({ gajiPokok: row.gajiPokok, effectiveFrom: row.effectiveFrom.toISOString() }));
}
