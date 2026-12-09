-- Sementara semua PT masuk 09:00 (tepat waktu s/d 09:30, 09:31 terlambat).
-- Pilihan shift LBB (BCG 1/2/3) dimatikan sampai aturan shift disepakati;
-- bisa dihidupkan lagi di Pengaturan > Presensi per PT.

-- Pastikan ada jadwal aktif 09:00.
INSERT INTO "WorkSchedule" ("id", "shiftName", "standardClockIn", "standardClockOut", "isActive")
SELECT 'jadwal-0900-semua-pt', 'Shift Pagi', '09:00', '17:00', 1
WHERE NOT EXISTS (
  SELECT 1 FROM "WorkSchedule" WHERE "standardClockIn" = '09:00' AND "isActive" = 1
);

-- Semua PT pakai jadwal 09:00 tersebut, tanpa pilihan shift.
UPDATE "CompanyPresensiConfig"
SET "workScheduleId" = (
      SELECT "id" FROM "WorkSchedule"
      WHERE "standardClockIn" = '09:00' AND "isActive" = 1
      ORDER BY ("shiftName" = 'Shift Pagi') DESC, "id"
      LIMIT 1
    ),
    "shiftOptions" = NULL;

-- Jadwal khusus per karyawan yang bukan 09:00 ikut dilepas (kembali ke jadwal PT).
UPDATE "User"
SET "workScheduleId" = NULL
WHERE "workScheduleId" IS NOT NULL
  AND "workScheduleId" NOT IN (SELECT "id" FROM "WorkSchedule" WHERE "standardClockIn" = '09:00');
