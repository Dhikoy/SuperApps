"use client";

import { useState } from "react";
import { INPUT_CLASS } from "@/components/ui";
import { Modal } from "@/components/ui/Modal";
import { hrFetchJson } from "@/lib/hr-fetch";
import { toDateKey } from "@/lib/holidays";

export function formatDay(day: string) {
  if (day === toDateKey(new Date())) return "hari ini";
  return new Date(`${day}T00:00:00+07:00`).toLocaleDateString("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Jakarta",
  });
}

/** Izin lintas kantor per tanggal untuk satu karyawan (tugas luar mendadak). */
export function CrossOfficeModal({
  user,
  onChange,
  onClose,
}: {
  user: { nik: string; name: string; crossOfficeDates: string[] };
  onChange: (dates: string[]) => void;
  onClose: () => void;
}) {
  const today = toDateKey(new Date());
  const [day, setDay] = useState(today);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(date: string, allowed: boolean) {
    setError("");
    setSaving(true);
    const res = await hrFetchJson("/api/hr/cross-office", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: user.nik, date, allowed }),
    });
    setSaving(false);
    if (!res.ok) return setError(res.error);
    const others = user.crossOfficeDates.filter((d) => d !== date);
    onChange(allowed ? [...others, date].sort() : others);
  }

  return (
    <Modal title="Lintas kantor harian" subtitle={user.name} onClose={onClose}>
      <p className="text-sm text-slate-600">
        Pada tanggal ini karyawan boleh clock in dan clock out dari lokasi mana pun. Besoknya otomatis kembali wajib di
        kantor. Untuk tugas ke luar kota tetap pakai Perjalanan Dinas.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save(day, true);
        }}
        className="flex items-end gap-2"
      >
        <label className="flex-1 text-xs font-medium text-slate-500">
          Tanggal
          <input
            type="date"
            required
            min={today}
            value={day}
            onChange={(e) => setDay(e.target.value)}
            className={`${INPUT_CLASS} mt-1`}
          />
        </label>
        <button type="submit" disabled={saving || user.crossOfficeDates.includes(day)} className="btn-primary">
          {user.crossOfficeDates.includes(day) ? "Sudah diizinkan" : "Izinkan"}
        </button>
      </form>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {user.crossOfficeDates.length > 0 && (
        <ul className="space-y-1.5 text-sm">
          {user.crossOfficeDates.map((d) => (
            <li key={d} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
              <span className="font-medium text-slate-800 first-letter:uppercase">{formatDay(d)}</span>
              <button
                type="button"
                disabled={saving}
                onClick={() => save(d, false)}
                className="text-xs font-semibold text-red-600 hover:underline disabled:opacity-50"
              >
                Batalkan
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
