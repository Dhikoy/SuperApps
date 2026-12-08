import { describe, expect, it } from "vitest";
import { matchesSearch } from "@/lib/search-match";

describe("matchesSearch", () => {
  const row = "02202600000001  Putu Hadi Purnama Jati  PT BCI  Direktur";
  it("kosong cocok semua", () => expect(matchesSearch(row, "  ")).toBe(true));
  it("tidak peka huruf besar & urutan kata", () => expect(matchesSearch(row, "jati PUTU")).toBe(true));
  it("semua kata harus ada", () => expect(matchesSearch(row, "putu keuangan")).toBe(false));
  it("cari NIK sebagian", () => expect(matchesSearch(row, "2026000")).toBe(true));
  it("abaikan aksen", () => expect(matchesSearch("José Café", "jose cafe")).toBe(true));
});
