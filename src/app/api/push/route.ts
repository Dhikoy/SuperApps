import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isPushEndpoint, sendPush, vapidPublicKey } from "@/lib/push";

export const dynamic = "force-dynamic";

/** Kunci publik untuk berlangganan + apakah perangkat ini sudah terdaftar. */
export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const endpoint = request.nextUrl.searchParams.get("endpoint");
  const subscribed = endpoint
    ? Boolean(await prisma.pushSubscription.findFirst({ where: { endpoint, userId: session.nik } }))
    : false;
  return NextResponse.json({ publicKey: vapidPublicKey(), subscribed });
}

/** Simpan langganan perangkat ini, lalu kirim notifikasi uji. */
export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as {
    endpoint?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown };
  } | null;
  const endpoint = typeof body?.endpoint === "string" ? body.endpoint : "";
  const p256dh = typeof body?.keys?.p256dh === "string" ? body.keys.p256dh : "";
  const auth = typeof body?.keys?.auth === "string" ? body.keys.auth : "";
  if (!isPushEndpoint(endpoint) || !p256dh || !auth || p256dh.length > 200 || auth.length > 100) {
    return NextResponse.json({ error: "Data langganan tidak valid" }, { status: 400 });
  }

  // Satu perangkat = satu langganan; pindah akun di perangkat yang sama memindahkan pemiliknya
  await prisma.pushSubscription.upsert({
    where: { endpoint },
    create: { endpoint, p256dh, auth, userId: session.nik },
    update: { p256dh, auth, userId: session.nik },
  });
  await sendPush([session.nik], {
    title: "Notifikasi aktif",
    body: "Anda akan menerima pemberitahuan SuperApps di perangkat ini.",
    url: "/dashboard/profil",
  });
  return NextResponse.json({ ok: true });
}

/** Berhenti berlangganan di perangkat ini. */
export async function DELETE(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { endpoint?: unknown } | null;
  if (typeof body?.endpoint !== "string") {
    return NextResponse.json({ error: "Endpoint wajib diisi" }, { status: 400 });
  }
  await prisma.pushSubscription.deleteMany({ where: { endpoint: body.endpoint, userId: session.nik } });
  return NextResponse.json({ ok: true });
}
