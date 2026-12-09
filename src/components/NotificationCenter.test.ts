import { describe, expect, it } from "vitest";
import { notificationCount } from "./NotificationCenter";

describe("notificationCount", () => {
  it("menjumlahkan tugas perangkat dan item persetujuan", () => {
    expect(notificationCount({ needsInstall: true, needsPush: true, pending: 3 })).toBe(5);
    expect(notificationCount({ needsInstall: false, needsPush: false, pending: 0 })).toBe(0);
  });
});
