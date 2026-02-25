import { test } from "@playwright/test";
import { expectPageReady, resolveDynamicRoute, skipIfRedirectToLogin, type DynamicResolveResult } from "./helpers";

test.describe.configure({ mode: "serial", retries: 0 });

const STATIC_ROUTES = [
  "/",
  "/dashboard",
  "/dashboard/travel-dashboard",
  "/employees",
  "/employees/create",
  "/invoices",
  "/invoices/create",
  "/profile",
  "/purchase-orders",
  "/purchase-orders/create",
  "/settings",
  "/settings/accounts",
  "/settings/accounts/create",
  "/settings/audit-logs",
  "/settings/company-settings",
  "/settings/services",
  "/settings/services/create",
  "/settings/users",
  "/settings/users/create",
  "/tr-invoices",
  "/tr-invoices/create",
] as const;

const DYNAMIC_KEYS = [
  "employeeDetail",
  "employeeEdit",
  "invoiceDetail",
  "invoicePreview",
  "poDetail",
  "poEdit",
  "poFinancials",
  "poFinancialsAdvance",
  "poHistory",
  "settingsAccountEdit",
  "settingsServiceEdit",
  "settingsUserEdit",
  "trInvoiceDetail",
  "trInvoicePreview",
] as const;

type DynamicKey = (typeof DYNAMIC_KEYS)[number];
type DynamicMap = Record<DynamicKey, DynamicResolveResult>;
type DynamicFallbackMap = Record<DynamicKey, string>;

const DUMMY_UUID = "00000000-0000-0000-0000-000000000001";

const dynamicRoutes: DynamicMap = {
  employeeDetail: { skipReason: "not resolved yet" },
  employeeEdit: { skipReason: "not resolved yet" },
  invoiceDetail: { skipReason: "not resolved yet" },
  invoicePreview: { skipReason: "not resolved yet" },
  poDetail: { skipReason: "not resolved yet" },
  poEdit: { skipReason: "not resolved yet" },
  poFinancials: { skipReason: "not resolved yet" },
  poFinancialsAdvance: { skipReason: "not resolved yet" },
  poHistory: { skipReason: "not resolved yet" },
  settingsAccountEdit: { skipReason: "not resolved yet" },
  settingsServiceEdit: { skipReason: "not resolved yet" },
  settingsUserEdit: { skipReason: "not resolved yet" },
  trInvoiceDetail: { skipReason: "not resolved yet" },
  trInvoicePreview: { skipReason: "not resolved yet" },
};

const dynamicFallbacks: DynamicFallbackMap = {
  employeeDetail: "/employees/test-id",
  employeeEdit: "/employees/test-id/edit",
  invoiceDetail: `/invoices/${DUMMY_UUID}`,
  invoicePreview: `/invoices/${DUMMY_UUID}/preview`,
  poDetail: `/purchase-orders/${DUMMY_UUID}`,
  poEdit: `/purchase-orders/${DUMMY_UUID}/edit`,
  poFinancials: `/purchase-orders/${DUMMY_UUID}/financials`,
  poFinancialsAdvance: `/purchase-orders/${DUMMY_UUID}/financials/advance`,
  poHistory: `/purchase-orders/${DUMMY_UUID}/history`,
  settingsAccountEdit: `/settings/accounts/${DUMMY_UUID}/edit`,
  settingsServiceEdit: `/settings/services/${DUMMY_UUID}/edit`,
  settingsUserEdit: `/settings/users/${DUMMY_UUID}/edit`,
  trInvoiceDetail: `/tr-invoices/${DUMMY_UUID}`,
  trInvoicePreview: `/tr-invoices/${DUMMY_UUID}/preview`,
};

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();

  dynamicRoutes.employeeDetail = await resolveDynamicRoute(page, {
    listRoute: "/employees",
    detailPattern: /^\/employees\/[^/]+$/,
    clickButtonNames: [/view|open|details|edit/i],
  });

  dynamicRoutes.employeeEdit = await resolveDynamicRoute(page, {
    listRoute: "/employees",
    detailPattern: /^\/employees\/[^/]+\/edit$/,
    clickButtonNames: [/edit/i],
  });

  dynamicRoutes.invoiceDetail = await resolveDynamicRoute(page, {
    listRoute: "/invoices",
    detailPattern: /^\/invoices\/[^/]+$/,
    clickButtonNames: [/edit|view|open|details/i],
  });

  dynamicRoutes.invoicePreview = await resolveDynamicRoute(page, {
    listRoute: "/invoices",
    detailPattern: /^\/invoices\/[^/]+\/preview$/,
    clickButtonNames: [/preview/i],
  });

  dynamicRoutes.poDetail = await resolveDynamicRoute(page, {
    listRoute: "/purchase-orders",
    detailPattern: /^\/purchase-orders\/[^/]+$/,
    clickButtonNames: [/view|open|details|edit/i],
  });

  dynamicRoutes.poEdit = await resolveDynamicRoute(page, {
    listRoute: "/purchase-orders",
    detailPattern: /^\/purchase-orders\/[^/]+\/edit$/,
    clickButtonNames: [/edit/i],
  });

  dynamicRoutes.poFinancials = await resolveDynamicRoute(page, {
    listRoute: "/purchase-orders",
    detailPattern: /^\/purchase-orders\/[^/]+\/financials$/,
    clickButtonNames: [/financials|view details/i],
  });

  dynamicRoutes.poFinancialsAdvance = await resolveDynamicRoute(page, {
    listRoute: "/purchase-orders",
    detailPattern: /^\/purchase-orders\/[^/]+\/financials\/advance$/,
    clickButtonNames: [/advance/i],
  });

  dynamicRoutes.poHistory = await resolveDynamicRoute(page, {
    listRoute: "/purchase-orders",
    detailPattern: /^\/purchase-orders\/[^/]+\/history$/,
    clickButtonNames: [/history/i],
  });

  dynamicRoutes.settingsAccountEdit = await resolveDynamicRoute(page, {
    listRoute: "/settings/accounts",
    detailPattern: /^\/settings\/accounts\/[^/]+\/edit$/,
    clickButtonNames: [/edit/i],
  });

  dynamicRoutes.settingsServiceEdit = await resolveDynamicRoute(page, {
    listRoute: "/settings/services",
    detailPattern: /^\/settings\/services\/[^/]+\/edit$/,
    clickButtonNames: [/edit/i],
  });

  dynamicRoutes.settingsUserEdit = await resolveDynamicRoute(page, {
    listRoute: "/settings/users",
    detailPattern: /^\/settings\/users\/[^/]+\/edit$/,
    clickButtonNames: [/edit user|edit/i],
  });

  dynamicRoutes.trInvoiceDetail = await resolveDynamicRoute(page, {
    listRoute: "/tr-invoices",
    detailPattern: /^\/tr-invoices\/[^/]+$/,
    clickButtonNames: [/edit|view|open|details/i],
  });

  dynamicRoutes.trInvoicePreview = await resolveDynamicRoute(page, {
    listRoute: "/tr-invoices",
    detailPattern: /^\/tr-invoices\/[^/]+\/preview$/,
    clickButtonNames: [/preview/i],
  });

  await page.close();
});

