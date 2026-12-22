import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { deleteAvatar, saveAvatar } from "@/lib/avatar";

/** Ganti foto profil sendiri (form field "photo": JPG/PNG/WebP, maks 5 MB). */
export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const form = await request.formData().catch(() => null);
  const photo = form?.get("photo");
  if (!(photo instanceof File)) return NextResponse.json({ error: "Pilih file foto" }, { status: 400 });

  try {
    const user = await prisma.user.findUnique({ where: { nik: session.nik }, select: { avatarPath: true } });
    const avatarPath = await saveAvatar(session.nik, photo);
    await prisma.user.update({ where: { nik: session.nik }, data: { avatarPath } });
    if (user?.avatarPath && user.avatarPath !== avatarPath) await deleteAvatar(user.avatarPath);
    return NextResponse.json({ avatarPath });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menyimpan foto";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

/** Hapus foto profil sendiri — kembali ke inisial. */
export async function DELETE() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const user = await prisma.user.findUnique({ where: { nik: session.nik }, select: { avatarPath: true } });
  await prisma.user.update({ where: { nik: session.nik }, data: { avatarPath: null } });
  await deleteAvatar(user?.avatarPath);
  return NextResponse.json({ avatarPath: null });
}
