import AxeBuilder from "@axe-core/playwright";
import { test as base, expect, type Page } from "@playwright/test";

const test = base.extend({
  page: async ({ page }, runTest) => {
    const issues: string[] = [];
    page.on("pageerror", (error) => issues.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") issues.push(message.text());
    });
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.hostname !== "127.0.0.1") {
        issues.push(`Unexpected remote request to ${url.hostname}`);
        return route.abort();
      }
      await route.continue();
    });
    await runTest(page);
    expect(issues).toEqual([]);
  },
});

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
const quote = (page: Page) => page.getByRole("region", { name: "Part quote" });
const changeTruck = (page: Page) => button(page, /Change truck, fleet or pickup hub/).click();

async function ask(page: Page, input: string) {
  const composer = page.getByRole("textbox");
  await composer.fill(input);
  await composer.press("Enter");
}

async function checkAccessibility(page: Page) {
  const report = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(report.violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])])).toEqual(
    [],
  );
}

test.beforeEach(async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
});

test("requests show a quote first, covered confirmation survives reload and only consumes one item", async ({
  page,
}) => {
  await ask(page, "Order an oil filter for me");
  await expect(quote(page)).toContainText("OF-1842");
  await expect(quote(page)).toContainText("$42.95");
  await expect(quote(page)).toContainText("18 in stock");
  await expect(quote(page)).toContainText("SF-MAINT-01");
  await expect(quote(page)).toContainText("$0.00");
  await button(page, "My orders").click();
  await expect(page.getByText("No orders yet")).toBeVisible();
  await button(page, "Assistant").click();
  await button(page, "Confirm fleet order").click();
  await expect(page.getByText("Order confirmed")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload({ waitUntil: "networkidle" });
  await button(page, /^Oil filter/).click();
  await expect(quote(page)).toContainText("17 in stock");
  await button(page, "My orders").click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("article")).toContainText("Unit #4821 · Dallas, TX pickup");
});

test("deductible holds a draft, can resume from history and settles the exact share", async ({ page }) => {
  await button(page, /^Brake pads/).click();
  await expect(quote(page)).toContainText("$184.50");
  await expect(quote(page)).toContainText("$149.50");
  await expect(quote(page)).toContainText("$35.00");
  await button(page, /Confirm order/).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Simulate payment of $35.00");
  await expect(dialog.getByRole("textbox")).toHaveCount(0);
  await button(page, "Close").click();
  await expect(page.getByText("Payment pending")).toBeVisible();
  await ask(page, "BP-4707");
  await expect(quote(page)).toContainText("5 in stock");
  await expect(quote(page)).toContainText("1 held for payment");
  await page.reload({ waitUntil: "networkidle" });
  await button(page, "My orders").click();
  await button(page, "Resume payment").click();
  await button(page, "Simulate payment of $35.00").click();
  await expect(page.getByText("Order confirmed")).toBeVisible();
  await expect(button(page, "Resume payment")).toHaveCount(0);
  await button(page, "Assistant").click();
  await ask(page, "brakes");
  await expect(quote(page)).toContainText("5 in stock");
  await expect(quote(page)).not.toContainText("held for payment");
});

test("approval blocks checkout, uncovered charges full price, cancellation releases stock", async ({
  page,
}) => {
  await button(page, /^Air filter/).click();
  await expect(quote(page)).toContainText("Pending review");
  await expect(quote(page).getByRole("button")).toHaveCount(0);
  await button(page, "New chat").click();
  await button(page, /^Headlight/).click();
  await expect(quote(page)).toContainText("3 in stock");
  await button(page, /Confirm order/).click();
  await expect(button(page, "Simulate payment of $249.95")).toBeVisible();
  await button(page, "Cancel draft").click();
  await expect(page.getByText("Draft cancelled")).toBeVisible();
  await ask(page, "headlight");
  await expect(quote(page)).toContainText("3 in stock");
  await button(page, /Confirm order/).click();
  await button(page, "Simulate payment of $249.95").click();
  await expect(page.getByText("Order confirmed")).toBeVisible();
});

