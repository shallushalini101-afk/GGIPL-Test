import { prisma } from "../config/prisma";
import { InvoiceStatus, TaxCalculationMode } from "@prisma/client";

type InvoiceItemInput = {
  description: string;
  quantity: number;
  rate: number;
  hsnSac: string;
  cgstRate?: number;
  sgstRate?: number;
  igstRate?: number;
  amount?: number;
};

type CreditNoteApplicationInput = {
  creditNoteId: string;
  applyTaxable: number;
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

function toNumber(value: any) {
  return Number(value || 0);
}

function rateMatch(a: number, b: number) {
  return Math.abs(Number(a.toFixed(4)) - Number(b.toFixed(4))) < 0.0001;
}

export async function createInvoiceWithSnapshot(input: {
  invoiceNumber: string;
  invoiceDate: string;
  invoiceId?: string;
  poId: string;
  employeeId: string;
  accountId: string;
  status: InvoiceStatus;
  items: InvoiceItemInput[];
  taxType?: "CGST_SGST" | "IGST";
  creditNoteApplications?: CreditNoteApplicationInput[];
}) {
  // FINANCIAL IMMUTABILITY: Do not modify without accounting approval.
  const company = await prisma.companySettings.findFirst();
  if (!company) throw new Error("Company settings missing");
  const settings = await prisma.invoiceSettings.findFirst();
  if (!settings) throw new Error("Invoice settings missing");

  const taxType = input.taxType ?? "CGST_SGST";
  const computed = computeTotals(input.items, settings.taxCalculationMode, {
    cgst: taxType === "IGST" ? 0 : toNumber(settings.defaultCgstRate),
    sgst: taxType === "IGST" ? 0 : toNumber(settings.defaultSgstRate),
    igst: taxType === "IGST" ? toNumber(settings.defaultIgstRate) : 0,
  });

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "PurchaseOrder" WHERE "id" = ${input.poId} FOR UPDATE`;
    const po = await tx.purchaseOrder.findUnique({
      where: { id: input.poId },
      include: { items: true },
    });
    if (!po) throw new Error("PO not found");
    const poAmount = po.items.reduce((sum, item) => sum + Number(item.total || 0), 0);
    const invoicedSum = await tx.invoice.aggregate({
      where: { poId: input.poId, irnStatus: { not: "CANCELLED" } },
      _sum: { total: true },
    });
    const remainingPo = Number(poAmount) - Number(invoicedSum._sum.total || 0);

    let adjustedCreditNotes: Array<{
      before: any;
      after: any;
      appliedTaxable: number;
      appliedCgst: number;
      appliedSgst: number;
      appliedIgst: number;
    }> = [];
    let totalAppliedCgst = 0;
    let totalAppliedSgst = 0;
    let totalAppliedIgst = 0;

    if (input.creditNoteApplications && input.creditNoteApplications.length > 0) {
      const invoiceCgstRate = computed.subtotal > 0 ? computed.cgst / computed.subtotal : 0;
      const invoiceSgstRate = computed.subtotal > 0 ? computed.sgst / computed.subtotal : 0;
      const invoiceIgstRate = computed.subtotal > 0 ? computed.igst / computed.subtotal : 0;
      const invoiceUsesIgst = computed.igst > 0;

      for (const app of input.creditNoteApplications) {
        await tx.$queryRaw`SELECT "id" FROM "CreditNote" WHERE "id" = ${app.creditNoteId} FOR UPDATE`;
        const note = await tx.creditNote.findUnique({ where: { id: app.creditNoteId } });
        if (!note) {
          throw new Error("Credit note not found or not issuable");
        }
        if (note.status !== "ISSUED") {
          throw new Error("Credit note not found or not issuable");
        }
        if (!input.invoiceId || note.invoiceId !== input.invoiceId) {
          throw new Error("Credit Note does not belong to this Invoice");
        }

        const noteCgstRate = Number(note.taxableAmount) > 0 ? Number(note.cgst) / Number(note.taxableAmount) : 0;
        const noteSgstRate = Number(note.taxableAmount) > 0 ? Number(note.sgst) / Number(note.taxableAmount) : 0;
        const noteIgstRate = Number(note.taxableAmount) > 0 ? Number(note.igst || 0) / Number(note.taxableAmount) : 0;

        if (invoiceUsesIgst) {
          if (Number(note.cgst || 0) > 0 || Number(note.sgst || 0) > 0) {
            throw new Error("Credit note tax type must match invoice tax type (IGST).");
          }
          if (!rateMatch(invoiceIgstRate, noteIgstRate)) {
            throw new Error("Credit Note GST rates do not match Invoice GST rates. Adjustment not allowed.");
          }
        } else {
          if (!rateMatch(invoiceCgstRate, noteCgstRate) || !rateMatch(invoiceSgstRate, noteSgstRate) || Number(note.igst || 0) > 0) {
            throw new Error("Credit note tax type must match invoice tax type (CGST+SGST).");
          }
        }

        const remainingTaxable = Number(note.taxableAmount) - Number(note.adjustedTaxableAmount || 0);
        const remainingCgst = Number(note.cgst) - Number(note.adjustedCgst || 0);
        const remainingSgst = Number(note.sgst) - Number(note.adjustedSgst || 0);
        const remainingIgst = Number(note.igst || 0) - Number(note.adjustedIgst || 0);
        if (remainingTaxable <= 0) {
          throw new Error("Credit note has no remaining taxable amount to apply");
        }
        const applyTaxable = Number(app.applyTaxable || 0);
        if (applyTaxable <= 0) continue;
        if (applyTaxable > remainingTaxable) {
          throw new Error("Applied taxable amount exceeds remaining credit note balance");
        }

        const cgstRate = noteCgstRate;
        const sgstRate = noteSgstRate;
        const igstRate = noteIgstRate;
        const appliedCgst = Number((applyTaxable * cgstRate).toFixed(2));
        const appliedSgst = Number((applyTaxable * sgstRate).toFixed(2));
        const appliedIgst = Number((applyTaxable * igstRate).toFixed(2));
        if (appliedCgst > remainingCgst || appliedSgst > remainingSgst || appliedIgst > remainingIgst) {
          throw new Error("Applied GST exceeds remaining credit note GST");
        }
        const nextAdjustedTaxable = Number(note.adjustedTaxableAmount || 0) + applyTaxable;
        const nextAdjustedCgst = Number(note.adjustedCgst || 0) + appliedCgst;
        const nextAdjustedSgst = Number(note.adjustedSgst || 0) + appliedSgst;
        const nextAdjustedIgst = Number(note.adjustedIgst || 0) + appliedIgst;
        if (
          nextAdjustedTaxable > Number(note.taxableAmount) ||
          nextAdjustedCgst > Number(note.cgst) ||
          nextAdjustedSgst > Number(note.sgst) ||
          nextAdjustedIgst > Number(note.igst || 0)
        ) {
          throw new Error("Credit note remaining balance is insufficient for adjustment");
        }

        const updated = await tx.creditNote.update({
          where: { id: note.id },
          data: {
            adjustedTaxableAmount: { increment: applyTaxable },
            adjustedCgst: { increment: appliedCgst },
            adjustedSgst: { increment: appliedSgst },
            adjustedIgst: { increment: appliedIgst },
            status:
              Number(note.taxableAmount) - (Number(note.adjustedTaxableAmount) + applyTaxable) <= 0
                ? "ADJUSTED"
                : "ISSUED",
          },
        });

        adjustedCreditNotes.push({ before: note, after: updated, appliedTaxable: applyTaxable, appliedCgst, appliedSgst, appliedIgst });
        totalAppliedCgst += appliedCgst;
        totalAppliedSgst += appliedSgst;
        totalAppliedIgst += appliedIgst;
      }

      if (invoiceUsesIgst) {
        if (totalAppliedIgst > computed.igst) {
          throw new Error("Applied credit note GST exceeds invoice GST");
        }
      } else {
        const maxGst = computed.cgst + computed.sgst;
        if (totalAppliedCgst + totalAppliedSgst > maxGst) {
          throw new Error("Applied credit note GST exceeds invoice GST");
        }
      }
    }

    if (computed.total > remainingPo) {
      throw new Error("Invoice amount exceeds remaining PO balance");
    }

    const adjustedCgst = Number((computed.cgst - totalAppliedCgst).toFixed(2));
    const adjustedSgst = Number((computed.sgst - totalAppliedSgst).toFixed(2));
    const adjustedIgst = Number((computed.igst - totalAppliedIgst).toFixed(2));
    if (adjustedCgst < 0 || adjustedSgst < 0 || adjustedIgst < 0) {
      throw new Error("Adjusted GST cannot be negative");
    }
    const adjustedTotal = Number((computed.subtotal + adjustedCgst + adjustedSgst + adjustedIgst).toFixed(2));

    const invoice = await tx.invoice.create({
      data: {
        invoiceNumber: input.invoiceNumber,
        invoiceDate: new Date(input.invoiceDate),
        poId: input.poId,
        employeeId: input.employeeId,
        accountId: input.accountId,
        subtotal: computed.subtotal,
        cgst: adjustedCgst,
        sgst: adjustedSgst,
        igst: adjustedIgst,
        total: adjustedTotal,
        status: input.status ?? "DRAFT",
        items: { create: computed.items },
      },
      include: { items: true },
    });

    let poUpdate: { before: any; after: any } | null = null;
    if (!po.immutableAt) {
      const updatedPo = await tx.purchaseOrder.update({
        where: { id: po.id },
        data: { immutableAt: new Date(), immutableReason: "INVOICE_CREATED" },
      });
      poUpdate = { before: po, after: updatedPo };
    }

    await tx.invoiceCompanySnapshot.create({
      data: {
        invoiceId: invoice.id,
        companyName: company.companyName,
        legalName: company.legalName,
        address: company.address,
        state: company.state,
        country: company.country,
        pincode: company.pincode,
        pan: company.pan,
        gstin: company.gstin,
        footerNote: company.invoiceFooterNotes,
        gstRange: settings.gstRange,
        gstDivision: settings.gstDivision,
        gstCommissionerate: settings.gstCommissionerate,
        invoiceCity: settings.invoiceCity,
        invoiceStateCode: settings.invoiceStateCode,
        invoicePhone: settings.invoicePhone,
        invoiceEmail: settings.invoiceEmail,
        taxCalculationMode: settings.taxCalculationMode,
      },
    });

    return { invoice, adjustedCreditNotes, poUpdate };
  });
}

function computeTotals(
  items: InvoiceItemInput[],
  mode: TaxCalculationMode,
  defaults: { cgst: number; sgst: number; igst: number }
) {
  let subtotal = 0;
  let cgst = 0;
  let sgst = 0;
  let igst = 0;

  const computedItems = items.map((item) => {
    const qty = Number(item.quantity);
    const rate = Number(item.rate);
    const gross = qty * rate;

    const cgstRate = item.cgstRate == null || item.cgstRate === 0 ? defaults.cgst : item.cgstRate;
    const sgstRate = item.sgstRate == null || item.sgstRate === 0 ? defaults.sgst : item.sgstRate;
    const igstRate = item.igstRate == null || item.igstRate === 0 ? defaults.igst : item.igstRate;
    const totalRate = cgstRate + sgstRate + igstRate;

    const calc = mode === "TAX_INCLUSIVE" ? calcInclusive(gross, totalRate) : calcExclusive(gross, totalRate);

    const itemCgst = (calc.tax * cgstRate) / (totalRate || 1);
    const itemSgst = (calc.tax * sgstRate) / (totalRate || 1);
    const itemIgst = (calc.tax * igstRate) / (totalRate || 1);

    subtotal += calc.taxable;
    cgst += itemCgst;
    sgst += itemSgst;
    igst += itemIgst;

    return {
      description: item.description,
      quantity: qty,
      rate,
      hsnSac: item.hsnSac,
      cgstRate,
      sgstRate,
      igstRate,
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

export async function updateInvoiceWithGuard(id: string, data: any) {
  const existing = await prisma.invoice.findUnique({ where: { id }, include: { items: true } });
  if (!existing) return "NOT_FOUND" as const;
  if (existing.status === "CANCELLED") {
    throw new Error("This document has been cancelled and is legally immutable.");
  }
  if (data.status !== undefined) {
    throw new Error("Invoice status can only be changed via system actions");
  }
  const submitted = existing.status === "SUBMITTED" || existing.status === "IRN_GENERATED" || Boolean(existing.immutableAt);
  const metadataWhitelist = new Set(["invoiceDate"]);
  if (submitted) {
    const hasDisallowed = Object.keys(data).some((key) => !metadataWhitelist.has(key));
    if (hasDisallowed) {
      throw new Error("Only non-financial metadata fields can be edited after submission.");
    }
  }

  const updated = await prisma.invoice.update({
    where: { id },
    data: {
      invoiceDate: data.invoiceDate ? new Date(data.invoiceDate) : existing.invoiceDate,
      poId: data.poId ?? existing.poId,
      employeeId: data.employeeId ?? existing.employeeId,
      subtotal: data.subtotal ?? existing.subtotal,
      cgst: data.cgst ?? existing.cgst,
      sgst: data.sgst ?? existing.sgst,
      igst: data.igst ?? existing.igst,
      total: data.total ?? existing.total,
      status: data.status ?? existing.status,
      items: data.items ? { deleteMany: {}, create: data.items } : undefined,
    },
    include: { items: true },
  });

  return { before: existing, updated, metadataOnly: submitted } as const;
}

export async function submitInvoiceWithIrn(
  invoiceId: string,
  createIrn: (snapshot: {
    companyName: string;
    legalName: string;
    address: string;
    state: string;
    country: string;
    pincode: string;
    pan: string;
    gstin: string;
    footerNote: string;
    gstRange: string;
    gstDivision: string;
    gstCommissionerate: string;
    invoiceCity: string;
    invoiceStateCode: string;
    invoicePhone: string;
    invoiceEmail: string;
    taxCalculationMode: TaxCalculationMode;
  }, invoice: any) => Promise<{ irnNumber: string; signedQr: string; ackNumber: string; ackDate: Date }>
) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: { items: true, employee: true, purchaseOrder: true, irnRecord: true, companySnapshot: true },
  });
  if (!invoice) throw new Error("Invoice not found");
  if (invoice.status === "CANCELLED") {
    throw new Error("This document has been cancelled and is legally immutable.");
  }

  if (invoice.status === "SUBMITTED" || invoice.status === "IRN_GENERATED") return invoice;
  const snapshotData = invoice.companySnapshot;
  if (!snapshotData) throw new Error("Invoice company snapshot missing");

  const irnResult = await createIrn(snapshotData, invoice);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.invoice.update({
      where: { id: invoice.id },
      data: {
        status: irnResult ? "IRN_GENERATED" : "SUBMITTED",
        irnStatus: irnResult ? "GENERATED" : "FAILED",
        immutableAt: irnResult ? new Date() : invoice.immutableAt,
        immutableReason: irnResult ? "IRN_GENERATED" : invoice.immutableReason,
      },
      include: { irnRecord: true },
    });

    await tx.invoiceCompanySnapshot.upsert({
      where: { invoiceId: invoice.id },
      update: {},
      create: {
        invoiceId: invoice.id,
        companyName: snapshotData.companyName,
        legalName: snapshotData.legalName,
        address: snapshotData.address,
        state: snapshotData.state,
        country: snapshotData.country,
        pincode: snapshotData.pincode,
        pan: snapshotData.pan,
        gstin: snapshotData.gstin,
        footerNote: snapshotData.footerNote,
        gstRange: snapshotData.gstRange,
        gstDivision: snapshotData.gstDivision,
        gstCommissionerate: snapshotData.gstCommissionerate,
        invoiceCity: snapshotData.invoiceCity,
        invoiceStateCode: snapshotData.invoiceStateCode,
        invoicePhone: snapshotData.invoicePhone,
        invoiceEmail: snapshotData.invoiceEmail,
        taxCalculationMode: snapshotData.taxCalculationMode,
      },
    });

    if (irnResult) {
      await tx.iRNRecord.create({
        data: {
          invoiceId: invoice.id,
          irnNumber: irnResult.irnNumber,
          ackNumber: irnResult.ackNumber,
          ackDate: irnResult.ackDate,
          signedQr: irnResult.signedQr,
          status: "ACTIVE",
        },
      });
    }

    return updated;
  });
}
