-- Payroll sekarang memakai gaji yang berlaku di periodenya (UserSalary.effectiveFrom), bukan selalu yang terbaru.
-- Gaji yang sudah ada dianggap berlaku sejak awal, supaya angka payroll sekarang tidak berubah:
-- untuk tanggal yang sama dipakai yang paling baru disimpan (createdAt), sama seperti sebelumnya.
UPDATE "UserSalary" SET "effectiveFrom" = '2020-01-01T00:00:00.000+00:00';
