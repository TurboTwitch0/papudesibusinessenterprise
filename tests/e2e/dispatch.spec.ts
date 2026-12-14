import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const test = base.extend({
  page: async ({ page }, use) => {
    const issues: string[] = [];
    page.on("pageerror", (e) => issues.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") issues.push(m.text());
    });
    page.on("request", (r) => {
      if (!["127.0.0.1", ""].includes(new URL(r.url()).hostname)) issues.push(r.url());
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await use(page);
    expect(issues).toEqual([]);
  },
});
const btn = (p: Page, name: string | RegExp) =>
  p.getByRole("button", { name, exact: typeof name === "string" });
const nav = (p: Page, name: string) =>
  p.getByRole("navigation").getByRole("button", { name, exact: true }).click();
const ready = async (p: Page, path = "/") => {
  await p.goto(path);
  await p.locator("main.shell[aria-busy=false]").waitFor();
  await p.evaluate(() => document.fonts.ready);
};
const audit = async (page: Page) => {
  const report = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    report.violations.map((v) => [v.id, v.nodes.slice(0, 2).map((n) => [n.target, n.failureSummary])]),
  ).toEqual([]);
};
const ask = async (p: Page, text: string) => {
  const input = p.getByRole("textbox", { name: "Ask about a part or SKU" });
  await input.fill(text);
  await input.press("Enter");
  await expect(p.locator(".counter-reply").last()).toBeVisible();
};
test("garage filters by duty, unit, VIN, hub and service before switching to a Peterbilt", async ({
  page,
}) => {
  await ready(page);
  await nav(page, "Garage");
  await expect(page).toHaveURL(/#garage$/);
  const trucks = page.locator(".rig-card");
  const search = page.getByRole("searchbox", { name: "Search fleet" });
  await expect(trucks).toHaveCount(12);
  await btn(page, "Vocational").click();
  await expect(trucks.first()).toBeVisible();
  await expect(page.getByText(/Concrete mixer/)).toBeVisible();
  await search.fill("Chicago");
  await expect(trucks).toHaveCount(0);
  await btn(page, "Clear filters").click();
  await search.fill("NS4821");
  await expect(trucks).toHaveCount(1);
  await expect(trucks.first()).toContainText("Freightliner");
  await search.clear();
  await btn(page, /Service due/).click();
  await expect(trucks).toHaveCount(6);
  await btn(page, /Service due/).click();
  await search.fill("579 chicago");
  await expect(trucks).toHaveCount(1);
  await btn(page, "Use truck · #7382").click();
  await expect(page).toHaveURL(/unit_number=7382&hub_id=CHI/);
  await expect(page.locator(".truck-banner")).toContainText("2023 Peterbilt 579");
  await expect(page.locator(".truck-banner")).toContainText("Chicago, IL");
  await expect(page.locator(".new-hero-rig img")).toHaveAttribute("src", "/garage/rigs1.webp");
  await expect(page.locator(".part-card").first()).toContainText("LF14000NN");
  await btn(page, "Is a battery covered?").click();
  await expect(page.locator(".quote")).toContainText("1231MF");
  await expect(page.locator(".quote")).toContainText("Chicago");
});

test("a pre-trip draft resumes, requires notes, exports CSV and finds the flagged unit’s part", async ({
  page,
}) => {
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") sent.push(r.postData() ?? "");
  });
  await ready(page, "/#garage");
  await btn(page, "Pre-trip check · #4821").click();
  await btn(page, "Flag · Lights & reflectors").click();
  await btn(page, "OK · Brakes & air system").click();
  await page.reload();
  await btn(page, "Pre-trip check · #4821").click();
  await expect(btn(page, "Flag · Lights & reflectors")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "2");
  await btn(page, "Save pre-trip check").click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Record each");
  for (const item of [
    "Wheels & tires",
    "Glass, mirrors & wipers",
    "Fluids & leaks",
    "Coupling, body & load",
  ])
    await btn(page, `OK · ${item}`).click();
  await btn(page, "Save pre-trip check").click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Describe");
  await page.getByLabel(/Driver notes/).fill("Test123 dim driver side lamp");
  await btn(page, "Save pre-trip check").click();
  await expect(page.getByText(/Pre-trip check saved/)).toBeVisible();
  await expect(page.locator(".entry-item")).toContainText("Test123");
  const file = page.waitForEvent("download");
  await btn(page, "Export CSV").click();
  const download = await file;
  expect(download.suggestedFilename()).toBe("OrbitTrucks-4821-history.csv");
  const csv = await readFile(await download.path(), "utf8");
  expect(csv).toContain('"Lights & reflectors","Test123 dim driver side lamp"');
  await btn(page, /Find parts for Lights/).click();
  await expect(page.getByRole("dialog")).toContainText("A66-01405-002");
  await expect(page.getByRole("dialog")).toContainText("Unit #4821");
  expect(sent.join("")).not.toContain("Test123");
  await btn(page, "Close").click();
  await btn(page, "Open unit #3104 log").click();
  await expect(page.getByText("No entries yet")).toBeVisible();
});

