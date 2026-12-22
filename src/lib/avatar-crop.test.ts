import { describe, expect, it } from "vitest";
import { clampOffset, cropSource } from "./avatar-crop";

const img = { width: 1200, height: 800 };

describe("crop foto profil", () => {
  it("tanpa geser & zoom mengambil persegi di tengah", () => {
    expect(cropSource(img, 256, 1, { x: 0, y: 0 })).toEqual({ x: 200, y: 0, side: 800 });
  });

  it("geseran berlebihan berhenti di tepi foto", () => {
    const right = clampOffset(img, 256, 1, { x: 9999, y: 50 });
    expect(right.y).toBeCloseTo(0);
    expect(cropSource(img, 256, 1, right).x).toBeCloseTo(0);

    const corner = cropSource(img, 256, 2, clampOffset(img, 256, 2, { x: -9999, y: -9999 }));
    expect(corner.side).toBeCloseTo(400);
    expect(corner.x).toBeCloseTo(800);
    expect(corner.y).toBeCloseTo(400);
  });
});
