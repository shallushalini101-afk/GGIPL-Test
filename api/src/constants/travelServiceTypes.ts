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
  "..": "Other Expenses",
  flight: "Flight Charges",
  "flight charges": "Flight Charges",
  "hotel stay": "Hotel Stay",
  "per diem": "Per Diem / Daily Allowance",
  "daily allowance": "Per Diem / Daily Allowance",
  cab: "Local Conveyance",
  train: "Local Conveyance",
  bus: "Local Conveyance",
  "local conveyance": "Local Conveyance",
  visa: "Visa / Immigration",
  immigration: "Visa / Immigration",
  "visa / immigration": "Visa / Immigration",
  "other expenses": "Other Expenses",
};

export function normalizeTravelServiceType(value: unknown): TravelServiceType {
  const raw = String(value || "").trim();
  if ((TRAVEL_SERVICE_TYPES as readonly string[]).includes(raw)) {
    return raw as TravelServiceType;
  }
  const mapped = LEGACY_SERVICE_TYPE_MAP[raw.toLowerCase()];
  if (mapped) return mapped;
  return "Other Expenses";
}
