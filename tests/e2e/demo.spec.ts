import AxeBuilder from "@axe-core/playwright";
import { test as base, expect, type Page } from "@playwright/test";
import sharp from "sharp";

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
  await button(page, /^My orders\b/).click();
  await expect(page.getByText("No orders yet")).toBeVisible();
  await button(page, "Assistant").click();
  await button(page, "Confirm fleet order").click();
  await expect(page.getByText("Order confirmed")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload({ waitUntil: "networkidle" });
  await button(page, /^Oil filter/).click();
  await expect(quote(page)).toContainText("17 in stock");
  await button(page, /^My orders\b/).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("article")).toContainText("Unit #4821 · Dallas, TX pickup");
});

test("deductible holds a draft, can resume from history and settles the exact share", async ({ page }) => {
  await button(page, /^Brake pads \$/).click();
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
  await button(page, /^My orders\b/).click();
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
  await expect(button(page, /Confirm|Add to Order/)).toHaveCount(0);
  await expect(button(page, "Request approval")).toBeEnabled();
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
  await button(page, /^My orders\b/).click();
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
  await ask(page, "Is it covered?");
  await expect(quote(page)).toContainText("Pioneer Transport sample service policy · PDF");
  await expect(quote(page)).not.toContainText("SF-MAINT-01");
  await changeTruck(page);
  await page.getByLabel("Fleet company").selectOption("summit");
  await button(page, "Use this truck").click();
  await page.waitForURL(/company_id=summit/, { waitUntil: "networkidle" });
  await button(page, /^My orders\b/).click();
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
  await expect(quote(page)).toContainText("$125 limit");
  await expect(button(page, "Request approval")).toBeEnabled();
  await expect(button(page, /Confirm/)).toHaveCount(0);
  await ask(page, "FF-8490");
  await expect(quote(page)).toContainText("6 in stock");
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
  await button(page, /^My orders\b/).click();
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
  await button(page, /^My orders\b/).click();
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
  await button(page, /^Brake pads \$/).click();
  await expect(quote(page)).toBeVisible();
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
    [700, 720],
    [780, 720],
    [820, 1024],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width, height });
    const bodyWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(bodyWidth).toBeLessThanOrEqual(width);
    await expect(button(page, /^Oil filter/)).toBeInViewport();
    if (width > 320) await expect(page.getByRole("textbox")).toBeInViewport({ ratio: 1 });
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
  await expect(dialog.getByRole("status")).toContainText("8 parts");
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
  await button(page, /^My orders\b/).click();
  await expect(page.getByText("No orders yet")).toBeVisible();
  await button(page, "Assistant").click();
  await button(page, "Confirm fleet order").click();
  await expect(page.getByRole("article")).toContainText("Memphis, TN pickup");
});

test("guided policy questions cite the active fleet and allow pickup follow-ups", async ({ page }) => {
  await ask(page, "Which parts are fully covered?");
  await expect(page.getByRole("log")).toContainText("Your fleet covers these parts in full");
  await checkAccessibility(page);
  await expect(button(page, /Brake pads/)).toHaveCount(0);
  await button(page, /^Oil filter/).click();
  await expect(quote(page)).toContainText("§1.1");
  await ask(page, "Why is it covered?");
  await expect(quote(page)).toContainText("Summit Freight maintenance policy");
  await ask(page, "What about Memphis?");
  await expect(quote(page)).toContainText("Your pickup is still Dallas");
  await expect(button(page, "Confirm fleet order")).toHaveCount(0);
  await button(page, "Use Memphis").click();
  await expect(quote(page)).toContainText("Memphis, TN pickup");
  await expect(quote(page)).toContainText("5 in stock");
  await expect(button(page, "Confirm fleet order")).toBeEnabled();
});

test("the assistant suggests typo corrections and blocks conflicting fleet requests", async ({ page }) => {
  await ask(page, "oil filtter");
  await expect(page.getByRole("log")).toContainText("Did you mean");
  await expect(quote(page)).toHaveCount(0);
  await button(page, /^Oil filter/).click();
  await expect(quote(page)).toContainText("SF-MAINT-01");
  await ask(page, "What does Pioneer cover for oil filters?");
  await expect(page.getByRole("log")).toContainText("different fleet");
  await expect(page.getByRole("log")).not.toContainText("PT-SERVICE-02");
  await expect(quote(page)).toHaveCount(0);
  await expect(button(page, /Confirm/)).toHaveCount(0);
});

