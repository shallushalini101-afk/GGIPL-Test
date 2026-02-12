import { Request, Response, NextFunction } from "express";

export function errorMiddleware(err: Error, _req: Request, res: Response, _next: NextFunction) {
  console.error(err);

  // Handle Prisma unique constraint violations
  if (err.message.includes("Unique constraint failed")) {
    const field = extractFieldFromPrismaError(err.message);
    return res.status(409).json({
      message: field ? `This ${field} already exists` : "Record already exists",
      errors: field ? [{ field, message: `${field} must be unique` }] : []
    });
  }

  // Handle Prisma foreign key constraint violations
  if (err.message.includes("Foreign key constraint failed")) {
    return res.status(400).json({
      message: "Cannot perform this operation due to related records",
    });
  }

  // Handle Prisma not found errors
  if (err.message.includes("Record to update not found") || err.message.includes("Record to delete not found")) {
    return res.status(404).json({
      message: "Record not found",
    });
  }

  // Handle other known errors
  if (err.message && err.message !== "Internal server error") {
    return res.status(400).json({ message: err.message });
  }

  return res.status(500).json({ message: "Internal server error" });
}

// Extract field name from Prisma error message
function extractFieldFromPrismaError(message: string): string | null {
  // Example: "Unique constraint failed on the fields: (`pan`)"
  const match = message.match(/\(fields: \(`([^`]+)`\)\)|\(`([^`]+)`\)/);
  if (match) {
    const field = match[1] || match[2];
    // Convert database field names to user-friendly names
    const fieldMap: Record<string, string> = {
      'pan': 'PAN',
      'gstNumber': 'GSTIN',
      'email': 'email',
      'poNumber': 'PO number',
      'invoiceNumber': 'invoice number',
      'creditNoteNumber': 'credit note number',
      'debitNoteNumber': 'debit note number',
    };
    return fieldMap[field] || field;
  }
  return null;
}
