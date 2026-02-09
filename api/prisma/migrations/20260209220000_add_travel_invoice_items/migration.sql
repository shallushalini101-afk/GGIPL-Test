-- CreateTable
CREATE TABLE IF NOT EXISTS "TravelInvoiceItem" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "invoiceId" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "fromDate" TIMESTAMP(3) NOT NULL,
  "toDate" TIMESTAMP(3) NOT NULL,
  "mode" TEXT NOT NULL,
  "receiptNo" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  CONSTRAINT "TravelInvoiceItem_pkey" PRIMARY KEY ("id")
);

-- Indexes
CREATE INDEX IF NOT EXISTS "TravelInvoiceItem_invoiceId_idx" ON "TravelInvoiceItem"("invoiceId");

-- FKs
ALTER TABLE "TravelInvoiceItem"
  ADD CONSTRAINT "TravelInvoiceItem_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
