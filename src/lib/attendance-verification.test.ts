import { describe, expect, it } from "vitest";
import {
  formatAttendanceChange,
  isAttendanceVerifier,
  parseAttendanceChange,
  parseAttendanceEdit,
  parseClockTime,
  parseCorrectionRequest,
} from "@/lib/attendance-verification";

describe("isAttendanceVerifier", () => {
  it("allows only Super Admin and HRD", () => {
    const roles = ["SUPER_ADMIN", "ADMIN", "DIREKSI", "HRD", "KEUANGAN", "LEAD", "STAFF", "IT"] as const;
    expect(roles.filter(isAttendanceVerifier)).toEqual(["SUPER_ADMIN", "HRD"]);
  });
});

describe("parseClockTime", () => {
  it("pads the hour and rejects times that do not exist", () => {
    expect(parseClockTime(" 9:15 ")).toBe("09:15");
    expect(parseClockTime("23:59")).toBe("23:59");
    for (const bad of ["25:99", "24:00", "09:60", "9:5", "0915", "-", ""]) {
      expect(parseClockTime(bad)).toBeNull();
    }
  });
});

describe("parseAttendanceChange", () => {
  it("reads back what formatAttendanceChange wrote", () => {
    const before = { clockInTime: "09:55", clockOutTime: null, status: "TERLAMBAT" };
    const after = { clockInTime: "09:00", clockOutTime: "17:00", status: "HADIR" };
    expect(parseAttendanceChange(formatAttendanceChange(before, after))).toEqual({ before, after });
    expect(parseAttendanceChange(formatAttendanceChange(null, after))?.before).toEqual({
      clockInTime: null,
      clockOutTime: null,
      status: null,
    });
  });

  it("ignores other audit text", () => {
    expect(parseAttendanceChange("ada cctv")).toBeNull();
    expect(parseAttendanceChange(null)).toBeNull();
  });
});

describe("parseAttendanceEdit", () => {
  const current = { clockInTime: "09:45", clockOutTime: null, status: "TERLAMBAT" };
  const edit = { clockIn: "08:55", clockOut: "", status: "HADIR", note: "Lupa absen, cek CCTV" };

  it("keeps only the times that change", () => {
    expect(parseAttendanceEdit(edit, current)).toEqual({
      data: {
        requestedClockIn: "08:55",
        requestedClockOut: null,
        requestedStatus: "HADIR",
        reason: "Lupa absen, cek CCTV",
      },
    });
    expect(parseAttendanceEdit({ ...edit, clockIn: "09:45" }, current)).toMatchObject({
      data: { requestedClockIn: null, requestedStatus: "HADIR" },
    });
  });

  it("rejects bad times, unknown status, missing note and no-op edits", () => {
    for (const bad of [
      { ...edit, clockIn: "24:00" },
      { ...edit, clockOut: "8:5" },
      { ...edit, status: "BOLOS" },
      { ...edit, note: "  " },
      { ...edit, clockIn: 855 },
      { ...edit, clockIn: "09:45", status: "TERLAMBAT" },
    ]) {
      expect("error" in parseAttendanceEdit(bad, current)).toBe(true);
    }
  });

  it("requires a clock in for Hadir and Terlambat", () => {
    const alpha = { clockInTime: null, clockOutTime: null, status: "ALPHA" };
    expect("error" in parseAttendanceEdit({ ...edit, clockIn: "" }, alpha)).toBe(true);
    expect("data" in parseAttendanceEdit({ ...edit, clockIn: "", status: "IZIN" }, alpha)).toBe(true);
  });
});

describe("parseCorrectionRequest", () => {
  const late = { clockInTime: "09:45", status: "TERLAMBAT" };
  const body = { clockIn: "08:55", reason: "Lupa absen" };

  it("accepts a different clock in with a reason", () => {
    expect(parseCorrectionRequest(body, late)).toEqual({ data: { requestedClockIn: "08:55", reason: "Lupa absen" } });
    expect("data" in parseCorrectionRequest(body, { clockInTime: null, status: "ALPHA" })).toBe(true);
  });

  it("rejects bad input and statuses that need no correction", () => {
    for (const bad of [
      { ...body, clockIn: "" },
      { ...body, clockIn: "25:00" },
      { ...body, clockIn: null },
      { ...body, clockIn: "09:45" },
      { ...body, reason: "  " },
      { ...body, reason: "x".repeat(501) },
    ]) {
      expect("error" in parseCorrectionRequest(bad, late)).toBe(true);
    }
    expect("error" in parseCorrectionRequest(body, { clockInTime: "09:45", status: "HADIR" })).toBe(true);
    expect("error" in parseCorrectionRequest(body, { clockInTime: null, status: "IZIN" })).toBe(true);
  });
});
