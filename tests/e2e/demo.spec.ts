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
  const count = await page.locator(".exchange").count();
  const composer = page.getByRole("textbox", { name: "Ask about a part or SKU" });
  await composer.fill(input);
  await composer.press("Enter");
  await expect(page.locator(".exchange")).toHaveCount(count + 1);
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

const sheet = (page: Page) => page.getByRole("dialog");
const oilCard = (page: Page) => page.getByRole("article", { name: /DD15 Cartridge/ });
const orderFromChat = async (page: Page) => {
  await quote(page)
    .getByRole("button", {
      name: /Order recommended part|Review payment options|Submit for Manager Approval/,
    })
    .click();
  await expect(sheet(page)).toBeVisible();
};
const covered = async (page: Page) => {
  await orderFromChat(page);
  await button(page, /Place order/).click();
  await expect(sheet(page)).toContainText("Approved · Ready for Pickup");
  await expect(sheet(page).locator(".pickup-code strong")).toHaveText(/^\d{6}$/);
  await button(page, "Close").click();
};
const payFromChat = async (page: Page) => {
  await orderFromChat(page);
  await button(page, /Continue to payment|Pay Out-of-Pocket/).click();
  await expect(sheet(page)).toContainText("Simulated checkout");
};
const navOrders = (page: Page) => button(page, /^My orders\b/).click();
const pickUnit = async (page: Page, unit: string, hub: string) => {
  await changeTruck(page);
  await page.getByLabel("Truck and unit").selectOption(unit);
  await expect(page.getByLabel("Pickup hub")).toHaveValue(hub);
  await button(page, "Use this truck").click();
  await expect(page).toHaveURL(new RegExp(`unit_number=${unit}&hub_id=${hub}`));
};

test("requests show a quote first, covered confirmation survives reload and only consumes one item", async ({
  page,
}) => {
  await ask(page, "Order an oil filter for me");
  await expect(quote(page)).toContainText("P582506");
  await expect(quote(page)).toContainText("$42.95");
  await expect(quote(page)).toContainText("18 in stock");
  await expect(quote(page)).toContainText("SF-MAINT-01");
  await expect(quote(page)).toContainText("$0.00");
  await button(page, /^My orders\b/).click();
  await expect(page.getByText("No orders yet")).toBeVisible();
  await button(page, "Assistant").click();
  await covered(page);
  await expect(page.getByText("Approved · Ready for Pickup").first()).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload({ waitUntil: "networkidle" });
  await button(page, /^Ask Assistant · Detroit/).click();
  await expect(quote(page)).toContainText("17 in stock");
  await button(page, /^My orders\b/).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("article")).toContainText("Dallas Distribution Hub");
  await expect(page.getByRole("article")).toContainText("Unit #4821");
});

test("deductible holds a draft, can resume from history and settles the exact share", async ({ page }) => {
  await button(page, /^Ask Assistant · Bendix/).click();
  await expect(quote(page)).toContainText("$184.50");
  await expect(quote(page)).toContainText("$149.50");
  await expect(quote(page)).toContainText("$35.00");
  await payFromChat(page);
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
  await expect(page.getByText("Approved · Ready for Pickup").first()).toBeVisible();
  await expect(button(page, "Resume payment")).toHaveCount(0);
  await button(page, "Close").click();
  await button(page, "Assistant").click();
  await ask(page, "brakes");
  await expect(quote(page)).toContainText("5 in stock");
  await expect(quote(page)).not.toContainText("held for payment");
});

test("approval blocks checkout, uncovered charges full price, cancellation releases stock", async ({
  page,
}) => {
  await button(page, /^Ask Assistant · Cascadia Primary/).click();
  await expect(quote(page)).toContainText("Pending review");
  await expect(button(page, /Confirm|Add to Order/)).toHaveCount(0);
  await expect(button(page, "Submit for Manager Approval")).toBeEnabled();
  await button(page, "New chat").click();
  await button(page, /^Ask Assistant · Cascadia LED/).click();
  await expect(quote(page)).toContainText("3 in stock");
  await payFromChat(page);
  await expect(button(page, "Simulate payment of $249.95")).toBeVisible();
  await button(page, "Cancel draft").click();
  await expect(sheet(page)).toContainText("Draft cancelled");
  await button(page, "Close").click();
  await ask(page, "headlight");
  await expect(quote(page)).toContainText("3 in stock");
  await payFromChat(page);
  await button(page, "Simulate payment of $249.95").click();
  await expect(page.getByText("Approved · Ready for Pickup").first()).toBeVisible();
});

