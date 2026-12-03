import { describe, expect, it } from "vitest";
import { leaveDayCount, needsDoctorNote } from "@/lib/leave-shared";

describe("needsDoctorNote", () => {
  it("requires a doctor's note only for izin/sakit longer than 3 days", () => {
    expect(leaveDayCount("2026-12-01", "2026-12-03")).toBe(3);
    expect(needsDoctorNote("Sakit", "2026-12-01", "2026-12-03")).toBe(false);
    expect(needsDoctorNote("Sakit", "2026-12-01", "2026-12-04")).toBe(true);
    expect(needsDoctorNote("Izin Terlambat", new Date("2026-12-01"), new Date("2026-12-05"))).toBe(true);
    expect(needsDoctorNote("Cuti Tahunan", "2026-12-01", "2026-12-10")).toBe(false);
  });
});
