"use client";

import { createPortal } from "react-dom";

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  wide = false,
  size,
}: {
  title: string;
  subtitle: string;
  /** Kosongkan bila dialog wajib dijawab (tanpa tombol Tutup). */
  onClose?: () => void;
  children: React.ReactNode;
  /** Lebih lebar untuk form berisi banyak kolom */
  wide?: boolean;
  /** "xl" untuk detail berisi beberapa kolom */
  size?: "xl";
}) {
  return createPortal(
    <div className="fixed inset-0 z-[150] flex items-end justify-center bg-slate-900/30 p-4 backdrop-blur-sm sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`max-h-full w-full ${size === "xl" ? "max-w-5xl" : wide ? "max-w-2xl" : "max-w-lg"} space-y-3 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl ring-1 ring-black/5`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-500">{subtitle}</p>
          </div>
          {onClose && (
            <button type="button" onClick={onClose} className="text-sm text-slate-500">
              Tutup
            </button>
          )}
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}
