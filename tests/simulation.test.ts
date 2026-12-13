import assert from "node:assert/strict";
import { test } from "node:test";
import { data } from "../src/mock/data";
import { selectDemo } from "../src/mock/fixtures";
import { inspectLabel, readPartLabel } from "../src/mock/label";
import { coverageLabel, lineFor, pickupLabel, restoreLines } from "../src/mock/worklist";
import { requiredRecord } from "../src/mock/selection";
import { restoreOrders } from "../src/mock/session";
import {
  cancelDraft,
  confirmOrder,
  type DemoOrder,
  type DemoPayment,
  driverShare,
  finishPayment,
  fitsTruck,
  inventory,
  matchParts,
  quotePart,
} from "../src/mock/simulation";

const { fleet, selection } = requiredRecord(selectDemo(data, {}));
const pioneer = requiredRecord(selectDemo(data, { company_id: "pioneer" }));
const oil = "P582506";
const brakes = "K297277";
const id = "A0123DEF";
const quote = (sku: string, orders: DemoOrder[] = []) =>
  requiredRecord(quotePart(fleet, selection, sku, orders));
const payment: DemoPayment = {
  type: "payment.completed",
  company_id: "summit",
  order_id: id,
  amount_cents: 3500,
  currency: "USD",
};

test("handle names, aliases, canonical or compact SKUs, unknown and ambiguous requests", () => {
  const match = (q: string) => matchParts(fleet.parts, q, fleet.trucks[0]).map((p) => p.sku);
  for (const q of ["oil filter", "Is an OIL FILTER covered?", "of-1842", "OF1842", "lube filter"]) {
    assert.deepEqual(match(q), [oil]);
  }
  assert.deepEqual(match("filter"), [oil, "03-42776-010", "P582831", "P628541", "A4711800209"]);
  assert.deepEqual(match("oil filter or brakes"), [oil, brakes]);
  assert.deepEqual(match("8600203"), []);
  assert.deepEqual(match("of-18423"), []);
  assert.deepEqual(match("fuel pump"), []);
  assert.deepEqual(match("oil filter OF-9999"), []);
  assert.deepEqual(match("yes, order that"), []);
});

test("quotes use the selected catalog price and policy, never a different company's", () => {
  assert.equal(quote(oil).due, 0);
  const other = requiredRecord(quotePart(pioneer.fleet, pioneer.selection, oil, []));
  assert.equal(other.due, 1200);
  assert.equal(other.part.price_cents, 4895);
  assert.equal(quotePart(fleet, pioneer.selection, oil, []), null);
  assert.equal(quotePart({ ...fleet, policy: pioneer.fleet.policy }, selection, oil, []), null);
  assert.equal(quotePart(fleet, selection, "8600203", []), null);
  assert.equal(quotePart(fleet, { ...selection, hub_id: "PHX" }, oil, []), null);
});

test("fitment needs the right make, model and year, including range boundaries", () => {
  const { part, truck } = quote(oil);
  for (const year of [2021, 2025]) assert.ok(fitsTruck(part, { ...truck, year }));
  for (const change of [{ year: 2019 }, { year: 2026 }, { make: "Volvo" }, { model: "Cascadia XL" }]) {
    assert.equal(fitsTruck(part, { ...truck, ...change }), false);
  }
});

test("caps deductibles and rounds percentage shares to cents, with no assumed cost for approval", () => {
  assert.equal(driverShare(995, { kind: "deductible", deductible_cents: 1500 }), 995);
  assert.equal(driverShare(6995, { kind: "percentage", fleet_percent: 75 }), 1749);
  assert.equal(quote("K081059").due, 1288);
  assert.equal(quote("A66-01405-002").due, 24995);
  assert.equal(quote("03-42776-010").due, null);
});

