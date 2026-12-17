"use client";

import { usePushNotification } from "@/components/usePushNotification";

export function PushNotificationCard() {
  const { state, busy, enable, disable } = usePushNotification();

  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-5 sm:p-6 max-w-xl space-y-3">
      <h2 className="font-semibold text-slate-900">Notifikasi di perangkat ini</h2>
      <p className="text-sm text-slate-500">
        Pemberitahuan langsung ke HP/laptop: pengingat absen, cuti & lembur (pengajuan dan keputusan), pengajuan dana,
        koreksi absen, dan task baru. Tetap muncul walau aplikasi ditutup.
      </p>

      {state === "loading" && <p className="text-sm text-slate-500">Memeriksa perangkat...</p>}

      {state === "ios-install" && (
        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Di iPhone/iPad, pasang aplikasi dulu: ketuk <b>Bagikan</b> → <b>Tambah ke Layar Utama</b>, lalu buka
          SuperApps dari ikon tersebut dan aktifkan di sini (butuh iOS 16.4 atau lebih baru).
        </p>
      )}

      {state === "unsupported" && (
        <p className="text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
          Browser ini tidak mendukung notifikasi. Coba Chrome (Android/laptop) atau aplikasi yang dipasang di Layar Utama.
        </p>
      )}

      {state === "not-configured" && (
        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Notifikasi belum dikonfigurasi di server. Hubungi admin IT.
        </p>
      )}

      {state === "denied" && (
        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Izin notifikasi diblokir. Buka pengaturan situs di browser (ikon gembok di samping alamat) → Notifikasi →
          Izinkan, lalu muat ulang halaman ini.
        </p>
      )}

      {state === "on" && (
        <div className="space-y-2">
          <p className="text-sm text-emerald-700">Aktif di perangkat ini.</p>
          <button type="button" disabled={busy} onClick={disable} className="btn-secondary text-sm">
            {busy ? "Memproses..." : "Matikan notifikasi"}
          </button>
        </div>
      )}

      {state === "off" && (
        <button type="button" disabled={busy} onClick={enable} className="btn-primary text-sm">
          {busy ? "Memproses..." : "Aktifkan notifikasi"}
        </button>
      )}
    </div>
  );
}
