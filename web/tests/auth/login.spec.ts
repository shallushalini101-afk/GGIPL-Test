import { test, expect, type Locator, type Page } from "@playwright/test";

const DEFAULT_EMAIL = "admin@ggipl.local";
const DEFAULT_PASSWORD = "Admin@1234";

async function fillFirstVisible(candidates: Array<{ locator: Locator; value: string }>) {
  for (const candidate of candidates) {
    const field = candidate.locator.first();
    if (await field.isVisible().catch(() => false)) {
      await field.fill(candidate.value);
      return true;
    }
  }
  return false;
}

async function clickFirstVisible(page: Page, locators: Locator[]) {
  for (const locator of locators) {
    const button = locator.first();
    if (await button.isVisible().catch(() => false)) {
      await button.click();
      return true;
    }
  }
  return false;
}

test.skip("real UI login (temporarily skipped)", async ({ page }) => {
  test.setTimeout(15_000);

  const email = process.env.E2E_EMAIL || DEFAULT_EMAIL;
  const password = process.env.E2E_PASSWORD || DEFAULT_PASSWORD;
  test.skip(!email || !password, "Skipping login test: missing credentials (E2E_EMAIL/E2E_PASSWORD).");

  await page.goto("/login", { waitUntil: "domcontentloaded" });

  const emailFilled = await fillFirstVisible([
    { locator: page.getByLabel(/email/i), value: email },
    { locator: page.getByPlaceholder(/email/i), value: email },
    { locator: page.locator('input[type="email"]'), value: email },
  ]);
  expect(emailFilled).toBeTruthy();

  const passwordFilled = await fillFirstVisible([
    { locator: page.getByLabel(/password/i), value: password },
    { locator: page.getByPlaceholder(/password/i), value: password },
    { locator: page.locator('input[type="password"]'), value: password },
  ]);
  expect(passwordFilled).toBeTruthy();

  const clicked = await clickFirstVisible(page, [
    page.getByRole("button", { name: /login|sign in/i }),
    page.getByRole("button", { name: /submit/i }),
  ]);
  expect(clicked).toBeTruthy();

  await page.waitForLoadState("domcontentloaded");
  await expect(page).not.toHaveURL(/\/login(?:\/)?$/);

  const dashboardOrHeader = page
    .getByRole("heading", { name: /dashboard|gg instruments|ggipl/i })
    .first();
  await expect(dashboardOrHeader).toBeVisible({ timeout: 7000 });
});
