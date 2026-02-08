type InvoiceItemGst = {
  hsnSac: string;
  cgstRate: number;
  sgstRate: number;
  igstRate: number;
};

type GstSlab = {
  cgstRate: number;
  sgstRate: number;
  igstRate: number;
};

type NoteItemInput = {
  description: string;
  hsnSac: string;
  quantity: number;
  rate: number;
  amount?: number;
};

function toNumber(value: any) {
  return Number(value || 0);
}

function slabKey(slab: GstSlab) {
  return `${slab.cgstRate.toFixed(4)}|${slab.sgstRate.toFixed(4)}|${slab.igstRate.toFixed(4)}`;
}

function buildInvoiceSlabIndex(invoiceItems: InvoiceItemGst[]) {
  if (!invoiceItems || invoiceItems.length === 0) {
    throw new Error("Invoice items missing for GST derivation");
  }

  const slabByHsn = new Map<string, GstSlab>();
  const slabSet = new Map<string, GstSlab>();
  const ambiguousHsn = new Set<string>();

  for (const item of invoiceItems) {
    const slab = {
      cgstRate: toNumber(item.cgstRate),
      sgstRate: toNumber(item.sgstRate),
      igstRate: toNumber(item.igstRate),
    };
    const key = slabKey(slab);
    slabSet.set(key, slab);

    const existing = slabByHsn.get(item.hsnSac);
    if (!existing) {
      slabByHsn.set(item.hsnSac, slab);
    } else if (slabKey(existing) !== key) {
      ambiguousHsn.add(item.hsnSac);
    }
  }

  return {
    slabs: Array.from(slabSet.values()),
    slabByHsn,
    ambiguousHsn,
  };
}

function getTaxableAmount(item: NoteItemInput) {
  if (item.amount != null && !Number.isNaN(Number(item.amount))) {
    return toNumber(item.amount);
  }
  return toNumber(item.quantity) * toNumber(item.rate);
}

export function validateGstMatchesInvoice(
  invoiceItems: InvoiceItemGst[],
  noteItems: Array<{ hsnSac: string }>
) {
  const { slabs, slabByHsn, ambiguousHsn } = buildInvoiceSlabIndex(invoiceItems);

  if (ambiguousHsn.size > 0) {
    throw new Error("Invoice has multiple GST slabs for the same HSN/SAC. Cannot derive GST for notes.");
  }

  if (slabs.length === 1) {
    for (const item of noteItems) {
      if (!item.hsnSac || !slabByHsn.has(item.hsnSac)) {
        throw new Error("Credit/Debit note items must reference invoice HSN/SAC for GST derivation.");
      }
    }
    return { slabs, slabByHsn, defaultSlab: slabs[0] };
  }

  for (const item of noteItems) {
    if (!item.hsnSac || !slabByHsn.has(item.hsnSac)) {
      throw new Error("Credit/Debit note items must reference invoice HSN/SAC for GST derivation.");
    }
  }

  return { slabs, slabByHsn, defaultSlab: null as GstSlab | null };
}

export function deriveCreditNoteTotals(params: {
  invoiceItems: InvoiceItemGst[];
  noteItems: NoteItemInput[];
}) {
  const { slabs, slabByHsn, defaultSlab } = validateGstMatchesInvoice(params.invoiceItems, params.noteItems);

  if (slabs.some((slab) => slab.igstRate > 0 && (slab.cgstRate > 0 || slab.sgstRate > 0))) {
    throw new Error("Invoice has mixed IGST and CGST/SGST rates. Fix invoice item tax rates before creating a credit note.");
  }

  let taxableAmount = 0;
  let cgst = 0;
  let sgst = 0;
  let igst = 0;

  const computedItems = params.noteItems.map((item) => {
    const taxable = getTaxableAmount(item);
    const slab = defaultSlab ?? slabByHsn.get(item.hsnSac)!;
    const itemCgst = (taxable * slab.cgstRate) / 100;
    const itemSgst = (taxable * slab.sgstRate) / 100;
    const itemIgst = (taxable * slab.igstRate) / 100;

    taxableAmount += taxable;
    cgst += itemCgst;
    sgst += itemSgst;
    igst += itemIgst;

    return {
      description: item.description,
      quantity: toNumber(item.quantity),
      rate: toNumber(item.rate),
      hsnSac: item.hsnSac,
      cgstRate: slab.cgstRate,
      sgstRate: slab.sgstRate,
      igstRate: slab.igstRate,
      amount: Number(taxable.toFixed(2)),
    };
  });

  const total = taxableAmount + cgst + sgst + igst;

  return {
    taxableAmount: Number(taxableAmount.toFixed(2)),
    cgst: Number(cgst.toFixed(2)),
    sgst: Number(sgst.toFixed(2)),
    igst: Number(igst.toFixed(2)),
    total: Number(total.toFixed(2)),
    items: computedItems,
  };
}

export function deriveDebitNoteTotals(params: {
  invoiceItems: InvoiceItemGst[];
  taxableAmount: number;
}) {
  const { slabs } = validateGstMatchesInvoice(params.invoiceItems, []);

  if (slabs.length !== 1) {
    throw new Error("Debit note GST must match a single invoice GST slab.");
  }

  const slab = slabs[0];
  const taxableAmount = toNumber(params.taxableAmount);
  const cgst = (taxableAmount * slab.cgstRate) / 100;
  const sgst = (taxableAmount * slab.sgstRate) / 100;
  const igst = (taxableAmount * slab.igstRate) / 100;

  return {
    taxableAmount: Number(taxableAmount.toFixed(2)),
    cgst: Number(cgst.toFixed(2)),
    sgst: Number(sgst.toFixed(2)),
    igst: Number(igst.toFixed(2)),
  };
}

export function assertCreditNoteWithinInvoiceTotals(params: {
  invoiceSubtotal: number;
  invoiceTotal: number;
  existingCreditNoteTotal: number;
  taxableAmount: number;
  total: number;
}) {
  if (params.taxableAmount > params.invoiceSubtotal) {
    throw new Error("Credit note taxable amount exceeds invoice taxable amount");
  }

  const totalWithNew = params.existingCreditNoteTotal + params.total;
  if (totalWithNew > params.invoiceTotal) {
    throw new Error("Sum of credit notes exceeds invoice total");
  }
}