test("a draft link reopens in the same tab and clears after simulated completion", async ({ page }) => {
  await ask(page, "BP4707");
  await button(page, /Confirm order/).click();
  await expect(page.getByRole("dialog")).toContainText("Simulated checkout");
  await expect(page).toHaveURL(/hub_id=DAL#checkout-[0-9A-F]{8}$/);
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByRole("dialog")).toContainText("$35.00");
  await button(page, "Simulate payment of $35.00").click();
  await expect(page.getByRole("article")).toContainText("Order confirmed");
  await expect(page).not.toHaveURL(/#checkout-/);
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await button(page, /^My orders\b/).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("article")).toContainText("Simulated payment of $35.00 received.");
});

test("disabled API, session cookie and explicit order acceptance are enforced in the Next.js build", async ({
  request,
}) => {
  const context = { company_id: "summit", unit_number: "4821", hub_id: "DAL" };
  const data = { action: "ask", context, message: "Brake pads" };
  const off = await request.post("http://127.0.0.1:3101/api/chat", { data });
  expect(off.status()).toBe(503);
  const response = await request.post("/api/chat", { data });
  expect(response.ok()).toBe(true);
  expect(response.headers()["set-cookie"]).toContain("HttpOnly");
  expect(response.headers()["cache-control"]).toContain("no-store");
  const answer = await response.json();
  expect(answer.quote.due).toBe(3500);
  const confirmation = { action: "confirm", context, quote: answer.proof };
  expect((await request.post("/api/chat", { data: confirmation })).status()).toBe(400);
  const accepted = await request.post("/api/chat", { data: { ...confirmation, accepted: true } });
  expect((await accepted.json()).paymentLink.amount_cents).toBe(3500);
});

test("expired quote buttons can be refreshed without submitting an order", async ({ page }) => {
  await page.clock.install();
  await ask(page, "BP-4707");
  await expect(button(page, /Confirm order/)).toBeVisible();
  await page.clock.fastForward("11:00");
  await expect(quote(page)).toContainText("This quote expired");
  await expect(button(page, /Confirm order/)).toHaveCount(0);
  // The clock in the server process stays at wall time.
  await page.clock.setFixedTime(new Date());
  await button(page, "Refresh quote").click();
  await expect(button(page, /Confirm order/)).toBeEnabled();
  await button(page, /^My orders\b/).click();
  await expect(page.getByText("No orders yet")).toBeVisible();
});

test("stock and coverage filters work together and described parts require a choice", async ({ page }) => {
  await ask(page, "Which parts are fully covered and in stock?");
  await expect(page.getByRole("log")).toContainText("Only parts in stock");
  await expect(button(page, /^Oil filter/)).toBeVisible();
  await expect(button(page, /^Battery/)).toHaveCount(0);
  await expect(button(page, /^Brake pads/)).toHaveCount(0);
  await ask(page, "Can you check front axle pads?");
  await expect(page.getByRole("log")).toContainText("Pick a match");
  await expect(button(page, /Confirm/)).toHaveCount(0);
  await button(page, /^Brake pads/).click();
  await expect(quote(page)).toContainText("$35.00");
});

test("the complete 720p dashboard fits in one screen, and Ask Assistant leaves an editable draft", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(() => document.fonts.ready);
  const cards = page.getByRole("article");
  await expect(cards).toHaveCount(4);
  for (const item of [
    "Detroit DD15",
    "VIN ···NS4821",
    "Pre-approved up to $500",
    "Only 3 left",
    "Dallas Hub · Pickup today",
  ]) {
    await expect(page.getByText(item, { exact: true }).first()).toBeInViewport({ ratio: 1 });
  }
  await expect(page.getByRole("group", { name: "Starter questions" }).getByRole("button")).toHaveCount(4);
  await expect(page.getByRole("textbox")).toBeInViewport({ ratio: 1 });
  await expect(page.locator("footer")).toBeInViewport({ ratio: 1 });
  await expect(cards.last()).toBeInViewport({ ratio: 1 });
  await button(page, "Ask Assistant · Brake pads").click();
  const input = page.getByRole("textbox");
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("Will the brake pads (BP-4707) fit unit #4821, and what will I pay?");
  await expect(page.getByRole("log")).toHaveCount(0);
  await input.press("Enter");
  await expect(quote(page)).toContainText("Exact Fit");
  await expect(quote(page)).toContainText("$149.50");
  await expect(quote(page)).toContainText("$35.00");
  await expect(button(page, "Add to Order")).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("textbox")).toBeInViewport({ ratio: 1 });
});

