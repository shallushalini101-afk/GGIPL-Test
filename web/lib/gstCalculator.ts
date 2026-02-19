export type TaxCalculationMode = "TAX_EXCLUSIVE" | "TAX_INCLUSIVE";

export type GstDefaults = {
  cgst: number;
  sgst: number;
  igst: number;
};

export const DEFAULT_GST_RATES: GstDefaults = {
  cgst: 9,
  sgst: 9,
  igst: 18,
};

type GstItemInput = {
  description: string;
  quantity: number;
  rate: number;
  hsnSac: string;
  unit?: string;
  cgstRate?: number;
  sgstRate?: number;
  igstRate?: number;
  amount?: number;
};

function calcExclusive(gross: number, totalRate: number) {
  const taxable = gross;
  const tax = (taxable * totalRate) / 100;
  return { taxable, tax };
}

function calcInclusive(gross: number, totalRate: number) {
  const taxable = totalRate === 0 ? gross : gross / (1 + totalRate / 100);
  const tax = gross - taxable;
  return { taxable, tax };
}

export function calculateGstTotals(
  items: GstItemInput[],
  mode: TaxCalculationMode,
  defaults: GstDefaults,
  options?: { applyDefaultsOnZero?: boolean; useItemAmount?: boolean }
) {
  const applyDefaultsOnZero = options?.applyDefaultsOnZero !== false;
  const useItemAmount = options?.useItemAmount === true;
  let subtotal = 0;
  let cgst = 0;
  let sgst = 0;
  let igst = 0;

  const computedItems = items.map((item) => {
    const qtyRaw = Number(item.quantity);
    const rateRaw = Number(item.rate);
    const qty = Number.isFinite(qtyRaw) ? qtyRaw : 0;
    const rate = Number.isFinite(rateRaw) ? rateRaw : 0;
    const gross =
      useItemAmount && item.amount != null && !Number.isNaN(Number(item.amount))
        ? Number(item.amount)
        : qty * rate;

    const cgstRate =
      item.cgstRate == null || (applyDefaultsOnZero && item.cgstRate === 0) ? defaults.cgst : Number(item.cgstRate);
    const sgstRate =
      item.sgstRate == null || (applyDefaultsOnZero && item.sgstRate === 0) ? defaults.sgst : Number(item.sgstRate);
    const igstRate =
      item.igstRate == null || (applyDefaultsOnZero && item.igstRate === 0) ? defaults.igst : Number(item.igstRate);
    const totalRate = cgstRate + sgstRate + igstRate;

    const calc = mode === "TAX_INCLUSIVE" ? calcInclusive(gross, totalRate) : calcExclusive(gross, totalRate);

    const itemCgst = (calc.tax * cgstRate) / (totalRate || 1);
    const itemSgst = (calc.tax * sgstRate) / (totalRate || 1);
    const itemIgst = (calc.tax * igstRate) / (totalRate || 1);
    const itemTotal = calc.taxable + itemCgst + itemSgst + itemIgst;

    subtotal += calc.taxable;
    cgst += itemCgst;
    sgst += itemSgst;
    igst += itemIgst;

    return {
      description: item.description,
      quantity: qty,
      unit: "NOS",
      rate,
      hsnSac: item.hsnSac,
      cgstRate,
      sgstRate,
      igstRate,
      taxableAmount: Number(calc.taxable.toFixed(2)),
      cgstAmount: Number(itemCgst.toFixed(2)),
      sgstAmount: Number(itemSgst.toFixed(2)),
      igstAmount: Number(itemIgst.toFixed(2)),
      totalAmount: Number(itemTotal.toFixed(2)),
      amount: Number(calc.taxable.toFixed(2)),
    };
  });

  const total = subtotal + cgst + sgst + igst;

  return {
    subtotal: Number(subtotal.toFixed(2)),
    cgst: Number(cgst.toFixed(2)),
    sgst: Number(sgst.toFixed(2)),
    igst: Number(igst.toFixed(2)),
    total: Number(total.toFixed(2)),
    items: computedItems,
  };
}

export const calculateInvoiceTotals = calculateGstTotals;
