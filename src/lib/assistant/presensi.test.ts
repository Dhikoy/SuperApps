import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

const { detectPresensiIntent, findPeriod } = await import("@/lib/assistant/answer");
const { lateMinutes, tallyByPerson } = await import("@/lib/assistant/presensi");

describe("detectPresensiIntent", () => {
  it.each([
    ["siapa yang belum absen hari ini?", "belum-absen"],
    ["yang belum clock in siapa", "belum-absen"],
    ["siapa belum masuk", "belum-absen"],
    ["siapa yang belum clock out", "belum-pulang"],
    ["belum pulang siapa saja", "belum-pulang"],
    ["siapa paling sering telat bulan ini", "telat"],
    ["ranking terlambat november", "telat"],
    ["siapa yang alpha bulan lalu", "alpha"],
    ["berapa kali saya telat bulan ini", "rekap-saya"],
    ["rekap presensi saya", "rekap-saya"],
    ["aku alpha berapa kali", "rekap-saya"],
  ])("%s → %s", (text, intent) => {
    expect(detectPresensiIntent(text)).toBe(intent);
  });

  it("leaves other questions to the existing answers", () => {
    for (const text of ["presensi hari ini", "cuti yang menunggu", "keuntungan bci", "siapa saya"]) {
      expect(detectPresensiIntent(text)).toBeNull();
    }
  });
});

describe("findPeriod", () => {
  // 1 Des 2026 pukul 01:00 WIB = 30 Nov 18:00 UTC: tetap dihitung Desember
  const earlyDecWib = new Date("2026-11-30T18:00:00Z");

  it("uses the Jakarta month, not the server's UTC month", () => {
    expect(findPeriod("telat bulan ini", earlyDecWib)).toEqual({ year: 2026, month: 12 });
  });

  it("understands 'bulan lalu', month names and years", () => {
    expect(findPeriod("telat bulan lalu", earlyDecWib)).toEqual({ year: 2026, month: 11 });
    expect(findPeriod("alpha januari", new Date("2027-01-10T03:00:00Z"))).toEqual({ year: 2027, month: 1 });
    expect(findPeriod("telat bulan lalu", new Date("2027-01-10T03:00:00Z"))).toEqual({ year: 2026, month: 12 });
    expect(findPeriod("telat maret 2026", earlyDecWib)).toEqual({ year: 2026, month: 3 });
  });
});

describe("lateMinutes", () => {
  it("counts minutes past the shift start and ignores missing data", () => {
    expect(lateMinutes("09:35", "09:00")).toBe(35);
    expect(lateMinutes("08:50", "09:00")).toBe(0);
    expect(lateMinutes(null, "09:00")).toBe(0);
    expect(lateMinutes("09:35", null)).toBe(0);
  });
});

describe("tallyByPerson", () => {
  it("ranks by count, then by total minutes", () => {
    const ranked = tallyByPerson([
      { userId: "a", name: "Ani", company: "BCI", minutes: 10 },
      { userId: "b", name: "Budi", company: "LBB", minutes: 120 },
      { userId: "a", name: "Ani", company: "BCI", minutes: 15 },
      { userId: "c", name: "Cici", company: "BCI", minutes: 30 },
    ]);
    expect(ranked.map((r) => [r.name, r.count, r.minutes])).toEqual([
      ["Ani", 2, 25],
      ["Budi", 1, 120],
      ["Cici", 1, 30],
    ]);
  });
});
