/** Pure leave helpers — safe for client components (no Prisma). */

export const CUTI_WITH_ATASAN = [
  "Cuti Tahunan",
  "Cuti Melahirkan",
  "Cuti Penting",
] as const;

export const HRD_ONLY_LEAVE = ["Sakit", "Izin Terlambat"] as const;

export function requiresAtasanApprovalSync(leaveType: string) {
  return CUTI_WITH_ATASAN.includes(leaveType as (typeof CUTI_WITH_ATASAN)[number]);
}

export function getApprovalFlowLabel(leaveType: string, requiresAtasan = requiresAtasanApprovalSync(leaveType)) {
  if (requiresAtasan) {
    return "Karyawan → Atasan → HRD";
  }
  return "Karyawan → HRD";
}

export function getNextApprovalStageSync(
  leaveType: string,
  currentStatus: string,
  needsAtasan = requiresAtasanApprovalSync(leaveType)
): "atasan" | "hrd" | "done" | "rejected" {
  if (currentStatus === "REJECTED" || currentStatus === "APPROVED") return "done";
  if (needsAtasan) {
    if (currentStatus === "PENDING") return "atasan";
    if (currentStatus === "ATASAN_APPROVED") return "hrd";
  } else if (currentStatus === "PENDING") {
    return "hrd";
  }
  return "done";
}

/** Jumlah hari kalender (inklusif) dari tanggal "YYYY-MM-DD" atau Date. */
export function leaveDayCount(start: string | Date, end: string | Date) {
  const day = (v: string | Date) => Date.parse(typeof v === "string" ? v.slice(0, 10) : v.toISOString().slice(0, 10));
  const diff = (day(end) - day(start)) / 86_400_000;
  return Number.isFinite(diff) ? diff + 1 : 0;
}

export const ANNUAL_LEAVE_TYPES = ["Cuti Tahunan", "cuti tahunan"];
export const isAnnualLeave = (type: string) => ANNUAL_LEAVE_TYPES.includes(type);

/** Pesan kesalahan rentang tanggal cuti; null bila benar. */
export function leaveRangeError(start: string | Date, end: string | Date) {
  const days = leaveDayCount(start, end);
  if (days < 1) return "Tanggal cuti tidak valid: tanggal selesai tidak boleh sebelum tanggal mulai";
  return days > 366 ? "Rentang cuti paling lama 1 tahun" : null;
}

/** Izin/sakit lebih dari 3 hari wajib surat keterangan dokter (unggah, atau kirim langsung ke HRD). */
export function needsDoctorNote(leaveType: string, start: string | Date, end: string | Date) {
  return /sakit|izin/i.test(leaveType) && leaveDayCount(start, end) > 3;
}
