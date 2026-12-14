import "server-only";
import type { DemoFleet, Selection } from "../mock/schema";
import { restoreOrders } from "../mock/session";
import {
  canSubmit,
  cancelDraft,
  check_part_catalog,
  confirmOrder,
  type DemoOrder,
  finishPayment,
  pricedQuote,
} from "../mock/simulation";
import type { AssistantAnswer, ChatResponse, OrderResult, RequestData } from "./contracts";
import { type Intent, identify } from "./intent";
import { compareParts, explainQuote, fleetAnswer } from "./expert";
import { check_company_policy } from "./policy";
import type { ProviderConfig } from "./provider";
import { type DemoSession, makeID } from "./session";

export class DemoError extends Error {
  constructor(
    message: string,
    readonly status = 409,
  ) {
    super(message);
  }
}

const catalogSteps = ["check_part_catalog", "check_company_policy"];

function offer(fleet: DemoFleet, context: Selection, sku: string, orders: DemoOrder[]) {
  const listing = check_part_catalog(fleet, context, sku, orders);
  if (!listing) throw new DemoError("That part is unavailable in this fleet’s catalog.", 404);
  const hit = listing.fits ? check_company_policy(fleet, listing.part) : null;
  return { quote: pricedQuote(listing, hit?.rule), citation: hit?.citation };
}

async function validateLedger(fleet: DemoFleet, saved: DemoOrder[], session: DemoSession) {
  if (saved.length === 0) return [];
  const orders = restoreOrders(fleet, saved);
  if (
    orders.length !== saved.length ||
    orders.some((o, i) => o.tag !== saved[i].tag) ||
    !(await Promise.all(orders.map((o) => session.verifyOrder(o)))).every(Boolean)
  ) {
    throw new DemoError(
      "This browser’s saved orders can’t be verified. Open your profile to archive the old history and start a new session.",
    );
  }
  return orders;
}

export function create_payment_link(order: DemoOrder) {
  if (order.status !== "pending" || order.driver_cents === null || order.driver_cents <= 0)
    throw new DemoError("This order does not need a payment.");
  const { company_id, unit_number, hub_id, priority } = order;
  const search = new URLSearchParams({ company_id, unit_number, hub_id });
  if (priority) search.set("priority", priority);
  return {
    url: `/?${search}#checkout-${order.id}`,
    amount_cents: order.driver_cents,
    currency: order.currency,
  };
}

function describeOrder(orders: DemoOrder[], id: string, steps: string[]): OrderResult {
  const order = orders.find((o) => o.id === id);
  if (!order) throw new DemoError("This demo order is unavailable.", 404);
  if (order.status === "pending")
    return {
      kind: "order",
      orders,
      order,
      paymentLink: create_payment_link(order),
      tools: [...steps, "create_payment_link"],
    };
  return { kind: "order", orders, order, tools: steps };
}

function listParts(
  fleet: DemoFleet,
  context: Selection,
  orders: DemoOrder[],
  { filter, inStock }: Extract<Intent, { kind: "list" }>,
): AssistantAnswer {
  const listings = fleet.parts
    .map((part) => offer(fleet, context, part.sku, orders).quote)
    .filter((q) => {
      if (!q.fits || (inStock && q.stock.available <= 0)) return false;
      switch (filter) {
        case "fleet":
          return q.due === 0;
        case "covered":
          return q.due !== null && q.due < q.total;
        case "stock":
          return q.stock.available > 0;
        case "approval":
          return q.approval;
        case "uncovered":
          return q.rule?.coverage.kind === "uncovered";
        case "deductible":
          return q.rule?.coverage.kind === "deductible";
        case "policy":
          return !!q.rule;
        default:
          return true;
      }
    });
  if (context.priority)
    listings.sort(
      (a, b) =>
        Number(b.canOrder) - Number(a.canOrder) ||
        Number(b.stock.available > 0) - Number(a.stock.available > 0),
    );
  const options = listings.map((q) => q.part.sku);
  const label = {
    all: "These parts fit the selected truck.",
    fleet: "Your fleet covers these parts in full for the standard service shown.",
    covered: "Your fleet pays some or all of the cost of these parts. Choose one for the coverage terms.",
    stock: listings.length
      ? `${listings.length} parts fit unit #${context.unit_number} and are available at ${listings[0].hub.address} in ${listings[0].hub.name}. ${context.priority ? "Courier-ready parts are listed first." : `Allow ${listings[0].hub.pickup_minutes} min for pickup after release.`}`
      : "",
    approval: "These parts require fleet manager review.",
    deductible: "Your policy applies a driver deductible to these parts.",
    uncovered: "Your policy excludes these parts. The driver pays the full price.",
    policy: "Choose a compatible part to see the coverage terms and policy section.",
  }[filter];
  return {
    kind: "answer",
    provider: "local",
    message: options.length
      ? label + (inStock ? " Only parts in stock at your pickup hub are shown." : "")
      : "No matching parts for this truck. Try a different part or hub.",
    options,
    listings,
    tools: catalogSteps,
  };
}