test("switching fleets changes prices, coverage, allowed SKUs and history", async ({ page }) => {
  await button(page, /^Ask Assistant · Detroit/).click();
  await covered(page);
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
  await expect(page.getByRole("dialog")).not.toContainText("P582831");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /DD15 Cartridge/ })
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
  await expect(page.getByText("Approved · Ready for Pickup").first()).toBeVisible();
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
  await ask(page, "P582506");
  await expect(quote(page)).toContainText("Not compatible");
  await expect(button(page, /Confirm/)).toHaveCount(0);
  await ask(page, "battery");
  await expect(quote(page)).toContainText("5 in stock");
  await expect(quote(page)).toContainText("$125 limit");
  await expect(button(page, "Submit for Manager Approval")).toBeEnabled();
  await expect(button(page, /Confirm/)).toHaveCount(0);
  await ask(page, "PF46081");
  await expect(quote(page)).toContainText("6 in stock");
  await covered(page);
  await expect(page.getByRole("article")).toContainText("Memphis Distribution Hub");
});

test("unknown input and broad names offer choices and never create an order", async ({ page }) => {
  await ask(page, "confirm");
  await expect(page.locator(".counter-reply").last()).toContainText("couldn’t match");
  await expect(page.locator(".counter-reply").last()).toBeVisible();
  await ask(page, "filters");
  await expect(page.locator(".counter-reply").last()).toContainText("a few matches");
  await expect(page.locator(".counter-reply").last()).toBeVisible();
  await button(page, /DD15 Cartridge/).click();
  await expect(quote(page)).toContainText("SF-MAINT-01");
  await ask(page, "Yes please");
  await expect(button(page, /Confirm/)).toHaveCount(0);
  await button(page, /^My orders\b/).click();
  await expect(page.getByText("No orders yet")).toBeVisible();
});

test("reset requires confirmation and restores the selected fleet's stock", async ({ page }) => {
  await ask(page, "serpentine belt");
  await expect(quote(page)).toContainText("$12.88");
  await payFromChat(page);
  await button(page, "Simulate payment of $12.88").click();
  await expect(sheet(page)).toContainText("Order confirmed");
  await button(page, "Close").click();
  await button(page, /Open settings for Jordan Davis/).click();
  await button(page, "Reset Demo Data").click();
  await button(page, "Keep my orders").click();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Approved · Ready for Pickup").first()).toBeVisible();
  await button(page, /Open settings for Jordan Davis/).click();
  await button(page, "Reset Demo Data").click();
  await button(page, "Reset this fleet").click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.locator(".exchange")).toHaveCount(0);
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
  await button(page, /^Ask Assistant · Bendix/).click();
  await expect(quote(page)).toBeVisible();
  await checkAccessibility(page);
  await orderFromChat(page);
  await checkAccessibility(page);
  await button(page, /Continue to payment/).click();
  await expect(sheet(page)).toContainText("Simulated checkout");
  await checkAccessibility(page);
});

test("a cancelled last-item hold refreshes the current quote", async ({ page }) => {
  await page.goto("/?company_id=summit&unit_number=4821&hub_id=MEM", { waitUntil: "networkidle" });
  await ask(page, "BP-4707");
  await expect(quote(page)).toContainText("1 in stock");
  await payFromChat(page);
  await button(page, "Close").click();
  await ask(page, "brake pads");
  await expect(quote(page)).toContainText("Out of stock");
  await expect(button(page, "Order recommended part")).toHaveCount(0);
  await button(page, "Resume payment").click();
  await button(page, "Cancel draft").click();
  await expect(sheet(page)).toContainText("Draft cancelled");
  await button(page, "Close").click();
  await button(page, "Refresh quote").click();
  await expect(quote(page)).toContainText("1 in stock");
  await expect(button(page, "Order recommended part")).toBeEnabled();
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
    await expect(oilCard(page)).toBeInViewport();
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
  await expect(dialog.getByRole("button", { name: /Bendix ADB22X/ })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /DD15 Cartridge/ })).toHaveCount(0);
  await field.fill("starter");
  await expect(dialog.getByRole("button", { name: /Battery/ })).toBeVisible();
  await dialog.getByRole("checkbox").check();
  await expect(dialog.getByText(/No matching parts/)).toBeVisible();
  await button(page, "Clear filters").click();
  await expect(dialog.getByRole("status")).toContainText("40 parts");
  await checkAccessibility(page);
  await dialog.getByRole("button", { name: /Bendix ADB22X/ }).click();
  await expect(quote(page)).toContainText("$35.00");
  await checkAccessibility(page);
});

test("an alternative pickup location produces a new quote before ordering", async ({ page }) => {
  await ask(page, "battery");
  await expect(quote(page)).toContainText("Out of stock");
  await button(page, "Use Memphis").click();
  await expect(quote(page)).toContainText("5 in stock");
  await expect(quote(page)).toContainText("Memphis · Bin");
  await expect(quote(page)).toContainText("$0.00");
  await expect(page).toHaveURL(/hub_id=MEM/);
  await button(page, /^My orders\b/).click();
  await expect(page.getByText("No orders yet")).toBeVisible();
  await button(page, "Assistant").click();
  await covered(page);
  await expect(page.getByRole("article")).toContainText("Memphis Distribution Hub");
});