test("maintenance changes the due filter, syncs across tabs, and stays inside the driver's fleet", async ({
  page,
  context,
}) => {
  await ready(page);
  const second = await context.newPage();
  try {
    await ready(second, "/#garage");
    const card = second.locator(".rig-card").first();
    await expect(card).toContainText("Due in 1,580 mi");
    await btn(page, /^Service log/).click();
    const miles = page.getByLabel("Odometer (mi)");
    await miles.fill("1");
    await btn(page, "Save mileage").click();
    await expect(miles).toBeVisible();
    await miles.fill("288100");
    await btn(page, "Save mileage").click();
    await expect(card).toContainText("100 mi past due");
    await btn(page, "Service").click();
    await btn(page, "Log service").click();
    await page.getByLabel("Next service at (mi)").fill("300000");
    await page.getByLabel("Service description").fill("WO-551 · inspection");
    await btn(page, "Save service visit").click();
    await expect(card).toContainText("Due in 11,900 mi");
    await btn(second, /Service due/).click();
    await expect(second.locator(".rig-card")).toHaveCount(5);
    await page.reload();
    await btn(page, /^Service log/).click();
    await btn(page, "History").click();
    await expect(page.locator(".entry-item")).toHaveCount(2);
    await btn(page, "Close").click();
    await nav(page, "Garage");
    await btn(page, "Switch fleet").click();
    await page.getByLabel("Fleet company").selectOption("pioneer");
    await btn(page, "Use this truck").click();
    await expect(page.locator(".truck-banner")).toContainText("Pioneer Transport");
    await nav(page, "Garage");
    await expect(page.locator(".rig-card")).toHaveCount(6);
    await nav(page, "Hub map");
    await expect(page.locator(".hub-pin")).toHaveCount(20);
    await expect(btn(page, /Show Memphis/)).toHaveCount(0);
    await expect(page.getByText("Phoenix, AZ", { exact: true }).first()).toBeVisible();
  } finally {
    await second.close();
  }
});

test("map filters by highway and favorites, supports zoom and arrow keys, and changes hub", async ({
  page,
}) => {
  await ready(page, "/#hubs");
  const search = page.getByRole("searchbox", { name: "Find hubs" });
  await expect(page.locator(".hub-pin")).toHaveCount(35);
  await search.fill("I-70");
  await expect(btn(page, /^Show Denver, CO/)).toBeVisible();
  await expect(btn(page, /^Show Dallas, TX/)).toHaveCount(0);
  await search.fill("zzzz");
  await btn(page, "Clear filters").click();
  const dallas = btn(page, "Map · Dallas, TX");
  await dallas.focus();
  await dallas.press("ArrowLeft");
  await expect(page.locator(".hub-preview")).toContainText("Fort Worth, TX");
  await btn(page, "Zoom in").click();
  await expect(page.locator(".map-window")).toHaveAttribute("data-zoom", "true");
  await btn(page, "Fit US map").click();
  await btn(page, "Map · Denver, CO").click();
  const preview = page.locator(".hub-preview");
  await expect(preview).toContainText("5180 Havana St");
  await expect(preview.getByRole("link", { name: "COtrip" })).toHaveAttribute(
    "href",
    "https://www.cotrip.org/",
  );
  await expect(preview.getByRole("link", { name: "Denver forecast" })).toHaveAttribute(
    "href",
    /^https:\/\/forecast\.weather\.gov\/MapClick\.php\?lat=39\.739&lon=-104\.99$/,
  );
  await expect(preview).toContainText("I-70");
  await preview.getByRole("button", { name: /Favorite Denver/ }).click();
  await page.reload();
  await btn(page, "Saved · Favorite hubs only").click();
  await expect(page.locator(".hub-list li")).toHaveCount(1);
  await btn(page, /^Show Denver, CO/).click();
  await btn(page, "Use Denver hub").click();
  await expect(page).toHaveURL(/hub_id=DEN$/);
  await expect(page.locator(".truck-banner")).toContainText("Denver, CO");
  await expect(page.locator(".part-card").first()).toContainText("4 in stock");
});

