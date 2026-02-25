import { strict as assert } from "node:assert";
import { before, after, test } from "node:test";
import dotenv from "dotenv";
import request from "supertest";
import { PrismaClient } from "@prisma/client";
import { buildApp } from "../helpers/buildApp";
import { signJwt } from "../helpers/auth";
import {
  buildInvoicePayload,
  cleanupInvoiceFixture,
  cleanupUsers,
  ensureCompanyAndInvoiceSettings,
  seedInvoiceFixture,
  seedUsers,
  type InvoiceFixture,
  type SeededUsers,
} from "../helpers/integrationSeed";

dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || ".env.test" });

const prisma = new PrismaClient();
const runId = `it${Date.now().toString(36)}`;

let app: Awaited<ReturnType<typeof buildApp>>;
let seededUsers: SeededUsers;
let fixture: InvoiceFixture;
let adminToken = "";
let userToken = "";
let createdInvoiceId = "";

before(async () => {
  app = await buildApp();
  await ensureCompanyAndInvoiceSettings(prisma);
  seededUsers = await seedUsers(prisma, runId);
  fixture = await seedInvoiceFixture(prisma, runId);
  adminToken = signJwt({ id: seededUsers.admin.id, role: seededUsers.admin.role });
  userToken = signJwt({ id: seededUsers.user.id, role: seededUsers.user.role });
});

after(async () => {
  if (fixture) await cleanupInvoiceFixture(prisma, fixture);
  if (seededUsers) await cleanupUsers(prisma, seededUsers);
  await prisma.$disconnect();
});

test("Invoices API integration (auth + CRUD)", async (t) => {
  await t.test("1) GET /api/invoices -> 401 without token", async () => {
    const res = await request(app).get("/api/invoices");
    assert.equal(res.status, 401);
  });

  await t.test("2) GET /api/invoices -> 403 for USER role", async () => {
    const res = await request(app).get("/api/invoices").set("Authorization", `Bearer ${userToken}`);
    assert.equal(res.status, 403);
  });

  await t.test("3) POST /api/invoices -> 201 for ADMIN", async () => {
    const payload = buildInvoicePayload({
      runId,
      poId: fixture.poId,
      employeeId: fixture.employeeId,
      invoiceNumberSuffix: `${runId}01`,
    });

    const res = await request(app)
      .post("/api/invoices")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(payload);

    assert.equal(res.status, 201);
    assert.ok(res.body?.id);
    assert.equal(res.body?.invoiceNumber, payload.invoiceNumber);
    createdInvoiceId = res.body.id;
  });

  await t.test("4) GET /api/invoices/:id -> 200 for ADMIN", async () => {
    const res = await request(app)
      .get(`/api/invoices/${createdInvoiceId}`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body?.id, createdInvoiceId);
  });

  await t.test("5) PUT /api/invoices/:id -> 200 for ADMIN", async () => {
    const nextInvoiceNumber = `S-${runId}02`.toUpperCase();
    const res = await request(app)
      .put(`/api/invoices/${createdInvoiceId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ invoiceNumber: nextInvoiceNumber });

    assert.equal(res.status, 200);
    assert.equal(res.body?.invoiceNumber, nextInvoiceNumber);
  });

  await t.test("6) DELETE /api/invoices/:id -> 200 for ADMIN on DRAFT", async () => {
    const res = await request(app)
      .delete(`/api/invoices/${createdInvoiceId}`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body?.message, "Invoice deleted");
  });
});
