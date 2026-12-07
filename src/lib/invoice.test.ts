import { describe, expect, it } from "vitest";
import { formatPaymentSource, parsePaymentSource } from "@/lib/invoice";

describe("payment source", () => {
  it("round-trips bank + sender", () => {
    const text = formatPaymentSource("BCA", "Brown Cinnamons International");
    expect(text).toBe("BCA a.n. Brown Cinnamons International");
    expect(parsePaymentSource(text)).toEqual({ bank: "BCA", sender: "Brown Cinnamons International" });
  });

  it("handles partial and legacy values", () => {
    expect(parsePaymentSource(formatPaymentSource("", "LBB"))).toEqual({ bank: "", sender: "LBB" });
    expect(parsePaymentSource("Rekening lama 123")).toEqual({ bank: "Rekening lama 123", sender: "" });
    expect(parsePaymentSource(null)).toEqual({ bank: "", sender: "" });
  });
});
