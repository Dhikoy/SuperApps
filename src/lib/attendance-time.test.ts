import { describe, expect, it } from "vitest";
import { resolveAttendanceStatus } from "@/lib/attendance-time";

describe("resolveAttendanceStatus", () => {
  it("shift pagi 09:00: toleransi 30 menit", () => {
    expect(resolveAttendanceStatus("08:00", "09:00")).toBe("HADIR");
    expect(resolveAttendanceStatus("09:30", "09:00")).toBe("HADIR");
    expect(resolveAttendanceStatus("09:31", "09:00")).toBe("TERLAMBAT");
    expect(resolveAttendanceStatus("10:00", "09:00")).toBe("TERLAMBAT");
    expect(resolveAttendanceStatus("21:00", "09:00")).toBe("TERLAMBAT");
  });

  it("shift malam 22:00: jam pagi/siang dan lewat tengah malam = terlambat", () => {
    expect(resolveAttendanceStatus("21:45", "22:00")).toBe("HADIR");
    expect(resolveAttendanceStatus("22:30", "22:00")).toBe("HADIR");
    expect(resolveAttendanceStatus("00:10", "22:00")).toBe("TERLAMBAT");
    expect(resolveAttendanceStatus("10:00", "22:00")).toBe("TERLAMBAT");
  });

  it("shift dini 06:00: clock in sebelum tengah malam = lebih awal", () => {
    expect(resolveAttendanceStatus("00:30", "06:00")).toBe("HADIR");
    expect(resolveAttendanceStatus("06:31", "06:00")).toBe("TERLAMBAT");
  });

  it("shift siang 14:00 (BCG 3): datang 10:00 masih lebih awal", () => {
    expect(resolveAttendanceStatus("10:00", "14:00")).toBe("HADIR");
  });
});
