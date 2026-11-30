import { after, NextRequest, NextResponse } from "next/server";
import { requestPasswordReset } from "@/lib/password-reset";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  if (!checkRateLimit(`forgot-ip:${getClientIp(request)}`, 10, 10 * 60_000)) {
    return NextResponse.json({ error: "Terlalu banyak permintaan. Coba lagi nanti." }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const userId = typeof body?.userId === "string" ? body.userId.trim().toLowerCase() : "";
  if (!userId || userId.length > 50) {
    return NextResponse.json({ error: "User ID wajib diisi" }, { status: 400 });
  }
  if (!checkRateLimit(`forgot-user:${userId}`, 5, 60 * 60_000)) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan kode. Coba lagi dalam 1 jam." },
      { status: 429 }
    );
  }

  // Setelah respons, supaya lama respons tidak membocorkan apakah akun ada
  after(() => requestPasswordReset(userId).catch((err) => console.error("[forgot-password]", err)));
  return NextResponse.json({ ok: true });
}
