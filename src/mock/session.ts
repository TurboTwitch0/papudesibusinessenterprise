import type { DemoFleet } from "./schema";
import { confirmOrder, type DemoOrder, quotePart } from "./simulation";

const storageKey = (companyId: string) => `orbittrucks:mock:v3:${companyId}`;

// Rebuild saved orders against the scoped fixtures, ignoring foreign or stale records.
export function restoreOrders(fleet: DemoFleet, records: unknown): DemoOrder[] {
  if (!Array.isArray(records)) return [];
  let orders: DemoOrder[] = [];
  for (const entry of records) {
    if (
      !entry ||
      entry.company_id !== fleet.company_id ||
      (entry.priority !== undefined && entry.priority !== "roadside") ||
      typeof entry.id !== "string" ||
      !/^[0-9A-F]{8}$/.test(entry.id) ||
      !["confirmed", "pending", "cancelled"].includes(entry.status) ||
      orders.some((o) => o.id === entry.id)
    )
      continue;
    const quote = quotePart(fleet, entry, entry.sku, orders);
    if (
      !quote?.canOrder ||
      entry.total_cents !== quote.part.price_cents ||
      entry.currency !== fleet.currency ||
      entry.driver_cents !== quote.due ||
      (quote.due === 0 && entry.status !== "confirmed")
    )
      continue;
    orders = confirmOrder(fleet, entry, orders, quote, entry.id);
    orders[orders.length - 1].status = entry.status;
    if (typeof entry.seal === "string" && /^[0-9a-f]{64}$/.test(entry.seal)) {
      orders[orders.length - 1].seal = entry.seal;
    }
  }
  return orders;
}

export function loadSession(fleet: DemoFleet): DemoOrder[] {
  if (typeof window === "undefined") return [];
  try {
    return restoreOrders(fleet, JSON.parse(sessionStorage.getItem(storageKey(fleet.company_id)) ?? "[]"));
  } catch {
    return [];
  }
}

export function storeSession(companyId: string, orders: DemoOrder[]) {
  try {
    sessionStorage.setItem(storageKey(companyId), JSON.stringify(orders));
  } catch {
    // Storage can be blocked. The current in-memory walkthrough still works.
  }
}
