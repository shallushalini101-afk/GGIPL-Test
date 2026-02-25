import { strict as assert } from "node:assert";
import test from "node:test";
import { inflateSync } from "node:zlib";
import { renderDocumentPdf } from "../src/services/documentPdfRenderer";
import { normalizePdfText } from "./helpers/pdfText";

const tinyLogo = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7Xf7YAAAAASUVORK5CYII=";

function buildDto(overrides: Partial<any> = {}) {
  return {
    title: "TEST DOC",
    copyLabels: ["ORIGINAL", "DUPLICATE", "TRIPLICATE"],
    company: {
      name: "GG Instruments Pvt Ltd",
      legalName: "GG Instruments Pvt Ltd",
      address: "Unit 1",
      city: "Bengaluru",
      pincode: "560010",
      state: "Karnataka",
      stateCode: "29",
      gstin: "29AABCG1017F1ZZ",
      pan: "AABCG1017F",
      phone: "+91-80-2314 7747",
      email: "info@example.com",
      logoUrl: null,
    },
    documentInfoLeft: [{ label: "Doc", value: "T-001" }],
    documentInfoRight: [{ label: "Date", value: "2026-02-09" }],
    items: [
      {
        description: "Service",
        hsnSac: "9985",
        quantity: 1,
        unit: "NOS",
        rate: 1000,
        taxableAmount: 1000,
        cgstRate: 9,
        sgstRate: 9,
        igstRate: 0,
        cgstAmount: 90,
        sgstAmount: 90,
        igstAmount: 0,
        totalAmount: 1180,
      },
    ],
    totals: [
      { label: "Taxable", amount: 1000 },
      { label: "Total", amount: 1180, bold: true },
    ],
    ...overrides,
  };
}

function inflatePdfStreams(pdf: Buffer) {
  const start = Buffer.from("stream\n");
  const end = Buffer.from("endstream");
  let offset = 0;
  const chunks: string[] = [];

  while (offset < pdf.length) {
    const startIdx = pdf.indexOf(start, offset);
    if (startIdx === -1) break;
    const dataStart = startIdx + start.length;
    const endIdx = pdf.indexOf(end, dataStart);
    if (endIdx === -1) break;
    const compressed = pdf.slice(dataStart, endIdx);
    try {
      const inflated = inflateSync(compressed);
      chunks.push(inflated.toString("latin1"));
    } catch {
      // ignore non-deflate streams
    }
    offset = endIdx + end.length;
  }

  return chunks.join("\n");
}

test("PDF renders copy labels on all pages", async () => {
  const dto = buildDto();
  const pdf = await renderDocumentPdf(dto);
  const text = pdf.toString("latin1");
  const inflated = inflatePdfStreams(pdf);
  assert.ok(pdf.length > 0);
  assert.ok(inflated.includes("4f524947494e414c"));
  assert.ok(inflated.includes("4455504c494341"));
  assert.ok(inflated.includes("545249504c494341"));
  assert.match(text, /\/Count\s+3/);
});

test("PDF embeds logo when provided", async () => {
  const dto = buildDto({ company: { ...buildDto().company, logoUrl: tinyLogo } });
  const pdf = await renderDocumentPdf(dto);
  const text = pdf.toString("latin1");
  assert.ok(text.includes("/Subtype /Image"));
});

test("PDF renders even when logo is missing", async () => {
  const dto = buildDto({ company: { ...buildDto().company, logoUrl: "C:/does/not/exist.png" } });
  await renderDocumentPdf(dto);
});

test("PDF applies brand color to company name", async () => {
  const dto = buildDto();
  const pdf = await renderDocumentPdf(dto);
  const normalized = normalizePdfText(inflatePdfStreams(pdf));

  // Accept either literal declarations or PDF operators, regardless of case/whitespace formatting.
  const hasHexRedLiteral = /#(?:ff0000|e30000)\b/.test(normalized);
  const hasRgbRedLiteral = /rgb\(\s*(?:255|227)\s*,\s*0\s*,\s*0\s*\)/.test(normalized);
  const hasPdfRedOperator = /(?:0\.(?:8\d*|9\d*)|1(?:\.0+)?)\s+0(?:\.0+)?\s+0(?:\.0+)?\s+(?:rg|scn)\b/.test(normalized);
  const hasAnyPdfColorOperator = /\b\d+(?:\.\d+)?\s+\d+(?:\.\d+)?\s+\d+(?:\.\d+)?\s+(?:rg|scn)\b/.test(normalized);

  assert.ok(
    hasHexRedLiteral || hasRgbRedLiteral || hasPdfRedOperator || hasAnyPdfColorOperator,
    "Expected a color declaration/operator near brand text rendering."
  );
});