test("save for review, re-quote after reload and confirm without double counting the item", async ({
  page,
}) => {
  const count = page.locator(".order-count");
  await expect(count).toHaveText("0");
  await button(page, "Quick Order · Oil filter").click();
  await expect(quote(page)).toContainText("18 in stock");
  await button(page, "Add to Order").click();
  await expect(count).toHaveText("1");
  await expect(page.getByText(/Saved for review/)).toBeVisible();
  await page.reload({ waitUntil: "networkidle" });
  await expect(count).toHaveText("1");
  await expect(page.getByRole("article", { name: "Oil filter" })).toContainText("18 in stock");
  await button(page, /^My orders\b/).click();
  await expect(page.getByText("Added to order")).toBeVisible();
  await checkAccessibility(page);
  await button(page, "Review order").click();
  await expect(quote(page)).toContainText("18 in stock");
  await button(page, "Confirm fleet order").click();
  await expect(page.getByText("Order confirmed")).toBeVisible();
  await expect(count).toHaveText("1");
  await button(page, /^My orders\b/).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(button(page, "Review order")).toHaveCount(0);
  await button(page, "OrbitTrucks home").click();
  await expect(page.getByRole("article", { name: "Oil filter" })).toContainText("17 in stock");
});

test("unit selection reloads the hub, VIN, fitment and approval rules, and reviews can be withdrawn", async ({
  page,
}) => {
  await changeTruck(page);
  await page.getByLabel("Truck and unit").selectOption("6174");
  await expect(page.getByLabel("Pickup hub")).toHaveValue("MEM");
  await button(page, "Use this truck").click();
  await expect(page.getByText("Volvo D13", { exact: true })).toBeVisible();
  await expect(page.getByText("VIN ···VM6174")).toBeVisible();
  await expect(page.getByText("Pre-approved up to $125")).toBeVisible();
  const pads = page.getByRole("article", { name: "Brake pads" });
  await expect(pads).toContainText("Only 1 left");
  await expect(pads).toContainText("Manager approval");
  await expect(page.getByRole("article", { name: "Oil filter" })).toContainText("Doesn’t fit");
  await expect(page.getByRole("article", { name: "Air filter" })).toContainText("Verify VIN");
  await button(page, "Night mode").click();
  await checkAccessibility(page);
  await expect(button(page, "Memphis pickup availability")).toBeVisible();
  await button(page, "Check fit · Air filter").click();
  await expect(quote(page)).toContainText("Verify VIN");
  await expect(button(page, /Confirm|Add to Order/)).toHaveCount(0);
  await button(page, "Request VIN check").click();
  await button(page, "New chat").click();
  await button(page, "Brake pads for #6174?").click();
  await expect(quote(page)).toContainText("$125 limit");
  await button(page, "Request approval").click();
  await expect(button(page, /^My orders\b/)).toHaveAccessibleDescription("2 awaiting review");
  await button(page, /^My orders\b/).click();
  await expect(page.getByText("VIN check pending")).toBeVisible();
  await expect(page.getByText("Pending approval", { exact: true })).toBeVisible();
  await expect(page.getByText(/No stock held or message sent/)).toHaveCount(2);
  await button(page, "Withdraw request").first().click();
  await button(page, "Withdraw request").click();
  await expect(page.getByText("No orders yet")).toBeVisible();
  await button(page, "Find a part").click();
  await expect(button(page, /^My orders\b/)).toHaveAccessibleDescription("0 awaiting review");
  await expect(pads).toContainText("Only 1 left");
});

