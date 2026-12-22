"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { ROLE_LABELS, type Role } from "@/lib/roles";
import { useNav } from "./NavContext";
import { BrandLogo } from "./BrandLogo";
import { LogoutButton } from "./LogoutButton";
import { ThemeToggle } from "./ThemeToggle";
import { Avatar } from "./Avatar";

function UserMenu({ user }: { user: { name: string; role: Role; avatarUrl?: string | null } }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, right: 0 });
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // Menu dirender ke <body>: blur kaca di dalam navbar kaca tidak menembus ke isi halaman.
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);

  function toggle() {
    const r = ref.current?.getBoundingClientRect();
    if (r) setPos({ top: r.bottom + 12, right: window.innerWidth - r.right });
    setOpen((v) => !v);
  }

  useEffect(() => {
    if (!open) return;
    function onPointer(e: MouseEvent) {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !menuRef.current?.contains(t)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    const close = () => setOpen(false);
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2.5 rounded-xl px-1.5 py-1 lg:pr-3 hover:bg-[#fdf6e8] ring-1 ring-transparent hover:ring-[#e8dfd0] transition-all"
      >
        <Avatar
          name={user.name}
          src={user.avatarUrl}
          className="h-9 w-9 sm:h-10 sm:w-10 shrink-0 rounded-xl gradient-brand text-white text-sm font-bold shadow-md shadow-[#503200]/25"
        />
        <span className="hidden lg:block text-left max-w-[180px]">
          <span className="block truncate text-sm font-semibold text-[#1a1208]">{user.name}</span>
          <span className="block truncate text-xs text-[#7a4f00]">{ROLE_LABELS[user.role]}</span>
        </span>
        <svg
          className={`hidden lg:block w-4 h-4 text-[#a08862] transition-transform ${open ? "rotate-180" : ""}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Selalu terpasang agar animasi tutup jalan; saat tertutup visibility:hidden (lihat .user-menu). */}
      {mounted &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            data-open={open}
            style={pos}
            className="user-menu floating-bar fixed z-[60] w-72 max-w-[calc(100vw-1.5rem)] rounded-[1.5rem] border p-2"
          >
            <div className="user-menu-item [--i:0] flex items-center gap-3 rounded-[1.1rem] bg-[#c99a4a]/10 p-3 ring-1 ring-[#c99a4a]/20">
              <Avatar
                name={user.name}
                src={user.avatarUrl}
                className="h-11 w-11 shrink-0 rounded-2xl gradient-brand text-base font-bold text-white shadow-md shadow-[#503200]/25"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#1a1208]">{user.name}</p>
                <span className="mt-1 inline-flex max-w-full items-center gap-1.5 truncate rounded-full bg-[#c99a4a]/15 px-2 py-0.5 text-[11px] font-semibold text-[#7a4f00]">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden />
                  {ROLE_LABELS[user.role]}
                </span>
              </div>
            </div>
            <div className="mx-2 my-2 h-px bg-gradient-to-r from-transparent via-[#c99a4a]/40 to-transparent" aria-hidden />
            <Link
              href="/dashboard/profil"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="user-menu-item [--i:1] group flex items-center gap-3 rounded-[0.9rem] p-2 text-sm font-semibold text-[#4a3d2e] transition-colors hover:bg-[#c99a4a]/15 hover:text-[#503200]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#c99a4a]/15 text-[#7a4f00] ring-1 ring-[#c99a4a]/25">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </span>
              <span className="flex-1">Profil saya</span>
              <svg className="w-4 h-4 text-[#a08862] transition-transform group-hover:translate-x-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </Link>
            <div className="user-menu-item [--i:2]">
              <LogoutButton />
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

export function TopBar({ user }: { user: { name: string; role: Role; avatarUrl?: string | null } }) {
  const { toggleMenu } = useNav();
  const now = new Date();
  const greeting =
    now.getHours() < 12 ? "Selamat pagi" : now.getHours() < 17 ? "Selamat siang" : "Selamat malam";

  const dateStr = now.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });

  return (
    <header className="sticky top-[calc(0.75rem+env(safe-area-inset-top,0px))] z-40 mx-3 mt-[calc(0.75rem+env(safe-area-inset-top,0px))] rounded-[1.75rem] floating-bar border px-2.5 sm:px-4 lg:px-5">
      <div className="flex h-14 sm:h-16 items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={toggleMenu}
            className="lg:hidden flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition-colors shrink-0"
            aria-label="Buka menu"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          <div className="lg:hidden shrink-0 w-[100px]">
            <BrandLogo variant="compact" />
          </div>
          <div className="lg:hidden min-w-0 flex-1">
            <p className="font-bold text-[#503200] truncate text-sm leading-tight">{user.name}</p>
            <p className="text-[11px] text-[#7a4f00] truncate">{ROLE_LABELS[user.role]}</p>
          </div>

          <div className="hidden lg:block">
            <p className="text-xs text-slate-400 font-medium">{dateStr}</p>
            <p className="font-semibold text-slate-900">
              {greeting}, {user.name.split(" ")[0]} 👋
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <ThemeToggle />
          <UserMenu user={user} />
        </div>

      </div>
    </header>
  );
}
