import { readFileSync } from "fs";
import { join } from "path";

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

const base = join(__dirname, "..", "src");

const pdfService = readFileSync(join(base, "services", "pdfService.ts"), "utf8");
const renderer = readFileSync(join(base, "services", "invoiceRenderer.ts"), "utf8");
const assembler = readFileSync(join(base, "services", "invoiceAssembler.ts"), "utf8");
const invoiceController = readFileSync(join(base, "controllers", "invoiceController.ts"), "utf8");
const invoiceService = readFileSync(join(base, "services", "invoiceService.ts"), "utf8");

assert(!pdfService.includes("companySettings"), "pdfService should not reference CompanySettings");
assert(!pdfService.includes("invoiceSettings"), "pdfService should not reference InvoiceSettings");
assert(!renderer.includes("prisma"), "invoiceRenderer must not access database");
assert(assembler.includes("companySnapshot"), "invoiceAssembler must load company snapshot");

assert(
  invoiceController.includes("IMMUTABLE") && invoiceController.includes("409"),
  "Invoice update must be blocked with 409 after submission"
);

assert(
  assembler.includes("companySnapshot") && assembler.includes("InvoicePrintDTO"),
  "Invoice snapshot must be used for PDF"
);

assert(
  invoiceService.includes("invoiceCompanySnapshot.create") && invoiceService.includes("invoiceCompanySnapshot.upsert"),
  "Snapshot must be created once and upserted on submit"
);

console.log("Guardrails OK");
