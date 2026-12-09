"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { isStandalone, usePushNotification, type PushState } from "@/components/usePushNotification";

const DISMISS_KEY = "push-prompt-dismissed";

/**
 * Muncul tiap kali aplikasi dibuka sampai notifikasi aktif di perangkat ini ("Nanti" hanya untuk sesi ini).
 * Di aplikasi terpasang (PWA) status "off" wajib dijawab: tanpa tombol Nanti.
 */
export function shouldShowPushPrompt(state: PushState, dismissed: boolean, standalone = false): boolean {
  if (standalone && state === "off") return true;
  return !dismissed && (state === "off" || state === "denied" || state === "ios-install");
}

/** Browser tetap butuh satu ketukan "Izinkan"; yang bisa dipaksa hanya popup-nya tidak bisa ditutup. */
export function isPushPromptForced(state: PushState, standalone: boolean): boolean {
  return standalone && state === "off";
}

export function PushPrompt() {
  const { state, busy, enable } = usePushNotification();
  const [dismissed, setDismissed] = useState(
    () => typeof window !== "undefined" && sessionStorage.getItem(DISMISS_KEY) === "1"
  );
  const standalone = typeof window !== "undefined" && isStandalone();
  if (!shouldShowPushPrompt(state, dismissed, standalone)) return null;
  const forced = isPushPromptForced(state, standalone);

  const later = () => {
    sessionStorage.setItem(DISMISS_KEY, "1");
    setDismissed(true);
  };

  return (
    <Modal
      title="Aktifkan notifikasi"
      subtitle="Supaya tidak lupa clock in & clock out"
      onClose={forced ? undefined : later}
    >
      <div className="space-y-3 text-sm text-slate-600">
        <p>
          Anda akan diingatkan saat jam masuk dan jam pulang, serta kabar cuti, lembur, dan task — walau aplikasi
          sedang ditutup.
        </p>

        {state === "off" && (
          <p className="rounded-lg bg-[#fdf6e8] px-3 py-2 text-[#503200]">
            Tekan <b>Aktifkan</b>, lalu pilih <b>Izinkan</b> pada pertanyaan browser.
          </p>
        )}
        {state === "denied" && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800">
            Notifikasi sedang <b>diblokir</b> di browser ini. Ketuk ikon gembok di samping alamat situs → Notifikasi →
            <b> Izinkan</b>, lalu muat ulang halaman.
          </p>
        )}
        {state === "ios-install" && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800">
            Di iPhone/iPad: ketuk <b>Bagikan</b> → <b>Tambah ke Layar Utama</b>, lalu buka SuperApps dari ikon tersebut
            dan aktifkan notifikasi (butuh iOS 16.4 atau lebih baru).
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          {!forced && (
            <button type="button" onClick={later} className="btn-secondary text-sm">
              Nanti
            </button>
          )}
          {state === "off" && (
            <button type="button" disabled={busy} onClick={enable} className="btn-primary text-sm">
              {busy ? "Memproses..." : "Aktifkan"}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
