import { romanMonth } from "@/lib/invoice";

/** Jenis dokumen arsip → kode di nomor dokumen */
export const ARCHIVE_CATEGORIES: Record<string, string> = {
  SK: "Surat Keputusan",
  SP: "Surat Perjanjian / Kontrak",
  MOU: "Nota Kesepahaman (MoU)",
  BA: "Berita Acara",
  SPK: "Surat Perintah Kerja",
  ST: "Surat Tugas",
  SKET: "Surat Keterangan",
  UND: "Surat Undangan",
  PEMB: "Surat Pemberitahuan",
  MEMO: "Memo Internal",
  INV: "Invoice",
  KW: "Kwitansi",
  PO: "Purchase Order",
  PNW: "Surat Penawaran",
  LAP: "Laporan",
  LGL: "Dokumen Legal (Akta / NIB / NPWP)",
  LAIN: "Lainnya",
};

/** `{urut}/{KODE}/{PT}/{bulan romawi}/{tahun}` — contoh 086/INV/PIC/XII/2026 */
export function formatArchiveNumber(opts: { sequence: number; category: string; company: string; date: Date }) {
  const seq = String(Math.max(1, opts.sequence)).padStart(3, "0");
  return `${seq}/${opts.category.trim().toUpperCase()}/${opts.company.trim().toUpperCase()}/${romanMonth(opts.date.getMonth())}/${opts.date.getFullYear()}`;
}

/** Nomor manual (dokumen lama) — hanya huruf, angka, dan / . - spasi */
export function normalizeArchiveNumber(raw: string): string | null {
  const v = raw.trim().replace(/\s+/g, " ").toUpperCase();
  return v.length >= 3 && v.length <= 80 && /^[A-Z0-9/.\- ]+$/.test(v) ? v : null;
}