test("block mismatches, missing rules, manager review and empty stock", () => {
  const wrongTruck = { ...selection, unit_number: "6174" };
  const missing = { ...fleet, policy: { ...fleet.policy, rules: [] } };
  const blocked = [
    requiredRecord(quotePart(fleet, wrongTruck, oil, [])),
    requiredRecord(quotePart(missing, selection, oil, [])),
    quote("03-42776-010"),
    quote("1231MF"),
  ];
  for (const item of blocked) {
    assert.equal(item.canOrder, false);
    assert.throws(() => confirmOrder(fleet, selection, [], item, id), /no longer available/);
  }
  assert.equal(
    requiredRecord(quotePart(fleet, { ...selection, hub_id: "MEM" }, "1231MF", [])).canOrder,
    true,
  );
});

test("viewing a quote leaves inventory unchanged, confirmation creates a single tagged fleet order", () => {
  const orders: DemoOrder[] = [];
  const first = quote(oil, orders);
  assert.equal(orders.length, 0);
  const placed = confirmOrder(fleet, selection, orders, first, id);
  assert.deepEqual(placed, [
    {
      ...selection,
      id,
      sku: oil,
      tag: "fleet-covered",
      rush_cents: 0,
      core_cents: 0,
      created_at: placed[0].created_at,
      updated_at: placed[0].created_at,
      pickup_code: placed[0].pickup_code,
      driver_cents: 0,
      total_cents: 4295,
      currency: "USD",
      status: "confirmed",
    },
  ]);
  assert.equal(confirmOrder(fleet, selection, placed, first, id), placed);
  assert.deepEqual(quote(oil, placed).stock, { onHand: 17, held: 0, available: 17 });
  assert.equal(
    requiredRecord(quotePart(fleet, { ...selection, hub_id: "MEM" }, oil, placed)).stock.available,
    5,
  );
});

test("revalidate stale, foreign or altered quotes before creating a draft", () => {
  const current = quote(brakes);
  assert.throws(() => confirmOrder(fleet, selection, [], { ...current, due: 0 }, id));
  assert.throws(() =>
    confirmOrder(fleet, selection, [], { ...current, part: { ...current.part, price_cents: 50 } }, id),
  );
  assert.throws(() => confirmOrder(fleet, { ...selection, hub_id: "MEM" }, [], current, id));
  assert.throws(() => confirmOrder(pioneer.fleet, pioneer.selection, [], current, id));
});

test("only a matching completion settles a draft, once, without double-decrementing", () => {
  const orders = confirmOrder(fleet, selection, [], quote(brakes), id);
  assert.equal(orders[0].status, "pending");
  assert.equal(orders[0].driver_cents, 3500);
  assert.deepEqual(quote(brakes, orders).stock, { onHand: 6, held: 1, available: 5 });
  for (const change of [
    { company_id: "pioneer" },
    { currency: "CAD" },
    { amount_cents: 18450 },
    { order_id: "other" },
  ])
    assert.equal(finishPayment(orders, { ...payment, ...change }), orders);
  const paid = finishPayment(orders, payment);
  assert.equal(paid[0].status, "confirmed");
  assert.deepEqual(quote(brakes, paid).stock, { onHand: 5, held: 0, available: 5 });
  assert.equal(finishPayment(paid, payment), paid);
  assert.deepEqual(cancelDraft(paid, "summit", id), paid);
});

test("last item cannot be oversold, discarded drafts release the hold and ignore later payments", () => {
  const hub = { ...selection, hub_id: "MEM" };
  const last = requiredRecord(quotePart(fleet, hub, brakes, []));
  const draft = confirmOrder(fleet, hub, [], last, id);
  assert.throws(() => confirmOrder(fleet, hub, draft, last, "11223344"));
  assert.equal(inventory(last.part, hub, draft).available, 0);
  const cancelled = cancelDraft(draft, "summit", id);
  assert.equal(inventory(last.part, hub, cancelled).available, 1);
  assert.equal(finishPayment(cancelled, payment), cancelled);
});

