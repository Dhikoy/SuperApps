import { describe, expect, it } from "vitest";
import { leaveDaysByType } from "@/lib/staff-dashboard";

const d = (s: string) => new Date(`${s}T00:00:00+07:00`);

describe("leaveDaysByType", () => {
  it("menghitung hari per jenis dan memotong di batas tahun", () => {
    const byType = leaveDaysByType(
      [
        { leaveType: "Cuti Tahunan", startDate: d("2025-12-30"), endDate: d("2026-01-02") },
        { leaveType: "Sakit", startDate: d("2026-03-10"), endDate: d("2026-03-11") },
        { leaveType: "Cuti Tahunan", startDate: d("2026-05-05"), endDate: d("2026-05-05") },
      ],
      2026
    );
    expect(Object.fromEntries(byType)).toEqual({ "Cuti Tahunan": 3, Sakit: 2 });
  });
});
