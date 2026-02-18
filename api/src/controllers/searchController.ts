import { Request, Response } from "express";
import { prisma } from "../config/prisma";

export async function globalSearch(req: Request, res: Response) {
  const { type, dateFrom, dateTo, status, employeeId } = req.query as any;
  const rangeFilter: any = {};
  if (dateFrom) rangeFilter.gte = new Date(dateFrom);
  if (dateTo) rangeFilter.lte = new Date(dateTo);

  if (type === "PO") {
    const results = await prisma.purchaseOrder.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(employeeId ? { employees: { some: { employeeId } } } : {}),
        ...(dateFrom || dateTo ? { poDate: rangeFilter } : {}),
      },
      include: { employees: { include: { employee: true } }, items: true },
    });
    return res.json(results);
  }

  if (type === "INVOICE") {
    const results = await prisma.invoice.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(employeeId ? { employeeId } : {}),
        ...(dateFrom || dateTo ? { invoiceDate: rangeFilter } : {}),
      },
      include: { employee: true, items: true, purchaseOrder: true, irnRecord: true },
    });
    return res.json(results);
  }

  if (type === "TR") {
    const results = await prisma.travelInvoice.findMany({
      where: {
        ...(status ? { internalStatus: status } : {}),
        ...(employeeId ? { employeeId } : {}),
        ...(dateFrom || dateTo ? { invoiceDate: rangeFilter } : {}),
      },
      include: { employee: true, items: true },
    });
    return res.json(results);
  }

  return res.status(400).json({ message: "Invalid type. Use PO, INVOICE, or TR." });
}
