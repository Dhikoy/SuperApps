"use client";

import { useEffect, useState } from "react";
import { useToast } from "@/components/ToastProvider";

type State =
  | "loading"
  | "unsupported"
  | "ios-install" // iPhone/iPad: push hanya jalan bila dibuka dari ikon Layar Utama
  | "not-configured"
  | "denied"
  | "off"
  | "on";

function base64UrlToBytes(value: string) {
  const base64 = (value + "=".repeat((4 - (value.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () =>
  matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

export function PushNotificationCard() {
  const { showToast } = useToast();
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [publicKey, setPublicKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) return setState(isIos() && !isStandalone() ? "ios-install" : "unsupported");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      const res = await fetch(`/api/push${sub ? `?endpoint=${encodeURIComponent(sub.endpoint)}` : ""}`);
      const data = (await res.json().catch(() => ({}))) as { publicKey?: string | null; subscribed?: boolean };
      if (cancelled) return;
      setPublicKey(data.publicKey ?? null);
      if (!data.publicKey) setState("not-configured");
      else if (Notification.permission === "denied") setState("denied");
      else setState(sub && data.subscribed ? "on" : "off");
    })().catch(() => !cancelled && setState("unsupported"));
    return () => {
      cancelled = true;
    };
  }, []);

  async function enable() {
    if (!publicKey) return;
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      const sub =
        existing ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(publicKey) }));
      const res = await fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      if (!res.ok) throw new Error();
      setState("on");
      showToast("Notifikasi aktif di perangkat ini", "success");
    } catch {
      showToast("Gagal mengaktifkan notifikasi", "error");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setState("off");
      showToast("Notifikasi dimatikan di perangkat ini", "success");
    } catch {
      showToast("Gagal mematikan notifikasi", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border bg-white p-5 sm:p-6 max-w-xl space-y-3">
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
