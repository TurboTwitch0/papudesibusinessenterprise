import type { Coverage, DemoFleet, Part, Selection } from "./schema";
import { fitment } from "./catalog";
export { fitment, fitsTruck, matchParts } from "./catalog";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const money = (cents: number) => usd.format(cents / 100);

export function driverShare(total: number, coverage: Coverage): number | null {
  switch (coverage.kind) {
    case "fleet":
      return 0;
    case "deductible":
      return Math.min(total, coverage.deductible_cents);
    case "percentage":
      return Math.round((total * (100 - coverage.fleet_percent)) / 100);
    case "uncovered":
      return total;
    case "approval":
      return null;
  }
}

export type Decision = "order" | "approval" | "exception";
export type OrderDetails = { mode?: Decision; po?: string; destination?: string };
export type DemoOrder = Selection & {
  id: string;
  sku: string;
  total_cents: number;
  driver_cents: number | null;
  rush_cents: number;
  core_cents: number;
  currency: "USD";
  status: "pending" | "confirmed" | "cancelled" | "review";
  tag: "fleet-covered" | "driver-share" | "approval" | "exception";
  po?: string;
  destination?: string;
  pickup_code?: string;
  created_at: number;
  updated_at: number;
  received_at?: number;
  seal?: string;
};

export const isReview = (order: DemoOrder) => order.tag === "approval" || order.tag === "exception";

// Confirmations consume stock. Only unpaid drafts hold it. Review never creates a hold.
export function inventory(part: Part, context: Selection, orders: DemoOrder[]) {
  const items = orders.filter(
    (o) => o.company_id === context.company_id && o.sku === part.sku && o.hub_id === context.hub_id,
  );
  const onHand = part.stock[context.hub_id] - items.filter((o) => o.status === "confirmed").length;
  const held = items.filter((o) => o.status === "pending").length;
  return { onHand, held, available: onHand - held };
}

export function check_part_catalog(fleet: DemoFleet, context: Selection, sku: string, orders: DemoOrder[]) {
  if (context.company_id !== fleet.company_id || fleet.policy.company_id !== fleet.company_id) return null;
  const truck = fleet.trucks.find((t) => t.unit_number === context.unit_number);
  const hub = fleet.hubs.find((h) => h.hub_id === context.hub_id);
  const part = fleet.parts.find((item) => item.sku === sku);
  if (!truck || !hub || !part || part.stock[hub.hub_id] === undefined) return null;
  const fit = fitment(part, truck);
  const { company_id, unit_number, hub_id, priority } = context;
  return {
    company_id,
    unit_number,
    hub_id,
    ...(priority ? { priority } : {}),
    part,
    truck,
    hub,
    fit,
    fits: fit === "exact",
    bin: part.bins[hub_id],
    stock: inventory(part, context, orders),
  };
}
export type Listing = NonNullable<ReturnType<typeof check_part_catalog>>;

export function pricedQuote(listing: Listing, rule: DemoFleet["policy"]["rules"][number] | undefined) {
  const { fits, stock, part, truck, hub, priority } = listing;
  const rush = priority ? hub.rush_cents : 0;
  const core = part.core_cents;
  const total = part.price_cents + core + rush;
  const excluded = rule?.coverage.kind === "uncovered";
  // The sample account advances the refundable core and pays the rush fee for eligible parts.
  // Deductibles and percentage rules apply to merchandise. An exclusion covers no fees.
  const share = fits && rule ? (excluded ? total : driverShare(part.price_cents, rule.coverage)) : null;
  const managerOnly = truck.preapproval_cents === 0;
  const overLimit = !managerOnly && share !== null && total - share > truck.preapproval_cents;
  const approval = fits && !!rule && (managerOnly || rule.coverage.kind === "approval" || overLimit);
  const due = approval ? null : share;
  return {
    ...listing,
    rule,
    overLimit,
    managerOnly,
    approval,
    due,
    total,
    rush,
    core,
    canOrder: fits && stock.available > 0 && due !== null,
    canReview: fits && stock.available > 0 && (approval || excluded),
  };
}

