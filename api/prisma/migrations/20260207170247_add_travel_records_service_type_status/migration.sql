-- CreateEnum
CREATE TYPE "POServiceType" AS ENUM ('GOODS', 'SERVICES', 'TRAVEL');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "POStatus" ADD VALUE 'APPROVED';
ALTER TYPE "POStatus" ADD VALUE 'ACTIVE';

-- AlterTable
ALTER TABLE "PurchaseOrder" ADD COLUMN     "serviceType" "POServiceType" NOT NULL DEFAULT 'SERVICES';

-- CreateTable
CREATE TABLE "TravelRecord" (
    "id" TEXT NOT NULL,
    "poId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "totalAllowedAmount" DECIMAL(12,2) NOT NULL,
    "advancePaid" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "totalBillsSubmitted" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "totalInvoiced" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TravelRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TravelRecord_poId_idx" ON "TravelRecord"("poId");

-- CreateIndex
CREATE INDEX "TravelRecord_employeeId_idx" ON "TravelRecord"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "TravelRecord_poId_employeeId_key" ON "TravelRecord"("poId", "employeeId");

-- AddForeignKey
ALTER TABLE "TravelRecord" ADD CONSTRAINT "TravelRecord_poId_fkey" FOREIGN KEY ("poId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TravelRecord" ADD CONSTRAINT "TravelRecord_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