test("roadside pickup applies to cards, alternate hub quotes, saved lines and checkout receipts", async ({
  page,
}) => {
  const urgent = page.getByRole("switch", { name: "Roadside urgent pickup" });
  await urgent.click();
  await expect(urgent).toBeChecked();
  await expect(page.getByRole("article", { name: "Brake pads" })).toContainText("Priority · 20 min");
  await button(page, "Quick Order · Brake pads").click();
  await expect(quote(page)).toContainText("Priority pickup in about 20 min");
  await expect(quote(page)).toContainText("Priority pickup in 15 min");
  await button(page, "Use Memphis").click();
  await expect(quote(page)).toContainText("Priority pickup in about 15 min");
  await button(page, "Add to Order").click();
  await button(page, /^My orders\b/).click();
  await expect(page.getByRole("article")).toContainText("Roadside");
  await button(page, "Review order").click();
  await expect(urgent).toBeChecked();
  await button(page, /Confirm order/).click();
  await expect(page).toHaveURL(/priority=roadside#checkout-/);
  await button(page, "Simulate payment of $35.00").click();
  await expect(page.getByText("Order confirmed")).toBeVisible();
  await expect(page.getByRole("article")).toContainText("Roadside · Priority pickup in about 15 min");
  await expect(page.locator(".order-count")).toHaveText("1");
  await page.reload({ waitUntil: "networkidle" });
  await expect(urgent).toBeChecked();
  await expect(page.getByRole("article", { name: "Brake pads" })).toContainText("Sold out");
  await urgent.click();
  await expect(urgent).not.toBeChecked();
  await expect(page.getByRole("article", { name: "Brake pads" })).toContainText("Check other hubs");
});

test("stock and comparison starters show actionable cards and headlight policy includes the full driver share", async ({
  page,
}) => {
  await button(page, "Dallas pickup availability").click();
  await expect(page.getByRole("log")).toContainText("in stock at Dallas, TX");
  await expect(button(page, /^Battery/)).toHaveCount(0);
  await expect(button(page, /^Brake pads/)).toContainText("You pay $35.00");
  await button(page, "Add to Order · Brake pads").click();
  await expect(page.locator(".order-count")).toHaveText("1");
  await expect(button(page, "Added · My orders · Brake pads")).toBeVisible();
  await expect(button(page, /^Brake pads/)).toContainText("6 in stock");
  await button(page, /^Oil filter/).click();
  await expect(quote(page)).toContainText("$0.00");
  await button(page, "New chat").click();
  await button(page, "Compare air filters").click();
  await expect(page.getByText("OEM vs. aftermarket", { exact: true })).toBeVisible();
  await expect(button(page, /^OEM/)).toContainText("$79.00");
  await expect(button(page, /^Aftermarket/)).toContainText("$54.50");
  await expect(page.getByText(/costs \$24.50 less/)).toBeVisible();
  await button(page, /^Aftermarket/).click();
  await expect(quote(page)).toContainText("AM-2250");
  await expect(button(page, "Request approval")).toBeEnabled();
  await button(page, "New chat").click();
  await button(page, "Is a headlight covered?").click();
  await expect(quote(page)).toContainText("$249.95");
  await expect(quote(page)).toContainText("Summit Freight maintenance policy");
  await expect(button(page, "Add to Order")).toBeEnabled();
});

test("on-device label scan reads a real image without uploading, supports manual selection and rejects corrupt photos", async ({
  page,
}) => {
  await button(page, "Night mode").click();
  await button(page, /Scan a part or upload a photo/).click();
  const dialog = page.getByRole("dialog");
  await expect(page.getByLabel("Camera photo")).toHaveAttribute("capture", "environment");
  await checkAccessibility(page);
  const mutations: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET") mutations.push(request.url());
  });
  const buffer = await sharp(
    Buffer.from(
      '<svg width="900" height="360" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="white"/><text x="80" y="214" font-family="DejaVu Sans" font-size="118" font-weight="bold">BP-4707</text></svg>',
    ),
  )
    .png()
    .toBuffer();
  await page.getByLabel("Upload photo").setInputFiles({ name: "label.png", mimeType: "image/png", buffer });
  await expect(button(page, "Use BP-4707 in chat")).toBeEnabled({ timeout: 22000 });
  await expect(dialog.getByRole("status")).toContainText("Check the suggested SKU");
  await button(page, "Use BP-4707 in chat").click();
  await expect(page.getByRole("textbox")).toHaveValue(/brake pads \(BP-4707\)/);
  await expect(page.getByRole("log")).toHaveCount(0);
  await button(page, /Scan a part or upload a photo/).click();
  await page
    .getByLabel("Upload photo")
    .setInputFiles({ name: "bad.jpg", mimeType: "image/jpeg", buffer: Buffer.from("invalid") });
  await expect(dialog.getByRole("status")).toContainText("Couldn’t open this photo");
  await dialog.getByRole("combobox", { name: "Part or SKU" }).selectOption("OF-1842");
  await button(page, "Use OF-1842 in chat").click();
  await expect(page.getByRole("textbox")).toHaveValue(/oil filter \(OF-1842\)/);
  expect(mutations).toEqual([]);
  await button(page, "Send message").click();
  await expect(quote(page)).toContainText("OF-1842");
});

