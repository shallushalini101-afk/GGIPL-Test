# GGIPL

## Finance Freeze v1
- Date: 2026-02-08
- Scope frozen: Invoices, Credit Notes, Purchase Orders, Ledger, GST Summary

## System Freeze Notes
- IRN is mocked (see TODOs for env-based toggle).
- Financial deletes are restricted to draft-only deletes.
- Cancel vs Delete rules are enforced (cancel for issued/IRN, delete only for drafts).
- Post-issue edits are metadata-only (immutability enforced after issue/IRN).
