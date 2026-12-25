/** Teks status tarikan: void mengikuti struk batal yang ada di rentang, bukan hanya void baru. */
export function formatPosSyncMessage(
  days: number,
  sales: number,
  completedSales: number,
  pendingSales: number,
  voidSales: number,
  changedSales: number
): string {
  const parts = [`${completedSales} sah`];
  if (pendingSales > 0) parts.push(`${pendingSales} pending`);
  parts.push(`${voidSales} void`, `${changedSales} berubah`);
  return `${days} hari: ${sales} struk (${parts.join(", ")})`;
}
