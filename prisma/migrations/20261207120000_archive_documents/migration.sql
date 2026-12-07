-- CreateTable
CREATE TABLE "ArchiveDocument" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "docNumber" TEXT NOT NULL,
    "sequence" INTEGER,
    "category" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "docDate" DATETIME NOT NULL,
    "notes" TEXT,
    "fileName" TEXT,
    "fileOriginalName" TEXT,
    "signedFileName" TEXT,
    "signedOriginalName" TEXT,
    "signedAt" DATETIME,
    "createdBy" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "ArchiveDocument_docNumber_key" ON "ArchiveDocument"("docNumber");

-- CreateIndex
CREATE INDEX "ArchiveDocument_company_idx" ON "ArchiveDocument"("company");

-- CreateIndex
CREATE INDEX "ArchiveDocument_category_docDate_idx" ON "ArchiveDocument"("category", "docDate");

-- CreateIndex
CREATE INDEX "ArchiveDocument_docDate_idx" ON "ArchiveDocument"("docDate");

