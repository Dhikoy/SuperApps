import { NextRequest, NextResponse } from "next/server";
import { resetPassword } from "@/lib/password-reset";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  if (!checkRateLimit(`reset-ip:${getClientIp(request)}`, 20, 10 * 60_000)) {
    return NextResponse.json({ error: "Terlalu banyak percobaan. Coba lagi nanti." }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const userId = typeof body?.userId === "string" ? body.userId.trim().toLowerCase() : "";
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";

  if (!userId || userId.length > 50 || !/^\d{6}$/.test(code)) {
    return NextResponse.json({ error: "Kode harus 6 digit angka" }, { status: 400 });
  }
  if (newPassword.length < 6) {
    return NextResponse.json({ error: "Password baru minimal 6 karakter" }, { status: 400 });
  }

  if (!(await resetPassword(userId, code, newPassword))) {
    return NextResponse.json(
      { error: "Kode salah atau kedaluwarsa. Periksa lagi atau minta kode baru." },
      { status: 400 }
    );
  }
  return NextResponse.json({ ok: true });
}
