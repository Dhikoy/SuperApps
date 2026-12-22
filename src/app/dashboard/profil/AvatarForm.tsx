"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/Avatar";

const SIZE = 512;

/** Potong jadi persegi di tengah & kecilkan ke 512px JPEG supaya foto HP (5–10 MB) jadi ±50 KB. */
async function toSquareJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(SIZE, side);
  canvas
    .getContext("2d")!
    .drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Gagal memproses foto"))), "image/jpeg", 0.85)
  );
}

export function AvatarForm({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function send(init: RequestInit, okMessage: string) {
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const res = await fetch("/api/me/avatar", init);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Gagal menyimpan foto");
        return;
      }
      setSuccess(okMessage);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tidak dapat terhubung ke server");
    } finally {
      setLoading(false);
    }
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Pilih file gambar (JPG, PNG, atau WebP)");
      return;
    }
    let blob: Blob;
    try {
      blob = await toSquareJpeg(file);
    } catch {
      setError("Foto tidak bisa dibaca. Coba foto lain (JPG/PNG).");
      return;
    }
    const form = new FormData();
    form.append("photo", new File([blob], "avatar.jpg", { type: "image/jpeg" }));
    await send({ method: "POST", body: form }, "Foto profil diperbarui");
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <Avatar
        name={name}
        src={avatarUrl}
        className="h-20 w-20 shrink-0 rounded-full gradient-brand text-2xl font-bold text-white ring-2 ring-[#e8dfd0]"
      />
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={loading} onClick={() => inputRef.current?.click()} className="btn-primary">
            {loading ? "Menyimpan..." : avatarUrl ? "Ganti foto" : "Unggah foto"}
          </button>
          {avatarUrl && (
            <button
              type="button"
              disabled={loading}
              onClick={() => confirm("Hapus foto profil?") && send({ method: "DELETE" }, "Foto profil dihapus")}
              className="btn-secondary"
            >
              Hapus
            </button>
          )}
        </div>
        <p className="text-xs text-slate-500">JPG, PNG, atau WebP. Foto otomatis dipotong persegi.</p>
        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={onPick} hidden />
        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        {success && <p className="text-sm text-emerald-600" role="status">{success}</p>}
      </div>
    </div>
  );
}
