-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Company" (
    "code" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Company" ("code", "createdAt", "description", "isActive", "name", "sortOrder", "updatedAt") SELECT "code", "createdAt", "description", "isActive", "name", "sortOrder", "updatedAt" FROM "Company";
DROP TABLE "Company";
ALTER TABLE "new_Company" RENAME TO "Company";
CREATE TABLE "new_CompanyPresensiConfig" (
    "company" TEXT NOT NULL PRIMARY KEY,
    "officeLocationId" TEXT,
    "workScheduleId" TEXT,
    "workDaysPerMonth" INTEGER NOT NULL DEFAULT 22,
    "shiftOptions" TEXT,
    CONSTRAINT "CompanyPresensiConfig_officeLocationId_fkey" FOREIGN KEY ("officeLocationId") REFERENCES "OfficeLocation" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CompanyPresensiConfig_workScheduleId_fkey" FOREIGN KEY ("workScheduleId") REFERENCES "WorkSchedule" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_CompanyPresensiConfig" ("company", "officeLocationId", "shiftOptions", "workDaysPerMonth", "workScheduleId") SELECT "company", "officeLocationId", "shiftOptions", "workDaysPerMonth", "workScheduleId" FROM "CompanyPresensiConfig";
DROP TABLE "CompanyPresensiConfig";
ALTER TABLE "new_CompanyPresensiConfig" RENAME TO "CompanyPresensiConfig";
CREATE TABLE "new_User" (
    "nik" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'STAFF',
    "company" TEXT,
    "jobTitle" TEXT,
    "birthDate" DATETIME,
    "joinDate" DATETIME,
    "bankAccount" TEXT,
    "homeAddress" TEXT,
    "flexibleAttendance" BOOLEAN NOT NULL DEFAULT false,
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
    "passwordResetRequestedAt" DATETIME,
    "supervisorId" TEXT,
    "departmentId" TEXT,
    "jobGradeId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "officeLocationId" TEXT,
    "workScheduleId" TEXT,
    "telegramChatId" TEXT,
    "telegramUsername" TEXT,
    "telegramLinkedAt" DATETIME,
    CONSTRAINT "User_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "User" ("nik") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "User_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "User_jobGradeId_fkey" FOREIGN KEY ("jobGradeId") REFERENCES "JobGrade" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "User_officeLocationId_fkey" FOREIGN KEY ("officeLocationId") REFERENCES "OfficeLocation" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "User_workScheduleId_fkey" FOREIGN KEY ("workScheduleId") REFERENCES "WorkSchedule" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_User" ("bankAccount", "birthDate", "company", "createdAt", "departmentId", "flexibleAttendance", "homeAddress", "jobGradeId", "jobTitle", "joinDate", "mustChangePassword", "name", "nik", "officeLocationId", "password", "passwordResetRequestedAt", "role", "supervisorId", "telegramChatId", "telegramLinkedAt", "telegramUsername", "updatedAt", "userId", "workScheduleId") SELECT "bankAccount", "birthDate", "company", "createdAt", "departmentId", "flexibleAttendance", "homeAddress", "jobGradeId", "jobTitle", "joinDate", "mustChangePassword", "name", "nik", "officeLocationId", "password", "passwordResetRequestedAt", "role", "supervisorId", "telegramChatId", "telegramLinkedAt", "telegramUsername", "updatedAt", "userId", "workScheduleId" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_userId_key" ON "User"("userId");
CREATE UNIQUE INDEX "User_telegramChatId_key" ON "User"("telegramChatId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "Task_assigneeId_idx" ON "Task"("assigneeId");
