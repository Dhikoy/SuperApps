import { describe, expect, it } from "vitest";
import { isHrModulePage } from "@/components/HrBackLink";

describe("isHrModulePage", () => {
  it("halaman modul HR dapat tombol kembali", () => {
    for (const p of ["/dashboard/karyawan", "/dashboard/cuti", "/dashboard/hr/kontrak", "/dashboard/hr/slip-gaji", "/dashboard/presensi/harian"]) {
      expect(isHrModulePage(p)).toBe(true);
    }
  });
  it("Dashboard HR sendiri dan halaman lain tidak", () => {
    for (const p of ["/dashboard/hr", "/dashboard", "/dashboard/presensi/clock-in", "/dashboard/keuangan", "/dashboard/arsip"]) {
      expect(isHrModulePage(p)).toBe(false);
    }
  });
});