test("a quote from chat opens a stock comparison with working filters, bins and a fresh pickup order", async ({
  page,
}) => {
  await ready(page);
  await ask(page, "battery");
  await btn(page, "Compare all hubs").click();
  const part = page.getByLabel("Compare parts at hubs");
  await expect(part).toHaveValue("1231MF");
  const panel = page.locator(".hub-preview");
  await expect(panel).toContainText("Out of stock");
  await expect(btn(page, "Quick Order")).toHaveCount(0);
  await btn(page, "In stock").click();
  await expect(btn(page, /^Show Dallas, TX/)).toHaveCount(0);
  await page.getByLabel("Sort hubs").selectOption("stock");
  await expect(page.locator(".hub-list li").first()).toContainText("18 in stock");
  await part.selectOption("P582506");
  await btn(page, /^Show Chicago, IL/).click();
  await expect(panel).toContainText("16 in stock");
  await expect(panel).toContainText("Bin A-25-04");
  await btn(page, "Quick Order").click();
  await expect(page.getByRole("dialog")).toContainText("Chicago Distribution Hub");
  await expect(page.getByRole("dialog")).toContainText("P582506");
  await btn(page, /Place order/).click();
  await expect(page.locator(".pickup-code strong")).toHaveText(/^\d{6}$/);
  await btn(page, "Close").click();
  await expect(panel).toContainText("15 in stock");
  await expect(page.locator(".order-count")).toHaveText("1");
  await expect(page).toHaveURL(/hub_id=CHI#hubs$/);
  await page.reload();
  await part.selectOption("P582506");
  await expect(panel).toContainText("15 in stock");
});

test("a conversational trip uses both named cities, recalculates costs, reloads and reverts a saved route", async ({
  page,
}) => {
  await ready(page);
  await ask(page, "Plan a trip from Dallas to Chicago");
  await expect(page.locator(".counter-reply").last()).toContainText("1,004 mi");
  await btn(page, "Open trip planner").click();
  await expect(page).toHaveURL(/#trip$/);
  const start = page.getByLabel("Trip origin"),
    end = page.getByLabel("Trip destination");
  const mpg = page.getByLabel("Truck MPG"),
    price = page.getByLabel("Diesel ($/gal)");
  const totals = page.locator(".route-metrics");
  await expect(start).toHaveValue("DAL");
  await expect(end).toHaveValue("CHI");
  await expect(totals).toContainText("$522.35");
  await expect(page.locator(".route-stops li")).toHaveCount(4);
  await expect(page.locator(".hub-pin[data-stop=true]")).toHaveCount(4);
  await end.selectOption("DAL");
  await expect(page.getByText(/Choose two different/)).toBeVisible();
  await expect(btn(page, /Save trip for/)).toBeDisabled();
  await end.selectOption("CHI");
  await mpg.fill("0");
  await expect(btn(page, /Save trip for/)).toBeDisabled();
  await mpg.fill("8");
  await price.fill("4");
  await expect(totals).toContainText("$502.00");
  await btn(page, "Reverse trip").click();
  await expect(end).toHaveValue("DAL");
  await page.getByLabel("Compare parts at hubs").selectOption("P582506");
  await btn(page, "Save trip for #4821").click();
  await expect(btn(page, "Trip saved")).toBeDisabled();
  await page.reload();
  await expect(start).toHaveValue("CHI");
  await expect(end).toHaveValue("DAL");
  await expect(totals).toContainText("$502.00");
  await expect(page.getByLabel("Compare parts at hubs")).toHaveValue("P582506");
  await btn(page, /^Stop 2 St\. Louis, MO/).click();
  await expect(page.locator(".hub-preview")).toContainText("Out of stock");
  await end.selectOption("SEA");
  await btn(page, "Revert").click();
  await expect(end).toHaveValue("DAL");
  await nav(page, "Assistant");
  await btn(page, "OrbitTrucks home").click();
  await btn(page, /^Saved trip/).click();
  await expect(totals).toContainText("$502.00");
  await btn(page, "Remove saved trip").click();
  await expect(btn(page, /Save trip for/)).toBeEnabled();
});

test("reset clears local driver tools and a malformed saved record cannot break the app", async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("initialized")) {
      localStorage.setItem(
        "orbittrucks:driver:v1:summit",
        JSON.stringify({ favorites: ["PHX", "DEN"], units: { "4821": { odometer: -1 } } }),
      );
      sessionStorage.setItem("initialized", "yes");
    }
  });
  await ready(page, "/#hubs");
  await btn(page, "Saved · Favorite hubs only").click();
  await expect(page.locator(".hub-list li")).toHaveCount(1);
  await nav(page, "Garage");
  await btn(page, "Pre-trip check · #4821").click();
  await btn(page, "OK · Lights & reflectors").click();
  await btn(page, "Close").click();
  await btn(page, /Open settings/).click();
  await btn(page, "Reset Demo Data").click();
  await btn(page, "Reset this fleet").click();
  await expect(page.locator(".part-card")).toHaveCount(4);
  await nav(page, "Hub map");
  await btn(page, "Saved · Favorite hubs only").click();
  await expect(page.getByText("No saved hubs match")).toBeVisible();
  await nav(page, "Garage");
  await btn(page, "Pre-trip check · #4821").click();
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "0");
});

