import { describe, expect, it } from "vitest";
import { formatArchiveNumber, normalizeArchiveNumber } from "@/lib/archive";

describe("archive numbering", () => {
  it("formats like 086/INV/PIC/XII/2026", () => {
    expect(formatArchiveNumber({ sequence: 86, category: "inv", company: "pic", date: new Date(2026, 11, 7) })).toBe(
      "086/INV/PIC/XII/2026"
    );
  });

  it("validates manual numbers", () => {
    expect(normalizeArchiveNumber(" 12/sk/bci/iii/2025 ")).toBe("12/SK/BCI/III/2025");
    expect(normalizeArchiveNumber("<script>")).toBeNull();
    expect(normalizeArchiveNumber("1")).toBeNull();
  });
});
