import { Request, Response } from "express";
import { prisma } from "../config/prisma";

export async function travelDashboard(_req: Request, res: Response) {
  const [records, invoices, advances, allPos, poEmployees] = await Promise.all([
    prisma.travelRecord.findMany({ include: { employee: true, purchaseOrder: true } }),
    prisma.travelInvoice.findMany({ include: { employee: true, purchaseOrder: true } }),
    prisma.travelAdvance.findMany({ include: { employee: true, purchaseOrder: true } }),
    prisma.purchaseOrder.findMany({
      select: { id: true, poNumber: true, poDate: true, parentPoId: true, totalAmount: true, remarks: true },
    }),
    prisma.purchaseOrderEmployee.findMany({ include: { employee: { select: { name: true } } } }),
  ]);

  console.log(`[TravelDashboard] Processing: ${allPos.length} POs, ${records.length} Records, ${invoices.length} Invoices`);

  const poMap = new Map<string, typeof allPos[0]>();
  allPos.forEach((p) => poMap.set(p.id, p));

  const normalizePo = (num: string) => (num || "").trim().toUpperCase();

  const rootPoIdCache = new Map<string, string>();
  const getRootPoId = (poId: string): string => {
    if (rootPoIdCache.has(poId)) return rootPoIdCache.get(poId)!;
    const po = poMap.get(poId);
    if (!po?.parentPoId) {
      rootPoIdCache.set(poId, poId);
      return poId;
    }
    const rootId = getRootPoId(po.parentPoId);
    rootPoIdCache.set(poId, rootId);
    return rootId;
  };

  const perPo = new Map<string, {
    poId: string;
    poNumber: string;
    poDate: string | null;
    poAmount: number;
    advancePaid: number;
    invoicesRaised: number;
    amendmentsNeeded: number;
    remarks: string;
    employeeNames: Set<string>;
    invoiceNumbers: Set<string>;
  }>();

  const ensureEntry = (poId: string) => {
    const rootId = getRootPoId(poId);
    let entry = perPo.get(rootId);
    if (!entry) {
      const rootPo = poMap.get(rootId);
      entry = {
        poId: rootId,
        poNumber: normalizePo(rootPo?.poNumber || ""),
        poDate: rootPo?.poDate ? rootPo.poDate.toISOString().slice(0, 10) : null,
        poAmount: 0,
        advancePaid: 0,
        invoicesRaised: 0,
        amendmentsNeeded: 0,
        remarks: rootPo?.remarks || "",
        employeeNames: new Set<string>(),
        invoiceNumbers: new Set<string>(),
      };
      perPo.set(rootId, entry);
    }
    return entry;
  };

  // Sum PO amount across root + amendments to show consolidated PO amount.
  allPos.forEach((po) => {
    const entry = ensureEntry(po.id);
    entry.poAmount += Number(po.totalAmount || 0);
  });

  // Attach mapped PO employees as names in same row.
  poEmployees.forEach((pe) => {
    const entry = ensureEntry(pe.poId);
    if (pe.employee?.name) entry.employeeNames.add(pe.employee.name);
  });

  for (const rec of records) {
    const entry = ensureEntry(rec.poId);
    if (rec.employee?.name) entry.employeeNames.add(rec.employee.name);
  }

  for (const inv of invoices) {
    if (inv.internalStatus === "CANCELLED") continue;
    const entry = ensureEntry(inv.poId);
    if (inv.employee?.name) entry.employeeNames.add(inv.employee.name);
    const invAmt = Number(inv.invoicesRaised) || Number(inv.total) || 0;
    if (Number.isFinite(invAmt)) {
      entry.invoicesRaised += invAmt;
    }
    entry.amendmentsNeeded += Number(inv.amendmentNeeded || 0);
    if (inv.trNumber) entry.invoiceNumbers.add(inv.trNumber);
  }

  for (const adv of advances) {
    const entry = ensureEntry(adv.poId);
    if (adv.employee?.name) entry.employeeNames.add(adv.employee.name);
    entry.advancePaid += Number(adv.amount || 0);
  }

  const rows = Array.from(perPo.values()).map((row) => {
    const poAmount = Number(row.poAmount || 0);
    const invoicedTotal = Number(row.invoicesRaised || 0);
    const advancePaid = Number(row.advancePaid || 0);
    const remainingBalance = poAmount - (invoicedTotal + advancePaid); 

    return {
      poId: row.poId,
      poNumber: row.poNumber,
      poDate: row.poDate,
      poAmount,
      amendmentsNeeded: Number(row.amendmentsNeeded || 0),
      invoiceNumbers: Array.from(row.invoiceNumbers),
      employeeNames: Array.from(row.employeeNames),
      invoicesRaised: invoicedTotal,
      advancePaid,
      remainingBalance,
      remarks: row.remarks || "",
    };
  });

  return res.json(rows);
}

export async function updateTravelDashboardRow(req: Request, res: Response) {
  const { poId } = req.params;
  const { poNumber, poDate, poAmount, remarks } = req.body || {};

  const existing = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
  if (!existing) return res.status(404).json({ message: "PO not found" });

  const payload: {
    poNumber?: string;
    poDate?: Date;
    totalAmount?: number;
    remarks?: string;
  } = {};
  if (poNumber !== undefined) payload.poNumber = String(poNumber || "").trim().toUpperCase();
  if (poDate !== undefined) {
    const dt = new Date(poDate);
    if (Number.isNaN(dt.getTime())) {
      return res.status(400).json({ message: "Invalid PO date" });
    }
    payload.poDate = dt;
  }
  if (poAmount !== undefined) {
    const val = Number(poAmount);
    if (!Number.isFinite(val) || val < 0) {
      return res.status(400).json({ message: "Invalid PO amount" });
    }
    payload.totalAmount = val;
  }
  if (remarks !== undefined) payload.remarks = String(remarks || "").trim();

  if (Object.keys(payload).length === 0) {
    return res.status(400).json({ message: "No fields to update" });
  }

  await prisma.purchaseOrder.update({
    where: { id: poId },
    data: payload,
  });

  return res.json({ message: "Updated" });
}
