-- Format finance: karyawan LBB juga dapat lembur (÷173; hari kerja x1, libur x2)
UPDATE "PayrollPolicy"
SET "overtimeWeekday" = 1.0,
    "overtimeHoliday" = 2.0,
    "description" = 'Senin–Minggu shifting. Gaji = (pokok ÷ 26) × hari kerja aktual + lembur (÷173 jam; hari kerja ×1, libur ×2).'
WHERE "company" = 'LBB' AND "overtimeWeekday" IS NULL;
