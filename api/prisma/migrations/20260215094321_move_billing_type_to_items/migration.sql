/*
  Warnings:

  - You are about to drop the column `billingType` on the `PurchaseOrder` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "POItem" ADD COLUMN     "billingType" "POBillingType" NOT NULL DEFAULT 'MONTHLY_FEE';

-- AlterTable
ALTER TABLE "PurchaseOrder" DROP COLUMN "billingType";
