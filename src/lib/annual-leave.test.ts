import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
const { annualLeaveDays, overQuotaWarning } = await import("@/lib/annual-leave");
const { isWorkDay } = await import("@/lib/workdays");
const { leaveRangeError } = await import("@/lib/leave-shared");

const holidays = new Set(["2026-12-25", "2027-01-01"]);
const bci = (day: Date) => isWorkDay(day, "MON_FRI", holidays);
const lbb = (day: Date) => isWorkDay(day, "MON_SUN", holidays);
// Form web menyimpan tengah malam UTC, bot Telegram tengah malam WIB
const web = (s: string, e: string) => ({ startDate: new Date(s), endDate: new Date(e) });
const bot = (s: string, e: string) => ({ startDate: new Date(`${s}T00:00:00+07:00`), endDate: new Date(`${e}T00:00:00+07:00`) });

describe("jatah cuti tahunan", () => {
  it("Sabtu, Minggu, dan tanggal merah tidak memotong jatah", () => {
    for (const range of [web, bot]) {
      expect(annualLeaveDays([range("2026-12-18", "2026-12-21")], bci)).toEqual(new Map([[2026, 2]]));
      expect(annualLeaveDays([range("2026-12-24", "2026-12-28")], bci)).toEqual(new Map([[2026, 2]]));
      expect(annualLeaveDays([range("2026-12-26", "2026-12-27")], bci)).toEqual(new Map());
    }
  });

  it("LBB libur bergilir: Sabtu/Minggu ikut dihitung, tanggal merah tidak", () => {
    expect(annualLeaveDays([web("2026-12-24", "2026-12-28")], lbb)).toEqual(new Map([[2026, 4]]));
  });

  it("cuti melewati tahun baru dibagi ke jatah masing-masing tahun", () => {
    expect(annualLeaveDays([web("2026-12-30", "2027-01-05")], bci)).toEqual(new Map([[2026, 2], [2027, 2]]));
  });

  it("memperingatkan hanya bila lewat sisa jatah", () => {
    const used = new Map([[2026, 10]]);
    expect(overQuotaWarning(new Map([[2026, 2]]), used, 12)).toBeNull();
    expect(overQuotaWarning(new Map([[2026, 5]]), used, 12)).toContain("5 hari kerja diajukan, sisa jatah 2026 2 hari (lebih 3 hari)");
    expect(overQuotaWarning(new Map([[2027, 5]]), used, 12)).toBeNull();
  });

  it("menolak rentang tanggal yang salah", () => {
    expect(leaveRangeError("2026-12-10", "2026-12-10")).toBeNull();
    for (const [s, e] of [["2026-12-10", "2026-12-09"], ["", ""], ["undefined", "2026-12-09"], ["2026-01-01", "9999-01-01"]]) {
      expect(leaveRangeError(s, e)).not.toBeNull();
    }
  });
});
