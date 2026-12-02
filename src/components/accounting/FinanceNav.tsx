"use client";

import { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FINANCE_GROUP_LABELS, FINANCE_MODULES, type FinanceModuleGroup } from "@/lib/finance-modules";
import { canAccessModule } from "@/lib/module-access";
import type { Role } from "@/lib/roles";

const FADE = 28; // px tepi yang memudar sebagai tanda masih ada menu

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg aria-hidden className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d={dir === "left" ? "M15 18l-6-6 6-6" : "M9 6l6 6-6 6"} />
    </svg>
  );
}

export function FinanceNav({ role }: { role: Role }) {
  const pathname = usePathname();
  const trackRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  // Pil langsung bergeser saat diklik; kembali mengikuti halaman aktif begitu rute berganti
  const [tapped, setTapped] = useState<{ from: string; href: string } | null>(null);
  // Masih ada menu tersembunyi di kiri / kanan?
  const [edges, setEdges] = useState({ left: false, right: false });

  const visible = FINANCE_MODULES.filter((m) => canAccessModule(role, m));
  const groups = (Object.keys(FINANCE_GROUP_LABELS) as FinanceModuleGroup[])
    .map((g) => ({ group: g, items: visible.filter((m) => m.group === g) }))
    .filter((g) => g.items.length > 0);

  const isActive = (href: string) =>
    href === "/dashboard/keuangan" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  const activeHref =
    tapped && tapped.from === pathname ? tapped.href : visible.find((m) => isActive(m.href))?.href ?? null;

  function readEdges() {
    const t = trackRef.current;
    if (!t) return;
    const left = t.scrollLeft > 1;
    const right = t.scrollLeft + t.clientWidth < t.scrollWidth - 1;
    setEdges((e) => (e.left === left && e.right === right ? e : { left, right }));
  }

  function scrollByPage(dir: 1 | -1) {
    const t = trackRef.current;
    t?.scrollBy({ left: dir * t.clientWidth * 0.6, behavior: "smooth" });
  }

  // Ukur menu aktif lalu pindahkan pil lewat style langsung (tanpa render ulang)
  useLayoutEffect(() => {
    const track = trackRef.current;
    const pill = pillRef.current;
    if (!track || !pill) return;

    const place = (animate: boolean) => {
      const link = activeHref ? track.querySelector<HTMLElement>(`[data-href="${activeHref}"]`) : null;
      if (!link) {
        pill.style.opacity = "0";
        return;
      }
      if (!animate) pill.style.transition = "none";
      pill.style.width = `${link.offsetWidth}px`;
      pill.style.transform = `translateX(${link.offsetLeft}px)`;
      pill.style.opacity = "1";
      if (!animate) {
        void pill.offsetWidth; // terapkan posisi tanpa animasi dulu
        pill.style.transition = "";
      }
      // Menu aktif digeser ke tengah bila tertutup tepi
      const left = link.offsetLeft - FADE;
      const right = link.offsetLeft + link.offsetWidth + FADE;
      if (left < track.scrollLeft || right > track.scrollLeft + track.clientWidth) {
        track.scrollTo({
          left: link.offsetLeft - (track.clientWidth - link.offsetWidth) / 2,
          behavior: animate ? "smooth" : "auto",
        });
      }
    };

    place(pill.dataset.placed === "1");
    pill.dataset.placed = "1";

    // Lebar menu bisa berubah (font selesai dimuat, layar diputar). Panggilan pertama ResizeObserver
    // terjadi langsung saat observe — posisi pil tidak diulang supaya animasi geser tidak terpotong.
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) first = false;
      else place(false);
      readEdges();
    });
    ro.observe(track);
    return () => ro.disconnect();
  }, [activeHref]);

  // Desktop: roda mouse (atas/bawah) menggeser menu ke samping selama masih bisa digeser
  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return; // touchpad geser samping: biarkan bawaan
      const max = track.scrollWidth - track.clientWidth;
      if (max <= 0) return;
      const canMove = e.deltaY > 0 ? track.scrollLeft < max - 1 : track.scrollLeft > 1;
      if (!canMove) return; // di ujung: halaman tetap bisa di-scroll ke bawah
      e.preventDefault();
      track.scrollLeft += e.deltaY;
    };
    track.addEventListener("wheel", onWheel, { passive: false });
    return () => track.removeEventListener("wheel", onWheel);
  }, []);

  const mask = `linear-gradient(to right, ${edges.left ? "transparent" : "#000"} 0, #000 ${FADE}px, #000 calc(100% - ${FADE}px), ${
    edges.right ? "transparent" : "#000"
  } 100%)`;

  return (
    <nav className="px-4 pt-3 lg:px-8 print:hidden" aria-label="Menu keuangan">
      <div className="relative">
        <div
          ref={trackRef}
          onScroll={readEdges}
          style={{ maskImage: mask, WebkitMaskImage: mask }}
          className="relative flex items-center gap-1 overflow-x-auto overscroll-x-contain rounded-2xl bg-[#f3ecdf] p-1 shadow-[inset_0_1px_2px_rgba(80,50,0,0.08)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <span
            ref={pillRef}
            aria-hidden
            className="pointer-events-none absolute bottom-1 left-0 top-1 rounded-xl bg-gradient-to-b from-[#6b4400] to-[#503200] opacity-0 shadow-[0_4px_12px_-2px_rgba(80,50,0,0.45)] transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.34,1.3,0.64,1)] motion-reduce:transition-none"
          />
          {groups.map(({ group, items }, gi) => (
            <div
              key={group}
              role="group"
              aria-label={FINANCE_GROUP_LABELS[group]}
              className={`flex shrink-0 items-center gap-1 ${gi > 0 ? "ml-1 border-l border-[#e2d6c0] pl-2" : ""}`}
            >
              <span className="px-1.5 text-[10px] font-bold uppercase tracking-wider text-[#a08a63]">
                {FINANCE_GROUP_LABELS[group]}
              </span>
              {items.map((m) => {
                const active = m.href === activeHref;
                return (
                  <Link
                    key={m.slug}
                    href={m.href}
                    data-href={m.href}
                    onClick={() => setTapped({ from: pathname, href: m.href })}
                    aria-current={isActive(m.href) ? "page" : undefined}
                    className={`relative whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors duration-200 ${
                      active ? "text-white" : "text-slate-600 hover:bg-white/80 hover:text-[#503200]"
                    }`}
                  >
                    {m.slug === "dashboard" ? "Dashboard" : m.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </div>

        {/* Tombol panah hanya untuk mouse; di layar sentuh cukup digeser dengan jari */}
        {edges.left && (
          <button
            type="button"
            onClick={() => scrollByPage(-1)}
            aria-label="Geser menu ke kiri"
            className="absolute left-1 top-1/2 hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#503200] shadow-md ring-1 ring-[#e8dfd0] transition hover:scale-105 pointer-fine:flex"
          >
            <Chevron dir="left" />
          </button>
        )}
        {edges.right && (
          <button
            type="button"
            onClick={() => scrollByPage(1)}
            aria-label="Geser menu ke kanan"
            className="absolute right-1 top-1/2 hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#503200] shadow-md ring-1 ring-[#e8dfd0] transition hover:scale-105 pointer-fine:flex"
          >
            <Chevron dir="right" />
          </button>
        )}
      </div>
    </nav>
  );
}
