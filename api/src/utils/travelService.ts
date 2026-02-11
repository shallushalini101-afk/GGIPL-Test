type TravelItem = {
  description?: string | null;
  service?: { name?: string | null } | null;
  total?: any;
};

export function isTravelItem(item: TravelItem) {
  const text = `${item?.service?.name || ""} ${item?.description || ""}`.toLowerCase();
  return text.includes("travel");
}

export function hasTravelService(po: { serviceType?: string | null; items?: TravelItem[] | null }) {
  if (!po) return false;
  if (po.serviceType === "TRAVEL") return true;
  const items = po.items || [];
  return items.some(isTravelItem);
}

export function filterTravelItems(items: TravelItem[], serviceType?: string | null) {
  if (serviceType === "TRAVEL") return items;
  return items.filter(isTravelItem);
}