test("guided policy questions cite the active fleet and allow pickup follow-ups", async ({ page }) => {
  await ask(page, "Which parts are fully covered?");
  await expect(page.getByRole("log")).toContainText("Your fleet covers these parts in full");
  await checkAccessibility(page);
  await expect(button(page, /Bendix ADB22X/)).toHaveCount(0);
  await button(page, /^Detroit DD15 Cartridge/).click();
  await expect(quote(page)).toContainText("§1.1");
  await ask(page, "Why is it covered?");
  await expect(quote(page)).toContainText("Summit Freight maintenance policy");
  await ask(page, "What about Memphis?");
  await expect(page.locator(".counter-reply").last()).toContainText("Your pickup is still Dallas");
  await expect(button(page, "Order recommended part")).toHaveCount(0);
  await button(page, "Use Memphis").click();
  await expect(quote(page)).toContainText("Memphis · Bin");
  await expect(quote(page)).toContainText("5 in stock");
  await expect(button(page, "Order recommended part")).toBeEnabled();
});

test("the assistant suggests typo corrections and blocks conflicting fleet requests", async ({ page }) => {
  await ask(page, "oil filtter");
  await expect(page.getByRole("log")).toContainText("Did you mean");
  await expect(quote(page)).toHaveCount(0);
  await button(page, /^Detroit DD15 Cartridge/).click();
  await expect(quote(page)).toContainText("SF-MAINT-01");
  await ask(page, "What does Pioneer cover for oil filters?");
  await expect(page.getByRole("log")).toContainText("different fleet");
  await expect(page.getByRole("log")).not.toContainText("PT-SERVICE-02");
  await expect(quote(page)).toHaveCount(0);
  await expect(button(page, /Confirm/)).toHaveCount(0);
});

test("a draft link reopens in the same tab and clears after simulated completion", async ({ page }) => {
  await ask(page, "BP4707");
  await payFromChat(page);
  await expect(page.getByRole("dialog")).toContainText("Simulated checkout");
  await expect(page).toHaveURL(/hub_id=DAL#checkout-[0-9A-F]{8}$/);
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByRole("dialog")).toContainText("$35.00");
  await button(page, "Simulate payment of $35.00").click();
  await expect(sheet(page)).toContainText("Order confirmed");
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
  await expect(button(page, "Order recommended part")).toBeVisible();
  await page.clock.fastForward("11:00");
  await expect(quote(page)).toContainText("This quote expired");
  await expect(button(page, "Order recommended part")).toHaveCount(0);
  // The clock in the server process stays at wall time.
  await page.clock.setFixedTime(new Date());
  await button(page, "Refresh quote").click();
  await expect(button(page, "Order recommended part")).toBeEnabled();
  await button(page, /^My orders\b/).click();
  await expect(page.getByText("No orders yet")).toBeVisible();
});

test("stock and coverage filters work together and described parts require a choice", async ({ page }) => {
  await ask(page, "Which parts are fully covered and in stock?");
  await expect(page.getByRole("log")).toContainText("Only parts in stock");
  await expect(button(page, /^Detroit DD15 Cartridge/)).toBeVisible();
  await expect(button(page, /^Group 31/)).toHaveCount(0);
  await expect(button(page, /^Bendix ADB22X/)).toHaveCount(0);
  await ask(page, "Can you check front axle pads?");
  await expect(page.getByRole("log")).toContainText("Pick a match");
  await expect(button(page, /Confirm/)).toHaveCount(0);
  await button(page, /^Bendix ADB22X/).click();
  await expect(quote(page)).toContainText("$35.00");
});

