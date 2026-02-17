export const TRAVEL_SERVICE_TYPES = [
  "..",
  "Flight",
  "Cab",
  "Train",
  "Bus",
] as const;

export type TravelServiceType = (typeof TRAVEL_SERVICE_TYPES)[number];

const LEGACY_SERVICE_TYPE_MAP: Record<string, TravelServiceType> = {
  "..": "..",
  flight: "Flight",
  "flight charges": "Flight",
  cab: "Cab",
  "local conveyance": "Cab",
  train: "Train",
  bus: "Bus",
};

export function normalizeTravelServiceType(value: unknown): TravelServiceType {
  const raw = String(value || "").trim();
  if ((TRAVEL_SERVICE_TYPES as readonly string[]).includes(raw)) {
    return raw as TravelServiceType;
  }
  const mapped = LEGACY_SERVICE_TYPE_MAP[raw.toLowerCase()];
  if (mapped) return mapped;
  return "..";
}
