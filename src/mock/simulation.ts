import type { Coverage, DemoFleet, Part, Selection, Truck } from "./schema";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const money = (cents: number) => usd.format(cents / 100);

function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** A small local name/SKU matcher. No language model, external calls or purchasing by text. */
export function matchParts(parts: Part[], input: string): Part[] {
  const query = normalize(input);
  if (!query) return [];
  const words = ` ${query} `;
  // Don't substitute a name match if the driver supplied an unknown or excluded SKU.
  const codes = input.toUpperCase().match(/\b[A-Z]{2,6}-?\d{2,}\b/g) ?? [];
  const compact = (code: string) => code.replaceAll("-", "");
  if (codes.some((code) => !parts.some((part) => compact(part.sku) === compact(code)))) return [];
  const named = parts.filter((part) =>
    [part.sku, compact(part.sku), part.name, ...part.aliases].some((name) =>
      words.includes(` ${normalize(name)} `),
    ),
  );
  // A specific aftermarket name also contains the generic OEM listing's name.
  if (words.includes(" aftermarket ") && !words.includes(" oem ")) {
    const alternatives = named.filter((part) => part.sourcing === "Aftermarket");
    // Never replace a named SKU with a different product because of a sourcing keyword.
    if (codes.some((code) => !alternatives.some((part) => compact(part.sku) === compact(code))))
      return named;
    return alternatives;
  }
  if (named.length) return named;
  // Let a broad request like "filter" offer a choice instead of guessing a SKU.
  const related = parts.filter((part) =>
    normalize(part.name)
      .split(" ")
      .some((word) => words.includes(` ${word} `) || words.includes(` ${word}s `)),
  );
  return related.length > 1 ? related : [];
}

export function fitment(part: Part, truck: Truck) {
  const match = part.fits.find(
    (fit) =>
      fit.make === truck.make &&
      fit.model === truck.model &&
      truck.year >= fit.from &&
      truck.year <= fit.to &&
      (!fit.engines || fit.engines.includes(truck.engine)),
  );
  return !match ? "incompatible" : match.verify_vin ? "verify" : "exact";
}

export function fitsTruck(part: Part, truck: Truck) {
  return fitment(part, truck) === "exact";
}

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

export type DemoOrder = Selection & {
  id: string;
  sku: string;
  total_cents: number;
  driver_cents: number;
  currency: "USD";
  status: "pending" | "confirmed" | "cancelled";
  tag: "fleet-covered" | "driver-share";
  seal?: string;
};

/** Inventory is private to the current tab and demo fleet. Drafts hold one item until paid or cancelled. */
export function inventory(part: Part, context: Selection, orders: DemoOrder[]) {
  const items = orders.filter(
    (order) =>
      order.company_id === context.company_id && order.sku === part.sku && order.hub_id === context.hub_id,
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
  const fits = fit === "exact";
  const stock = inventory(part, context, orders);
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
    fits,
    stock,
  };
}

export type Listing = NonNullable<ReturnType<typeof check_part_catalog>>;

export function pricedQuote(listing: Listing, rule: DemoFleet["policy"]["rules"][number] | undefined) {
  const { fits, stock, part } = listing;
  const share = fits && rule ? driverShare(part.price_cents, rule.coverage) : null;
  // A unit allowance caps the fleet contribution on an otherwise eligible part.
  // Reaching the cap never silently transfers the excess cost to the driver.
  const overLimit = share !== null && part.price_cents - share > listing.truck.preapproval_cents;
  const approval = fits && (rule?.coverage.kind === "approval" || overLimit);
  const due = overLimit ? null : share;
  return {
    ...listing,
    rule,
    overLimit,
    approval,
    due,
    canOrder: fits && stock.available > 0 && due !== null,
  };
}

export function quotePart(fleet: DemoFleet, context: Selection, sku: string, orders: DemoOrder[]) {
  const listing = check_part_catalog(fleet, context, sku, orders);
  if (!listing) return null;
  const rule = fleet.policy.rules.find((r) => r.category === listing.part.category);
  return pricedQuote(listing, rule);
}

export type DemoQuote = NonNullable<ReturnType<typeof quotePart>>;

// A quote may be confirmed once. Re-check its context, current stock and cost at the boundary.
export function confirmOrder(
  fleet: DemoFleet,
  context: Selection,
  orders: DemoOrder[],
  quote: DemoQuote,
  id: string,
): DemoOrder[] {
  if (orders.some((order) => order.id === id)) return orders;
  const current = quotePart(fleet, context, quote.part.sku, orders);
  if (
    !current?.canOrder ||
    current.due === null ||
    quote.company_id !== current.company_id ||
    quote.hub_id !== current.hub_id ||
    quote.unit_number !== current.unit_number ||
    quote.priority !== current.priority ||
    quote.due !== current.due ||
    quote.part.price_cents !== current.part.price_cents ||
    !quote.canOrder
  ) {
    throw new Error("This quote is no longer available. Please check the part again.");
  }
  const covered = current.due === 0;
  return [
    ...orders,
    {
      id,
      company_id: context.company_id,
      unit_number: context.unit_number,
      hub_id: context.hub_id,
      ...(context.priority ? { priority: context.priority } : {}),
      sku: current.part.sku,
      total_cents: current.part.price_cents,
      driver_cents: current.due,
      currency: fleet.currency,
      status: covered ? "confirmed" : "pending",
      tag: covered ? "fleet-covered" : "driver-share",
    },
  ];
}

// Local test input only. Never use a browser event as proof of a real payment.
export type DemoPayment = {
  type: "payment.completed";
  company_id: string;
  order_id: string;
  amount_cents: number;
  currency: string;
};

export function finishPayment(orders: DemoOrder[], event: DemoPayment): DemoOrder[] {
  const draft = orders.find((o) => o.company_id === event.company_id && o.id === event.order_id);
  if (
    draft?.status !== "pending" ||
    event.type !== "payment.completed" ||
    draft.driver_cents !== event.amount_cents ||
    draft.currency !== event.currency
  )
    return orders;
  return orders.map((order) => (order === draft ? { ...order, status: "confirmed" } : order));
}

export function cancelDraft(orders: DemoOrder[], companyId: string, id: string): DemoOrder[] {
  return orders.map((order) =>
    order.company_id === companyId && order.id === id && order.status === "pending"
      ? { ...order, status: "cancelled" }
      : order,
  );
}
