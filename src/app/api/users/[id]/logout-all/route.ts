import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { revokeSessionsByAdmin } from "@/lib/password-reset";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const result = await revokeSessionsByAdmin(session, id);
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json(result);
}
