import type { DemoFleet, Hub, Selection } from "./schema";
import { type DemoQuote, type DemoOrder, inventory, money, quotePart } from "./simulation";
import { directMiles } from "./network";

// Keep a requested counter, the closest options and the quickest local dispatch in reach.
export function alternateHubs(fleet: DemoFleet, q: DemoQuote, orders: DemoOrder[], requested?: string) {
  const alternatives = fleet.hubs
    .filter((h) => h.hub_id !== q.hub_id)
    .map((h) => ({
      ...h,
      available: inventory(q.part, { ...q, hub_id: h.hub_id }, orders).available,
      miles: directMiles(q.hub, h),
    }))
    .filter((h) => h.available > 0 || h.name === requested);
  const express = alternatives
    .filter((h) => h.available > 0)
    .sort((a, b) => a.express_minutes - b.express_minutes || a.miles - b.miles)[0];
  const sorted = alternatives.sort(
    (a, b) =>
      Number(b.name === requested) - Number(a.name === requested) ||
      (q.priority ? a.express_minutes - b.express_minutes : 0) ||
      a.miles - b.miles,
  );
  const short = sorted.slice(0, 4);
  if (express && !short.includes(express)) short[3] = express;
  return short;
}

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

export const lineStorageKey = (id: string) => `orbittrucks:review:v2:${id}`;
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
    return restoreLines(fleet, JSON.parse(localStorage.getItem(lineStorageKey(fleet.company_id)) ?? "[]"));
  } catch {
    return [];
  }
}
export function saveLines(id: string, lines: OrderLine[]) {
  try {
    localStorage.setItem(lineStorageKey(id), JSON.stringify(lines));
    return true;
  } catch {
    return false;
  }
}

export function city(hub: Hub) {
  return hub.name.split(",")[0];
}
export function fitLabel(q: DemoQuote) {
  return q.fits ? "Exact Fit" : q.fit === "verify" ? "Verify VIN" : "Not compatible";
}
export const dollars = (amount: number) => money(amount).replace(/\.00$/, "");
export function coverageLabel(q: DemoQuote, fleet: DemoFleet) {
  if (q.fit === "verify") return "VIN check required";
  if (!q.fits) return "Different fit required";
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
  return q.priority ? `Courier ${q.hub.express_minutes} min` : "Pickup today";
}
