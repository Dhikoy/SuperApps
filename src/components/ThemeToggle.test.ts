import { describe, expect, it } from "vitest";
import { resolveDark } from "./ThemeToggle";

describe("resolveDark", () => {
  it("default terang; gelap hanya bila dipilih", () => {
    expect(resolveDark(null)).toBe(false);
    expect(resolveDark("light")).toBe(false);
    expect(resolveDark("system")).toBe(false);
    expect(resolveDark("dark")).toBe(true);
  });
});
