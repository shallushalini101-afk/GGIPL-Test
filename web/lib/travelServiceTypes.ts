export const TRAVEL_SERVICE_TYPES = [
  "Flight Charges",
  "Hotel Stay",
  "Per Diem / Daily Allowance",
  "Local Conveyance",
  "Visa / Immigration",
  "Other Expenses",
] as const;

export const DEFAULT_TRAVEL_SERVICE_TYPE = TRAVEL_SERVICE_TYPES[0];

const LEGACY_SERVICE_TYPE_MAP: Record<string, (typeof TRAVEL_SERVICE_TYPES)[number]> = {
  flight: "Flight Charges",
  hotel: "Hotel Stay",
  cab: "Local Conveyance",
  train: "Local Conveyance",
};

export function normalizeTravelServiceType(value: unknown): (typeof TRAVEL_SERVICE_TYPES)[number] {
  const raw = String(value || "").trim();
  if ((TRAVEL_SERVICE_TYPES as readonly string[]).includes(raw)) {
    return raw as (typeof TRAVEL_SERVICE_TYPES)[number];
  }
  return LEGACY_SERVICE_TYPE_MAP[raw.toLowerCase()] ?? DEFAULT_TRAVEL_SERVICE_TYPE;
}
