export function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

export function roundOffTotal(value: number) {
  return Math.round(Number(value || 0));
}

export function formatRoundedTotalCurrency(value: number) {
  return formatCurrency(roundOffTotal(value));
}
