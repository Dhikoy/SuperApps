/** Kategori aset fisik untuk ringkasan & stiker. Kategori lama (mis. "Asset Ruko") tetap boleh dipakai. */
export const ASSET_CATEGORIES = ["Perangkat Elektronik", "Furnitur", "Peralatan", "Lainnya"] as const;

/** Perangkat: satu unit satu stiker, tanpa nomor urut /1, /2. */
export const DEVICE_CATEGORY = "Perangkat Elektronik";

export const isDeviceCategory = (category: string | null | undefined) => category === DEVICE_CATEGORY;

export type CategorySummary = { category: string; items: number; units: number };

/** Jumlah jenis barang & total unit per kategori, urut sesuai daftar baku lalu sisanya. */
export function summarizeByCategory(assets: { category: string | null; quantity: number | null }[]) {
  const map = new Map<string, CategorySummary>();
  for (const a of assets) {
    const category = a.category?.trim() || "Tanpa kategori";
    const s = map.get(category) ?? { category, items: 0, units: 0 };
    s.items += 1;
    s.units += a.quantity || 1;
    map.set(category, s);
  }
  const rank = (c: string) => {
    const i = (ASSET_CATEGORIES as readonly string[]).indexOf(c);
    return i === -1 ? ASSET_CATEGORIES.length : i;
  };
  return [...map.values()].sort((a, b) => rank(a.category) - rank(b.category) || a.category.localeCompare(b.category));
}
