"use client";

import Link from "next/link";
import { useId, useState } from "react";
import type { StaffProfile } from "@/lib/staff-dashboard";
import { Avatar } from "./Avatar";

const ACTION_BASE =
  "flex h-12 min-w-0 items-center gap-3 rounded-2xl px-4 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f7c200]";
const ACTION_CLASS = `${ACTION_BASE} bg-white/10 font-medium text-white hover:bg-white/15`;
const ACTION_GOLD = `${ACTION_BASE} bg-[#f7c200] font-semibold text-black hover:bg-[#ffd23d]`;

const ICON = {
  className: "h-4 w-4 shrink-0",
  fill: "none",
  viewBox: "0 0 24 24",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

/**
 * Kartu profil: kartu cokelat di atas alas emas yang berpendar. Tampilannya sama di mode terang & gelap.
 * "dashboard" = kolom sempit dengan tautan ke halaman Profil; "page" = lebar penuh di halaman Profil.
 */
export function ProfileCard({
  profile,
  lateThisMonth,
  variant = "dashboard",
  canClock = false,
}: {
  profile: StaffProfile;
  lateThisMonth: number;
  variant?: "dashboard" | "page";
  /** Tampilkan tombol Clock In / Clock Out (hanya varian "page"). */
  canClock?: boolean;
}) {
  const page = variant === "page";
  const initials = profile.name
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const detailsId = useId();

  async function copyNik() {
    try {
      await navigator.clipboard.writeText(profile.nik);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard ditolak browser: NIK tetap terbaca di tombol.
    }
  }

  return (
    <section aria-label="Profil Saya" className="relative animate-fade-in motion-reduce:animate-none">
      <div
        aria-hidden
        className="absolute inset-x-0 bottom-0 top-1/2 rounded-[28px] bg-[#f7c200] shadow-[0_18px_44px_-14px_rgba(247,194,0,0.55)]"
      />

      <div className="relative rounded-[28px] bg-[radial-gradient(120%_120%_at_30%_10%,#503200_0%,#2d1f0a_55%,#1a1208_100%)] p-5 text-white shadow-xl sm:p-6">
        <div className="flex items-center justify-between gap-3 text-xs text-white/70">
          <span className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 motion-safe:animate-pulse" />
            Karyawan {profile.status}
          </span>
          <span className="truncate">Divisi: {profile.department ?? "-"}</span>
        </div>

        <div className="mt-5 flex items-center gap-4">
          <Avatar
            name={profile.name}
            src={profile.avatarUrl}
            initials={initials || "?"}
            className="h-14 w-14 shrink-0 rounded-full bg-[linear-gradient(135deg,#f7c200,#b07800)] text-lg font-bold text-black ring-2 ring-white/15"
          />
          <div className="min-w-0">
            <h2 className="text-lg font-semibold leading-snug tracking-tight sm:text-xl">{profile.name}</h2>
            <p className="mt-0.5 text-sm text-white/65">{profile.jobTitle ?? "-"}</p>
          </div>
        </div>

        <div className={`mt-5 grid grid-cols-1 gap-3 ${page ? "sm:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-1"}`}>
          {!page && (
            <Link href="/dashboard/profil" className={ACTION_CLASS}>
              <svg {...ICON}>
                <path d="M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z" />
              </svg>
              Lihat profil
            </Link>
          )}
          {page && canClock && (
            <>
              <Link
                href="/dashboard/presensi/clock-in"
                className={ACTION_GOLD}
              >
                <svg {...ICON}>
                  <path d="M12 7v5l3 2M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z" />
                </svg>
                Clock In Sekarang
              </Link>
              <Link href="/dashboard/presensi/clock-in" className={ACTION_CLASS}>
                <svg {...ICON}>
                  <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />
                </svg>
                Clock Out
              </Link>
            </>
          )}
          <button type="button" onClick={copyNik} title="Salin NIK" className={ACTION_CLASS}>
            <svg {...ICON}>
              <path d={copied ? "M5 13l4 4L19 7" : "M9 9h11v11H9zM5 15H4V4h11v1"} />
            </svg>
            <span className="truncate tabular-nums" aria-live="polite">
              {copied ? "NIK tersalin" : `NIK ${profile.nik}`}
            </span>
          </button>
        </div>

        {/* 0fr → 1fr: tinggi ikut isi tanpa diukur lewat JS */}
        <div
          id={detailsId}
          inert={!open}
          className={`grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
          }`}
        >
          <div className="overflow-hidden">
            <dl className={`mt-5 grid grid-cols-1 gap-x-6 gap-y-4 border-t border-white/10 pt-5 sm:grid-cols-2 ${page ? "lg:grid-cols-3" : "lg:grid-cols-1"}`}>
              {profile.details.map((d, i) => (
                <div
                  key={d.label}
                  style={{ transitionDelay: open ? `${120 + i * 50}ms` : "0ms" }}
                  className={`min-w-0 transition-[opacity,translate] duration-300 ease-out motion-reduce:transition-none ${
                    open ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
                  }`}
                >
                  <dt className="text-xs text-white/55">{d.label}</dt>
                  <dd className={`mt-0.5 break-words text-sm ${d.value ? "font-medium text-white" : "text-white/45"}`}>
                    {d.value || "Belum diisi"}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={detailsId}
        className="relative flex w-full items-center justify-center gap-2 rounded-b-[28px] px-4 py-2.5 text-center text-sm font-semibold text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-black/60"
      >
        <svg {...ICON} fill="currentColor" stroke="none">
          <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
        </svg>
        {lateThisMonth > 0 ? `${lateThisMonth} kali terlambat bulan ini` : "Tanpa keterlambatan bulan ini"}
        <span className="sr-only">{open ? "Tutup detail profil" : "Lihat detail profil"}</span>
        <svg
          {...ICON}
          className={`h-4 w-4 shrink-0 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            open ? "rotate-180" : ""
          }`}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
    </section>
  );
}
