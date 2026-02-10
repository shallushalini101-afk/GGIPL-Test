-- AlterTable
ALTER TABLE "PurchaseOrder" ALTER COLUMN "parentPoId" SET DATA TYPE TEXT,
ALTER COLUMN "supersededByPoId" SET DATA TYPE TEXT;

-- AlterTable
ALTER TABLE "TravelAdvance" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "TravelInvoiceItem" ALTER COLUMN "id" DROP DEFAULT;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_parentPoId_fkey" FOREIGN KEY ("parentPoId") REFERENCES "PurchaseOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_supersededByPoId_fkey" FOREIGN KEY ("supersededByPoId") REFERENCES "PurchaseOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "idx_po_parent" RENAME TO "PurchaseOrder_parentPoId_idx";
