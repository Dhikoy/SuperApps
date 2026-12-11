import type { Role } from "@/lib/roles";

/** Edit dan persetujuan dari kedua role ini langsung berlaku. */
export function isAttendanceVerifier(role: Role): role is "SUPER_ADMIN" | "HRD" {
  return role === "SUPER_ADMIN" || role === "HRD";
}

export const ATTENDANCE_STATUSES = ["HADIR", "TERLAMBAT", "IZIN", "ALPHA"] as const;
export type AttendanceStatusValue = (typeof ATTENDANCE_STATUSES)[number];

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** "9:15" → "09:15"; null bila bukan jam yang ada. */
export function parseClockTime(text: string) {
  const time = text.trim().padStart(5, "0");
  return TIME.test(time) ? time : null;
}

export function canRequestCorrection(status: string) {
  return status === "TERLAMBAT" || status === "ALPHA";
}

export function parseCorrectionRequest(
  body: { clockIn?: unknown; reason?: unknown },
  current: { clockInTime: string | null; status: string }
) {
  if (!canRequestCorrection(current.status)) {
    return { error: "Hanya presensi Terlambat atau Alpha yang bisa diajukan" };
  }
  const requestedClockIn = typeof body.clockIn === "string" ? parseClockTime(body.clockIn) : null;
  if (!requestedClockIn) return { error: "Jam masuk wajib diisi (HH:MM)" };
  if (requestedClockIn === current.clockInTime) {
    return { error: "Jam masuk sama dengan yang sudah tercatat" };
  }
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (reason.length < 3) return { error: "Alasan wajib diisi" };
  if (reason.length > 500) return { error: "Alasan maksimal 500 karakter" };
  return { data: { requestedClockIn, reason } };
}

type AttendanceValues = { clockInTime: string | null; clockOutTime: string | null; status: string | null };

/** Isi audit log saat koreksi disetujui; dibaca lagi oleh parseAttendanceChange. */
export function formatAttendanceChange(before: AttendanceValues | null, after: AttendanceValues) {
  const change = (a: string | null | undefined, b: string | null) => `${a ?? "-"} → ${b ?? "-"}`;
  return (
    `In ${change(before?.clockInTime, after.clockInTime)}; ` +
    `Out ${change(before?.clockOutTime, after.clockOutTime)}; ` +
    `Status ${change(before?.status, after.status)}`
  );
}

/** null bila teksnya bukan buatan formatAttendanceChange. */
export function parseAttendanceChange(details: string | null) {
  const m = details?.match(/^In (\S+) → (\S+); Out (\S+) → (\S+); Status (\S+) → (\S+)$/);
  if (!m) return null;
  const [inBefore, inAfter, outBefore, outAfter, statusBefore, statusAfter] = m
    .slice(1)
    .map((v) => (v === "-" ? null : v));
  return {
    before: { clockInTime: inBefore, clockOutTime: outBefore, status: statusBefore },
    after: { clockInTime: inAfter, clockOutTime: outAfter, status: statusAfter },
  };
}

export function parseAttendanceEdit(
  body: { clockIn?: unknown; clockOut?: unknown; status?: unknown; note?: unknown },
  current: { clockInTime: string | null; clockOutTime: string | null; status: string }
) {
  for (const time of [body.clockIn, body.clockOut]) {
    if (time && (typeof time !== "string" || !TIME.test(time))) {
      return { error: "Format jam harus HH:MM" };
    }
  }
  const status = ATTENDANCE_STATUSES.find((s) => s === body.status);
  if (!status) return { error: "Status tidak valid" };
  const reason = typeof body.note === "string" ? body.note.trim() : "";
  if (reason.length < 3) return { error: "Catatan verifikasi wajib diisi" };

  const clockIn = (body.clockIn as string) || null;
  const clockOut = (body.clockOut as string) || null;
  const requestedClockIn = clockIn === current.clockInTime ? null : clockIn;
  const requestedClockOut = clockOut === current.clockOutTime ? null : clockOut;

  if ((status === "HADIR" || status === "TERLAMBAT") && !(clockIn ?? current.clockInTime)) {
    return { error: "Clock in wajib diisi untuk status Hadir/Terlambat" };
  }
  if (!requestedClockIn && !requestedClockOut && status === current.status) {
    return { error: "Tidak ada perubahan" };
  }
  return { data: { requestedClockIn, requestedClockOut, requestedStatus: status, reason } };
}
