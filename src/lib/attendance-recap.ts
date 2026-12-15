/** Rekap presensi untuk grafik Dashboard HR. Murni (tanpa prisma) supaya bisa dipakai di client. */

// Warna lolos uji buta warna & kontras antar-garis di mode terang dan gelap; jangan diganti satu per satu.
export const RECAP_STATUSES = [
  { key: "HADIR", label: "Hadir", color: "#10b981" },
  { key: "TERLAMBAT", label: "Terlambat", color: "#ea7508" },
  { key: "IZIN", label: "Izin / Cuti", color: "#3b82f6" },
  { key: "ALPHA", label: "Alpha", color: "#e11d48" },
] as const;

export type RecapStatus = (typeof RECAP_STATUSES)[number]["key"];
export type RecapCounts = Record<RecapStatus, number>;
/** date = YYYY-MM-DD (WIB) */
export type RecapDay = { date: string } & RecapCounts;
export type RecapMode = "harian" | "bulanan" | "tahunan";

/** Potongan YYYY-MM-DD: `period` = rentang yang dibuka, `bucket` = satu titik di grafik. */
const SLICE: Record<RecapMode, { period: number; bucket: number }> = {
  harian: { period: 7, bucket: 10 },
  bulanan: { period: 4, bucket: 7 },
  tahunan: { period: 0, bucket: 4 },
};

const wibDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" });

function groupCounts<T>(items: T[], keyOf: (item: T) => string, add: (sum: RecapCounts, item: T) => void) {
  const map = new Map<string, RecapCounts>();
  for (const item of items) {
    const key = keyOf(item);
    let sum = map.get(key);
    if (!sum) map.set(key, (sum = { HADIR: 0, TERLAMBAT: 0, IZIN: 0, ALPHA: 0 }));
    add(sum, item);
  }
  return [...map].sort(([a], [b]) => a.localeCompare(b));
}

function addCounts(sum: RecapCounts, day: RecapCounts) {
  for (const { key } of RECAP_STATUSES) sum[key] += day[key];
}

/** Hasil groupBy tanggal+status → satu baris per hari WIB. Hari tanpa catatan (libur) tidak ada di hasil. */
export function toRecapDays(groups: { date: Date; status: RecapStatus; count: number }[]): RecapDay[] {
  return groupCounts(
    groups,
    (g) => wibDate.format(g.date),
    (sum, g) => (sum[g.status] += g.count),
  ).map(([date, counts]) => ({ date, ...counts }));
}

/** Rentang yang punya data, lama → baru ("2026-12" | "2026" | ""). */
export function recapPeriods(days: RecapDay[], mode: RecapMode) {
  return [...new Set(days.map((d) => d.date.slice(0, SLICE[mode].period)))].sort();
}

/** Titik grafik dalam satu rentang. key = "2026-12-15" | "2026-12" | "2026". */
export function recapBuckets(days: RecapDay[], mode: RecapMode, period: string) {
  return groupCounts(
    days.filter((d) => d.date.startsWith(period)),
    (d) => d.date.slice(0, SLICE[mode].bucket),
    addCounts,
  ).map(([key, counts]) => ({ key, ...counts }));
}

export function sumRecap(rows: RecapCounts[]): RecapCounts {
  const sum = { HADIR: 0, TERLAMBAT: 0, IZIN: 0, ALPHA: 0 };
  for (const row of rows) addCounts(sum, row);
  return sum;
}

/** Persen yang masuk kerja (hadir + terlambat) dari semua catatan; null bila kosong. */
export function presenceRate(c: RecapCounts): number | null {
  const total = c.HADIR + c.TERLAMBAT + c.IZIN + c.ALPHA;
  return total ? Math.round(((c.HADIR + c.TERLAMBAT) / total) * 100) : null;
}

/** "2026-12-15" | "2026-12" | "2026" → label Indonesia, pendek untuk sumbu dan panjang untuk tooltip/tabel. */
export function recapLabel(key: string, style: "short" | "long") {
  if (key.length === 4) return key;
  const day = key.length === 10;
  return new Date(`${day ? key : `${key}-01`}T00:00:00Z`).toLocaleDateString("id-ID", {
    timeZone: "UTC",
    month: style,
    ...(day && { day: "numeric" }),
    ...(style === "long" && { year: "numeric", ...(day && { weekday: "long" }) }),
  });
}

/** Batas atas & jarak garis sumbu Y: bilangan bulat, paling banyak 5 jarak. */
export function niceScale(max: number) {
  const pow = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, max) / 5)));
  const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => max / s <= 5) ?? 10 * pow;
  return { step, top: Math.max(step, Math.ceil(max / step) * step) };
}

/** Kurva monoton (Fritsch–Carlson): halus tetapi tidak pernah melewati nilai asli, mis. tidak turun di bawah 0. */
export function monotonePath(points: { x: number; y: number }[]) {
  if (points.length === 0) return "";
  const slope = points.slice(1).map((p, i) => (p.y - points[i].y) / (p.x - points[i].x));
  const tangent = points.map((_, i) => {
    const a = slope[i - 1] ?? slope[i] ?? 0;
    const b = slope[i] ?? a;
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return points.slice(1).reduce((d, p, i) => {
    const prev = points[i];
    const h = (p.x - prev.x) / 3;
    return `${d}C${prev.x + h},${prev.y + tangent[i] * h} ${p.x - h},${p.y - tangent[i + 1] * h} ${p.x},${p.y}`;
  }, `M${points[0].x},${points[0].y}`);
}
