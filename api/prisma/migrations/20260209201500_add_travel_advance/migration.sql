-- CreateEnum
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TravelAdvanceStatus') THEN
    CREATE TYPE "TravelAdvanceStatus" AS ENUM ('OPEN', 'CLOSED');
  END IF;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "TravelAdvance" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "poId" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "usedAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "status" "TravelAdvanceStatus" NOT NULL DEFAULT 'OPEN',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TravelAdvance_pkey" PRIMARY KEY ("id")
);

-- Indexes
CREATE INDEX IF NOT EXISTS "TravelAdvance_poId_idx" ON "TravelAdvance"("poId");
CREATE INDEX IF NOT EXISTS "TravelAdvance_employeeId_idx" ON "TravelAdvance"("employeeId");

-- FKs
ALTER TABLE "TravelAdvance"
  ADD CONSTRAINT "TravelAdvance_poId_fkey" FOREIGN KEY ("poId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TravelAdvance"
  ADD CONSTRAINT "TravelAdvance_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
