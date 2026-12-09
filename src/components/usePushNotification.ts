"use client";

import { useEffect, useState } from "react";
import { useToast } from "@/components/ToastProvider";

export type PushState =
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

export const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isStandalone = () =>
  matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

/** Status & aksi notifikasi push di perangkat ini (dipakai kartu Profil dan popup dashboard). */
export function usePushNotification() {
  const { showToast } = useToast();
  const [state, setState] = useState<PushState>("loading");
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

  return { state, busy, enable, disable };
}
