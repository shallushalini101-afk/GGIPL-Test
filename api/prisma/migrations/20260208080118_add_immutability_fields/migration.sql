-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "immutableAt" TIMESTAMP(3),
ADD COLUMN     "immutableReason" TEXT;

-- AlterTable
ALTER TABLE "PurchaseOrder" ADD COLUMN     "immutableAt" TIMESTAMP(3),
ADD COLUMN     "immutableReason" TEXT;
