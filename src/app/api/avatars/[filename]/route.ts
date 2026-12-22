import fs from "fs/promises";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { photoContentType } from "@/lib/asset-photo";
import { resolveAvatar } from "@/lib/avatar";

/** Foto profil boleh dilihat semua karyawan yang login (supaya saling mengenali). */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ filename: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { filename } = await params;
  const fullPath = resolveAvatar(filename);
  if (!fullPath) return NextResponse.json({ error: "Not found" }, { status: 404 });
  // Hanya foto yang sedang dipakai seseorang (foto lama yang sudah diganti tidak dilayani)
  const owner = await prisma.user.findFirst({ where: { avatarPath: filename }, select: { nik: true } });
  if (!owner) return NextResponse.json({ error: "Not found" }, { status: 404 });

  try {
    const buffer = await fs.readFile(fullPath);
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": photoContentType(filename),
        // Nama file berubah setiap ganti foto, jadi aman di-cache lama
        "Cache-Control": "private, max-age=2592000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}