test("switching fleets changes prices, coverage, allowed SKUs and history", async ({ page }) => {
  await button(page, /^Oil filter/).click();
  await button(page, "Confirm fleet order").click();
  await changeTruck(page);
  await page.getByLabel("Fleet company").selectOption("pioneer");
  await button(page, "Use this truck").click();
  await page.waitForURL(/company_id=pioneer/, { waitUntil: "networkidle" });
  await expect(page.getByText("Unit #7920")).toBeVisible();
  await button(page, "My orders").click();
  await expect(page.getByText("No orders yet")).toBeVisible();
  await button(page, "Find a part").click();
  await button(page, "Browse all parts").click();
  await expect(page.getByRole("dialog")).toContainText("Alternator");
  await expect(page.getByRole("dialog")).not.toContainText("Fuel filter");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Oil filter/ })
    .click();
  await expect(quote(page)).toContainText("PT-SERVICE-02");
  await expect(quote(page)).toContainText("$48.95");
  await expect(quote(page)).toContainText("$12.00");
  await changeTruck(page);
  await page.getByLabel("Fleet company").selectOption("summit");
  await button(page, "Use this truck").click();
  await page.waitForURL(/company_id=summit/, { waitUntil: "networkidle" });
  await button(page, "My orders").click();
  await expect(page.getByText("Order confirmed")).toBeVisible();
});

test("out-of-stock and incompatible orders are blocked and a different hub is usable", async ({ page }) => {
  await ask(page, "battery");
  await expect(quote(page)).toContainText("Out of stock");
  await expect(button(page, /Confirm/)).toHaveCount(0);
  await button(page, "Change truck or hub").click();
  await page.getByLabel("Truck and unit").selectOption("6174");
  await page.getByRole("combobox", { name: "Pickup hub" }).selectOption("MEM");
  await button(page, "Use this truck").click();
  await page.waitForURL(/hub_id=MEM/, { waitUntil: "networkidle" });
  await ask(page, "oil filter");
  await expect(quote(page)).toContainText("Doesn’t fit");
  await expect(button(page, /Confirm/)).toHaveCount(0);
  await ask(page, "battery");
  await expect(quote(page)).toContainText("5 in stock");
  await button(page, "Confirm fleet order").click();
  await expect(page.getByRole("article")).toContainText("Unit #6174 · Memphis, TN pickup");
});

test("unknown input and broad names offer choices and never create an order", async ({ page }) => {
  await ask(page, "confirm");
  await expect(page.getByText(/couldn’t match/)).toBeVisible();
  await ask(page, "filters");
  await expect(page.getByText(/a few matches/)).toBeVisible();
  await button(page, /Oil filter/).click();
  await expect(quote(page)).toContainText("SF-MAINT-01");
  await ask(page, "Yes please");
  await expect(button(page, /Confirm/)).toHaveCount(0);
  await button(page, "My orders").click();
  await expect(page.getByText("No orders yet")).toBeVisible();
});

test("reset requires confirmation and restores the selected fleet's stock", async ({ page }) => {
  await ask(page, "serpentine belt");
  await expect(quote(page)).toContainText("$12.88");
  await button(page, /Confirm order/).click();
  await button(page, "Simulate payment of $12.88").click();
  await button(page, /Open settings for Jordan Davis/).click();
  await button(page, "Reset local demo").click();
  await button(page, "Keep my orders").click();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Order confirmed")).toBeVisible();
  await button(page, /Open settings for Jordan Davis/).click();
  await button(page, "Reset local demo").click();
  await button(page, "Reset this fleet").click();
  await ask(page, "SB-8200");
  await expect(quote(page)).toContainText("4 in stock");
  await button(page, "My orders").click();
  await expect(page.getByText("No orders yet")).toBeVisible();
});

