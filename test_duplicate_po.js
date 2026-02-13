
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    try {
        // 1. Create a dummy account and service if needed, or fetch existing
        let account = await prisma.account.findFirst();
        if (!account) {
            account = await prisma.account.create({
                data: {
                    companyName: "Test Account " + Date.now(),
                    code: "TEST" + Date.now(),
                    address: "Test Address",
                    gstin: "29AAAAA0000A1Z5"
                }
            });
        }

        let service = await prisma.serviceType.findFirst();
        if (!service) {
            service = await prisma.serviceType.create({
                data: {
                    name: "Test Service",
                    code: "TEST-SVC",
                    hsnSac: "998311",
                    defaultGst: 18
                }
            });
        }

        // 2. Define a PO Number
        const poNumber = "DUPLICATE-TEST-" + Date.now();

        // 3. Create First PO
        console.log("Creating first PO with number:", poNumber);
        const po1 = await prisma.purchaseOrder.create({
            data: {
                poNumber: poNumber,
                accountId: account.id,
                poDate: new Date(),
                validFrom: new Date(),
                validTo: new Date(new Date().setDate(new Date().getDate() + 30)),
                status: "ORIGINAL",
                items: {
                    create: [{
                        serviceId: service.id,
                        description: "Test Item",
                        quantity: 1,
                        unitPrice: 1000,
                        total: 1000,
                        hsnSac: "998311"
                    }]
                }
            },
        });
        console.log("First PO Created:", po1.id);

        // 4. Create Second PO with SAME Number
        console.log("Creating second PO with SAME number:", poNumber);
        const po2 = await prisma.purchaseOrder.create({
            data: {
                poNumber: poNumber,
                accountId: account.id,
                poDate: new Date(),
                validFrom: new Date(),
                validTo: new Date(new Date().setDate(new Date().getDate() + 30)),
                status: "ORIGINAL",
                items: {
                    create: [{
                        serviceId: service.id,
                        description: "Test Item",
                        quantity: 1,
                        unitPrice: 1000,
                        total: 1000,
                        hsnSac: "998311"
                    }]
                }
            },
        });
        console.log("Second PO Created:", po2.id);

        console.log("RESULT: Duplicate PO Numbers ARE allowed.");

    } catch (error) {
        if (error.code === 'P2002') {
            console.log("RESULT: Duplicate PO Numbers are NOT allowed (Unique constraint violation).");
        } else {
            console.error("An error occurred:", error);
        }
    } finally {
        await prisma.$disconnect();
    }
}

main();
