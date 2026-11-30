import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { resetPasswordByAdmin } from "@/lib/password-reset";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const result = await resetPasswordByAdmin(session, id, body?.newPassword);
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json(result);
}
