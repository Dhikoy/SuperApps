"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { AvatarCropModal } from "./AvatarCropModal";

async function loadImage(file: File) {
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
    return image;
  } catch (err) {
    URL.revokeObjectURL(image.src);
    throw err;
  }
}

export function AvatarForm({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [cropping, setCropping] = useState<HTMLImageElement | null>(null);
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
        return false;
      }
      setSuccess(okMessage);
      router.refresh();
      return true;
    } catch {
      setError("Tidak dapat terhubung ke server");
      return false;
    } finally {
      setLoading(false);
    }
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setSuccess("");
    try {
      setCropping(await loadImage(file));
    } catch {
      setError("Foto tidak bisa dibaca. Coba foto lain (JPG/PNG).");
    }
  }

  function closeCrop() {
    if (cropping) URL.revokeObjectURL(cropping.src);
    setCropping(null);
    setError("");
  }

  async function saveCrop(blob: Blob | null) {
    if (!blob) {
      setError("Gagal memproses foto");
      return;
    }
    const form = new FormData();
    form.append("photo", new File([blob], "avatar.jpg", { type: "image/jpeg" }));
    if (await send({ method: "POST", body: form }, "Foto profil diperbarui")) closeCrop();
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
        <p className="text-xs text-slate-500">JPG, PNG, atau WebP. Posisi dan zoom bisa diatur sebelum disimpan.</p>
        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={onPick} hidden />
        {error && !cropping && <p className="text-sm text-red-600" role="alert">{error}</p>}
        {success && <p className="text-sm text-emerald-600" role="status">{success}</p>}
      </div>
      {cropping && (
        <AvatarCropModal image={cropping} saving={loading} error={error} onCancel={closeCrop} onSave={saveCrop} />
      )}
    </div>
  );
}
