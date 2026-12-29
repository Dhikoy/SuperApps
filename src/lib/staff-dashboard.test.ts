import { describe, expect, it } from "vitest";
import { leaveDaysByType } from "@/lib/staff-dashboard";

const d = (s: string) => new Date(`${s}T00:00:00+07:00`);

describe("leaveDaysByType", () => {
  it("Sabtu, Minggu, dan tanggal merah tidak ikut hitungan cuti tahunan", () => {
    const libur = new Set(["2026-12-25", "2026-12-26", "2026-12-27"]);
    const leaves = ["Cuti Tahunan", "Sakit"].map((leaveType) => ({ leaveType, startDate: d("2026-12-24"), endDate: d("2026-12-28") }));
    const byType = leaveDaysByType(leaves, 2026, (day) => !libur.has(new Date(day.getTime() + 7 * 3_600_000).toISOString().slice(0, 10)));
    expect(Object.fromEntries(byType)).toEqual({ "Cuti Tahunan": 2, Sakit: 5 });
  });

  it("menghitung hari per jenis dan memotong di batas tahun", () => {
    const byType = leaveDaysByType(
      [
        { leaveType: "Cuti Tahunan", startDate: d("2025-12-30"), endDate: d("2026-01-02") },
        { leaveType: "Sakit", startDate: d("2026-03-10"), endDate: d("2026-03-11") },
        { leaveType: "Cuti Tahunan", startDate: d("2026-05-05"), endDate: d("2026-05-05") },
      ],
      2026,
      () => true
    );
    expect(Object.fromEntries(byType)).toEqual({ "Cuti Tahunan": 3, Sakit: 2 });
  });
});
