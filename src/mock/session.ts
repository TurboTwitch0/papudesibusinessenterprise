import type { DemoFleet } from "./schema";
import { canSubmit, type DemoOrder, quotePart } from "./simulation";
import { record } from "./records";

export const orderKey = (companyId: string) => `orbittrucks:orders:v4:${companyId}`;

// Only known terms and consistent lifecycle states can affect the local stock rollup.
// The API also checks the HMAC of every record before any operation.
export function restoreOrders(fleet: DemoFleet, records: unknown): DemoOrder[] {
  if (!Array.isArray(records)) return [];
  const orders: DemoOrder[] = [];
  for (const raw of records.slice(0, 100)) {
    const parsed = record.safeParse(raw);
    if (!parsed.success) continue;
    const o = parsed.data;
    if (
      o.company_id !== fleet.company_id ||
      orders.some((prior) => prior.id === o.id) ||
      o.updated_at < o.created_at ||
      (o.received_at !== undefined && (o.status !== "confirmed" || o.received_at < o.updated_at)) ||
      !!o.priority !== !!o.destination
    )
      continue;
    const q = quotePart(fleet, o, o.sku, orders);
    if (!q || q.total !== o.total_cents || q.rush !== o.rush_cents || q.core !== o.core_cents) continue;
    const codeNeeded = !o.priority && o.status === "confirmed";
    if (
      codeNeeded !== !!o.pickup_code ||
      (o.pickup_code && orders.some((prior) => prior.pickup_code === o.pickup_code))
    )
      continue;
    if (o.tag === "approval" || o.tag === "exception") {
      if (
        !canSubmit(q, o.tag) ||
        (o.status !== "review" && o.status !== "cancelled") ||
        o.driver_cents !== null
      )
        continue;
    } else {
      if (
        !q.canOrder ||
        o.status === "review" ||
        o.driver_cents !== q.due ||
        (o.tag === "fleet-covered") !== (q.due === 0) ||
        (q.due === 0 && o.status !== "confirmed")
      )
        continue;
    }
    orders.push(o);
  }
  return orders;
}
export function loadSession(fleet: DemoFleet): DemoOrder[] {
  if (typeof window === "undefined") return [];
  try {
    return restoreOrders(fleet, JSON.parse(localStorage.getItem(orderKey(fleet.company_id)) ?? "[]"));
  } catch {
    return [];
  }
}
export function storeSession(companyId: string, orders: DemoOrder[]) {
  try {
    localStorage.setItem(orderKey(companyId), JSON.stringify(orders));
    return true;
  } catch {
    return false;
  }
}
