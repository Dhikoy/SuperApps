import { describe, expect, it } from "vitest";
import { isPushPromptForced, shouldShowPushPrompt } from "@/components/PushPrompt";

describe("shouldShowPushPrompt", () => {
  it("muncul bila notifikasi belum aktif, diblokir, atau iPhone belum dipasang", () => {
    for (const s of ["off", "denied", "ios-install"] as const) expect(shouldShowPushPrompt(s, false)).toBe(true);
  });
  it("tidak muncul bila sudah aktif, tidak didukung, belum dikonfigurasi, masih memeriksa, atau ditunda sesi ini", () => {
    for (const s of ["on", "unsupported", "not-configured", "loading"] as const) expect(shouldShowPushPrompt(s, false)).toBe(false);
    expect(shouldShowPushPrompt("off", true)).toBe(false);
  });
  it("di aplikasi terpasang, notifikasi mati tetap muncul walau sudah ditunda dan tidak bisa ditutup", () => {
    expect(shouldShowPushPrompt("off", true, true)).toBe(true);
    expect(isPushPromptForced("off", true)).toBe(true);
    expect(isPushPromptForced("off", false)).toBe(false);
    expect(isPushPromptForced("denied", true)).toBe(false);
    expect(shouldShowPushPrompt("denied", true, true)).toBe(false);
  });
});
