type Props = {
  item: { gajiPokok: number; approval: { status: "PENDING" | "APPROVED" | "CHANGED"; by: string | null } };
};

export function PayrollStatusBadge({ item }: Props) {
  if (item.gajiPokok <= 0) return <span className="text-xs text-slate-400">Gaji pokok belum di-set</span>;
  const map = {
    APPROVED: ["bg-emerald-50 text-emerald-700 ring-emerald-200", "Disetujui"],
    CHANGED: ["bg-amber-50 text-amber-700 ring-amber-200", "Berubah sejak disetujui"],
    PENDING: ["bg-slate-100 text-slate-600 ring-slate-200", "Belum disetujui"],
  } as const;
  const [cls, label] = map[item.approval.status];
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${cls}`} title={item.approval.by ? `oleh ${item.approval.by}` : undefined}>
      {label}
    </span>
  );
}
