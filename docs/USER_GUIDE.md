# GGIPL User Guide (Non-Technical)

This guide is for finance and operations users who want to use GGIPL without technical setup knowledge.

## 1) What GGIPL Is

GGIPL is a business system used to manage:
- Purchase Orders (PO)
- Invoices
- Travel Invoices
- Credit Notes and Debit Notes
- Employee and account master data
- Audit tracking of key actions

Think of it as a single place to run your billing and GST workflow.

## 2) Who Can Use What (Roles)

Your access depends on your user role.

- `SUPER_ADMIN`:
  - Full access
  - Can edit Invoice & GST Settings
  - Can manage roles of other users
- `ADMIN`:
  - Can operate day-to-day finance workflows
  - Can create/edit most records
- `USER`:
  - Very limited access in current version (mainly personal profile)

If you get `Forbidden` or cannot see actions, contact your `SUPER_ADMIN`.

## 3) First-Time Setup Checklist

Ask your admin team to do these once before daily operations:

1. Open `Settings` -> `Company Settings`
   - Fill company profile, PAN, GSTIN, address.
2. In the same page, fill `Invoice & GST Settings` (SUPER_ADMIN only).
3. Open `Settings` -> `Accounts`
   - Add customer/vendor account master data.
4. Open `Settings` -> `Service Types`
   - Add services with HSN/SAC and default GST%.
5. Open `Employees`
   - Add employee details.
6. Open `Settings` -> `Users`
   - Create user accounts and assign roles.

Without this master data, PO and invoice creation becomes difficult.

## 4) Daily Workflow (Recommended Order)

### A. Create Purchase Order

Go to `Purchase Orders` -> `Create PO`.

Fill:
- PO number and dates
- Account (company)
- Employee(s)
- Service items (description, quantity, rate, GST)

Save the PO.

Use `Create Amendment` on a PO when contract values change.

### B. Create Standard Invoice

Go to `Invoices` -> `Create Invoice`.

Select:
- PO
- Employee
- Invoice date and billing month
- Invoice items

Important:
- Invoice number should follow `S-...` style (example: `S-2026-001`).

From invoice list, you can:
- Edit draft invoice
- Preview PDF
- Download PDF
- Delete draft invoice (only if still draft and not IRN-issued)

### C. Create Travel Invoice

Go to `TR Invoices` -> `Create Travel Invoice`.

Fill:
- PO and employee
- Expense items (category, dates, mode, receipt details, amount)
- Optional adjustment values and note applications

Then manage from list:
- Edit
- Preview PDF
- Download PDF
- Delete only while still IRN draft

### D. Create Credit Note / Debit Note

Credit Note:
- Go to `Credit Notes` -> `Create`
- Link to an invoice
- Enter base amount, GST type/rate, reason

Debit Note:
- Go to `Debit Notes` -> `Create`
- Link to an invoice
- Enter taxable amount

Rules:
- Only `DRAFT` notes can be edited or deleted.
- After issue/IRN steps, edits are locked.

### E. Monitor Travel Dashboard

Go to `Dashboard` -> `Travel Dashboard`.

Use it to:
- Track PO amount vs invoice utilization
- View employee and invoice mapping
- Filter/search by year, PO, employee, invoice
- Export report to CSV (`Export Excel` button)

## 5) Status Meanings (Simple)

Common statuses you will see:

- `DRAFT`: record is still editable.
- `SUBMITTED`: sent forward in workflow.
- `IRN_GENERATED` / `IRN GENERATED`: IRN done; core fields are usually locked.
- `CANCELLED`: cancelled record; usually cannot be edited/deleted.
- `PAID` / `REJECTED` (travel workflow): payment decision outcome.
- `ISSUED` / `ADJUSTED` (notes): note finalized or applied.

## 6) Common Problems and Quick Fixes

- "Cannot delete":
  - The record is no longer draft or already linked/issued.
- "Invalid format" for invoice/travel invoice number:
  - Use `S-...` format (example: `S-2026-001`).
- "Forbidden":
  - Your role does not allow the action.
- Duplicate PAN/GSTIN/account errors:
  - Check master data for existing records before creating new ones.

## 7) Glossary

- PO: Purchase Order
- IRN: Invoice Reference Number
- HSN/SAC: GST classification codes for goods/services
- GST: Tax used in India billing (CGST, SGST, IGST)

## 8) If You Need Help

Share these details with your internal admin/support person:
- Module name (Invoices, PO, Credit Notes, etc.)
- Record number (PO/Invoice/Note number)
- Exact error text
- What action you were trying to perform

## 9) URL Reference (Web Only)

Use these clean web URLs for sharing and navigation.

Base domain:
- `https://www.ggipl.com`

Common routes:
- Login: `https://www.ggipl.com/login`
- Dashboard: `https://www.ggipl.com/dashboard`
- Purchase Orders: `https://www.ggipl.com/purchase-orders`
- Invoices: `https://www.ggipl.com/invoices`
- Travel Invoices: `https://www.ggipl.com/tr-invoices`
- Credit Notes: `https://www.ggipl.com/credit-notes`
- Debit Notes: `https://www.ggipl.com/debit-notes`
- Employees: `https://www.ggipl.com/employees`
- Settings: `https://www.ggipl.com/settings`
- Accounts: `https://www.ggipl.com/settings/accounts`
- Service Types: `https://www.ggipl.com/settings/services`
- Users: `https://www.ggipl.com/settings/users`
- Company Settings: `https://www.ggipl.com/settings/company-settings`
- Audit Logs: `https://www.ggipl.com/settings/audit-logs`
- Travel Dashboard: `https://www.ggipl.com/dashboard/travel-dashboard`
- Profile: `https://www.ggipl.com/profile`
