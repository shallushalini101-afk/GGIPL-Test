# Freeze Checklist

- Currency formatting enforced globally (`formatCurrency` + `.amount-cell`).
- GST logic locked; rate compatibility checks enforced.
- Immutability rules documented and enforced (PO, Invoice, CreditNote).
- Ledger is derived (no stored ledger tables).
- No deletes for financial records without review.
