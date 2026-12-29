-- Jatah cuti tahunan per karyawan (hari kerja), diatur HR di Edit Profil
ALTER TABLE "User" ADD COLUMN "annualLeaveQuota" INTEGER NOT NULL DEFAULT 12;