test("the complete 720p dashboard fits in one screen, and Ask Assistant opens a signed quote and thread", async ({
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
  await button(page, /^Ask Assistant · Bendix/).click();
  await expect(page.getByRole("log")).toContainText("Will K297277 fit unit #4821");
  await expect(page.getByRole("log")).toContainText("caliper tag");
  await expect(quote(page)).toContainText("Exact Fit");
  await expect(quote(page)).toContainText("$149.50");
  await expect(quote(page)).toContainText("$35.00");
  await expect(button(page, "Add to Order")).toBeInViewport({ ratio: 1 });
  for (const summary of await quote(page).locator("summary").all()) {
    await expect(summary).toBeInViewport({ ratio: 1 });
  }
  await quote(page).locator(".product-details summary").click();
  await expect(quote(page).getByText("In the box")).toBeInViewport();
  await quote(page).locator(".product-details summary").click();
  await expect(page.getByRole("textbox")).toBeInViewport({ ratio: 1 });
});

test("save for review, re-quote after reload and confirm without double counting the item", async ({
  page,
}) => {
  const count = page.locator(".order-count");
  await expect(count).toHaveText("0");
  await button(page, /^Ask Assistant · Detroit/).click();
  await expect(quote(page)).toContainText("18 in stock");
  await button(page, "Add to Order").click();
  await expect(count).toHaveText("1");
  await expect(page.getByText(/Saved for review/)).toBeVisible();
  await page.reload({ waitUntil: "networkidle" });
  await expect(count).toHaveText("1");
  await expect(page.getByRole("article", { name: /DD15 Cartridge/ })).toContainText("18 in stock");
  await button(page, /^My orders\b/).click();
  await expect(page.getByText("Added to order")).toBeVisible();
  await checkAccessibility(page);
  await button(page, "Review order").click();
  await expect(sheet(page)).toContainText("18 in stock");
  await button(page, /Place order/).click();
  await expect(sheet(page)).toContainText("Approved · Ready for Pickup");
  await button(page, "Close").click();
  await expect(page.getByText("Approved · Ready for Pickup").first()).toBeVisible();
  await expect(count).toHaveText("1");
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(button(page, "Review order")).toHaveCount(0);
  await button(page, "OrbitTrucks home").click();
  await expect(page.getByRole("article", { name: /DD15 Cartridge/ })).toContainText("17 in stock");
});

test("unit selection reloads the hub, VIN, fitment and approval rules and reviews can be withdrawn", async ({
  page,
}) => {
  await pickUnit(page, "6174", "MEM");
  await expect(page.getByText("Volvo D13", { exact: true })).toBeVisible();
  await expect(page.getByText("VIN ···VM6174")).toBeVisible();
  await expect(page.getByText("Pre-approved up to $125")).toBeVisible();
  const pads = page.getByRole("article", { name: /Bendix ADB22X/ });
  await expect(pads).toContainText("Only 1 left");
  await expect(pads).toContainText("Manager approval");
  await expect(page.getByRole("article", { name: /Cascadia LED/ })).toContainText("Not compatible");
  await expect(page.getByRole("article", { name: /VNL Primary/ })).toContainText("Verify VIN");
  await button(page, "Night mode").click();
  await checkAccessibility(page);
  await expect(button(page, "Memphis pickup availability")).toBeVisible();
  await button(page, /Check fit · VNL/).click();
  await expect(sheet(page)).toContainText("Verify VIN");
  await expect(button(page, /Place order|Add to Order/)).toHaveCount(0);
  await button(page, "Review VIN in chat").click();
  await button(page, "Request VIN check").click();
  await button(page, "New chat").click();
  await button(page, "Brake pads for #6174?").click();
  await expect(quote(page)).toContainText("$125 limit");
  await orderFromChat(page);
  await sheet(page).getByRole("button", { name: "Submit for Manager Approval", exact: true }).click();
  await expect(sheet(page)).toContainText("Pending Fleet Manager · Sarah Jenkins");
  await button(page, "Close").click();
  await expect(button(page, /^My orders/)).toHaveAccessibleDescription("2 awaiting review");
  await navOrders(page);
  await expect(page.getByText("VIN check pending")).toBeVisible();
  await expect(page.locator(".order-card")).toContainText("Approval request");
  await button(page, "Withdraw request").click();
  await button(page, "View request").click();
  await sheet(page).getByRole("button", { name: "Withdraw request", exact: true }).click();
  await button(page, "Confirm withdrawal").click();
  await expect(sheet(page)).toContainText("Request withdrawn");
  await button(page, "Close").click();
  await expect(page.locator(".order-count")).toHaveText("0");
  await button(page, "OrbitTrucks home").click();
  await expect(button(page, /^My orders/)).toHaveAccessibleDescription("0 awaiting review");
  await expect(pads).toContainText("Only 1 left");
});

test("roadside quotes, alternate hubs, saved lines and the final receipt use courier delivery", async ({
  page,
}) => {
  const urgent = page.getByRole("switch", { name: "Roadside emergency courier" });
  await urgent.click();
  await expect(urgent).toBeChecked();
  const brake = page.getByRole("article", { name: /Bendix ADB22X/ });
  await expect(brake).toContainText("Courier 20 min");
  await button(page, /^Ask Assistant · Bendix/).click();
  await expect(quote(page)).toContainText("Courier in about 20 min");
  await expect(quote(page)).toContainText("Courier in 15 min");
  await button(page, "Use Memphis").click();
  await expect(quote(page)).toContainText("Courier in about 15 min");
  await button(page, "Add to Order").click();
  await navOrders(page);
  await expect(page.getByRole("article")).toContainText("Roadside");
  await button(page, "Review order").click();
  await expect(sheet(page).getByRole("switch")).toBeChecked();
  await expect(sheet(page)).toContainText("$35.00 rush fee");
  await expect(sheet(page).getByLabel(/mile marker/)).toHaveValue("");
  await button(page, /Continue to payment/).click();
  await expect(sheet(page)).toContainText("mile marker near Memphis");
  await sheet(page)
    .getByLabel(/mile marker/)
    .fill("I-40 W Exit 12");
  await button(page, /Continue to payment/).click();
  await expect(page).toHaveURL(/priority=roadside#checkout-/);
  await button(page, "Simulate payment of $35.00").click();
  await expect(sheet(page)).toContainText("Approved · Courier dispatched");
  await expect(sheet(page)).toContainText("Emergency courier · 15 min ETA");
  await expect(sheet(page)).toContainText("I-40 W Exit 12");
  await expect(sheet(page)).not.toContainText("Pickup code");
  await expect(page.locator(".order-count")).toHaveText("1");
  await page.reload({ waitUntil: "networkidle" });
  await expect(urgent).toBeChecked();
  await expect(brake).toContainText("Sold out");
  await urgent.click();
  await expect(urgent).not.toBeChecked();
  await expect(brake).toContainText("Check other hubs");
});

test("stock and comparison starters show actionable cards and headlight policy includes the full driver share", async ({
  page,
}) => {
  await button(page, "Dallas pickup availability").click();
  await expect(page.getByRole("log")).toContainText("available at 4820 Irving Blvd in Dallas, TX");
  await expect(button(page, /^Group 31/)).toHaveCount(0);
  await expect(button(page, /^Bendix ADB22X/)).toContainText("You pay $35.00");
  await button(page, /^Add to Order · Bendix ADB22X/).click();
  await expect(page.locator(".order-count")).toHaveText("1");
  await expect(button(page, /^Added · My orders · Bendix ADB22X/)).toBeVisible();
  await expect(button(page, /^Bendix ADB22X/)).toContainText("6 in stock");
  await button(page, /^Detroit DD15 Cartridge/).click();
  await expect(quote(page)).toContainText("$0.00");
  await button(page, "New chat").click();
  await button(page, "Compare air filters").click();
  await expect(page.getByText("OEM vs. aftermarket", { exact: true })).toBeVisible();
  await expect(button(page, /^OEM/)).toContainText("$79.00");
  await expect(button(page, /^Aftermarket/)).toContainText("$54.50");
  await expect(page.getByText(/costs \$24.50 less/)).toBeVisible();
  await button(page, /^Aftermarket/).click();
  await expect(quote(page)).toContainText("P628541");
  await expect(button(page, "Submit for Manager Approval")).toBeEnabled();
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
  const payloads: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET") mutations.push(request.url());
    if (request.postData()) payloads.push(request.postData() ?? "");
  });
  const buffer = await sharp(
    Buffer.from(
      '<svg width="900" height="360" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="white"/><text x="80" y="214" font-family="DejaVu Sans" font-size="118" font-weight="bold">BP-4707</text></svg>',
    ),
  )
    .png()
    .toBuffer();
  await page.getByLabel("Upload photo").setInputFiles({ name: "label.png", mimeType: "image/png", buffer });
  await expect(button(page, "Use K297277 in chat")).toBeEnabled({ timeout: 22000 });
  await expect(dialog.getByRole("status")).toContainText("Check the suggested SKU");
  expect(mutations).toEqual([]);
  await button(page, "Use K297277 in chat").click();
  await expect(page.getByRole("log")).toContainText("Photo lookup · Will K297277 fit unit #4821");
  await expect(page.getByRole("img", { name: "Selected part photo" })).toBeVisible();
  expect(payloads[0]).not.toMatch(/image\/|base64|photo":/);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/image\/|base64/);
  await expect(quote(page)).toContainText("K297277");
  await button(page, /Scan a part or upload a photo/).click();
  await page
    .getByLabel("Upload photo")
    .setInputFiles({ name: "bad.jpg", mimeType: "image/jpeg", buffer: Buffer.from("invalid") });
  await expect(dialog.getByRole("status")).toContainText("Couldn’t open this photo");
  await dialog.getByRole("combobox", { name: "Part or SKU" }).selectOption("P582506");
  await button(page, "Use P582506 in chat").click();
  await expect(page.getByRole("log")).toContainText("Will P582506 fit unit #4821");
  await expect(page.getByRole("img", { name: "Selected part photo" })).toHaveCount(1);
  expect(mutations.map((x) => new URL(x).pathname)).toEqual(["/api/chat", "/api/chat"]);
  await expect(quote(page)).toContainText("P582506");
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
  await drawer.getByRole("button", { name: /DD15 Cartridge/ }).click();
  try {
    await expect(page.getByRole("status")).toContainText("Checking your fleet");
    await expect(page.locator(".skeleton-box")).toBeVisible();
    await expect(button(page, /Quick Order · Bendix/)).toBeDisabled();
    await expect(page.getByRole("switch")).toBeDisabled();
  } finally {
    release();
  }
  await expect(quote(page)).toContainText("P582506");
  await expect(page.locator(".skeleton-box")).toHaveCount(0);
  expect(calls).toBe(1);
});

test("changing priority keeps the draft and refreshes results without bypassing a hub mismatch", async ({
  page,
}) => {
  const urgent = page.getByRole("switch");
  const draft = page.getByRole("textbox");
  await draft.fill("Do you have any oil filters?");
  const original = await draft.inputValue();
  await urgent.click();
  await expect(draft).toHaveValue(original);
  await urgent.click();
  await button(page, "Dallas pickup availability").click();
  await expect(page.getByRole("log")).toContainText("4820 Irving Blvd in Dallas");
  await urgent.click();
  await expect(page.getByRole("log")).toContainText("Courier-ready parts are listed first.");
  await expect(button(page, /^Detroit DD15 Cartridge/)).toContainText("Courier 20 min");
  await ask(page, "Is the air filter in Memphis?");
  await expect(page.locator(".counter-reply").last()).toContainText("Your pickup is still Dallas");
  await expect(button(page, "Submit for Manager Approval")).toHaveCount(0);
  await urgent.click();
  await expect(urgent).not.toBeChecked();
  await expect(page.locator(".counter-reply").last()).toContainText("Your pickup is still Dallas");
  await expect(button(page, "Submit for Manager Approval")).toHaveCount(0);
  await button(page, "Use Memphis").click();
  await expect(quote(page)).toContainText("Memphis · Bin");
  await expect(button(page, "Submit for Manager Approval")).toBeEnabled();
});

test("compact part navigation and dark-mode empty states work without motion", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await button(page, "Night mode").click();
  const prev = button(page, "Previous part");
  const next = button(page, "Next part");
  await expect(prev).toBeDisabled();
  for (const item of [/Bendix ADB22X/, /Primary Engine Air Filter/, /Cascadia LED/]) {
    await next.click();
    await expect(page.getByRole("article", { name: item })).toBeInViewport({ ratio: 0.98 });
  }
  await expect(next).toBeDisabled();
  await prev.click();
  await expect(page.getByRole("article", { name: /Primary Engine Air Filter/ })).toBeInViewport({
    ratio: 0.98,
  });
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
  await button(page, /Quick Order · Cascadia Primary/).click();
  await expect(sheet(page)).toContainText("Pending review");
});

