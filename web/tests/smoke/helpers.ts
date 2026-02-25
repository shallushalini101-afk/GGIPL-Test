import { expect, type Locator, type Page } from "@playwright/test";

export type DynamicResolveResult =
  | { path: string }
  | { skipReason: string };

type ResolveDynamicRouteOptions = {
  listRoute: string;
  detailPattern: RegExp;
  clickButtonNames?: RegExp[];
};

function normalizePathname(rawHref: string, currentUrl: string) {
  try {
    return new URL(rawHref, currentUrl).pathname;
  } catch {
    return null;
  }
}

async function firstVisible(locators: Locator[]) {
  for (const locator of locators) {
    const first = locator.first();
    try {
      await expect(first).toBeVisible({ timeout: 1200 });
      return first;
    } catch {
      // try next locator
    }
  }
  return null;
}

export async function skipIfRedirectToLogin(page: Page, route: string) {
  const currentPath = new URL(page.url()).pathname;
  if (currentPath === "/login" || currentPath.startsWith("/login/")) {
    return `redirected to login (${route})`;
  }
  return null;
}

export async function expectPageReady(page: Page, hints: string[] = []) {
  const runtimeError = page.getByText(/application error|unhandled runtime error/i).first();
  await expect(runtimeError).toBeHidden({ timeout: 1500 }).catch(() => {
    // If this fails due to locator not found it is fine; visible runtime error is handled below.
  });
  if (await runtimeError.isVisible().catch(() => false)) {
    throw new Error("Next.js runtime error overlay is visible.");
  }

  const hintRegex = hints.length > 0 ? new RegExp(hints.join("|"), "i") : /invoices|purchase orders|settings|employees|travel/i;
  const visible = await firstVisible([
    page.getByRole("heading"),
    page.getByRole("button"),
    page.getByRole("table"),
    page.getByRole("columnheader"),
    page.getByRole("link", { name: hintRegex }),
  ]);

  if (!visible) {
    throw new Error("Page appears blank: no heading/button/table/columnheader/section link was visible.");
  }
}

export async function resolveDynamicRoute(page: Page, options: ResolveDynamicRouteOptions): Promise<DynamicResolveResult> {
  await page.goto(options.listRoute, { waitUntil: "domcontentloaded" });
  const loginReason = await skipIfRedirectToLogin(page, options.listRoute);
  if (loginReason) return { skipReason: loginReason };

  const links = page.getByRole("link");
  const linkCount = await links.count();
  for (let i = 0; i < linkCount; i += 1) {
    const href = await links.nth(i).getAttribute("href");
    if (!href) continue;
    const pathname = normalizePathname(href, page.url());
    if (pathname && options.detailPattern.test(pathname)) {
      return { path: pathname };
    }
  }

  const clickPatterns = options.clickButtonNames || [/view|open|details|edit|preview/i];
  for (const name of clickPatterns) {
    const button = page.getByRole("button", { name }).first();
    if (!(await button.isVisible().catch(() => false))) continue;
    await button.click();
    await page.waitForLoadState("domcontentloaded");
    const redirectedToLogin = await skipIfRedirectToLogin(page, options.listRoute);
    if (redirectedToLogin) return { skipReason: redirectedToLogin };
    const path = new URL(page.url()).pathname;
    if (options.detailPattern.test(path)) {
      return { path };
    }
    await page.goBack({ waitUntil: "domcontentloaded" }).catch(() => {});
  }

  return { skipReason: `no record/link found for ${options.listRoute}` };
}