test("new views and log controls are accessible by day and at night", async ({ page }) => {
  await ready(page, "/#garage");
  await audit(page);
  await btn(page, "Night mode").click();
  await audit(page);
  await btn(page, "Pre-trip check · #4821").click();
  await btn(page, "Flag · Wheels & tires").click();
  await audit(page);
  await btn(page, "Close").click();
  await nav(page, "Hub map");
  await page.getByLabel("Compare parts at hubs").selectOption("1231MF");
  await audit(page);
  await btn(page, "Night mode").click();
  await audit(page);
  await btn(page, "Plan a trip").click();
  await audit(page);
});

test("gallery, route, selected stock, log and home fit narrow and intermediate screens", async ({
  page,
}) => {
  await ready(page);
  const fit = async () => {
    for (const [width, height] of [
      [320, 640],
      [375, 780],
      [520, 820],
      [700, 740],
      [925, 740],
      [1032, 770],
      [1170, 750],
      [1440, 970],
    ]) {
      await page.setViewportSize({ width, height });
      const measured = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(measured, `width ${width} visual overflow`).toBeLessThanOrEqual(width);
      const rail = page.locator(".garage-filters .choice-rail");
      if (await rail.count()) {
        const fits = await rail.evaluate((row) =>
          [row, ...row.querySelectorAll("button")].every((el) => el.scrollWidth <= el.clientWidth + 1),
        );
        expect(fits, `all truck filters fit at ${width}px`).toBe(true);
      }
    }
  };
  await nav(page, "Garage");
  await fit();
  await btn(page, "Pre-trip check · #4821").click();
  await fit();
  await btn(page, "Close").click();
  await nav(page, "Hub map");
  await page.getByLabel("Compare parts at hubs").selectOption("1231MF");
  await fit();
  await btn(page, "Plan a trip").click();
  await fit();
  await nav(page, "Assistant");
  await fit();
});

