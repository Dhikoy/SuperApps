import { describe, expect, it } from "vitest";
import { formatPosSyncMessage } from "@/lib/pos-sync-message";

describe("formatPosSyncMessage", () => {
  it("menghitung void yang ada di rentang, termasuk yang sudah tercatat sebelumnya", () => {
    expect(formatPosSyncMessage(3, 8, 7, 0, 1, 1)).toBe("3 hari: 8 struk (7 sah, 1 void, 1 berubah)");
  });

  it("menampilkan pending hanya jika ada", () => {
    expect(formatPosSyncMessage(3, 9, 7, 1, 1, 0)).toBe("3 hari: 9 struk (7 sah, 1 pending, 1 void, 0 berubah)");
  });
});
