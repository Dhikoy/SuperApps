import { describe, expect, it } from "vitest";
import {
  monotonePath,
  niceScale,
  presenceRate,
  recapBuckets,
  recapLabel,
  recapPeriods,
  sumRecap,
  toRecapDays,
} from "./attendance-recap";

// Presensi disimpan 00:00 WIB = 17:00 UTC hari sebelumnya.
const wib = (d: string) => new Date(`${d}T00:00:00+07:00`);
const days = toRecapDays([
  { date: wib("2026-12-01"), status: "HADIR", count: 20 },
  { date: wib("2026-12-01"), status: "ALPHA", count: 5 },
  { date: wib("2026-11-30"), status: "TERLAMBAT", count: 3 },
  { date: wib("2025-12-31"), status: "IZIN", count: 2 },
]);

describe("rekap presensi", () => {
  it("memakai tanggal WIB, urut lama ke baru", () => {
    expect(days.map((d) => d.date)).toEqual(["2025-12-31", "2026-11-30", "2026-12-01"]);
    expect(days[2]).toMatchObject({ HADIR: 20, TERLAMBAT: 0, IZIN: 0, ALPHA: 5 });
  });

  it("mengelompokkan harian, bulanan, dan tahunan", () => {
    expect(recapPeriods(days, "harian")).toEqual(["2025-12", "2026-11", "2026-12"]);
    expect(recapPeriods(days, "tahunan")).toEqual([""]);
    expect(recapBuckets(days, "harian", "2026-12").map((b) => b.key)).toEqual(["2026-12-01"]);
    expect(recapBuckets(days, "bulanan", "2026").map((b) => b.key)).toEqual(["2026-11", "2026-12"]);
    expect(recapBuckets(days, "tahunan", "")).toMatchObject([
      { key: "2025", IZIN: 2 },
      { key: "2026", HADIR: 20, TERLAMBAT: 3, ALPHA: 5 },
    ]);
  });

  it("menghitung tingkat kehadiran", () => {
    expect(presenceRate(sumRecap(days))).toBe(77); // 23 dari 30
    expect(presenceRate(sumRecap([]))).toBeNull();
  });

  it("memberi label tanggal Indonesia", () => {
    expect(recapLabel("2026-12-01", "long")).toBe("Selasa, 1 Desember 2026");
    expect(recapLabel("2026-12-01", "short")).toBe("1 Des");
    expect(recapLabel("2026-12", "long")).toBe("Desember 2026");
    expect(recapLabel("2026", "long")).toBe("2026");
  });

  it("skala sumbu Y bulat dan cukup tinggi", () => {
    for (const max of [0, 1, 4, 7, 23, 34, 61, 680, 8123]) {
      const { step, top } = niceScale(max);
      expect(Number.isInteger(step)).toBe(true);
      expect(top).toBeGreaterThanOrEqual(max);
      expect(top / step).toBeLessThanOrEqual(5);
    }
  });

  it("kurva tidak melewati nilai asli", () => {
    const path = monotonePath([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 50 }, { x: 30, y: 50 }]);
    const ys = [...path.matchAll(/,(-?[\d.]+)/g)].map((m) => Number(m[1]));
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(50);
  });
});
