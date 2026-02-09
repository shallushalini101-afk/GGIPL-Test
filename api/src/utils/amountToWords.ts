const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];

const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigit(num: number) {
  if (num < 20) return ONES[num];
  const ten = Math.floor(num / 10);
  const one = num % 10;
  return `${TENS[ten]}${one ? " " + ONES[one] : ""}`.trim();
}

function threeDigit(num: number) {
  const hundred = Math.floor(num / 100);
  const rest = num % 100;
  if (!hundred) return twoDigit(rest);
  if (!rest) return `${ONES[hundred]} Hundred`;
  return `${ONES[hundred]} Hundred ${twoDigit(rest)}`.trim();
}

function toWords(num: number) {
  if (num === 0) return "Zero";
  const parts: string[] = [];

  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const rest = num % 1000;

  if (crore) parts.push(`${threeDigit(crore)} Crore`);
  if (lakh) parts.push(`${threeDigit(lakh)} Lakh`);
  if (thousand) parts.push(`${threeDigit(thousand)} Thousand`);
  if (rest) parts.push(threeDigit(rest));

  return parts.join(" ").trim();
}

export function amountToWords(amount: number) {
  if (!Number.isFinite(amount)) return "Zero";
  const rounded = Number(amount.toFixed(2));
  const rupees = Math.floor(rounded);
  const paise = Math.round((rounded - rupees) * 100);

  let words = `${toWords(rupees)} Rupees`;
  if (paise > 0) {
    words = `${words} and ${toWords(paise)} Paise`;
  }
  return `${words} Only`;
}
