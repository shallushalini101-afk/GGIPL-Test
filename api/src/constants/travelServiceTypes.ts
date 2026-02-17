export const TRAVEL_SERVICE_TYPES = [
  "Flight Charges",
  "Hotel Stay",
  "Per Diem / Daily Allowance",
  "Local Conveyance",
  "Visa / Immigration",
  "Other Expenses",
] as const;

export type TravelServiceType = (typeof TRAVEL_SERVICE_TYPES)[number];

const LEGACY_SERVICE_TYPE_MAP: Record<string, TravelServiceType> = {
  flight: "Flight Charges",
  hotel: "Hotel Stay",
  cab: "Local Conveyance",
  train: "Local Conveyance",
};

export function normalizeTravelServiceType(value: unknown): TravelServiceType {
  const raw = String(value || "").trim();
  if ((TRAVEL_SERVICE_TYPES as readonly string[]).includes(raw)) {
    return raw as TravelServiceType;
  }
  return LEGACY_SERVICE_TYPE_MAP[raw.toLowerCase()] ?? "Other Expenses";
}
