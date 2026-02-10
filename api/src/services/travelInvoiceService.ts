import { prisma } from "../config/prisma";

export async function issueTravelInvoiceWithIrn(
  id: string,
  createIrn: (params: { travelInvoice: any }) => Promise<{ irnNumber: string; signedQr: string; ackNumber: string; ackDate: Date }>
) {
  const invoice = await prisma.travelInvoice.findUnique({
    where: { id },
    include: { purchaseOrder: true, employee: true },
  });
  if (!invoice) throw new Error("Travel invoice not found");
  if (invoice.status === "CANCELLED") {
    throw new Error("This document has been cancelled and is legally immutable.");
  }
  if (invoice.irn) return invoice;

  const irnResult = await createIrn({ travelInvoice: invoice });

  return prisma.travelInvoice.update({
    where: { id },
    data: {
      status: "SUBMITTED",
      irn: irnResult.irnNumber,
      ackNo: irnResult.ackNumber,
      ackDate: irnResult.ackDate,
      signedQr: irnResult.signedQr,
      immutableAt: new Date(),
      immutableReason: "IRN_GENERATED",
    },
  });
}
