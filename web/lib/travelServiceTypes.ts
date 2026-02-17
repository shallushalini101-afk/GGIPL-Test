export const TRAVEL_SERVICE_TYPES = [
  "..",
  "Flight",
  "Cab",
  "Train",
  "Bus",
] as const;

export const DEFAULT_TRAVEL_SERVICE_TYPE = "..";

const LEGACY_SERVICE_TYPE_MAP: Record<string, (typeof TRAVEL_SERVICE_TYPES)[number]> = {
  "..": "..",
  flight: "Flight",
  "flight charges": "Flight",
  cab: "Cab",
  "local conveyance": "Cab",
  train: "Train",
  bus: "Bus",
};

export function normalizeTravelServiceType(value: unknown): string {
  const raw = String(value || "").trim();
  if ((TRAVEL_SERVICE_TYPES as readonly string[]).includes(raw)) {
    return raw;
  }
  return LEGACY_SERVICE_TYPE_MAP[raw.toLowerCase()] ?? DEFAULT_TRAVEL_SERVICE_TYPE;
}