test("truck changes refit the catalog, switch the hub and enforce the Houston approval rule", async ({
  page,
}) => {
  await pickUnit(page, "3104", "FTW");
  const banner = page.locator(".truck-banner");
  for (const label of [
    "2021 Kenworth T680",
    "Fort Worth, TX",
    "Cummins X15",
    "Pre-approved up to $350",
    "FW3104",
  ])
    await expect(banner).toContainText(label);
  await expect(page.getByRole("article", { name: /Cummins X15/ })).toContainText("14 in stock");
  await expect(page.getByRole("article", { name: /Bendix ADB22X/ })).toContainText("8 in stock");
  await expect(page.getByRole("article", { name: /Cascadia LED/ })).toContainText("Not compatible");
  await button(page, /Hub details for Fort Worth/).click();
  await expect(sheet(page)).toContainText("3020 Meacham Blvd");
  await expect(sheet(page)).toContainText("Counter B");
  await button(page, "Close").click();
  await ask(page, "P582506");
  await expect(quote(page)).toContainText("Not compatible");
  await expect(button(page, "Order recommended part")).toHaveCount(0);
  await pickUnit(page, "5590", "HOU");
  for (const text of ["2024 Volvo VNL 860", "Volvo D13", "Houston, TX", "Manager approval required"])
    await expect(banner).toContainText(text);
  await expect(page.getByRole("article", { name: /Volvo D13/ })).toContainText("20 in stock");
  await button(page, /Quick Order · Volvo D13/).click();
  await expect(sheet(page)).toContainText("8050 Wallisville Rd");
  await expect(sheet(page)).toContainText("approval on every order");
  await expect(sheet(page).getByRole("button", { name: /Place order|payment/i })).toHaveCount(0);
  await sheet(page).getByRole("button", { name: "Submit for Manager Approval" }).click();
  await expect(sheet(page)).toContainText("Pending Fleet Manager · Sarah Jenkins");
  await expect(sheet(page).locator(".pickup-code")).toHaveCount(0);
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator(".order-count")).toHaveText("1");
  await expect(page.getByRole("article", { name: /Volvo D13/ })).toContainText("20 in stock");
});