async function answer(
  input: Extract<RequestData, { action: "ask" }>,
  fleet: DemoFleet,
  orders: DemoOrder[],
  session: DemoSession,
  provider: ProviderConfig,
  now: number,
): Promise<AssistantAnswer> {
  const { context, message, previous_sku } = input;
  const intent = await identify(message, fleet, context, provider, previous_sku);
  if (intent.kind === "fleet") return fleetAnswer(fleet, context, orders, intent.topic, message);
  if (intent.kind === "choices")
    return {
      kind: "answer",
      provider: intent.provider ?? "local",
      message: intent.message,
      options: intent.skus,
      tools: [],
    };
  if (intent.kind === "list") return listParts(fleet, context, orders, intent);
  if (intent.kind === "compare") {
    const listings = intent.skus.map((sku) => offer(fleet, context, sku, orders).quote);
    if (listings.length < 2) {
      return {
        kind: "answer",
        provider: "local",
        options: intent.skus,
        message:
          "I can’t verify both sourcing options for this unit. Choose a listed part to check fit and price.",
        tools: ["check_part_catalog"],
      };
    }
    return {
      kind: "answer",
      provider: "local",
      options: intent.skus,
      listings,
      comparison: true,
      message: compareParts(listings),
      tools: catalogSteps,
    };
  }
  const { quote, citation } = offer(fleet, context, intent.sku, orders);
  let id = makeID();
  while (orders.some((o) => o.id === id)) id = makeID();
  // A different hub needs its own quote. Do not offer checkout against the wrong pickup.
  if (intent.otherHub) {
    quote.canOrder = false;
    quote.canReview = false;
  }
  const narrative = explainQuote(quote, fleet, message);
  const proof =
    (quote.canOrder || quote.canReview) && citation
      ? await session.issue(quote, citation, id, now)
      : undefined;
  return {
    kind: "answer",
    provider: "local",
    options: [],
    message: intent.otherHub
      ? `Your pickup is still ${quote.hub.name}. A switch to ${intent.otherHub} needs a new quote.`
      : narrative.message,
    references: narrative.references,
    quote,
    citation,
    proof: quote.canOrder ? proof : undefined,
    reviewProof: quote.canReview ? proof : undefined,
    showLocations: intent.locations,
    requestedHub: intent.otherHub,
    requiresHubChange: !!intent.otherHub,
    showPolicy: intent.policy,
    tools: quote.fits ? catalogSteps : ["check_part_catalog"],
  };
}

