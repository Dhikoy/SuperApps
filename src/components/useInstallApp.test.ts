import { describe, expect, it } from "vitest";
import { installMode } from "./useInstallApp";

const base = { standalone: false, installed: false, canPrompt: false, ios: false };

describe("installMode", () => {
  it("disembunyikan bila sudah dibuka sebagai aplikasi atau baru di-install", () => {
    expect(installMode({ ...base, standalone: true, canPrompt: true })).toBe("hidden");
    expect(installMode({ ...base, installed: true })).toBe("hidden");
  });
  it("memakai dialog bawaan bila browser menyediakannya", () => {
    expect(installMode({ ...base, canPrompt: true })).toBe("prompt");
  });
  it("langkah manual untuk iPhone dan browser lain", () => {
    expect(installMode({ ...base, ios: true })).toBe("ios");
    expect(installMode(base)).toBe("manual");
  });
});
