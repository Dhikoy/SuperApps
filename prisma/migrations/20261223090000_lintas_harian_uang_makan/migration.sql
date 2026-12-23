-- Lintas kantor untuk satu tanggal (diizinkan HR) & uang makan BMCG otomatis di payroll.
CREATE TABLE "CrossOfficeDay" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CrossOfficeDay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("nik") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CrossOfficeDay_userId_date_key" ON "CrossOfficeDay"("userId", "date");

ALTER TABLE "User" ADD COLUMN "bmcgMeal" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "PayrollAdjustment" ADD COLUMN "bmcgMeal" BOOLEAN NOT NULL DEFAULT false;