test("parts counter handles OEM notes, duty intervals, warranty and location follow-ups", async ({
  page,
}) => {
  await oilCard(page).locator(".part-lookup").click();
  for (const label of [
    "A4711800209",
    "12 months",
    "Core charge",
    "In the box",
    "O-ring",
    "A4721800509",
    "Other sourcing options",
  ])
    await expect(sheet(page)).toContainText(label);
  await expect(sheet(page).locator(".detail-body")).toBeVisible();
  await sheet(page)
    .getByRole("button", { name: /Detroit · OEM/ })
    .click();
  await expect(sheet(page).locator(".product-summary")).toContainText("SKU A4711800209");
  await button(page, "Close").click();
  await ask(page, "How much oil does my Detroit DD15 take, and when is the service interval?");
  const answer = page.locator(".counter-reply").last();
  for (const term of ["43.0 L", "45 US qt", "75,000 mi", "35,000 mi", "750 h", "A-12-04"])
    await expect(answer).toContainText(term);
  await expect(answer.getByRole("link", { name: /DD15 intervals/ })).toHaveAttribute(
    "href",
    /dtnatechlit\.com/,
  );
  await ask(page, "What’s in the box? Is there a core charge?");
  await expect(answer).toContainText("no core charge");
  await expect(answer).toContainText("O-ring");
  await ask(page, "Will Bendix ADB22X pads fit?");
  await expect(answer).toContainText("caliper tag");
  await ask(page, "What bin and how many are in stock?");
  await expect(answer).toContainText("Dallas has 6 available in bin B-07-02");
  await expect(answer).toContainText("Dock 4");
  await button(page, "Browse catalog").click();
  await page.getByRole("searchbox").fill("K070796");
  await sheet(page)
    .getByRole("button", { name: /Check replacement reference/ })
    .click();
  await expect(answer).toContainText("K129276");
  await expect(quote(page)).toHaveCount(0);
  await button(page, "Bendix ADB22X Air Disc Brake Pad Set · K297277").click();
  await expect(quote(page)).toContainText("K297277");
});

