-- Karyawan yang tidak dipotong karena hari tidak masuk (dipilih HR)
ALTER TABLE "User" ADD COLUMN "payrollNoAbsenceCut" BOOLEAN NOT NULL DEFAULT false;

-- Review payroll per karyawan per periode: hari masuk manual, potongan dibatalkan, persetujuan
ALTER TABLE "PayrollAdjustment" ADD COLUMN "workDaysOverride" INTEGER;
ALTER TABLE "PayrollAdjustment" ADD COLUMN "waivedDeductions" TEXT NOT NULL DEFAULT '';
ALTER TABLE "PayrollAdjustment" ADD COLUMN "approvedTotal" REAL;
ALTER TABLE "PayrollAdjustment" ADD COLUMN "approvedBy" TEXT;
ALTER TABLE "PayrollAdjustment" ADD COLUMN "approvedAt" DATETIME;
