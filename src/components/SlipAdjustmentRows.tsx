import { formatRupiah } from "@/lib/payroll-policy";

type Props = {
  adjustment?: { allowance: number; mealAllowance: number; note: string | null } | null;
  adminFee?: number;
  extraPay?: number;
  deductions?: { key: string; label: string; amount: number; waived: boolean }[];
};

/** Baris tambahan & potongan slip (setelah gaji pokok + lembur). */
export function SlipAdjustmentRows({ adjustment, adminFee = 0, extraPay = 0, deductions = [] }: Props) {
  const rows: [string, number, string][] = [
    ["Upah Hari Lebih", extraPay, ""],
    ["Insentif / Tunjangan", adjustment?.allowance ?? 0, ""],
    ["Uang Makan", adjustment?.mealAllowance ?? 0, ""],
    ["Biaya Admin Transfer", adminFee, ""],
    ...deductions.filter((d) => !d.waived).map((d): [string, number, string] => [d.label, -d.amount, "text-red-700"]),
  ];
  return (
    <>
      {rows
        .filter(([, amount]) => amount !== 0)
        .map(([label, amount, cls]) => (
          <div key={label} className={`flex justify-between ${cls}`}>
            <span>{label}</span>
            <span>{amount < 0 ? `−${formatRupiah(-amount)}` : formatRupiah(amount)}</span>
          </div>
        ))}
      {adjustment?.note && <p className="text-xs text-slate-500">Ket: {adjustment.note}</p>}
    </>
  );
}
