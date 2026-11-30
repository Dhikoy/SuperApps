import path from "path";
import { describe, expect, it } from "vitest";
import { resolveSelfiePath } from "@/lib/selfie-storage";

describe("resolveSelfiePath", () => {
  it("resolves <nik>/<file> inside the selfie folder", () => {
    const root = path.join(process.cwd(), "data", "selfies");
    expect(resolveSelfiePath("/api/selfies/0520/2026-11-20-in.jpg")).toBe(
      path.join(root, "0520", "2026-11-20-in.jpg")
    );
    expect(resolveSelfiePath("/api/selfies/0520/bukti-1a2b-3c.webp")).not.toBeNull();
  });

  it("refuses paths that leave the owner's folder", () => {
    for (const bad of [
      "0520/../0120/2026-11-20-in.jpg",
      "0520/..\\0120\\2026-11-20-in.jpg",
      "0520/../../../.env",
      "../selfies-lain/x.jpg",
      "0520/x.svg",
      "2026-11-20-in.jpg",
    ]) {
      expect(resolveSelfiePath(`/api/selfies/${bad}`)).toBeNull();
    }
  });
});
