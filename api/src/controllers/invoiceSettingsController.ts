import { Request, Response } from "express";
import { prisma } from "../config/prisma";
import { AuditAction } from "@prisma/client";
import { logAudit } from "../utils/audit";

export async function getInvoiceSettings(_req: Request, res: Response) {
  const settings = await prisma.invoiceSettings.findFirst();
  return res.json(settings);
}

export async function updateInvoiceSettings(req: Request, res: Response) {
  const existing = await prisma.invoiceSettings.findFirst();
  const rawData = req.body as any;
  // Map frontend fields (consistent with schema validation) to DB fields
  const data = {
    ...rawData,
    invoiceStateCode: rawData.state,
    invoiceCity: rawData.city,
    invoiceAddress: rawData.address,
    invoicePincode: rawData.pincode,
    invoiceCountry: rawData.country,
  };
  delete data.state;
  delete data.city;
  delete data.address;
  delete data.pincode;
  delete data.country;

  let settings;
  if (!existing) {
    settings = await prisma.invoiceSettings.create({ data });
    await logAudit({
      entityType: "InvoiceSettings",
      entityId: settings.id,
      action: AuditAction.CREATE,
      userId: req.user!.id,
      after: settings,
    });
  } else {
    settings = await prisma.invoiceSettings.update({ where: { id: existing.id }, data });
  }

  return res.json(settings);
}
