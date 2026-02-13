import { Request, Response } from "express";
import { prisma } from "../config/prisma";
import { AuditAction } from "@prisma/client";
import { logAudit } from "../utils/audit";

export async function listEmployees(_req: Request, res: Response) {
  const employees = await prisma.employee.findMany({ orderBy: { createdAt: "desc" } });
  return res.json(employees);
}

export async function getEmployee(req: Request, res: Response) {
  const { id } = req.params;
  const employee = await prisma.employee.findUnique({ where: { id } });
  if (!employee) return res.status(404).json({ message: "Employee not found" });
  return res.json(employee);
}

export async function createEmployee(req: Request, res: Response) {
  const data = nullifyEmpty(req.body);

  // Manual duplicate checks for better error messages
  const duplicates = await checkDuplicates(data);
  if (Object.keys(duplicates).length > 0) {
    return res.status(400).json({ errors: duplicates });
  }

  const employee = await prisma.employee.create({
    data,
  });

  await logAudit({
    entityType: "Employee",
    entityId: employee.id,
    action: AuditAction.CREATE,
    userId: req.user!.id,
    after: employee,
  });

  return res.status(201).json(employee);
}

export async function updateEmployee(req: Request, res: Response) {
  const { id } = req.params;
  const existing = await prisma.employee.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ message: "Employee not found" });

  const data = nullifyEmpty(req.body);

  // Manual duplicate checks for better error messages
  const duplicates = await checkDuplicates(data, id);
  if (Object.keys(duplicates).length > 0) {
    return res.status(400).json({ errors: duplicates });
  }

  const employee = await prisma.employee.update({
    where: { id },
    data,
  });

  await logAudit({
    entityType: "Employee",
    entityId: employee.id,
    action: AuditAction.UPDATE,
    userId: req.user!.id,
    before: existing,
    after: employee,
  });

  return res.json(employee);
}

export async function deleteEmployee(req: Request, res: Response) {
  const { id } = req.params;
  const existing = await prisma.employee.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ message: "Employee not found" });

  const employee = await prisma.employee.update({ where: { id }, data: { isActive: false } });

  await logAudit({
    entityType: "Employee",
    entityId: employee.id,
    action: AuditAction.UPDATE,
    userId: req.user!.id,
    before: existing,
    after: employee,
  });

  return res.json({ message: "Employee deactivated" });
}

export async function deleteEmployeePermanent(req: Request, res: Response) {
  const { id } = req.params;
  const existing = await prisma.employee.findUnique({
    where: { id },
    select: {
      id: true,
      _count: {
        select: {
          purchaseOrders: true,
          invoices: true,
          travelInvoices: true,
          travelRecords: true,
          travelAdvances: true,
        },
      },
    },
  });
  if (!existing) return res.status(404).json({ message: "Employee not found" });

  const relatedCount =
    existing._count.purchaseOrders +
    existing._count.invoices +
    existing._count.travelInvoices +
    existing._count.travelRecords +
    existing._count.travelAdvances;
  if (relatedCount > 0) {
    return res.status(400).json({
      message: "Cannot delete employee with related records. Deactivate instead.",
    });
  }

  await prisma.employee.delete({ where: { id } });

  await logAudit({
    entityType: "Employee",
    entityId: existing.id,
    action: AuditAction.DELETE,
    userId: req.user!.id,
    before: existing,
  });

  return res.json({ message: "Employee deleted permanently" });
}
function nullifyEmpty(data: any) {
  const result = { ...data };
  const optionalFields = ["email", "address", "aadharNumber", "panNumber", "pfAccountNumber", "uanNumber", "esiNumber"];
  for (const field of optionalFields) {
    if (result[field] === "") {
      result[field] = null;
    }
  }
  return result;
}

async function checkDuplicates(data: any, excludeId?: string) {
  const errors: Record<string, string> = {};

  if (data.email) {
    const existingEmail = await prisma.employee.findFirst({
      where: {
        email: data.email,
        id: excludeId ? { not: excludeId } : undefined,
      },
    });
    if (existingEmail) {
      errors.email = "Email is already in use by another employee";
    }
  }

  if (data.accountNumber) {
    const existingAccount = await prisma.employee.findFirst({
      where: {
        accountNumber: data.accountNumber,
        id: excludeId ? { not: excludeId } : undefined,
      },
    });
    if (existingAccount) {
      errors.accountNumber = "Account number is already in use by another employee";
    }
  }

  if (data.contact && Array.isArray(data.contact) && data.contact.length > 0) {
    const existingContact = await prisma.employee.findFirst({
      where: {
        contact: { hasSome: data.contact },
        id: excludeId ? { not: excludeId } : undefined,
      },
    });
    if (existingContact) {
      errors.contact = "One or more contact numbers are already in use by another employee";
    }
  }

  return errors;
}
