import { describe, expect, it } from "vitest";
import { summarizeByCategory } from "@/lib/asset-category";
import { labelCodes } from "@/lib/print-asset-labels";

describe("labelCodes", () => {
  it("numbers non-device copies but gives a device one code only", () => {
    expect(labelCodes({ name: "Kursi", serialNumber: "BCI-INV-032", quantity: 3, category: "Furnitur" })).toEqual([
      "BCI-INV-032/1",
      "BCI-INV-032/2",
      "BCI-INV-032/3",
    ]);
    expect(labelCodes({ name: "Laptop", serialNumber: "BCI-INV-001", quantity: 2, category: "Perangkat Elektronik" })).toEqual([
      "BCI-INV-001",
    ]);
    expect(labelCodes({ name: "Meja", serialNumber: "X", quantity: 1, category: null })).toEqual(["X"]);
  });
});

describe("summarizeByCategory", () => {
  it("counts items and units, standard categories first", () => {
    expect(
      summarizeByCategory([
        { category: "Asset Ruko", quantity: 5 },
        { category: "Furnitur", quantity: 9 },
        { category: "Perangkat Elektronik", quantity: 1 },
        { category: "Furnitur", quantity: 2 },
        { category: null, quantity: 1 },
      ])
    ).toEqual([
      { category: "Perangkat Elektronik", items: 1, units: 1 },
      { category: "Furnitur", items: 2, units: 11 },
      { category: "Asset Ruko", items: 1, units: 5 },
      { category: "Tanpa kategori", items: 1, units: 1 },
    ]);
  });
});
