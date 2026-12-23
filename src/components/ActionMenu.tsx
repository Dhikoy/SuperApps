"use client";

import { useId, useRef, type ReactNode } from "react";

const MENU_SPACE = 300;

/** Tombol "Aksi" dengan menu dropdown. Memakai popover bawaan browser: tidak terpotong tabel, tertutup dengan Esc / klik di luar. */
export function ActionMenu({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  function close() {
    if (menuRef.current?.isConnected) menuRef.current.hidePopover();
  }

  function place() {
    const button = buttonRef.current!.getBoundingClientRect();
    const { clientWidth, clientHeight } = document.documentElement;
    const up = clientHeight - button.bottom < MENU_SPACE && button.top > clientHeight - button.bottom;
    Object.assign(menuRef.current!.style, {
      inset: "auto",
      right: `${clientWidth - button.right}px`,
      top: up ? "auto" : `${button.bottom + 6}px`,
      bottom: up ? `${clientHeight - button.top + 6}px` : "auto",
    });
    // Menu tidak ikut bergeser saat halaman digulir, jadi ditutup saja
    document.addEventListener("scroll", close, { capture: true, once: true });
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        popoverTarget={id}
        aria-label={label}
        className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition-colors hover:bg-slate-50"
      >
        Aksi
        <svg className="h-3.5 w-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden>
          <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <div
        ref={menuRef}
        id={id}
        popover="auto"
        onBeforeToggle={(e) => {
          if (e.newState === "open") place();
          else document.removeEventListener("scroll", close, { capture: true });
        }}
        onClickCapture={close}
        className="fixed m-0 w-60 rounded-xl border border-slate-200 bg-white p-1.5 text-left shadow-xl"
      >
        {children}
      </div>
    </>
  );
}

/** Satu baris menu; `checked` diisi untuk tanda hidup/mati. */
export function ActionItem({
  onClick,
  disabled,
  checked,
  danger,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  checked?: boolean;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={checked}
      className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors disabled:opacity-50 ${
        danger ? "text-red-600 hover:bg-red-50" : "text-slate-700 hover:bg-slate-100"
      }`}
    >
      {children}
      {checked && (
        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200" aria-hidden>
          Aktif
        </span>
      )}
    </button>
  );
}