test("quick pickup order and policy exception keep their POs, timelines, codes and print summaries", async ({
  page,
}) => {
  await button(page, /Quick Order · Detroit/).click();
  const form = sheet(page);
  const po = form.getByLabel(/Work Order/);
  for (const text of [
    "1FUJHHDR8PPNS4821",
    "P582506",
    "Dallas Distribution Hub",
    "Ready in 45 min",
    "Dock 4",
    "$42.95",
    "$0.00",
  ])
    await expect(form).toContainText(text);
  await po.fill("WO !!!");
  await button(page, /Place order/).click();
  await expect(form.getByRole("alert")).toContainText("PO number");
  await po.fill("WO-6128/54");
  await form.getByRole("switch").click();
  await expect(form.getByLabel(/mile marker/)).toHaveValue(/Dallas/);
  await expect(form).toContainText("$39.00 rush fee");
  await expect(form).toContainText("$81.95");
  await expect(po).toHaveValue("WO-6128/54");
  await form.getByRole("switch").click();
  await expect(po).toHaveValue("WO-6128/54");
  await button(page, /Place order/).click();
  const pickup = form.locator(".pickup-code strong");
  await expect(pickup).toHaveText(/^\d{6}$/);
  const code = await pickup.innerText();
  await expect(form.locator(".timeline li")).toHaveCount(3);
  await expect(form).toContainText("WO-6128/54");
  await expect(form).toContainText("Invoice #");
  await checkAccessibility(page);
  await page.evaluate(() => {
    window.print = () => {
      document.documentElement.dataset.printed = "yes";
    };
  });
  await button(page, "Print invoice").click();
  await expect(page.locator("html")).toHaveAttribute("data-printed", "yes");
  await button(page, "Close").click();
  await button(page, /Quick Order · Cascadia LED/).click();
  await expect(button(page, /Pay Out-of-Pocket/)).toBeEnabled();
  await po.fill("WO-REVIEW");
  await button(page, "Request Policy Exception").click();
  await expect(form).toContainText("Pending Fleet Manager · Sarah Jenkins");
  await expect(form).toContainText("No stock reserved");
  await expect(form.locator(".pickup-code")).toHaveCount(0);
  await expect(button(page, "Print summary")).toBeVisible();
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator(".order-count")).toHaveText("2");
  await expect(oilCard(page)).toContainText("17 in stock");
  await expect(page.getByRole("article", { name: /Cascadia LED/ })).toContainText("Only 3 left");
  await navOrders(page);
  const search = page.getByRole("searchbox");
  await search.fill("WO-6128");
  await expect(page.locator(".order-card")).toHaveCount(1);
  await expect(page.locator(".order-card")).toContainText(code);
  await page.getByLabel("Order status").selectOption("review");
  await expect(page.getByText("No matching orders.")).toBeVisible();
  await search.fill("REVIEW");
  await expect(page.locator(".order-card")).toContainText("Policy exception");
  await page.getByLabel("Order status").selectOption("all");
  await search.fill(code);
  await button(page, "View invoice").click();
  await expect(form).toContainText("WO-6128/54");
  await expect(pickup).toHaveText(code);
});