test("record pickup once, export filtered spend without the code, and re-quote from history", async ({
  page,
}) => {
  await ready(page);
  await btn(page, /Quick Order · Detroit/).click();
  await page.getByLabel(/Work Order/).fill("WO-4519");
  await btn(page, /Place order/).click();
  const sheet = page.getByRole("dialog");
  const code = await sheet.locator(".pickup-code strong").innerText();
  await sheet.getByText("Record pickup").click();
  await sheet.getByLabel("Six-digit pickup code").fill("000000");
  await btn(page, "Confirm pickup").click();
  await expect(sheet.getByRole("alert")).toContainText("six-digit");
  await sheet.getByLabel("Six-digit pickup code").fill(code);
  await btn(page, "Confirm pickup").click();
  await expect(sheet).toContainText("Completed · Picked up");
  await expect(sheet.locator(".pickup-code")).toHaveCount(0);
  await expect(page.locator(".order-count")).toHaveText("0");
  await btn(page, "My orders").click();
  await page.reload();
  await page.getByLabel("Order status").selectOption("completed");
  await expect(page.locator(".spend-summary")).toContainText("$42.95");
  await expect(page.locator(".order-card")).toContainText("Completed · Picked up");
  await page.getByLabel("Search order history").fill("Dallas");
  const file = page.waitForEvent("download");
  await btn(page, "Export orders").click();
  const csv = await readFile(await (await file).path(), "utf8");
  expect(csv).toContain('"WO-4519"');
  expect(csv).toContain('"completed"');
  expect(csv).not.toContain(`"${code}"`);
  await btn(page, "Order again").click();
  await expect(sheet).toContainText("17 in stock");
  await expect(sheet.getByLabel(/Work Order/)).toHaveValue("");
  await expect(page.locator(".order-count")).toHaveText("0");
  await btn(page, /Place order/).click();
  await expect(sheet.locator(".pickup-code strong")).not.toHaveText(code);
  await btn(page, "Close").click();
  await page.getByLabel("Order status").selectOption("all");
  await expect(page.locator(".order-count")).toHaveText("1");
  await expect(page.locator(".order-card")).toHaveCount(2);
  await expect(page.locator(".spend-summary")).toContainText("$85.90");
  await audit(page);
});

test("courier handoff omits the pickup code, and a trip sheet includes authorized stock only", async ({
  page,
}) => {
  await ready(page);
  await page.getByRole("switch").click();
  await btn(page, /Quick Order · Detroit/).click();
  await btn(page, /Place order/).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByText("Mark as delivered").click();
  await expect(sheet.getByLabel("Six-digit pickup code")).toHaveCount(0);
  await btn(page, "Confirm delivery").click();
  await expect(sheet).toContainText("Completed · Delivered");
  await btn(page, "Close").click();
  await expect(page.locator(".order-count")).toHaveText("0");
  await btn(page, /^Plan a trip/).click();
  await page.getByLabel("Compare parts at hubs").selectOption("P582506");
  const file = page.waitForEvent("download");
  await btn(page, /Export trip sheet/).click();
  const download = await file;
  const csv = await readFile(await download.path(), "utf8");
  expect(csv).toContain("Dallas, TX");
  expect(csv).toContain("Chicago, IL");
  expect(csv).toContain('"P582506","A-12-04","17"');
  expect(csv).toContain('"1004"');
  expect(csv).not.toContain("Phoenix");
});

test("closing a slow part lookup immediately unlocks the garage and ignores stale results", async ({
  page,
}) => {
  await ready(page, "/#garage");
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    "**/api/chat",
    async (route) => {
      await held;
      await route.continue();
    },
    { times: 1 },
  );

  await btn(page, "Pre-trip check · #4821").click();
  await btn(page, "Flag · Lights & reflectors").click();
  for (const item of [
    "Wheels & tires",
    "Brakes & air system",
    "Glass, mirrors & wipers",
    "Fluids & leaks",
    "Coupling, body & load",
  ])
    await btn(page, `OK · ${item}`).click();
  await page.getByLabel(/Driver notes/).fill("Example driver side lamp");
  await btn(page, "Save pre-trip check").click();
  const waiting = page.waitForRequest("**/api/chat");
  await btn(page, /Find parts for Lights/).click();
  await waiting;
  try {
    await expect(page.getByRole("dialog")).toContainText("Checking fit, price and stock");
    await btn(page, "Close").click();
    await btn(page, "Switch fleet").click();
    await expect(page.getByLabel("Fleet company")).toBeVisible({ timeout: 2000 });
    await btn(page, "Close").click();
    await btn(page, "Use truck · #7382").click();
    await btn(page, /Quick Order · Cummins X15/).click();
    await expect(btn(page, /Place order/)).toBeEnabled();
  } finally {
    release();
  }
  const drawer = page.getByRole("dialog");
  await expect(drawer).toContainText("LF14000NN");
  await expect(drawer).toContainText("Chicago Distribution Hub");
  await expect(drawer.getByRole("alert")).toHaveCount(0);
  await expect(page.locator(".order-count")).toHaveText("0");
});
