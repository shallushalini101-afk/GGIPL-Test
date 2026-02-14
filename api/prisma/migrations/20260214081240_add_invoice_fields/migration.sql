/*
  Warnings:

  - You are about to drop the column `city` on the `CompanySettings` table. All the data in the column will be lost.
  - You are about to drop the column `ackDate` on the `DebitNote` table. All the data in the column will be lost.
  - You are about to drop the column `ackNo` on the `DebitNote` table. All the data in the column will be lost.
  - You are about to drop the column `irn` on the `DebitNote` table. All the data in the column will be lost.
  - You are about to drop the column `signedQr` on the `DebitNote` table. All the data in the column will be lost.
  - You are about to drop the column `address` on the `InvoiceSettings` table. All the data in the column will be lost.
  - You are about to drop the column `city` on the `InvoiceSettings` table. All the data in the column will be lost.
  - You are about to drop the column `country` on the `InvoiceSettings` table. All the data in the column will be lost.
  - You are about to drop the column `pincode` on the `InvoiceSettings` table. All the data in the column will be lost.
  - You are about to drop the column `state` on the `InvoiceSettings` table. All the data in the column will be lost.
  - You are about to drop the column `ackDate` on the `TravelInvoice` table. All the data in the column will be lost.
  - You are about to drop the column `ackNo` on the `TravelInvoice` table. All the data in the column will be lost.
  - You are about to drop the column `irn` on the `TravelInvoice` table. All the data in the column will be lost.
  - You are about to drop the column `signedQr` on the `TravelInvoice` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[travelInvoiceId]` on the table `IRNRecord` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[debitNoteId]` on the table `IRNRecord` will be added. If there are existing duplicate values, this will fail.
  - Made the column `irnNumber` on table `IRNRecord` required. This step will fail if there are existing NULL values in that column.
  - Made the column `signedQr` on table `IRNRecord` required. This step will fail if there are existing NULL values in that column.
  - Added the required column `invoiceCity` to the `InvoiceSettings` table without a default value. This is not possible if the table is not empty.
  - Added the required column `invoiceStateCode` to the `InvoiceSettings` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "IRNRecord_irnNumber_idx";

-- DropIndex
DROP INDEX "IRNRecord_irnNumber_key";

-- AlterTable
ALTER TABLE "CompanySettings" DROP COLUMN "city",
ADD COLUMN     "invoiceFooterNotes" TEXT DEFAULT '';

-- AlterTable
ALTER TABLE "DebitNote" DROP COLUMN "ackDate",
DROP COLUMN "ackNo",
DROP COLUMN "irn",
DROP COLUMN "signedQr";

-- AlterTable
ALTER TABLE "IRNRecord" ADD COLUMN     "debitNoteId" TEXT,
ADD COLUMN     "travelInvoiceId" TEXT,
ALTER COLUMN "irnNumber" SET NOT NULL,
ALTER COLUMN "signedQr" SET NOT NULL;

-- AlterTable
ALTER TABLE "InvoiceSettings" DROP COLUMN "address",
DROP COLUMN "city",
DROP COLUMN "country",
DROP COLUMN "pincode",
DROP COLUMN "state",
ADD COLUMN     "invoiceCity" TEXT NOT NULL,
ADD COLUMN     "invoiceStateCode" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "TravelInvoice" DROP COLUMN "ackDate",
DROP COLUMN "ackNo",
DROP COLUMN "irn",
DROP COLUMN "signedQr";

-- CreateIndex
CREATE UNIQUE INDEX "IRNRecord_travelInvoiceId_key" ON "IRNRecord"("travelInvoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "IRNRecord_debitNoteId_key" ON "IRNRecord"("debitNoteId");

-- AddForeignKey
ALTER TABLE "IRNRecord" ADD CONSTRAINT "IRNRecord_travelInvoiceId_fkey" FOREIGN KEY ("travelInvoiceId") REFERENCES "TravelInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IRNRecord" ADD CONSTRAINT "IRNRecord_debitNoteId_fkey" FOREIGN KEY ("debitNoteId") REFERENCES "DebitNote"("id") ON DELETE CASCADE ON UPDATE CASCADE;