test("two tabs protect the final pad set and an archived session stays read-only", async ({ page }) => {
  const url = "/?company_id=summit&unit_number=4821&hub_id=MEM";
  await page.goto(url, { waitUntil: "networkidle" });
  await button(page, /Quick Order · Bendix/).click();
  await expect(button(page, /Continue to payment/)).toBeEnabled();
  const second = await page.context().newPage();
  try {
    await second.goto(url, { waitUntil: "networkidle" });
    await button(second, /Quick Order · Bendix/).click();
    await expect(button(second, /Continue to payment/)).toBeEnabled();
    await button(page, /Continue to payment/).click();
    await expect(sheet(page)).toContainText("Simulated checkout");
    await expect(sheet(second)).toContainText("Stock changed in another tab");
    await expect(button(second, /Continue to payment/)).toHaveCount(0);
    await button(second, "Refresh quote").click();
    await expect(sheet(second)).toContainText("Out of stock");
    await expect(second.locator(".order-count")).toHaveText("1");
    await button(page, "Cancel draft").click();
    await expect(sheet(page)).toContainText("Draft cancelled");
    await expect(second.locator(".order-count")).toHaveText("0");
    await expect(sheet(second)).toContainText("1 in stock");
    await button(second, "Refresh quote").click();
    await expect(button(second, /Continue to payment/)).toBeEnabled();
    await button(second, /Continue to payment/).click();
    await expect(sheet(second)).toContainText("Simulated checkout");
    await button(second, "Close").click();
    await button(second, /Open settings/).click();
    await button(second, "Archive current session").click();
    await button(second, "Archive and start fresh").click();
    await expect(second.locator(".order-card")).toHaveCount(2);
    await expect(button(second, "Resume payment")).toHaveCount(0);
    await expect(page.locator(".order-count")).toHaveText("0");
    await expect(page.getByRole("article", { name: /Bendix ADB22X/ })).toContainText("Only 1 left");
    await second.reload({ waitUntil: "networkidle" });
    await navOrders(second);
    await second.getByLabel("Order status").selectOption("archived");
    await expect(second.locator(".order-card")).toHaveCount(2);
    await expect(button(second, "Resume payment")).toHaveCount(0);
  } finally {
    await second.close();
  }
});

test("fleet questions lead directly to hub stock, courier mode and the latest matching receipt", async ({
  page,
}) => {
  await ask(page, "Which hub am I at?");
  await expect(page.locator(".counter-reply").last()).toContainText("4820 Irving Blvd");
  await button(page, "Check hub stock").click();
  await expect(page.locator(".listing-results")).toContainText("A-12-04");
  await ask(page, "What is my pre-approval limit?");
  await expect(page.locator(".counter-reply").last()).toContainText("$500");
  await button(page, "Show parts requiring approval").click();
  await expect(page.locator(".listing-results")).toContainText("03-42776-010");
  await ask(page, "P582506");
  await covered(page);
  const code = await page.locator(".order-card .pickup-code strong").innerText();
  await button(page, "New chat").click();
  await ask(page, "What’s my pickup code?");
  await expect(page.locator(".order-card")).toContainText(code);
  await button(page, "View My orders").click();
  await expect(page.locator(".order-card")).toContainText(code);
  await button(page, "OrbitTrucks home").click();
  await ask(page, "How much is a courier fee?");
  await expect(page.locator(".counter-reply").last()).toContainText("$39.00");
  await button(page, "Switch to Roadside").click();
  await expect(page.getByRole("switch")).toBeChecked();
  await expect(page.locator(".counter-reply").last()).toContainText("Roadside is on");
});

test("a scanned legacy Bendix label needs a reference check and an explicit current SKU choice", async ({
  page,
}) => {
  await button(page, /Scan a part or upload a photo/).click();
  const buffer = await sharp(
    Buffer.from(
      '<svg width="900" height="360" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="white"/><text x="72" y="214" font-family="DejaVu Sans" font-size="118" font-weight="bold">K070796</text></svg>',
    ),
  )
    .png()
    .toBuffer();
  await page.getByLabel("Upload photo").setInputFiles({ name: "older.png", mimeType: "image/png", buffer });
  await expect(button(page, "Check K070796 in chat")).toBeEnabled({ timeout: 22000 });
  await expect(sheet(page).getByRole("combobox")).toHaveValue("");
  await expect(button(page, "Use selected part in chat")).toBeDisabled();
  await button(page, "Check K070796 in chat").click();
  await expect(page.locator(".counter-reply")).toContainText("K129276");
  await expect(page.getByRole("img", { name: "Selected part photo" })).toBeVisible();
  await expect(quote(page)).toHaveCount(0);
  await expect(button(page, /Order recommended part|Place order/)).toHaveCount(0);
  await button(page, "Bendix ADB22X Air Disc Brake Pad Set · K297277").click();
  await expect(quote(page)).toContainText("K297277");
  await expect(quote(page)).toContainText("Exact Fit");
  await expect(page.locator(".order-count")).toHaveText("0");
});