test("unknown query context and disabled mock mode cannot access the walkthrough", async ({ page }) => {
  await page.goto("/?company_id=summit&hub_id=PHX");
  await expect(page.getByText("Unknown truck or pickup hub")).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await page.getByRole("link", { name: "Use the default truck" }).click();
  await expect(page.getByRole("textbox")).toBeVisible();
  await page.goto("http://127.0.0.1:3101/");
  await expect(page.getByText("Local demo is off")).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(page.content()).resolves.not.toContain("SF-MAINT-01");
});

test("automated accessibility checks on the main screen, selector, quote and checkout", async ({
  page,
}) => {
  await checkAccessibility(page);
  await changeTruck(page);
  await checkAccessibility(page);
  await page.keyboard.press("Escape");
  await button(page, /^Brake pads/).click();
  await checkAccessibility(page);
  await button(page, /Confirm order/).click();
  await checkAccessibility(page);
});

test("a cancelled last-item hold refreshes the current quote", async ({ page }) => {
  await page.goto("/?company_id=summit&unit_number=4821&hub_id=MEM", { waitUntil: "networkidle" });
  await ask(page, "BP-4707");
  await expect(quote(page)).toContainText("1 in stock");
  await button(page, /Confirm order/).click();
  await button(page, "Close").click();
  await ask(page, "brake pads");
  await expect(quote(page)).toContainText("Out of stock");
  await expect(button(page, /Confirm order/)).toHaveCount(0);
  await button(page, "Resume payment").click();
  await button(page, "Cancel draft").click();
  await expect(quote(page)).toContainText("1 in stock");
  await expect(button(page, /Confirm order/)).toBeEnabled();
});

test("small and intermediate viewport widths fit without horizontal scrolling", async ({ page }) => {
  for (const [width, height] of [
    [320, 568],
    [360, 740],
    [510, 880],
    [650, 768],
    [820, 1024],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width, height });
    const bodyWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(bodyWidth).toBeLessThanOrEqual(width);
    await expect(button(page, /^Oil filter/)).toBeInViewport();
    if (width > 320) await expect(page.getByRole("textbox")).toBeInViewport();
  }
});

test("night mode persists and the catalog filters by fit, stock, alias and compact SKU", async ({
  page,
}) => {
  await button(page, "Night mode").click();
  await expect(button(page, "Night mode")).toHaveAttribute("aria-pressed", "true");
  await page.reload({ waitUntil: "networkidle" });
  await expect(button(page, "Night mode")).toHaveAttribute("aria-pressed", "true");
  await checkAccessibility(page);
  await button(page, "Browse all parts").click();
  const dialog = page.getByRole("dialog");
  const field = dialog.getByRole("searchbox");
  await field.fill("bp4707");
  await expect(dialog.getByRole("button", { name: /Brake pads/ })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Oil filter/ })).toHaveCount(0);
  await field.fill("starter");
  await expect(dialog.getByRole("button", { name: /Battery/ })).toBeVisible();
  await dialog.getByRole("checkbox").check();
  await expect(dialog.getByText(/No matching parts/)).toBeVisible();
  await button(page, "Clear filters").click();
  await expect(dialog.getByRole("status")).toContainText("7 parts");
  await checkAccessibility(page);
  await dialog.getByRole("button", { name: /Brake pads/ }).click();
  await expect(quote(page)).toContainText("$35.00");
  await checkAccessibility(page);
});

test("an alternative pickup location produces a new quote before ordering", async ({ page }) => {
  await ask(page, "battery");
  await expect(quote(page)).toContainText("Out of stock");
  await button(page, "Use Memphis").click();
  await expect(quote(page)).toContainText("5 in stock");
  await expect(quote(page)).toContainText("Memphis, TN pickup");
  await expect(quote(page)).toContainText("$0.00");
  await expect(page).toHaveURL(/hub_id=MEM/);
  await button(page, "My orders").click();
  await expect(page.getByText("No orders yet")).toBeVisible();
  await button(page, "Assistant").click();
  await button(page, "Confirm fleet order").click();
  await expect(page.getByRole("article")).toContainText("Memphis, TN pickup");
});
