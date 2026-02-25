export function normalizePdfText(input: string) {
  return input
    .replace(/\0/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}
