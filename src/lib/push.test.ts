import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  pushSubscription: { findMany: vi.fn(), delete: vi.fn() },
}));
const webpush = vi.hoisted(() => ({ setVapidDetails: vi.fn(), sendNotification: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("web-push", () => ({ default: webpush }));

process.env.VAPID_PUBLIC_KEY = "pub";
process.env.VAPID_PRIVATE_KEY = "priv";
const { isPushEndpoint, sendPush } = await import("@/lib/push");

describe("isPushEndpoint", () => {
  it("accepts the browsers' push services only", () => {
    expect(isPushEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(isPushEndpoint("https://web.push.apple.com/QF1")).toBe(true);
    expect(isPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/x")).toBe(true);
    expect(isPushEndpoint("https://wns2-sg2p.notify.windows.com/w/?token=x")).toBe(true);
    expect(isPushEndpoint("http://fcm.googleapis.com/x")).toBe(false);
    expect(isPushEndpoint("https://127.0.0.1/x")).toBe(false);
    expect(isPushEndpoint("https://evilfcm.googleapis.com.attacker.io/x")).toBe(false);
    expect(isPushEndpoint("not a url")).toBe(false);
  });
});

describe("sendPush", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends to every device and drops subscriptions the browser revoked", async () => {
    db.pushSubscription.findMany.mockResolvedValue([
      { id: "a", endpoint: "https://fcm.googleapis.com/a", p256dh: "k", auth: "x" },
      { id: "b", endpoint: "https://fcm.googleapis.com/b", p256dh: "k", auth: "x" },
    ]);
    db.pushSubscription.delete.mockResolvedValue({});
    webpush.sendNotification
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(Object.assign(new Error("gone"), { statusCode: 410 }));

    const sent = await sendPush(["123", "123", null], { title: "T", body: "B" });

    expect(sent).toBe(1);
    expect(db.pushSubscription.findMany).toHaveBeenCalledWith({ where: { userId: { in: ["123"] } } });
    expect(db.pushSubscription.delete).toHaveBeenCalledWith({ where: { id: "b" } });
  });

  it("does nothing without recipients", async () => {
    expect(await sendPush([], { title: "T", body: "B" })).toBe(0);
    expect(db.pushSubscription.findMany).not.toHaveBeenCalled();
  });
});
