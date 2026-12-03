import { isDeviceCategory } from "@/lib/asset-category";

export type AssetLabel = {
  name: string;
  serialNumber: string;
  specification?: string | null;
  quantity?: number | null;
  category?: string | null;
};

/** Maksimal aset per sekali cetak (satu lembar kertas stiker). */
export const MAX_LABEL_ASSETS = 8;

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Tanpa nama pemegang & kondisi: stiker menempel permanen, keduanya bisa berubah
function labelCard(item: AssetLabel, code: string, logoUrl: string) {
  return `<article class="label">
    <img class="logo" src="${escapeHtml(logoUrl)}" alt="Brown Cinnamons International" />
    <p class="code">${escapeHtml(code)}</p>
    <p class="name">${escapeHtml(item.name)}</p>
    <p class="meta">${escapeHtml(item.specification || "—")}</p>
    ${item.category ? `<p class="meta cat">${escapeHtml(item.category)}</p>` : ""}
  </article>`;
}

/** Kode tiap stiker: perangkat selalu satu kode tanpa nomor; barang lain /1, /2 sesuai jumlah. */
export function labelCodes(item: AssetLabel) {
  const copies = isDeviceCategory(item.category) ? 1 : Math.min(Math.max(Number(item.quantity) || 1, 1), 30);
  if (copies === 1) return [item.serialNumber];
  return Array.from({ length: copies }, (_, index) => `${item.serialNumber}/${index + 1}`);
}

export function printAssetLabels(items: AssetLabel[]) {
  const logoUrl = `${window.location.origin}/logo-bci.png`;
  const cards = items.flatMap((item) => labelCodes(item).map((code) => labelCard(item, code, logoUrl)));

  const popup = window.open("", "_blank", "width=900,height=700");
  if (!popup) return false;

  popup.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Label Aset BCI</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Arial, sans-serif; color: #1c1408; }
    .sheet { display: flex; flex-wrap: wrap; gap: 8px; padding: 12px; }
    .label {
      width: 70mm;
      height: 36mm;
      border: 1px solid #503200;
      border-radius: 3mm;
      padding: 2mm 3mm;
      overflow: hidden;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    /* Logo berbentuk persegi dengan banyak ruang kosong: dipotong ke bagian gambar & tulisannya */
    /* Garis logo sangat tipis: digelapkan & ditebalkan sedikit supaya terbaca di stiker kecil */
    .logo {
      display: block;
      width: 34mm;
      height: 12.5mm;
      margin-left: -1mm;
      object-fit: cover;
      filter: brightness(0.45) contrast(1.8) drop-shadow(0 0 0.3px #2e1d00) drop-shadow(0 0 0.3px #2e1d00);
    }
    .code { margin: 0.5mm 0 0; font-size: 14px; font-weight: 700; font-family: "Courier New", monospace; }
    .name { margin: 0.6mm 0 0; font-size: 12px; font-weight: 700; line-height: 1.2; }
    .meta { margin: 0.5mm 0 0; font-size: 9px; color: #3f3424; }
    .cat { text-transform: uppercase; letter-spacing: 0.06em; font-size: 8px; color: #503200; }
    @media print {
      body { margin: 0; }
      .sheet { gap: 4mm; padding: 4mm; }
    }
  </style>
</head>
<body>
  <div class="sheet">${cards.join("")}</div>
  <script>window.onload = function () { window.print(); };</script>
</body>
</html>`);
  popup.document.close();
  return true;
}
