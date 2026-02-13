import { PrismaClient, UserRole } from "@prisma/client";
import bcrypt from "bcrypt";

const prisma = new PrismaClient();

async function main() {
  const adminEmail = "admin@ggipl.local";
  const existing = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!existing) {
    const passwordHash = await bcrypt.hash("Admin@123", 10);
    await prisma.user.create({
      data: {
        name: "Super Admin",
        email: adminEmail,
        password: passwordHash,
        role: UserRole.SUPER_ADMIN,
        isActive: true
      }
    });
  }

  const settings = await prisma.companySettings.findFirst();
  if (!settings) {
    await prisma.companySettings.create({
      data: {
        companyName: "GGIPL",
        legalName: "GGIPL Private Limited",
        address: "Line 1\nLine 2",
        city: "Mumbai",
        state: "Maharashtra",
        country: "India",
        pincode: "400001",
        phone: ["+91-0000000000"],
        email: "finance@ggipl.local",
        pan: "ABCDE1234F",
        gstin: "27ABCDE1234F1Z5",
        logoUrl: null
      }
    });
  }

  const invoiceSettings = await prisma.invoiceSettings.findFirst();
  if (!invoiceSettings) {
    await prisma.invoiceSettings.create({
      data: {
        gstRange: "Range I",
        gstDivision: "Division A",
        gstCommissionerate: "Commissionerate 1",
        defaultCgstRate: 9,
        defaultSgstRate: 9,
        defaultIgstRate: 18,
        taxCalculationMode: "TAX_EXCLUSIVE",
        address: "Line 1\nLine 2",
        city: "Mumbai",
        state: "Maharashtra",
        pincode: "400001",
        country: "India",
        invoicePhone: ["+91-0000000000"],
        invoiceEmail: "billing@ggipl.local",
      },
    });
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
