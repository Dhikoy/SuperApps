import { describe, expect, it } from "vitest";
import { checkGpsFix, checkTelegramLocation, gpsErrorMessage } from "@/lib/gps-check";

const ok = { latitude: -6.2296, longitude: 106.8038, accuracy: 25 };

describe("checkGpsFix", () => {
  it("accepts a normal phone GPS fix", () => {
    expect(checkGpsFix(ok)).toBeNull();
    expect(checkGpsFix({ ...ok, accuracy: 100 })).toBeNull();
  });

  it("rejects coarse locations such as IP / laptop positioning", () => {
    expect(checkGpsFix({ ...ok, accuracy: 101 })).toMatch(/kurang akurat/);
    expect(checkGpsFix({ ...ok, accuracy: 1800 })).toMatch(/±1800 m/);
  });

  it("rejects missing or nonsense accuracy and coordinates", () => {
    for (const accuracy of [undefined, null, 0, -5, NaN, "20"]) {
      expect(checkGpsFix({ ...ok, accuracy })).toMatch(/Akurasi/);
    }
    for (const [latitude, longitude] of [["-6.2", 106.8], [0, 0], [91, 106], [-6.2, 181], [NaN, 1], [null, 1]]) {
      expect(checkGpsFix({ latitude, longitude, accuracy: 20 })).toMatch(/tidak valid/);
    }
  });
});

describe("checkTelegramLocation", () => {
  const now = 1_800_000_000_000;
  const msg = {
    date: now / 1000 - 5,
    location: { latitude: ok.latitude, longitude: ok.longitude, horizontal_accuracy: 15 },
  };

  it("accepts the current location sent with the button", () => {
    expect(checkTelegramLocation(msg, now)).toBeNull();
  });

  it("rejects forwarded, venue, stale and map-picked locations", () => {
    expect(checkTelegramLocation({ ...msg, forward_date: 1 }, now)).toMatch(/diteruskan/);
    expect(checkTelegramLocation({ ...msg, forward_origin: { type: "user" } }, now)).toMatch(/diteruskan/);
    expect(checkTelegramLocation({ ...msg, venue: { title: "Kantor" } }, now)).toMatch(/daftar tempat/);
    expect(checkTelegramLocation({ ...msg, date: now / 1000 - 600 }, now)).toMatch(/kedaluwarsa/);
    expect(checkTelegramLocation({ ...msg, location: { latitude: 1, longitude: 1 } }, now)).toMatch(/peta/);
    expect(checkTelegramLocation({ ...msg, location: { ...msg.location, horizontal_accuracy: 500 } }, now)).toMatch(
      /kurang akurat/
    );
  });
});

describe("gpsErrorMessage", () => {
  it("tells denied access apart from a missing GPS fix", () => {
    expect(gpsErrorMessage(1)).toContain("ditolak");
    for (const code of [2, 3]) expect(gpsErrorMessage(code)).toContain("belum didapat");
  });
});
