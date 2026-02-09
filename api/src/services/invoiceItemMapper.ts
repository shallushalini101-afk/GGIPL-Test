import { POItem } from "@prisma/client";

export function mapPurchaseOrderItemsToInvoiceItems(
  items: Array<POItem & { service?: { name?: string; hsnSac?: string } }>
) {
  return items.map((item) => {
    const gstRate = Number(item.gstRate || 0);
    const cgstRate = gstRate > 0 ? gstRate / 2 : 0;
    const sgstRate = gstRate > 0 ? gstRate / 2 : 0;
    const igstRate = 0;
    return {
      description: item.description || item.service?.name || "",
      hsnSac: item.hsnSac || item.service?.hsnSac || "",
      quantity: Number(item.quantity || 0),
      unit: "NOS",
      rate: Number(item.unitPrice || 0),
      cgstRate,
      sgstRate,
      igstRate,
      gstRate,
    };
  });
}
