# Schema Freeze

This system is feature-frozen for financial integrity.

## Immutable Entities
- PurchaseOrder (PO)
- Invoice
- CreditNote

## Immutability Rules
- POs become immutable after the first invoice is created.
- Invoices become immutable once IRN is generated.
- Credit Notes become immutable once issued (IRN generated).

## Change Control
- Schema changes require a migration and accounting review.
- Do not alter financial tables without approval.
