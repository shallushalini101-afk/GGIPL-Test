# Freeze Notes — GST IRN Simulation

Release Tag: v1.0-gst-irn-sim-complete

## Draft vs Issued vs Cancelled
- Draft documents are editable.
- Issued documents are immutable (financial fields locked; metadata-only edits where explicitly allowed).
- Cancelled documents are fully immutable and reject all edits, re-issue attempts, and PDF regeneration.

## Delete vs Cancel Rules
- DELETE is allowed only when status = DRAFT and no IRN exists.
- If status != DRAFT, return 405 with:
  "Submitted documents cannot be deleted. Use cancel instead."
- No records are deleted for submitted/issued documents.

## IRN Lifecycle Rules
- Issue generates IRN, Ack No, Ack Date, Signed QR using the shared IRN service interface.
- Cancel requires status = ISSUED and IRN present.
- Cancel sets:
  - status = CANCELLED
  - immutableAt
  - immutableReason = "IRN_CANCELLED"
- Cancel rejects if IRN missing or document already CANCELLED.

## Dummy IRN Disclaimer
- IRN generation and cancellation use mock services only.
- No real API calls are made; IRN values are simulated.

## Ledger Inclusion
- Only ISSUED documents are included in ledger calculations.
- CANCELLED documents are excluded.
- Travel Invoices are non-ledger for this release.

## Derived-only Fields
- Credit Note items: `cgstRate` and `sgstRate` are derived from the reference invoice.
- Debit Note: `cgst`, `sgst`, and `igst` are derived from the reference invoice.
