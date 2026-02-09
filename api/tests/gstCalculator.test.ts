import { strict as assert } from "node:assert";
import test from "node:test";
import { calculateGstTotals } from "../src/utils/gstCalculator";

test("GST calculator applies CGST+SGST for intra-state", () => {
  const totals = calculateGstTotals(
    [{ description: "Service", quantity: 1, rate: 1000, hsnSac: "9985" }],
    "TAX_EXCLUSIVE",
    { cgst: 9, sgst: 9, igst: 0 }
  );
  assert.equal(totals.subtotal, 1000);
  assert.equal(totals.cgst, 90);
  assert.equal(totals.sgst, 90);
  assert.equal(totals.igst, 0);
  assert.equal(totals.total, 1180);
});

test("GST calculator applies IGST for inter-state", () => {
  const totals = calculateGstTotals(
    [{ description: "Service", quantity: 1, rate: 1000, hsnSac: "9985" }],
    "TAX_EXCLUSIVE",
    { cgst: 0, sgst: 0, igst: 18 }
  );
  assert.equal(totals.subtotal, 1000);
  assert.equal(totals.cgst, 0);
  assert.equal(totals.sgst, 0);
  assert.equal(totals.igst, 180);
  assert.equal(totals.total, 1180);
});

test("GST calculator can use explicit amount and preserve zero rates", () => {
  const totals = calculateGstTotals(
    [{ description: "Note", quantity: 2, rate: 500, amount: 900, hsnSac: "9985", cgstRate: 9, sgstRate: 9, igstRate: 0 }],
    "TAX_EXCLUSIVE",
    { cgst: 0, sgst: 0, igst: 0 },
    { applyDefaultsOnZero: false, useItemAmount: true }
  );
  assert.equal(totals.subtotal, 900);
  assert.equal(totals.cgst, 81);
  assert.equal(totals.sgst, 81);
  assert.equal(totals.igst, 0);
  assert.equal(totals.total, 1062);
});
