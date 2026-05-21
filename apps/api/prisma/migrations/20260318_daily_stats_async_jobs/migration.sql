CREATE TABLE IF NOT EXISTS "DailyStat" (
  "id" TEXT NOT NULL,
  "schoolId" TEXT NOT NULL,
  "date" TIMESTAMP(3) NOT NULL,
  "newStudents" INTEGER NOT NULL DEFAULT 0,
  "newEnrollments" INTEGER NOT NULL DEFAULT 0,
  "paymentsCount" INTEGER NOT NULL DEFAULT 0,
  "paymentsAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "activeStudents" INTEGER NOT NULL DEFAULT 0,
  "inactiveStudents" INTEGER NOT NULL DEFAULT 0,
  "outstandingAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "DailyStat_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DailyStat_schoolId_fkey"
    FOREIGN KEY ("schoolId") REFERENCES "School"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "DailyStat_schoolId_date_key"
  ON "DailyStat"("schoolId", "date");

CREATE INDEX IF NOT EXISTS "DailyStat_date_idx"
  ON "DailyStat"("date");

CREATE INDEX IF NOT EXISTS "DailyStat_schoolId_date_idx"
  ON "DailyStat"("schoolId", "date");
