-- AlterTable
ALTER TABLE "DebitNote"
ADD COLUMN "adjustedTaxableAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN "adjustedCgst" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN "adjustedSgst" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN "adjustedIgst" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "NoteApplication" (
  "id" TEXT NOT NULL,
  "creditNoteId" TEXT,
  "debitNoteId" TEXT,
  "invoiceId" TEXT,
  "travelInvoiceId" TEXT,
  "applyTaxable" DECIMAL(12,2) NOT NULL,
  "appliedCgst" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "appliedSgst" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "appliedIgst" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "NoteApplication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NoteApplication_creditNoteId_idx" ON "NoteApplication"("creditNoteId");
CREATE INDEX "NoteApplication_debitNoteId_idx" ON "NoteApplication"("debitNoteId");
CREATE INDEX "NoteApplication_invoiceId_idx" ON "NoteApplication"("invoiceId");
CREATE INDEX "NoteApplication_travelInvoiceId_idx" ON "NoteApplication"("travelInvoiceId");

-- AddForeignKey
ALTER TABLE "NoteApplication" ADD CONSTRAINT "NoteApplication_creditNoteId_fkey"
FOREIGN KEY ("creditNoteId") REFERENCES "CreditNote"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "NoteApplication" ADD CONSTRAINT "NoteApplication_debitNoteId_fkey"
FOREIGN KEY ("debitNoteId") REFERENCES "DebitNote"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "NoteApplication" ADD CONSTRAINT "NoteApplication_invoiceId_fkey"
FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "NoteApplication" ADD CONSTRAINT "NoteApplication_travelInvoiceId_fkey"
FOREIGN KEY ("travelInvoiceId") REFERENCES "TravelInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
