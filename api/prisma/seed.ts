import { PrismaClient, UserRole } from "@prisma/client";
import bcrypt from "bcrypt";

const prisma = new PrismaClient();

async function main() {
  console.log("Starting seed...");
  const adminEmail = "admin@ggipl.local";
  try {
    const existing = await prisma.user.findUnique({ where: { email: adminEmail } });
    if (!existing) {
      console.log("Creating admin user...");
      const passwordHash = await bcrypt.hash("Admin@123", 10);
      await prisma.user.create({
        data: {
          name: "Super Admin",
          email: adminEmail,
          password: passwordHash,
          role: UserRole.SUPER_ADMIN,
          isActive: true,
          phone: []
        }
      });
      console.log("Admin user created.");
    } else {
      console.log("Admin user already exists.");
    }
  } catch (err) {
    console.error("Error creating user:", err);
  }

  try {
    const settings = await prisma.companySettings.findFirst();
    if (!settings) {
      console.log("Creating company settings...");
      await prisma.companySettings.create({
        data: {
          companyName: "GGIPL",
          legalName: "GGIPL Private Limited",
          address: "Line 1\nLine 2",
          state: "27",
          country: "India",
          pincode: "400001",
          phone: ["+91-0000000000"],
          email: "finance@ggipl.local",
          pan: "ABCDE1234F",
          gstin: "27ABCDE1234F1Z5",
          invoiceFooterNotes: "",
          logoUrl: null
        }
      });
      console.log("Company settings created.");
    } else {
      console.log("Company settings already exist.");
    }
  } catch (err) {
    console.error("Error creating company settings:", err);
  }

  try {
    const invSettings = await prisma.invoiceSettings.findFirst();
    if (!invSettings) {
      console.log("Creating invoice settings...");
      await prisma.invoiceSettings.create({
        data: {
          gstRange: "Range I",
          gstDivision: "Division A",
          gstCommissionerate: "Commissionerate 1",
          defaultCgstRate: 9,
          defaultSgstRate: 9,
          defaultIgstRate: 18,
          taxCalculationMode: "TAX_EXCLUSIVE",
          invoiceCity: "Mumbai",
          invoiceStateCode: "27",
          invoicePhone: ["+91-0000000000"],
          invoiceEmail: "billing@ggipl.local",
        },
      });
      console.log("Invoice settings created.");
    } else {
      console.log("Invoice settings already exist.");
    }
  } catch (err) {
    console.error("Error creating invoice settings:", err);
  }
  console.log("Seed finished.");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