for (const route of STATIC_ROUTES) {
  test(`route smoke: ${route}`, async ({ page }) => {
    test.setTimeout(10_000);
    await test.step(`open ${route}`, async () => {
      await page.goto(route, { waitUntil: "domcontentloaded" });
    });
    const loginReason = await skipIfRedirectToLogin(page, route);
    test.skip(Boolean(loginReason), loginReason || "redirected to login");
    await test.step(`assert page rendered for ${route}`, async () => {
      await expectPageReady(page);
    });
  });
}

const DYNAMIC_TESTS: Array<{ key: DynamicKey; label: string }> = [
  { key: "employeeDetail", label: "/employees/:id" },
  { key: "employeeEdit", label: "/employees/:id/edit" },
  { key: "invoiceDetail", label: "/invoices/:id" },
  { key: "invoicePreview", label: "/invoices/:id/preview" },
  { key: "poDetail", label: "/purchase-orders/:poId" },
  { key: "poEdit", label: "/purchase-orders/:poId/edit" },
  { key: "poFinancials", label: "/purchase-orders/:poId/financials" },
  { key: "poFinancialsAdvance", label: "/purchase-orders/:poId/financials/advance" },
  { key: "poHistory", label: "/purchase-orders/:poId/history" },
  { key: "settingsAccountEdit", label: "/settings/accounts/:id/edit" },
  { key: "settingsServiceEdit", label: "/settings/services/:id/edit" },
  { key: "settingsUserEdit", label: "/settings/users/:id/edit" },
  { key: "trInvoiceDetail", label: "/tr-invoices/:id" },
  { key: "trInvoicePreview", label: "/tr-invoices/:id/preview" },
];

for (const testCase of DYNAMIC_TESTS) {
  test(`route smoke: ${testCase.label}`, async ({ page }) => {
    test.setTimeout(10_000);
    const resolved = dynamicRoutes[testCase.key];
    const fallbackPath = dynamicFallbacks[testCase.key];
    const routePath =
      "path" in resolved
        ? resolved.path
        : resolved.skipReason.startsWith("redirected to login")
          ? ""
          : fallbackPath;

    if (!routePath) {
      test.skip(true, "redirected to login");
    }
    await test.step(`open ${testCase.label} => ${routePath}`, async () => {
      await page.goto(routePath, { waitUntil: "domcontentloaded" });
    });
    const loginReason = await skipIfRedirectToLogin(page, testCase.label);
    test.skip(Boolean(loginReason), loginReason || "redirected to login");
    await test.step(`assert page rendered for ${testCase.label}`, async () => {
      await expectPageReady(page);
    });
  });
}
