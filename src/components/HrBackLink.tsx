"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HR_MODULES } from "@/lib/hr-modules";
import { hasPermission, type Role } from "@/lib/roles";

/** Halaman modul HR di luar /dashboard/hr/* (mis. /dashboard/cuti). */
const HR_PAGES = new Set([
  ...HR_MODULES.map((m) => m.href),
  "/dashboard/presensi/harian",
]);

export function isHrModulePage(pathname: string): boolean {
  if (pathname === "/dashboard/hr") return false;
  return pathname.startsWith("/dashboard/hr/") || HR_PAGES.has(pathname);
}

/** Tombol kembali ke Dashboard HR di setiap halaman modul HR. */
export function HrBackLink({ role }: { role: Role }) {
  const pathname = usePathname();
  if (!hasPermission(role, "hr:view") || !isHrModulePage(pathname)) return null;
  return (
    <Link
      href="/dashboard/hr"
      className="mb-3 inline-flex items-center gap-1.5 rounded-lg border border-[#503200]/20 bg-white px-3 py-1.5 text-sm font-semibold text-[#503200] shadow-sm transition-colors hover:bg-[#503200]/5 print:hidden"
    >
      <span aria-hidden>←</span> Modul HR
    </Link>
  );
}
