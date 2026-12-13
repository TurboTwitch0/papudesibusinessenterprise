import type { DemoFleet, Hub, Selection } from "./schema";
import { type DemoQuote, money, quotePart } from "./simulation";

// These are saved intentions, never orders, authorizations or inventory holds.
export type OrderLine = {
  context: Selection;
  sku: string;
  action: "saved" | "approval" | "vin";
};
export const lineKey = (c: Selection, sku: string) =>
  [c.company_id, c.unit_number, c.hub_id, sku].join("/");
export function hasLine(lines: OrderLine[], q: DemoQuote) {
  return lines.some(
    (item) =>
      lineKey(item.context, item.sku) === lineKey(q, q.part.sku) && item.context.priority === q.priority,
  );
}
export function lineFor(quote: DemoQuote): OrderLine | null {
  const { company_id, hub_id, unit_number, priority, part } = quote;
  const action =
    quote.fit === "verify" ? "vin" : quote.approval ? "approval" : quote.canOrder ? "saved" : null;
  if (!action || !quote.stock.available) return null;
  return {
    context: { company_id, hub_id, unit_number, ...(priority ? { priority } : {}) },
    sku: part.sku,
    action,
  };
}

const storageKey = (id: string) => `orbittrucks:review:v1:${id}`;
export function restoreLines(fleet: DemoFleet, raw: unknown): OrderLine[] {
  if (!Array.isArray(raw)) return [];
  const accepted = new Map<string, OrderLine>();
  for (const candidate of raw.slice(0, 100)) {
    const c = candidate?.context;
    if (!c || c.company_id !== fleet.company_id || (c.priority !== undefined && c.priority !== "roadside"))
      continue;
    const q = quotePart(fleet, c, candidate.sku, []);
    const line = q && lineFor(q);
    if (line && line.action === candidate.action) accepted.set(lineKey(line.context, line.sku), line);
  }
  return [...accepted.values()];
}
export function readLines(fleet: DemoFleet) {
  try {
    return restoreLines(fleet, JSON.parse(sessionStorage.getItem(storageKey(fleet.company_id)) ?? "[]"));
  } catch {
    return [];
  }
}
export function saveLines(id: string, lines: OrderLine[]) {
  try {
    sessionStorage.setItem(storageKey(id), JSON.stringify(lines));
  } catch {
    /* The current page still keeps its list in memory. */
  }
}

export function city(hub: Hub) {
  return hub.name.split(",")[0];
}
export function fitLabel(q: DemoQuote) {
  return q.fits ? "Exact Fit" : q.fit === "verify" ? "Verify VIN" : "Doesn’t fit";
}
export const dollars = (amount: number) => money(amount).replace(/\.00$/, "");
export function coverageLabel(q: DemoQuote, fleet: DemoFleet) {
  if (q.fit === "verify") return "VIN check required";
  if (!q.fits) return "Outside fitment range";
  if (q.approval) return "Manager approval";
  if (q.due === 0) return `Covered by ${fleet.name}`;
  if (!q.rule || q.due === null) return "Review coverage";
  switch (q.rule.coverage.kind) {
    case "percentage":
      return `${q.rule.coverage.fleet_percent}% fleet coverage`;
    case "deductible":
      return `${dollars(q.due)} deductible`;
    case "uncovered":
      return "Not covered";
    default:
      return "Check coverage";
  }
}

export function pickupLabel(q: DemoQuote) {
  if (q.fit === "incompatible") return "Unavailable";
  if (!q.stock.available) return "Out of stock";
  if (!q.fits || q.approval) return "After review";
  return q.priority ? `Priority · ${q.hub.express_minutes} min` : "Pickup today";
}
