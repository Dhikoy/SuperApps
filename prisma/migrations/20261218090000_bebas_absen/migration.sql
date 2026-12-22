-- Karyawan yang boleh kerja tanpa absen (diatur HR di Master Karyawan).
ALTER TABLE "User" ADD COLUMN "attendanceExempt" BOOLEAN NOT NULL DEFAULT false;
