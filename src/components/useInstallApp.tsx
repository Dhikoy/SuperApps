"use client";

import { useSyncExternalStore } from "react";
import { isIos, isStandalone } from "@/components/usePushNotification";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export type InstallMode = "hidden" | "prompt" | "ios" | "manual";

/** prompt = dialog install bawaan Chrome; ios/manual = tampilkan langkah manual. */
export function installMode(opts: { standalone: boolean; installed: boolean; canPrompt: boolean; ios: boolean }): InstallMode {
  if (opts.standalone || opts.installed) return "hidden";
  if (opts.canPrompt) return "prompt";
  return opts.ios ? "ios" : "manual";
}

// Ditangkap saat modul dimuat: event ini hanya dikirim sekali per halaman.
// shortcut: bila event terkirim sebelum modul ini dimuat, tombol jatuh ke langkah manual; pindahkan ke skrip inline di layout bila itu sering terjadi.
let deferred: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // ganti mini-infobar Chrome dengan item di pusat notifikasi
    deferred = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installed = true;
    notify();
  });
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const mq = matchMedia("(display-mode: standalone)");
  mq.addEventListener("change", cb);
  return () => {
    listeners.delete(cb);
    mq.removeEventListener("change", cb);
  };
}

const getMode = () => installMode({ standalone: isStandalone(), installed, canPrompt: deferred !== null, ios: isIos() });

/**
 * Status install PWA di perangkat ini.
 * install() membuka dialog bawaan browser bila ada; mengembalikan false bila perlu langkah manual.
 */
export function useInstallApp() {
  const mode = useSyncExternalStore(subscribe, getMode, () => "hidden" as InstallMode);

  async function install(): Promise<boolean> {
    if (!deferred) return false;
    const event = deferred;
    deferred = null; // prompt() hanya bisa dipakai sekali
    await event.prompt();
    const { outcome } = await event.userChoice;
    if (outcome === "accepted") installed = true;
    notify();
    return true;
  }

  return { mode, install };
}

/** Langkah install manual (iPhone / browser tanpa dialog install). */
export function InstallSteps({ ios }: { ios: boolean }) {
  return ios ? (
    <ol className="list-decimal space-y-1 pl-5">
      <li>
        Buka halaman ini di <b>Safari</b>.
      </li>
      <li>
        Ketuk <b>Bagikan</b> (kotak dengan panah ke atas).
      </li>
      <li>
        Pilih <b>Tambah ke Layar Utama</b> → <b>Tambah</b>.
      </li>
    </ol>
  ) : (
    <ol className="list-decimal space-y-1 pl-5">
      <li>
        Ketuk menu browser <b>⋮</b> di pojok kanan atas.
      </li>
      <li>
        Pilih <b>Install aplikasi</b> atau <b>Tambahkan ke Layar utama</b>.
      </li>
      <li>
        Dibuka dari WhatsApp/Instagram? Buka dulu tautannya di <b>Chrome</b>.
      </li>
    </ol>
  );
}
