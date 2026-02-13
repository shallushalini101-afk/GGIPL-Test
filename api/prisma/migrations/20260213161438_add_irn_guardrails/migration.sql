/*
  Warnings:

  - You are about to drop the column `invoiceFooterNotes` on the `CompanySettings` table. All the data in the column will be lost.
  - You are about to drop the column `invoiceCity` on the `InvoiceSettings` table. All the data in the column will be lost.
  - You are about to drop the column `invoiceStateCode` on the `InvoiceSettings` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[irnNumber]` on the table `IRNRecord` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "CompanySettings" DROP COLUMN "invoiceFooterNotes",
ADD COLUMN     "city" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "IRNRecord" ADD COLUMN     "signedInvoice" TEXT,
ALTER COLUMN "irnNumber" DROP NOT NULL,
ALTER COLUMN "signedQr" DROP NOT NULL;

-- AlterTable
ALTER TABLE "InvoiceSettings" DROP COLUMN "invoiceCity",
DROP COLUMN "invoiceStateCode",
ADD COLUMN     "address" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "city" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "country" TEXT NOT NULL DEFAULT 'India',
ADD COLUMN     "pincode" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "state" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE INDEX "IRNRecord_irnNumber_idx" ON "IRNRecord"("irnNumber");

-- CreateIndex
CREATE UNIQUE INDEX "IRNRecord_irnNumber_key" ON "IRNRecord"("irnNumber");
