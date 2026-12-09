export const DEFAULT_CLOCK_IN = "09:00";
export const DEFAULT_CLOCK_OUT = "17:00";
export const LATE_TOLERANCE_MINUTES = 30;

/** Parse "HH:MM" ke total menit sejak tengah malam */
export function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/** Format menit ke "HH:MM" */
export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60) % 24;
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Batas akhir masuk masih dianggap tepat waktu (masuk + toleransi) */
export function getOnTimeDeadline(clockIn: string, toleranceMinutes = LATE_TOLERANCE_MINUTES): string {
  return minutesToTime(timeToMinutes(clockIn) + toleranceMinutes);
}

/** Clock in sampai sekian jam sebelum jam masuk masih dihitung datang lebih awal. */
export const EARLY_WINDOW_MINUTES = 6 * 60;

/**
 * Menit setelah jam masuk (negatif = lebih awal), lintas tengah malam.
 * Contoh shift 22:00: 00:10 → +130 (telat), 10:00 → +720 (bukan "lebih awal" 12 jam).
 */
export function minutesAfterShiftStart(actualClockIn: string, standardClockIn: string): number {
  const diff = timeToMinutes(actualClockIn) - timeToMinutes(standardClockIn);
  return ((((diff + EARLY_WINDOW_MINUTES) % 1440) + 1440) % 1440) - EARLY_WINDOW_MINUTES;
}

/**
 * Terlambat jika clock in LEBIH dari batas toleransi.
 * Contoh: masuk 09:00, toleransi 30 menit → 09:00–09:30 hadir, 09:31 telat.
 * Shift malam ikut benar: masuk 22:00, clock in 00:10 atau 10:00 → telat.
 */
export function isClockInLate(
  actualClockIn: string,
  standardClockIn = DEFAULT_CLOCK_IN,
  toleranceMinutes = LATE_TOLERANCE_MINUTES
): boolean {
  return minutesAfterShiftStart(actualClockIn, standardClockIn) > toleranceMinutes;
}

export function resolveAttendanceStatus(
  actualClockIn: string,
  standardClockIn = DEFAULT_CLOCK_IN
): "HADIR" | "TERLAMBAT" {
  return isClockInLate(actualClockIn, standardClockIn) ? "TERLAMBAT" : "HADIR";
}
