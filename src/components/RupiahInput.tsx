"use client";

/** Input nominal rupiah: tampil dengan titik ribuan (5.000.000), nilai yang dikirim tetap angka polos ("5000000"). */
export function RupiahInput({
  value,
  onChange,
  className,
  ...rest
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  value: string;
  onChange: (digits: string) => void;
}) {
  const digits = value.replace(/\D/g, "");
  return (
    <div className={`relative ${className ?? ""}`}>
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">Rp</span>
      <input
        {...rest}
        type="text"
        inputMode="numeric"
        value={digits ? Number(digits).toLocaleString("id-ID") : ""}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, ""))}
        className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
      />
    </div>
  );
}
