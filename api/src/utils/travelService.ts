type TravelItem = {
  description?: string | null;
  service?: { name?: string | null } | null;
  total?: any;
};

export function isTravelItem(item: TravelItem) {
  // Check if either the service name or description contains the word "travel"
  const serviceName = (item?.service?.name || "").toLowerCase();
  const description = (item?.description || "").toLowerCase();
  return serviceName.includes("travel") || description.includes("travel");
}

export function hasTravelService(po: { serviceType?: string | null; items?: TravelItem[] | null }) {
  if (!po) return false;
  if (po.serviceType === "TRAVEL") return true;
  const items = po.items || [];
  return items.some(isTravelItem);
}

export function filterTravelItems(items: TravelItem[], _serviceType?: string | null) {
  // Always filter to guarantee we only pick the item that is actually a travel item
  return items.filter(isTravelItem);
}
