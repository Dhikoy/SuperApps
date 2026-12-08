/** Huruf kecil tanpa aksen/tanda baca berlebih, untuk pencarian longgar. */
export function normalizeSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Semua kata di query harus muncul (urutan bebas). Query kosong = cocok. */
export function matchesSearch(haystack: string, query: string): boolean {
  const words = normalizeSearch(query).split(" ").filter(Boolean);
  if (words.length === 0) return true;
  const text = normalizeSearch(haystack);
  return words.every((w) => text.includes(w));
}
