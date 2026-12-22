"use client";

import { useRef, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { clampOffset, cropScale, cropSource, type Point } from "@/lib/avatar-crop";

const VIEW = 256;
const OUTPUT = 512;
const MAX_ZOOM = 4;
const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -10, y: 0 },
  ArrowRight: { x: 10, y: 0 },
  ArrowUp: { x: 0, y: -10 },
  ArrowDown: { x: 0, y: 10 },
};

/** Geser & perbesar foto di dalam lingkaran; hasilnya JPEG persegi maksimal 512px. */
export function AvatarCropModal({
  image,
  saving,
  error,
  onCancel,
  onSave,
}: {
  image: HTMLImageElement;
  saving: boolean;
  error: string;
  onCancel: () => void;
  onSave: (blob: Blob | null) => void;
}) {
  const size = { width: image.naturalWidth, height: image.naturalHeight };
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 });
  const drag = useRef<Point | null>(null);
  const scale = cropScale(size, VIEW, zoom);

  function move(dx: number, dy: number) {
    setOffset((o) => clampOffset(size, VIEW, zoom, { x: o.x + dx, y: o.y + dy }));
  }

  function changeZoom(next: number) {
    // Titik tengah bingkai tetap di tempat yang sama saat zoom
    setOffset((o) => clampOffset(size, VIEW, next, { x: (o.x * next) / zoom, y: (o.y * next) / zoom }));
    setZoom(next);
  }

  function save() {
    const src = cropSource(size, VIEW, zoom, offset);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = Math.max(1, Math.round(Math.min(OUTPUT, src.side)));
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff"; // PNG transparan jadi putih, bukan hitam
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, src.x, src.y, src.side, src.side, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(onSave, "image/jpeg", 0.85);
  }

  return (
    <Modal title="Sesuaikan foto" subtitle="Geser foto dan atur zoom" onClose={saving ? undefined : onCancel}>
      <div
        role="group"
        tabIndex={0}
        aria-label="Area foto. Geser dengan jari, mouse, atau tombol panah."
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          move(e.clientX - drag.current.x, e.clientY - drag.current.y);
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onKeyDown={(e) => {
          const step = ARROWS[e.key];
          if (!step) return;
          e.preventDefault();
          move(step.x, step.y);
        }}
        style={{ width: VIEW, height: VIEW }}
        className="relative mx-auto cursor-grab touch-none select-none overflow-hidden rounded-xl bg-[#1a1208] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f7c200] active:cursor-grabbing"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={image.src}
          alt=""
          draggable={false}
          className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
          style={{
            width: size.width * scale,
            height: size.height * scale,
            transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
          }}
        />
        {/* Bagian di luar lingkaran digelapkan */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-white/80 shadow-[0_0_0_200px_rgba(26,18,8,0.55)]"
        />
      </div>

      <label className="mx-auto flex max-w-xs items-center gap-3 text-sm text-slate-600">
        Zoom
        <input
          type="range"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={zoom}
          onChange={(e) => changeZoom(Number(e.target.value))}
          className="w-full accent-[#f7c200]"
        />
      </label>

      {error && <p className="text-center text-sm text-red-600" role="alert">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" disabled={saving} onClick={onCancel} className="btn-secondary">
          Batal
        </button>
        <button type="button" disabled={saving} onClick={save} className="btn-primary">
          {saving ? "Menyimpan..." : "Simpan foto"}
        </button>
      </div>
    </Modal>
  );
}
