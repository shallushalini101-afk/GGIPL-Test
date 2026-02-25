-- AlterTable
ALTER TABLE "InvoiceSettings" ADD COLUMN     "invoiceAddress" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "invoiceCountry" TEXT NOT NULL DEFAULT 'India',
ADD COLUMN     "invoicePincode" TEXT NOT NULL DEFAULT '';