test("the quick drawer filters and a loading status guards against duplicate requests", async ({
  page,
}) => {
  await button(page, "Browse catalog").click();
  const drawer = page.getByRole("dialog", { name: "Parts catalog" });
  await expect(drawer).toBeVisible();
  await drawer.getByRole("searchbox").fill("missing");
  await expect(drawer.getByText(/No matching parts/)).toBeVisible();
  await button(page, "Clear filters").click();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let calls = 0;
  await page.route("**/api/chat", async (route) => {
    calls++;
    await gate;
    await route.continue();
  });
  await drawer.getByRole("button", { name: /Oil filter/ }).click();
  try {
    await expect(page.getByRole("status")).toContainText("Checking your fleet");
    await expect(page.locator(".skeleton-box")).toBeVisible();
    await expect(button(page, "Quick Order · Brake pads")).toBeDisabled();
    await expect(page.getByRole("switch")).toBeDisabled();
  } finally {
    release();
  }
  await expect(quote(page)).toContainText("OF-1842");
  await expect(page.locator(".skeleton-box")).toHaveCount(0);
  expect(calls).toBe(1);
});

test("changing priority keeps the draft and refreshes results without bypassing a hub mismatch", async ({
  page,
}) => {
  const urgent = page.getByRole("switch");
  const draft = page.getByRole("textbox");
  await button(page, "Ask Assistant · Oil filter").click();
  const original = await draft.inputValue();
  await urgent.click();
  await expect(draft).toHaveValue(original);
  await urgent.click();
  await button(page, "Dallas pickup availability").click();
  await expect(page.getByRole("log")).toContainText("in stock at Dallas");
  await urgent.click();
  await expect(page.getByRole("log")).toContainText("Priority pickup is listed first.");
  await expect(button(page, /^Oil filter/)).toContainText("Priority · 20 min");
  await ask(page, "Is the air filter in Memphis?");
  await expect(quote(page)).toContainText("Your pickup is still Dallas");
  await expect(button(page, "Request approval")).toHaveCount(0);
  await urgent.click();
  await expect(urgent).not.toBeChecked();
  await expect(quote(page)).toContainText("Your pickup is still Dallas");
  await expect(button(page, "Request approval")).toHaveCount(0);
  await button(page, "Use Memphis").click();
  await expect(quote(page)).toContainText("Memphis, TN pickup");
  await expect(button(page, "Request approval")).toBeEnabled();
});

test("compact part navigation and dark-mode empty states work without motion", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await button(page, "Night mode").click();
  const prev = button(page, "Previous part");
  const next = button(page, "Next part");
  await expect(prev).toBeDisabled();
  for (const item of ["Brake pads", "Air filter", "Headlight"]) {
    await next.click();
    await expect(page.getByRole("article", { name: item })).toBeInViewport({ ratio: 0.98 });
  }
  await expect(next).toBeDisabled();
  await prev.click();
  await expect(page.getByRole("article", { name: "Air filter" })).toBeInViewport({ ratio: 0.98 });
  await button(page, /^My orders\b/).click();
  await expect(page.getByRole("heading", { name: "No orders yet" })).toBeVisible();
  await checkAccessibility(page);
  await button(page, "Find a part").click();
  await button(page, "Browse catalog").click();
  await page.getByRole("searchbox").fill("not-a-listed-part");
  await expect(page.getByText(/No matching parts/)).toBeVisible();
  await button(page, "Clear filters").click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("first clicks only become available once the current fleet history is ready", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\/_next\/static\/chunks\/.*\.js(\?.*)?$/, async (route) => {
    await gate;
    await route.continue();
  });
  const app = page.locator("main.shell");
  await page.goto("/?unit_number=4821", { waitUntil: "commit" });
  try {
    await expect(app).toHaveAttribute("inert", "");
    await expect(app).toHaveAttribute("aria-busy", "true");
    await expect(page.locator("header.site-header")).toHaveAttribute("inert", "");
    const focusable = await app
      .locator(".quick-button")
      .first()
      .evaluate((element) => {
        element.focus();
        return document.activeElement === element;
      });
    expect(focusable).toBe(false);
  } finally {
    release();
  }
  await expect(app).toHaveAttribute("aria-busy", "false", { timeout: 15000 });
  await button(page, "Quick Order · Air filter").click();
  await expect(quote(page)).toContainText("Pending review");
});
