import { PrismaClient, TaxCalculationMode, UserRole } from "@prisma/client";
import bcrypt from "bcrypt";

export type SeededUsers = {
  superAdmin: { id: string; role: "SUPER_ADMIN" };
  admin: { id: string; role: "ADMIN" };
  user: { id: string; role: "USER" };
};

export type InvoiceFixture = {
  accountId: string;
  employeeId: string;
  poId: string;
};

function todayDateOnly() {
  return new Date().toISOString().slice(0, 10);
}

export async function ensureCompanyAndInvoiceSettings(prisma: PrismaClient) {
  const company = await prisma.companySettings.findFirst();
  if (!company) {
    await prisma.companySettings.create({
      data: {
        companyName: "GGIPL Test Co",
        legalName: "GGIPL Test Co Pvt Ltd",
        address: "Test Street 1",
        state: "Karnataka",
        country: "India",
        pincode: "560001",
        phone: ["+91-9000000001"],
        email: "qa-company@ggipl.local",
        pan: "ABCDE1234F",
        gstin: "29ABCDE1234F1Z5",
        logoUrl: null,
        invoiceFooterNotes: "Test footer",
      },
    });
  }

  const settings = await prisma.invoiceSettings.findFirst();
  if (!settings) {
    await prisma.invoiceSettings.create({
      data: {
        gstRange: "Range I",
        gstDivision: "Division I",
        gstCommissionerate: "Commissionerate I",
        defaultCgstRate: 9,
        defaultSgstRate: 9,
        defaultIgstRate: 18,
        taxCalculationMode: TaxCalculationMode.TAX_EXCLUSIVE,
        invoiceCity: "Bengaluru",
        invoiceStateCode: "29",
        invoicePhone: ["+91-9000000001"],
        invoiceEmail: "qa-billing@ggipl.local",
      },
    });
  }
}

export async function seedUsers(prisma: PrismaClient, runId: string): Promise<SeededUsers> {
  const passwordHash = await bcrypt.hash("Secret@123", 10);

  const superAdmin = await prisma.user.create({
    data: {
      name: `IT Super ${runId}`,
      email: `it-super-${runId}@ggipl.local`,
      password: passwordHash,
      role: UserRole.SUPER_ADMIN,
      isActive: true,
      phone: ["+91-9000000002"],
    },
  });

  const admin = await prisma.user.create({
    data: {
      name: `IT Admin ${runId}`,
      email: `it-admin-${runId}@ggipl.local`,
      password: passwordHash,
      role: UserRole.ADMIN,
      isActive: true,
      phone: ["+91-9000000003"],
    },
  });

  const user = await prisma.user.create({
    data: {
      name: `IT User ${runId}`,
      email: `it-user-${runId}@ggipl.local`,
      password: passwordHash,
      role: UserRole.USER,
      isActive: true,
      phone: ["+91-9000000004"],
    },
  });

  return {
    superAdmin: { id: superAdmin.id, role: "SUPER_ADMIN" },
    admin: { id: admin.id, role: "ADMIN" },
    user: { id: user.id, role: "USER" },
  };
}

export async function seedInvoiceFixture(prisma: PrismaClient, runId: string): Promise<InvoiceFixture> {
  const account = await prisma.account.create({
    data: {
      companyName: `IT Account ${runId}`,
      pan: "ABCDE1234F",
      gstNumber: `29ITA${runId.slice(0, 7).toUpperCase()}1Z5`,
      phoneNumber: ["+91-9000000005"],
      isActive: true,
      city: "Bengaluru",
      state: "Karnataka",
      stateCode: "29",
      pincode: "560001",
    },
  });

  const employee = await prisma.employee.create({
    data: {
      name: `IT Employee ${runId}`,
      contact: ["+91-9000000006"],
      bankName: "Test Bank",
      ifscCode: "SBIN0000001",
      accountNumber: `ITACC${runId.toUpperCase().slice(0, 20)}`,
      branchName: "Test Branch",
      email: `it-emp-${runId}@ggipl.local`,
      isActive: true,
    },
  });

  const now = new Date();
  const poDate = new Date(now.getFullYear(), now.getMonth(), Math.max(1, now.getDate() - 15));
  const validFrom = new Date(now.getFullYear(), now.getMonth(), 1);
  const validTo = new Date(now.getFullYear(), now.getMonth() + 2, 0);

  const purchaseOrder = await prisma.purchaseOrder.create({
    data: {
      poNumber: `PO-IT-${runId.toUpperCase().slice(0, 12)}`,
      accountId: account.id,
      poDate,
      validFrom,
      validTo,
      totalAmount: 50000,
      status: "ORIGINAL",
      serviceType: "SERVICES",
      projectStatus: "ACTIVE",
      isActive: true,
      employees: {
        create: [{ employeeId: employee.id }],
      },
    },
  });

  return {
    accountId: account.id,
    employeeId: employee.id,
    poId: purchaseOrder.id,
  };
}

export async function cleanupInvoiceFixture(prisma: PrismaClient, fixture: InvoiceFixture) {
  await prisma.noteApplication.deleteMany({ where: { invoiceId: { in: (await prisma.invoice.findMany({ where: { poId: fixture.poId }, select: { id: true } })).map((i) => i.id) } } });
  await prisma.invoiceCompanySnapshot.deleteMany({ where: { invoice: { poId: fixture.poId } } });
  await prisma.iRNRecord.deleteMany({ where: { invoice: { poId: fixture.poId } } });
  await prisma.invoiceItem.deleteMany({ where: { invoice: { poId: fixture.poId } } });
  await prisma.travelInvoiceItem.deleteMany({ where: { invoice: { poId: fixture.poId } } });
  await prisma.invoice.deleteMany({ where: { poId: fixture.poId } });
  await prisma.purchaseOrderEmployee.deleteMany({ where: { poId: fixture.poId } });
  await prisma.pOItem.deleteMany({ where: { poId: fixture.poId } });
  await prisma.purchaseOrder.deleteMany({ where: { id: fixture.poId } });
  await prisma.employee.deleteMany({ where: { id: fixture.employeeId } });
  await prisma.account.deleteMany({ where: { id: fixture.accountId } });
}

export async function cleanupUsers(prisma: PrismaClient, users: SeededUsers) {
  const userIds = [users.superAdmin.id, users.admin.id, users.user.id];
  await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
}

export function buildInvoicePayload(input: {
  runId: string;
  poId: string;
  employeeId: string;
  invoiceNumberSuffix: string;
}) {
  const date = todayDateOnly();
  return {
    invoiceNumber: `S-${input.invoiceNumberSuffix}`.toUpperCase(),
    invoiceDate: date,
    poId: input.poId,
    employeeId: input.employeeId,
    taxType: "CGST_SGST" as const,
    items: [
      {
        description: "Integration Test Service",
        quantity: 1,
        rate: 1000,
        hsnSac: "9985",
      },
    ],
  };
}
