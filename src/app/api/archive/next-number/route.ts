import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/roles";
import { ARCHIVE_CATEGORIES } from "@/lib/archive";
import { nextArchiveNumber, parseArchiveDate } from "@/lib/archive-server";

/** Pratinjau nomor otomatis sebelum disimpan. */
export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.role, "archive:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const params = request.nextUrl.searchParams;
  const category = (params.get("category") ?? "").toUpperCase();
  const company = (params.get("company") ?? "").toUpperCase();
  const date = parseArchiveDate(params.get("date"));
  if (!ARCHIVE_CATEGORIES[category] || !company || !date) {
    return NextResponse.json({ error: "Lengkapi jenis, PT, dan tanggal" }, { status: 400 });
  }
  const { docNumber } = await nextArchiveNumber(category, company, date);
  return NextResponse.json({ docNumber });
}
