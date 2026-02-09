/*
  Warnings:

  - Added the required column `endDate` to the `PurchaseOrder` table without a default value. This is not possible if the table is not empty.
  - Added the required column `startDate` to the `PurchaseOrder` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "POBillingType" AS ENUM ('ONE_TIME', 'MONTHLY', 'REIMBURSEMENT_LIMIT');

-- AlterTable
ALTER TABLE "PurchaseOrder"
ADD COLUMN     "billingType" "POBillingType" NOT NULL DEFAULT 'ONE_TIME',
ADD COLUMN     "endDate" TIMESTAMP(3),
ADD COLUMN     "reimbursementLimit" DECIMAL(12,2),
ADD COLUMN     "startDate" TIMESTAMP(3);

-- Backfill service period for existing rows
UPDATE "PurchaseOrder"
SET "startDate" = COALESCE("startDate", "poDate"),
    "endDate" = COALESCE("endDate", "validTill");

-- Enforce NOT NULL after backfill
ALTER TABLE "PurchaseOrder"
ALTER COLUMN "startDate" SET NOT NULL,
ALTER COLUMN "endDate" SET NOT NULL;
