import webpush from "web-push";
import { prisma } from "@/lib/prisma";
import { hasPermission, type Role } from "@/lib/roles";
import { appBaseUrl } from "@/lib/telegram/client";

export type PushMessage = { title: string; body: string; url?: string };

let configured: boolean | null = null;

/** Kunci VAPID dari .env (dibuat otomatis oleh deploy/vps-update.sh). */
export function vapidPublicKey() {
  return process.env.VAPID_PUBLIC_KEY?.trim() || null;
}

function ready() {
  if (configured !== null) return configured;
  const pub = vapidPublicKey();
  const priv = process.env.VAPID_PRIVATE_KEY?.trim();
  configured = Boolean(pub && priv);
  // Subjek VAPID wajib https: atau mailto:; saat dev (http://localhost) pakai domain produksi
  const base = appBaseUrl();
  if (configured) webpush.setVapidDetails(base.startsWith("https://") ? base : "https://appsbci.com", pub!, priv!);
  return configured;
}

/** Kirim notifikasi ke semua perangkat milik NIK tersebut. Gagal kirim tidak pernah melempar error. */
export async function sendPush(niks: (string | null | undefined)[], msg: PushMessage) {
  const ids = [...new Set(niks.filter((n): n is string => Boolean(n)))];
  if (ids.length === 0 || !ready()) return 0;
  const subs = await prisma.pushSubscription.findMany({ where: { userId: { in: ids } } });
  const payload = JSON.stringify(msg);
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
          { TTL: 12 * 60 * 60 }
        );
        sent++;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        // 404/410: langganan sudah dicabut di perangkat itu
        if (status === 404 || status === 410) {
          await prisma.pushSubscription.delete({ where: { id: s.id } }).catch(() => {});
        } else {
          console.error("[push:error]", status ?? err);
        }
      }
    })
  );
  return sent;
}

/** Kirim ke semua pengguna (yang berlangganan) dengan izin tertentu. */
export async function pushToPermission(permission: Parameters<typeof hasPermission>[1], msg: PushMessage) {
  if (!ready()) return 0;
  const users = await prisma.user.findMany({
    where: { pushSubscriptions: { some: {} } },
    select: { nik: true, role: true },
  });
  return sendPush(
    users.filter((u) => hasPermission(u.role as Role, permission)).map((u) => u.nik),
    msg
  );
}

// Layanan push resmi browser; alamat lain ditolak agar server tidak bisa disuruh mengirim ke host sembarang
const PUSH_HOSTS = ["fcm.googleapis.com", "push.services.mozilla.com", "push.apple.com", "notify.windows.com"];

export function isPushEndpoint(endpoint: string) {
  try {
    const url = new URL(endpoint);
    return (
      url.protocol === "https:" &&
      endpoint.length <= 1000 &&
      PUSH_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`))
    );
  } catch {
    return false;
  }
}
