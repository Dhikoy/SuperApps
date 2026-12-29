import { describe, expect, it } from "vitest";
import { salaryAt, salaryHistory } from "@/lib/salary";
import { getPeriodRange } from "@/lib/period";

const from = (year: number, month: number) => getPeriodRange(year, month).start;
const at = (year: number, month: number) => getPeriodRange(year, month).end;

describe("gaji per periode", () => {
  // Naik di Januari 2027, dijadwalkan naik lagi Maret; Januari sempat salah ketik lalu dikoreksi
  const rows = [
    { gajiPokok: 7, effectiveFrom: from(2027, 3) },
    { gajiPokok: 6, effectiveFrom: from(2027, 1) },
    { gajiPokok: 60, effectiveFrom: from(2027, 1) },
    { gajiPokok: 5, effectiveFrom: from(2026, 10) },
  ];

  it("kenaikan tidak mengubah periode sebelumnya", () => {
    expect([salaryAt(rows, at(2026, 12)), salaryAt(rows, at(2027, 1)), salaryAt(rows, at(2027, 2)), salaryAt(rows, at(2027, 3))]).toEqual([5, 6, 6, 7]);
  });

  it("sebelum gaji pertama berlaku memakai gaji pertama; belum diisi = 0", () => {
    expect(salaryAt(rows, at(2026, 5))).toBe(5);
    expect(salaryAt(rows.slice(1, 3), at(2026, 12))).toBe(6);
    expect(salaryAt([], at(2027, 1))).toBe(0);
  });

  it("riwayat menyembunyikan gaji yang sudah dikoreksi", () => {
    expect(salaryHistory(rows).map((r) => r.gajiPokok)).toEqual([7, 6, 5]);
  });
});