export async function submit_order(
  input: Extract<RequestData, { action: "confirm" }>,
  fleet: DemoFleet,
  orders: DemoOrder[],
  session: DemoSession,
  now: number,
) {
  const { context, quote: proof } = input;
  const mode = input.mode ?? "order";
  if (!context.priority && input.destination)
    throw new DemoError("Only roadside orders accept a delivery location.", 400);
  const existing = orders.find((o) => o.id === proof.id);
  if (existing) {
    if (
      existing.sku !== proof.sku ||
      (existing.tag === "approval" || existing.tag === "exception" ? existing.tag : "order") !== mode ||
      existing.po !== input.po ||
      (input.destination && existing.destination !== input.destination) ||
      existing.priority !== context.priority ||
      existing.hub_id !== context.hub_id ||
      existing.unit_number !== context.unit_number
    )
      throw new DemoError("This quote belongs to a different order.");
    return describeOrder(orders, existing.id, ["existing_order"]);
  }
  if (orders.length >= 100)
    throw new DemoError(
      "The 100-record order history is full. Open JD and archive this session to keep a read-only copy and start fresh.",
    );
  const { quote, citation } = offer(fleet, context, proof.sku, orders);
  if (
    !input.accepted ||
    !canSubmit(quote, mode) ||
    !citation ||
    proof.expires_at <= now ||
    !(await session.verifyQuote(quote, citation, proof))
  ) {
    throw new DemoError("This quote changed or expired. Ask for the part again before confirming.");
  }
  if (
    context.priority &&
    quote.truck.home_hub !== context.hub_id &&
    (!input.destination || input.destination === quote.truck.roadside_location)
  ) {
    throw new DemoError("Enter a location near the selected dispatch hub.", 400);
  }
  if (
    mode !== "order" &&
    orders.some(
      (o) =>
        o.status === "review" &&
        o.unit_number === context.unit_number &&
        o.sku === proof.sku &&
        o.hub_id === context.hub_id,
    )
  )
    throw new DemoError("A request for this part is already pending. See My orders.");
  const next = confirmOrder(
    fleet,
    context,
    orders,
    quote,
    proof.id,
    { mode, po: input.po, destination: input.destination },
    now,
  );
  next[next.length - 1] = await session.seal(next[next.length - 1]);
  return describeOrder(next, proof.id, [
    ...catalogSteps,
    mode === "order" ? "submit_order" : "submit_review",
  ]);
}

export async function orchestrate(
  input: RequestData,
  fleet: DemoFleet,
  session: DemoSession,
  provider: ProviderConfig,
  now = Date.now(),
): Promise<ChatResponse> {
  if (
    input.context.company_id !== fleet.company_id ||
    !fleet.trucks.some((t) => t.unit_number === input.context.unit_number) ||
    !fleet.hubs.some((h) => h.hub_id === input.context.hub_id)
  )
    throw new DemoError("Select a valid fleet, truck and pickup hub.", 400);
  const orders = await validateLedger(fleet, input.orders, session);
  if (input.action === "ask") return answer(input, fleet, orders, session, provider, now);
  if (input.action === "confirm") return submit_order(input, fleet, orders, session, now);
  const id = input.action === "mock_payment" ? input.event.order_id : input.order_id;
  const draft = orders.find((o) => o.id === id);
  if (!draft) throw new DemoError("No matching draft in this fleet.", 404);
  if (input.action === "receive") {
    if (
      draft.status !== "confirmed" ||
      draft.unit_number !== input.context.unit_number ||
      draft.hub_id !== input.context.hub_id ||
      draft.priority !== input.context.priority
    )
      throw new DemoError("Choose a confirmed order for this truck and hub.");
    if (draft.pickup_code !== input.pickup_code)
      throw new DemoError(
        draft.priority
          ? "Courier orders do not need a pickup code."
          : "Check the six-digit pickup code on this order.",
      );
    if (draft.received_at) return describeOrder(orders, id, ["existing_receipt"]);
    // Acknowledging a handoff changes neither the approval nor the stock reservation.
    const received = await session.seal({ ...draft, received_at: Math.max(draft.updated_at, now) });
    return describeOrder(
      orders.map((o) => (o.id === id ? received : o)),
      id,
      [draft.priority ? "record_delivery" : "record_pickup"],
    );
  }
  if (input.action === "mock_payment") {
    const e = input.event;
    if (
      e.company_id !== fleet.company_id ||
      e.amount_cents !== draft.driver_cents ||
      e.currency !== draft.currency ||
      draft.tag !== "driver-share" ||
      draft.status === "cancelled"
    )
      throw new DemoError("The simulated payment does not match an active draft.");
    if (draft.status === "confirmed") return describeOrder(orders, id, ["existing_order"]);
  }
  if (draft.status !== "pending" && !(input.action === "cancel" && draft.status === "review"))
    throw new DemoError("This draft is no longer pending.");
  const next =
    input.action === "cancel"
      ? cancelDraft(orders, fleet.company_id, id, now)
      : finishPayment(orders, input.event, now);
  const index = next.findIndex((o) => o.id === id);
  if (index < 0 || next[index].status === "pending")
    throw new DemoError("This draft did not change. Check the amount and try again.");
  next[index] = await session.seal(next[index]);
  return describeOrder(next, id, [input.action === "cancel" ? "cancel_draft" : "payment.completed"]);
}