export function quotePart(fleet: DemoFleet, context: Selection, sku: string, orders: DemoOrder[]) {
  const listing = check_part_catalog(fleet, context, sku, orders);
  if (!listing) return null;
  const rule = fleet.policy.rules.find((r) => r.category === listing.part.category);
  return pricedQuote(listing, rule);
}
export type DemoQuote = NonNullable<ReturnType<typeof quotePart>>;

export function canSubmit(q: DemoQuote, mode: Decision) {
  if (mode === "order") return q.canOrder;
  if (!q.canReview) return false;
  return mode === "approval" ? q.approval : !q.approval && q.rule?.coverage.kind === "uncovered";
}

function pickupCode(orders: DemoOrder[]) {
  let code: string;
  do {
    code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
  } while (orders.some((o) => o.pickup_code === code));
  return code;
}

export function confirmOrder(
  fleet: DemoFleet,
  context: Selection,
  orders: DemoOrder[],
  quote: DemoQuote,
  id: string,
  details: OrderDetails = {},
  now = Date.now(),
): DemoOrder[] {
  if (orders.some((order) => order.id === id)) return orders;
  const current = quotePart(fleet, context, quote.part.sku, orders);
  const mode = details.mode ?? "order";
  if (
    !current ||
    !canSubmit(current, mode) ||
    !canSubmit(quote, mode) ||
    quote.company_id !== current.company_id ||
    quote.hub_id !== current.hub_id ||
    quote.unit_number !== current.unit_number ||
    quote.priority !== current.priority ||
    quote.due !== current.due ||
    quote.total !== current.total ||
    quote.stock.available !== current.stock.available ||
    quote.part.price_cents !== current.part.price_cents ||
    (!context.priority && details.destination)
  )
    throw new Error("This quote is no longer available. Please check the part again.");
  const review = mode !== "order";
  const covered = !review && current.due === 0;
  const destination = context.priority ? details.destination || current.truck.roadside_location : undefined;
  return [
    ...orders,
    {
      id,
      company_id: context.company_id,
      unit_number: context.unit_number,
      hub_id: context.hub_id,
      ...(context.priority ? { priority: context.priority, destination } : {}),
      ...(details.po ? { po: details.po } : {}),
      ...(covered && !context.priority ? { pickup_code: pickupCode(orders) } : {}),
      sku: current.part.sku,
      total_cents: current.total,
      driver_cents: review ? null : current.due,
      core_cents: current.core,
      rush_cents: current.rush,
      currency: fleet.currency,
      status: review ? "review" : covered ? "confirmed" : "pending",
      tag: mode === "order" ? (covered ? "fleet-covered" : "driver-share") : mode,
      created_at: now,
      updated_at: now,
    },
  ];
}

export type DemoPayment = {
  type: "payment.completed";
  company_id: string;
  order_id: string;
  amount_cents: number;
  currency: string;
};

export function finishPayment(orders: DemoOrder[], event: DemoPayment, now = Date.now()): DemoOrder[] {
  const draft = orders.find((o) => o.company_id === event.company_id && o.id === event.order_id);
  if (
    draft?.status !== "pending" ||
    draft.tag !== "driver-share" ||
    event.type !== "payment.completed" ||
    draft.driver_cents !== event.amount_cents ||
    draft.currency !== event.currency
  )
    return orders;
  return orders.map((o) =>
    o === draft
      ? {
          ...o,
          status: "confirmed",
          updated_at: Math.max(now, o.created_at),
          ...(!o.priority ? { pickup_code: pickupCode(orders) } : {}),
        }
      : o,
  );
}

export function cancelDraft(
  orders: DemoOrder[],
  companyId: string,
  id: string,
  now = Date.now(),
): DemoOrder[] {
  return orders.map((order) =>
    order.company_id === companyId &&
    order.id === id &&
    (order.status === "pending" || order.status === "review")
      ? { ...order, status: "cancelled", updated_at: Math.max(now, order.created_at) }
      : order,
  );
}
