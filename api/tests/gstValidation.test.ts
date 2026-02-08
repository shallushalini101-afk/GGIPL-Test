import { strict as assert } from "node:assert";
import test from "node:test";
import { assertCreditNoteWithinInvoiceTotals, deriveCreditNoteTotals, deriveDebitNoteTotals } from "../src/services/gstValidation";

const singleSlabInvoiceItems = [
  { hsnSac: "9985", cgstRate: 9, sgstRate: 9, igstRate: 0 },
  { hsnSac: "9985", cgstRate: 9, sgstRate: 9, igstRate: 0 },
];

const multiSlabInvoiceItems = [
  { hsnSac: "9985", cgstRate: 9, sgstRate: 9, igstRate: 0 },
  { hsnSac: "9986", cgstRate: 6, sgstRate: 6, igstRate: 0 },
];
const igstInvoiceItems = [
  { hsnSac: "9985", cgstRate: 0, sgstRate: 0, igstRate: 18 },
];

test("Credit note with higher taxable must fail", () => {
  assert.throws(() => {
    assertCreditNoteWithinInvoiceTotals({
      invoiceSubtotal: 1000,
      invoiceTotal: 1180,
      existingCreditNoteTotal: 0,
      taxableAmount: 1100,
      total: 1298,
    });
  }, /taxable amount exceeds/i);
});

test("Credit note with mismatched GST (HSN not on invoice) must fail", () => {
  assert.throws(() => {
    deriveCreditNoteTotals({
      invoiceItems: singleSlabInvoiceItems,
      noteItems: [{ description: "Mismatch", quantity: 1, rate: 100, hsnSac: "9999" }],
    });
  }, /GST slab missing|HSN\/SAC/i);
});

test("Credit note without GST in payload must pass", () => {
  const totals = deriveCreditNoteTotals({
    invoiceItems: singleSlabInvoiceItems,
    noteItems: [{ description: "OK", quantity: 2, rate: 100, hsnSac: "9985" }],
  });
  assert.equal(totals.cgst, 18);
  assert.equal(totals.sgst, 18);
  assert.equal(totals.total, 236);
});

test("Debit note auto-calculates GST from invoice slab", () => {
  const totals = deriveDebitNoteTotals({
    invoiceItems: singleSlabInvoiceItems,
    taxableAmount: 1000,
  });
  assert.equal(totals.cgst, 90);
  assert.equal(totals.sgst, 90);
  assert.equal(totals.igst, 0);
});

test("Debit note rejects multiple slabs", () => {
  assert.throws(() => {
    deriveDebitNoteTotals({
      invoiceItems: multiSlabInvoiceItems,
      taxableAmount: 100,
    });
  }, /single invoice GST slab/i);
});

test("IGST credit note derives IGST only", () => {
  const totals = deriveCreditNoteTotals({
    invoiceItems: igstInvoiceItems,
    noteItems: [{ description: "IGST", quantity: 1, rate: 1000, hsnSac: "9985" }],
  });
  assert.equal(totals.cgst, 0);
  assert.equal(totals.sgst, 0);
  assert.equal(totals.igst, 180);
  assert.equal(totals.total, 1180);
});

test("Credit note rejects mixed IGST and CGST/SGST slabs", () => {
  assert.throws(() => {
    deriveCreditNoteTotals({
      invoiceItems: [{ hsnSac: "9985", cgstRate: 9, sgstRate: 9, igstRate: 18 }],
      noteItems: [{ description: "Mixed", quantity: 1, rate: 100, hsnSac: "9985" }],
    });
  }, /mixed IGST and CGST/i);
});
