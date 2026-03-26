import { prisma } from "../config/prisma";
import type { Prisma } from "@prisma/client";
import { InvoiceStatus, TaxCalculationMode } from "@prisma/client";
import { calculateInvoiceTotals, DEFAULT_GST_RATES } from "../utils/gstCalculator";
import { replaceDocumentNoteApplications } from "./noteApplicationService";

type InvoiceItemInput = {
  description: string;
  quantity: number;
  rate: number;
  unit?: string;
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

type DebitNoteApplicationInput = {
  debitNoteId: string;
  applyTaxable: number;
};

function toNumber(value: any) {
  return Number(value || 0);
}

function rateMatch(a: number, b: number) {
  return Math.abs(Number(a.toFixed(4)) - Number(b.toFixed(4))) < 0.0001;
}

export async function createInvoiceWithSnapshot(input: {
  invoiceNumber: string;
  invoiceDate: string;
  billingMonth?: string | null;
  invoiceId?: string;
  poId: string;
  customPoNumber?: string | null;
  employeeId: string;
  accountId: string;
  status: InvoiceStatus;
  items: InvoiceItemInput[];
  taxType?: "CGST_SGST" | "IGST";
  servicePeriodFrom?: string;
  creditNoteApplications?: CreditNoteApplicationInput[];
  debitNoteApplications?: DebitNoteApplicationInput[];
}) {
  // FINANCIAL IMMUTABILITY: Do not modify without accounting approval.
  if (!input.items || input.items.length < 1) {
    throw new Error("Invoice must contain at least one item");
  }
  const company = await prisma.companySettings.findFirst();
  if (!company) throw new Error("Company settings missing");
  const settings = await prisma.invoiceSettings.findFirst();
  if (!settings) throw new Error("Invoice settings missing");

  const taxType = input.taxType ?? "CGST_SGST";
  const computed = calculateInvoiceTotals(
    input.items,
    settings.taxCalculationMode,
    {
      cgst: taxType === "IGST" ? 0 : toNumber(settings.defaultCgstRate || DEFAULT_GST_RATES.cgst),
      sgst: taxType === "IGST" ? 0 : toNumber(settings.defaultSgstRate || DEFAULT_GST_RATES.sgst),
      igst: taxType === "IGST" ? toNumber(settings.defaultIgstRate || DEFAULT_GST_RATES.igst) : 0,
    },
    { applyDefaultsOnZero: true, useItemAmount: false }
  );

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "PurchaseOrder" WHERE "id" = ${input.poId} FOR UPDATE`;
    const po = await tx.purchaseOrder.findUnique({
      where: { id: input.poId },
      include: { items: true },
    });
    if (!po) throw new Error("PO not found");
    const servicePeriodFrom = input.servicePeriodFrom ? new Date(input.servicePeriodFrom) : new Date(input.invoiceDate);
    if (Number.isNaN(servicePeriodFrom.getTime())) {
      throw new Error("Invalid service period start date");
    }
    // Superseded POs can still be invoiced for remaining balance per policy.
    const poAmount = Number(po.totalAmount || 0);
    const invoicedSum = await tx.invoice.aggregate({
      where: { poId: input.poId, irnStatus: { not: "CANCELLED" } },
      _sum: { subtotal: true },
    });
    const remainingPo = Number(poAmount) - Number(invoicedSum._sum.subtotal || 0);
    if (po.items.some(i => i.billingType === "REIMBURSEMENT_LIMIT")) {
      const invoiceTotals = await tx.invoice.aggregate({
        where: { poId: input.poId, irnStatus: { not: "CANCELLED" } },
        _sum: { total: true },
      });
      const travelTotals = await tx.travelInvoice.aggregate({
        where: { poId: input.poId, internalStatus: { not: "CANCELLED" } },
        _sum: { total: true },
      });
      const used = Number(invoiceTotals._sum.total || 0) + Number(travelTotals._sum.total || 0);
      const limit = Number(po.reimbursementLimit || 0);
      if (limit > 0 && used + computed.total > limit) {
        throw new Error("Invoice exceeds reimbursement limit for this PO");
      }
    }

    if (computed.subtotal > remainingPo) {
      throw new Error("Invoice amount exceeds remaining PO balance");
    }
    const targetTaxType = computed.igst > 0 ? "IGST" : "CGST_SGST";
    let invoice = await tx.invoice.create({
      data: {
        invoiceNumber: input.invoiceNumber,
        invoiceDate: new Date(input.invoiceDate),
        billingMonth: input.billingMonth ?? null,
        poId: input.poId,
        customPoNumber: input.customPoNumber ?? null,
        employeeId: input.employeeId,
        accountId: input.accountId,
        subtotal: computed.subtotal,
        cgst: computed.cgst,
        sgst: computed.sgst,
        igst: computed.igst,
        total: computed.total,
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
        address: settings.invoiceAddress || company.address,
        state: settings.invoiceStateCode || company.state,
        country: settings.invoiceCountry || company.country,
        pincode: settings.invoicePincode || company.pincode,
        pan: company.pan,
        gstin: company.gstin,
        footerNote: company.invoiceFooterNotes || "",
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

    const adjustmentTotals = await replaceDocumentNoteApplications(tx, {
      invoiceId: invoice.id,
      poId: input.poId,
      targetTaxType,
      creditNoteApplications: (input.creditNoteApplications || []).map((a) => ({
        noteId: a.creditNoteId,
        applyTaxable: a.applyTaxable,
      })),
      debitNoteApplications: (input.debitNoteApplications || []).map((a) => ({
        noteId: a.debitNoteId,
        applyTaxable: a.applyTaxable,
      })),
    });

    const adjustedCgst = Number(
      (computed.cgst - adjustmentTotals.creditCgst + adjustmentTotals.debitCgst).toFixed(2)
    );
    const adjustedSgst = Number(
      (computed.sgst - adjustmentTotals.creditSgst + adjustmentTotals.debitSgst).toFixed(2)
    );
    const adjustedIgst = Number(
      (computed.igst - adjustmentTotals.creditIgst + adjustmentTotals.debitIgst).toFixed(2)
    );
    if (adjustedCgst < 0 || adjustedSgst < 0 || adjustedIgst < 0) {
      throw new Error("Adjusted GST cannot be negative");
    }
    const adjustedTotal = Number((computed.subtotal + adjustedCgst + adjustedSgst + adjustedIgst).toFixed(2));
    invoice = await tx.invoice.update({
      where: { id: invoice.id },
      data: {
        cgst: adjustedCgst,
        sgst: adjustedSgst,
        igst: adjustedIgst,
        total: adjustedTotal,
      },
      include: { items: true },
    });

    return { invoice, adjustedCreditNotes: [], poUpdate };
  });
}

function computeTotals(
  items: InvoiceItemInput[],
  mode: TaxCalculationMode,
  defaults: { cgst: number; sgst: number; igst: number }
) {
  return calculateInvoiceTotals(items, mode, defaults, { applyDefaultsOnZero: true, useItemAmount: false });
}

export async function updateInvoiceWithGuard(id: string, data: any) {
  const existing = await prisma.invoice.findUnique({
    where: { id },
    include: { items: true, purchaseOrder: true, noteApplications: true, irnRecord: true },
  });
  if (!existing) return "NOT_FOUND" as const;
  if (existing.status === "CANCELLED" && existing.irnRecord) {
    throw new Error("This document has been cancelled and is legally immutable.");
  }
  if (data.status !== undefined) {
    throw new Error("Invoice status can only be changed via system actions");
  }
  if ((existing.status !== "DRAFT" && existing.status !== "CANCELLED") || Boolean(existing.immutableAt && existing.irnRecord)) {
    const metadataOnlyWhitelist = new Set(["customPoNumber", "billingMonth", "poId", "employeeId", "invoiceDate"]);
    const hasDisallowed = Object.keys(data).some((key) => !metadataOnlyWhitelist.has(key));
    if (hasDisallowed) {
      return "IMMUTABLE" as const;
    }

    let nextAccountId = existing.accountId;
    if (data.poId && data.poId !== existing.poId) {
      const newPo = await prisma.purchaseOrder.findUnique({ where: { id: data.poId }, select: { accountId: true } });
      if (newPo) nextAccountId = newPo.accountId;
    }

    const updated = await prisma.invoice.update({
      where: { id },
      data: {
        customPoNumber: data.customPoNumber !== undefined ? data.customPoNumber : existing.customPoNumber,
        billingMonth: data.billingMonth !== undefined ? data.billingMonth : existing.billingMonth,
        poId: data.poId !== undefined ? data.poId : existing.poId,
        accountId: nextAccountId, // Sync accountId with PO
        employeeId: data.employeeId !== undefined ? data.employeeId : existing.employeeId,
        invoiceDate: data.invoiceDate !== undefined ? new Date(data.invoiceDate) : existing.invoiceDate,
      },
      include: { items: true },
    });
    return { before: existing, updated, metadataOnly: true } as const;
  }
  if (data.invoiceDate) {
    const invoiceDate = new Date(data.invoiceDate);
    if (Number.isNaN(invoiceDate.getTime())) {
      throw new Error("Invalid invoice date");
    }
    const today = new Date();
    if (invoiceDate > today) {
      throw new Error("Invoice date cannot be in the future");
    }
    const po = await prisma.purchaseOrder.findUnique({ where: { id: existing.poId } });
    if (po?.poDate && po.poDate > invoiceDate) {
      throw new Error("PO date cannot be after invoice date");
    }
  }

  let totalsOverride: { subtotal: number; cgst: number; sgst: number; igst: number; total: number; items: any[] } | null = null;
  if (data.items && Array.isArray(data.items) && data.items.length > 0) {
    const settings = await prisma.invoiceSettings.findFirst();
    if (!settings) throw new Error("Invoice settings missing");
    const taxType = data.taxType ?? (Number(existing.igst || 0) > 0 ? "IGST" : "CGST_SGST");
    totalsOverride = calculateInvoiceTotals(
      data.items,
      settings.taxCalculationMode,
      {
        cgst: taxType === "IGST" ? 0 : toNumber(settings.defaultCgstRate || DEFAULT_GST_RATES.cgst),
        sgst: taxType === "IGST" ? 0 : toNumber(settings.defaultSgstRate || DEFAULT_GST_RATES.sgst),
        igst: taxType === "IGST" ? toNumber(settings.defaultIgstRate || DEFAULT_GST_RATES.igst) : 0,
      },
      { applyDefaultsOnZero: true, useItemAmount: false }
    );
  }

  if (data.items && Array.isArray(data.items) && data.items.length < 1) {
    throw new Error("Invoice must contain at least one item");
  }

    return prisma.$transaction(async (tx) => {
      const prevCreditCgst = (existing.noteApplications || []).reduce((sum, a) => sum + (a.creditNoteId ? toNumber(a.appliedCgst) : 0), 0);
      const prevCreditSgst = (existing.noteApplications || []).reduce((sum, a) => sum + (a.creditNoteId ? toNumber(a.appliedSgst) : 0), 0);
      const prevCreditIgst = (existing.noteApplications || []).reduce((sum, a) => sum + (a.creditNoteId ? toNumber(a.appliedIgst) : 0), 0);
      const prevDebitCgst = (existing.noteApplications || []).reduce((sum, a) => sum + (a.debitNoteId ? toNumber(a.appliedCgst) : 0), 0);
      const prevDebitSgst = (existing.noteApplications || []).reduce((sum, a) => sum + (a.debitNoteId ? toNumber(a.appliedSgst) : 0), 0);
      const prevDebitIgst = (existing.noteApplications || []).reduce((sum, a) => sum + (a.debitNoteId ? toNumber(a.appliedIgst) : 0), 0);

      const baseSubtotal = totalsOverride?.subtotal ?? toNumber(existing.subtotal);
      const baseCgst = totalsOverride?.cgst ?? Number((toNumber(existing.cgst) + prevCreditCgst - prevDebitCgst).toFixed(2));
      const baseSgst = totalsOverride?.sgst ?? Number((toNumber(existing.sgst) + prevCreditSgst - prevDebitSgst).toFixed(2));
      const baseIgst = totalsOverride?.igst ?? Number((toNumber(existing.igst) + prevCreditIgst - prevDebitIgst).toFixed(2));
      const targetTaxType = baseIgst > 0 ? "IGST" : "CGST_SGST";

      const adjustmentTotals = await replaceDocumentNoteApplications(tx, {
        invoiceId: id,
        poId: existing.poId,
        targetTaxType,
        creditNoteApplications: (data.creditNoteApplications || []).map((a: any) => ({
          noteId: a.creditNoteId,
          applyTaxable: a.applyTaxable,
        })),
        debitNoteApplications: (data.debitNoteApplications || []).map((a: any) => ({
          noteId: a.debitNoteId,
          applyTaxable: a.applyTaxable,
        })),
      });

      const finalCgst = Number((baseCgst - adjustmentTotals.creditCgst + adjustmentTotals.debitCgst).toFixed(2));
      const finalSgst = Number((baseSgst - adjustmentTotals.creditSgst + adjustmentTotals.debitSgst).toFixed(2));
      const finalIgst = Number((baseIgst - adjustmentTotals.creditIgst + adjustmentTotals.debitIgst).toFixed(2));
      if (finalCgst < 0 || finalSgst < 0 || finalIgst < 0) {
        throw new Error("Adjusted GST cannot be negative");
      }
      const finalTotal = Number((baseSubtotal + finalCgst + finalSgst + finalIgst).toFixed(2));

      let nextAccountId = existing.accountId;
      if (data.poId && data.poId !== existing.poId) {
        const newPo = await tx.purchaseOrder.findUnique({ where: { id: data.poId }, select: { accountId: true } });
        if (newPo) nextAccountId = newPo.accountId;
      }

      const updated = await tx.invoice.update({
        where: { id },
        data: {
          invoiceNumber: data.invoiceNumber ?? existing.invoiceNumber,
          invoiceDate: data.invoiceDate ? new Date(data.invoiceDate) : existing.invoiceDate,
          billingMonth: data.billingMonth !== undefined ? data.billingMonth : existing.billingMonth,
          customPoNumber: data.customPoNumber !== undefined ? data.customPoNumber : existing.customPoNumber,
          employeeId: data.employeeId ?? existing.employeeId,
          poId: data.poId ?? existing.poId,
          accountId: nextAccountId,
          subtotal: baseSubtotal,
          cgst: finalCgst,
          sgst: finalSgst,
          igst: finalIgst,
          total: finalTotal,
          status: data.status ?? existing.status,
          items: data.items ? { deleteMany: {}, create: totalsOverride?.items ?? data.items } : undefined,
        },
        include: { items: true },
      });

      return { before: existing, updated, metadataOnly: false } as const;
    });
}

async function assertTravelInvoiceEditable(invoiceId: string) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: { purchaseOrder: true },
  });
  if (!invoice) {
    const err: any = new Error("Invoice not found");
    err.status = 404;
    throw err;
  }
  if (invoice.purchaseOrder?.serviceType !== "TRAVEL") {
    const err: any = new Error("Travel items are only allowed for Travel invoices");
    err.status = 400;
    throw err;
  }
  if (invoice.status !== "DRAFT") {
    const err: any = new Error("Travel items can only be edited in DRAFT invoices");
    err.status = 400;
    throw err;
  }
  return invoice;
}

async function recalcTravelTotals(tx: Prisma.TransactionClient, invoiceId: string) {
  const invoice = await tx.invoice.findUnique({
    where: { id: invoiceId },
    include: { purchaseOrder: true },
  });
  if (!invoice) throw new Error("Invoice not found");
  const items = await tx.travelInvoiceItem.findMany({ where: { invoiceId } });
  const subtotal = items.reduce((sum, i) => sum + Number(i.amount || 0), 0);
  const baseSubtotal = Number(invoice.subtotal || 0);
  const cgstRate = baseSubtotal > 0 ? Number(invoice.cgst || 0) / baseSubtotal : 0;
  const sgstRate = baseSubtotal > 0 ? Number(invoice.sgst || 0) / baseSubtotal : 0;
  const igstRate = baseSubtotal > 0 ? Number(invoice.igst || 0) / baseSubtotal : 0;
  const cgst = Number((subtotal * cgstRate).toFixed(2));
  const sgst = Number((subtotal * sgstRate).toFixed(2));
  const igst = Number((subtotal * igstRate).toFixed(2));
  const total = Number((subtotal + cgst + sgst + igst).toFixed(2));
  return tx.invoice.update({
    where: { id: invoiceId },
    data: { subtotal, cgst, sgst, igst, total },
  });
}

export async function addTravelInvoiceItem(invoiceId: string, data: {
  category: string;
  description: string;
  fromDate: string;
  toDate: string;
  mode: string;
  receiptNo: string;
  amount: number;
}) {
  await assertTravelInvoiceEditable(invoiceId);
  return prisma.$transaction(async (tx) => {
    const item = await tx.travelInvoiceItem.create({
      data: {
        invoiceId,
        category: data.category,
        description: data.description,
        fromDate: new Date(data.fromDate),
        toDate: new Date(data.toDate),
        mode: data.mode,
        receiptNo: data.receiptNo,
        amount: data.amount,
      },
    });
    const invoice = await recalcTravelTotals(tx, invoiceId);
    return { item, invoice };
  });
}

export async function updateTravelInvoiceItem(invoiceId: string, itemId: string, data: {
  category: string;
  description: string;
  fromDate: string;
  toDate: string;
  mode: string;
  receiptNo: string;
  amount: number;
}) {
  await assertTravelInvoiceEditable(invoiceId);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.travelInvoiceItem.findUnique({ where: { id: itemId } });
    if (!existing || existing.invoiceId !== invoiceId) {
      const err: any = new Error("Travel item not found");
      err.status = 404;
      throw err;
    }
    const item = await tx.travelInvoiceItem.update({
      where: { id: itemId },
      data: {
        category: data.category,
        description: data.description,
        fromDate: new Date(data.fromDate),
        toDate: new Date(data.toDate),
        mode: data.mode,
        receiptNo: data.receiptNo,
        amount: data.amount,
      },
    });
    const invoice = await recalcTravelTotals(tx, invoiceId);
    return { item, invoice };
  });
}

export async function deleteTravelInvoiceItem(invoiceId: string, itemId: string) {
  await assertTravelInvoiceEditable(invoiceId);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.travelInvoiceItem.findUnique({ where: { id: itemId } });
    if (!existing || existing.invoiceId !== invoiceId) {
      const err: any = new Error("Travel item not found");
      err.status = 404;
      throw err;
    }
    await tx.travelInvoiceItem.delete({ where: { id: itemId } });
    const invoice = await recalcTravelTotals(tx, invoiceId);
    return { invoice };
  });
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
    invoicePhone: string[];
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

  // Ensure invoicePhone is an array (Prisma type is String[])
  const typedSnapshot = {
    ...snapshotData,
    invoicePhone: snapshotData.invoicePhone as unknown as string[],
  };

  const irnResult = await createIrn(typedSnapshot, invoice);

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
