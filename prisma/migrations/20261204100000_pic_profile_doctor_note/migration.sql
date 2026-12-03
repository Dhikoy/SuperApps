-- Tanggal aset diterima PIC
ALTER TABLE "Asset" ADD COLUMN "receivedAt" DATETIME;

-- Nomor telepon karyawan (profil PIC aset)
ALTER TABLE "User" ADD COLUMN "phone" TEXT;

-- Izin/sakit > 3 hari: surat dokter dikirim langsung ke HRD
ALTER TABLE "LeaveRequest" ADD COLUMN "documentViaHrd" BOOLEAN NOT NULL DEFAULT false;

-- Aset lama: tanggal terima diambil dari riwayat (pinjam aktif / serah terima selesai) ke PIC yang sama
UPDATE "Asset" SET "receivedAt" = (
  SELECT MAX(COALESCE(l, t), COALESCE(t, l)) FROM (
    SELECT
      (SELECT MAX(al."signedAt") FROM "AssetLoanItem" ai JOIN "AssetLoan" al ON al."id" = ai."loanId"
        WHERE ai."assetId" = "Asset"."id" AND al."status" = 'ACTIVE' AND al."borrowerId" = "Asset"."userId") AS l,
      (SELECT MAX(tr."completedAt") FROM "AssetTransfer" tr
        WHERE tr."assetId" = "Asset"."id" AND tr."status" = 'completed' AND tr."toUserId" = "Asset"."userId") AS t
  )
)
WHERE "receivedAt" IS NULL AND "userId" IS NOT NULL;
