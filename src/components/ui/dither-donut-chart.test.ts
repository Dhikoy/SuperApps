import { describe, expect, it } from "vitest";
import { segmentAngles, segmentIndexAt } from "./dither-donut-chart";

describe("dither donut geometry", () => {
  it("membagi lingkaran sesuai nilai, mulai jam 12", () => {
    const [a, b] = segmentAngles([1, 3]);
    expect(a.start).toBeCloseTo(-Math.PI / 2);
    expect(a.end - a.start).toBeCloseTo(Math.PI / 2);
    expect(b.end).toBeCloseTo(Math.PI * 1.5);
  });

  it("menemukan segmen di bawah titik, melewati segmen kosong", () => {
    const values = [1, 0, 3];
    expect(segmentIndexAt(values, 140, 30)).toBe(0); // kanan atas
    expect(segmentIndexAt(values, 30, 100)).toBe(2); // kiri
    expect(segmentIndexAt(values, 100, 100)).toBe(-1); // lubang tengah
    expect(segmentIndexAt([0, 0], 30, 100)).toBe(-1);
  });
});
