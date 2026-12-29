import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sendTelegramMessage = vi.fn();
const sendPush = vi.fn();
const attendance = vi.fn();
const user = (company: string) => ({ nik: company, company, role: "STAFF", telegramChatId: `chat-${company}` });

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findMany: async () => [user("BCI"), user("LBB")] },
    publicHoliday: { findMany: async () => [{ date: new Date("2026-12-25T00:00:00+07:00") }] },
    payrollPolicy: { findMany: async () => [] },
    attendance: { findFirst: attendance },
    telegramReminderLog: { findUnique: async () => null, create: async () => ({}) },
  },
}));
vi.mock("@/lib/telegram/client", () => ({ sendTelegramMessage, appBaseUrl: () => "" }));
vi.mock("@/lib/push", () => ({ sendPush }));
vi.mock("@/lib/resolve-presensi", () => ({
  resolvePresensiForUser: async () => ({ schedule: { standardClockIn: "08:00", standardClockOut: "17:00" } }),
  standardClockInFromConfig: () => "08:00",
}));

const { runTelegramAttendanceReminders } = await import("@/lib/telegram/reminders");
const { LATE_TOLERANCE_MINUTES } = await import("@/lib/attendance-time");

/** Perusahaan yang menerima Telegram dan push pada satu waktu WIB. */
async function sentAt(day: string, hour: number, minute: number) {
  vi.setSystemTime(new Date(`${day}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00+07:00`));
  await runTelegramAttendanceReminders();
  return { telegram: sendTelegramMessage.mock.calls.map((c) => c[0]), push: sendPush.mock.calls.flatMap((c) => c[0]) };
}

describe("notifikasi absen", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    attendance.mockResolvedValue(null);
  });
  afterEach(() => vi.useRealTimers());

  it("hari kerja: semua PT", async () => {
    expect(await sentAt("2026-12-23", 8, LATE_TOLERANCE_MINUTES)).toEqual({ telegram: ["chat-BCI", "chat-LBB"], push: ["BCI", "LBB"] });
  });

  it.each([["Sabtu", "2026-12-19"], ["Minggu", "2026-12-20"], ["tanggal merah", "2026-12-25"]])(
    "%s: hanya LBB, di Telegram maupun push",
    async (_, day) => {
      expect(await sentAt(day, 8, LATE_TOLERANCE_MINUTES)).toEqual({ telegram: ["chat-LBB"], push: ["LBB"] });
    }
  );

  it("pengingat clock out di hari libur juga hanya LBB", async () => {
    attendance.mockResolvedValue({ clockOutTime: null });
    expect(await sentAt("2026-12-19", 17, 30)).toEqual({ telegram: ["chat-LBB"], push: ["LBB"] });
  });
});