test("session restore filters invalid, duplicate, stale and foreign orders", () => {
  const draft = confirmOrder(fleet, selection, [], quote(brakes), id);
  const paid = finishPayment(draft, payment);
  assert.deepEqual(restoreOrders(fleet, [null, {}, ...draft, ...draft]), draft);
  assert.deepEqual(restoreOrders(fleet, paid), paid);
  assert.deepEqual(restoreOrders(fleet, [{ ...draft[0], total_cents: 2 }]), []);
  assert.deepEqual(restoreOrders(pioneer.fleet, paid), []);
});

test("local label reading accepts only complete SKUs in this fleet, preserves alternatives and rejects fragments", () => {
  const matched = (text: string) => readPartLabel(text, fleet.parts).map((p) => p.sku);
  assert.deepEqual(matched("Item BP—47O7   Qty 1"), [brakes]);
  assert.deepEqual(matched("bp4707 / K297277"), [brakes]);
  assert.deepEqual(matched("oil filter, OF-I842 and BP 4707"), [oil, brakes]);
  assert.deepEqual(matched("XBPP-4707 K2972777 K297277X 8600203 BP-47"), []);
  assert.deepEqual(matched("OEM A4711800209"), ["A4711800209"]);
  assert.deepEqual(matched("Freightliner 0342776010"), ["03-42776-010"]);
  assert.deepEqual(matched("K129276 K070796 A4721800509 A66-01407-002"), []);
  const older = inspectLabel("A4721800509 K070796 K129276 A66-01407-002", fleet.parts);
  assert.deepEqual(older.matches, []);
  assert.deepEqual(older.references, ["A4721800509", "K070796", "K129276", "A66-01407-002"]);
  assert.deepEqual(inspectLabel("K070796-X K297277", fleet.parts).references, []);
  assert.deepEqual(inspectLabel("K070796 K297277", fleet.parts).references, ["K070796"]);
  assert.deepEqual(matched("A66-01405-002-X PRE-K297277 K297277-1"), []);
  assert.equal(readPartLabel("8600203", pioneer.fleet.parts)[0]?.sku, "8600203");
});

test("saved items and simulated review requests stay scoped to the truck and fleet, with no stock holds", () => {
  const expected = requiredRecord(lineFor(quote(oil)));
  assert.equal(expected.action, "saved");
  const review = requiredRecord(lineFor(quote("03-42776-010")));
  assert.equal(review.action, "approval");
  const alternate = requiredRecord(selectDemo(data, { unit_number: "6174", priority: "roadside" }));
  assert.equal(alternate.selection.hub_id, "MEM");
  const lookup = (sku: string) => requiredRecord(quotePart(fleet, alternate.selection, sku, []));
  const verify = requiredRecord(lineFor(lookup("RS4642")));
  assert.equal(verify.action, "vin");
  assert.equal(verify.context.priority, "roadside");
  assert.equal(coverageLabel(lookup(brakes), fleet), "Manager approval");
  assert.equal(pickupLabel(lookup("PF46081")), "Courier 15 min");
  assert.equal(lineFor(lookup(oil)), null);
  assert.equal(lineFor(quote("1231MF")), null);
  const records = [
    expected,
    review,
    verify,
    expected,
    { ...review, action: "saved" },
    { ...verify, context: { ...verify.context, unit_number: "4821" } },
    null,
  ];
  assert.deepEqual(restoreLines(fleet, records), [expected, review, verify]);
  assert.deepEqual(restoreLines(pioneer.fleet, records), []);
  assert.equal(quote(oil).stock.available, 18);
  assert.equal(selectDemo(data, { priority: "rushed" }), null);
});

test("fitment uses engine restrictions and preapproval limits use the fleet portion only", () => {
  const current = quote(oil);
  assert.equal(fitsTruck(current.part, { ...current.truck, engine: "Different engine" }), false);
  const cap = (cents: number) =>
    requiredRecord(
      quotePart(
        { ...fleet, trucks: [{ ...current.truck, preapproval_cents: cents }] },
        selection,
        brakes,
        [],
      ),
    );
  assert.equal(cap(14950).due, 3500);
  assert.equal(cap(14949).due, null);
  assert.equal(cap(14949).overLimit, true);
  assert.equal(cap(14949).canOrder, false);
});
