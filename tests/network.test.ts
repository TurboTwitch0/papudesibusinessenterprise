import assert from "node:assert/strict";
import { test } from "node:test";
import { roadResources } from "../src/mock/road-resources";
import { data } from "../src/mock/data";
import { requiredRecord } from "../src/mock/selection";
import { fitment, popularParts } from "../src/mock/catalog";
import { identify } from "../src/agent/intent";
import { fleetAnswer } from "../src/agent/expert";
import {
  bookKey,
  blankBook,
  emptyInspection,
  unitRecord,
  restoreBook,
  appendEntry,
  maintenance,
  logCsv,
  type ServiceEntry,
} from "../src/mock/driver";
import { directMiles, fleetRoads, fuelEstimate, localClock, planTrip } from "../src/mock/network";
import { alternateHubs } from "../src/mock/worklist";
import { quotePart } from "../src/mock/simulation";
import raw from "../data/mock/parts.json";
import { catalogSchema } from "../src/mock/schema";
const catalog = catalogSchema.parse(raw);
import map from "../data/mock/map.json";
import corridors from "../data/mock/corridors.json";

const summit = requiredRecord(data.fleets.get("summit"));
const pioneer = requiredRecord(data.fleets.get("pioneer"));
const truck = summit.trucks[0];
const ctx = { company_id: summit.company_id, unit_number: truck.unit_number, hub_id: truck.home_hub };
const options = { name: "local" } as const;
const location = (id: string) => requiredRecord(catalog.hubs.find((h) => h.hub_id === id));

test("fleet gallery, map coordinates, hub clocks and authorized stock all agree", () => {
  assert.equal(new Set(data.directory.flatMap((f) => f.trucks.map((t) => t.model))).size, 12);
  assert.equal(new Set(data.directory.flatMap((f) => f.trucks.map((t) => t.make))).size, 7);
  assert.equal(data.directory.flatMap((f) => f.trucks).length, 18);
  assert.equal(catalog.parts.length, 41);
  assert.equal(catalog.hubs.length, 36);
  assert.deepEqual(
    Object.keys(map.points),
    catalog.hubs.map((h) => h.hub_id),
  );
  for (const [x, y] of Object.values(map.points)) assert.ok(x > 0 && x < 960 && y > 0 && y < 576);
  for (const hub of catalog.hubs) {
    assert.match(localClock(Date.UTC(2026, 1, 8, 18, 30), hub), /^\d+:\d+ [AP]M \w+$/);
    assert.ok(directMiles(hub, hub) === 0);
    const { traffic, forecast } = roadResources(hub);
    assert.equal(new URL(traffic.url).protocol, "https:");
    assert.deepEqual(Array.from(new URL(forecast).searchParams.keys()), ["lat", "lon"]);
    assert.equal(Number(new URL(forecast).searchParams.get("lat")), hub.latitude);
    assert.equal(Number(new URL(forecast).searchParams.get("lon")), hub.longitude);
  }
  assert.equal(directMiles(location("DAL"), location("FTW")), 31);
  for (const fleet of data.fleets.values()) {
    for (const t of fleet.trucks) {
      const cards = popularParts(fleet.parts, t);
      assert.equal(cards.length, 4, t.unit_number);
      assert.equal(new Set(cards.map((p) => p.sku)).size, 4);
      assert.ok(t.mpg >= 1 && t.mpg <= 25);
      for (const part of fleet.parts) {
        const q = requiredRecord(
          quotePart(
            fleet,
            { company_id: fleet.company_id, unit_number: t.unit_number, hub_id: t.home_hub },
            part.sku,
            [],
          ),
        );
        assert.ok(q.bin.length);
        assert.equal(q.stock.available, part.stock[t.home_hub]);
        assert.equal(q.fit, fitment(part, t));
        if (!q.fits || !q.stock.available) assert.equal(q.canOrder || q.canReview, false);
      }
    }
  }
});

test("all 38,160 pickup and courier quotes respect stock, fit, charges and unit limits", () => {
  let total = 0;
  for (const fleet of data.fleets.values()) {
    for (const unit of fleet.trucks) {
      for (const hub of fleet.hubs) {
        const ctx = { company_id: fleet.company_id, unit_number: unit.unit_number, hub_id: hub.hub_id };
        for (const part of fleet.parts) {
          for (const priority of [undefined, "roadside"] as const) {
            const q = requiredRecord(quotePart(fleet, { ...ctx, priority }, part.sku, []));
            const label = [
              ctx.company_id,
              ctx.unit_number,
              ctx.hub_id,
              part.sku,
              priority ?? "pickup",
            ].join(" ");
            assert.equal(q.stock.available, part.stock[hub.hub_id], label);
            assert.equal(q.bin, part.bins[hub.hub_id], label);
            assert.equal(q.rush, priority ? hub.rush_cents : 0, label);
            assert.equal(q.total, part.price_cents + part.core_cents + q.rush, label);
            if (q.fits) assert.ok(q.rule, label);
            if (q.fit !== "exact" || q.stock.available <= 0) {
              assert.equal(q.canOrder || q.canReview, false, label);
            } else if (q.approval) {
              assert.equal(q.due, null, label);
              assert.ok(!q.canOrder && q.canReview, label);
            } else {
              assert.ok(q.canOrder && q.due !== null && q.due >= 0 && q.due <= q.total, label);
              assert.ok(unit.preapproval_cents > 0 && q.total - q.due <= unit.preapproval_cents, label);
            }
            total++;
          }
        }
      }
    }
  }
  assert.equal(total, 38_160);
});

test("every SKU resolves exactly across 594 allowed catalog and truck pairs", async () => {
  let total = 0;
  for (const fleet of data.fleets.values()) {
    for (const t of fleet.trucks) {
      const context = { company_id: fleet.company_id, unit_number: t.unit_number, hub_id: t.home_hub };
      for (const p of fleet.parts) {
        const result = await identify(p.sku, fleet, context, options);
        assert.ok(result.kind === "part" && result.sku === p.sku, `${p.sku} · ${t.unit_number}`);
        total++;
      }
    }
  }
  assert.equal(total, 594);
});

test("the 75 corridor lengths are positive, unique and no shorter than a geodesic", () => {
  const roads = fleetRoads([...summit.hubs, ...pioneer.hubs]);
  assert.equal(roads.length, 75);
  assert.deepEqual(roads, corridors);
  assert.equal(new Set(roads.map((r) => [r.from, r.to].sort().join("/"))).size, roads.length);
  for (const r of roads) {
    assert.ok(r.miles >= directMiles(location(r.from), location(r.to)) && r.from !== r.to && r.via.length);
    assert.ok([summit, pioneer].some((f) => fleetRoads(f.hubs).includes(r)));
  }
});

test("all 1,570 allowed origin/destination pairs have connected shortest paths within each fleet", () => {
  let total = 0;
  for (const fleet of data.fleets.values()) {
    const ids = fleet.hubs.map((h) => h.hub_id);
    // Independently verify shortest mileage by all-pairs relaxation.
    const matrix = ids.map((_, i) => ids.map((_, k): number => (i === k ? 0 : Number.POSITIVE_INFINITY)));
    for (const edge of fleetRoads(fleet.hubs)) {
      const a = ids.indexOf(edge.from),
        b = ids.indexOf(edge.to);
      matrix[a][b] = edge.miles;
      matrix[b][a] = edge.miles;
    }
    for (let k = 0; k < ids.length; k++)
      for (let i = 0; i < ids.length; i++)
        for (let j = 0; j < ids.length; j++) {
          matrix[i][j] = Math.min(matrix[i][j], matrix[i][k] + matrix[k][j]);
        }
    for (const [i, a] of ids.entries())
      for (const [j, b] of ids.entries()) {
        const trip = planTrip(fleet.hubs, a, b);
        if (a === b) {
          assert.equal(trip, null);
          continue;
        }
        total++;
        assert.ok(trip);
        assert.equal(trip.miles, matrix[i][j]);
        assert.equal(
          trip.miles,
          trip.legs.reduce((m, l) => m + l.miles, 0),
        );
        assert.equal(trip.stops[0].hub_id, a);
        assert.equal(trip.stops.at(-1)?.hub_id, b);
        assert.equal(new Set(trip.stops).size, trip.stops.length);
        trip.legs.forEach((leg, k) => {
          assert.equal(leg.from, trip.stops[k].hub_id);
          assert.equal(leg.to, trip.stops[k + 1].hub_id);
          assert.ok(ids.includes(leg.to));
        });
      }
  }
  assert.equal(total, 1570);
  assert.equal(planTrip(pioneer.hubs, "PHX", "MEM"), null);
  assert.equal(planTrip(summit.hubs, "DAL", "PHX"), null);
  assert.equal(
    planTrip(
      summit.hubs.filter((h) => ["SEA", "DAL"].includes(h.hub_id)),
      "DAL",
      "SEA",
    ),
    null,
  );
});

test("fuel pricing uses unrounded gallons and validates price, distance and consumption", () => {
  assert.deepEqual(fuelEstimate(1004, 7.4, 3.85), { gallons: 135.7, cents: 52235 });
  assert.deepEqual(fuelEstimate(123, 5, 4), { gallons: 24.6, cents: 9840 });
  for (const value of [-1, 0, Number.NaN, Infinity]) assert.equal(fuelEstimate(value, 5, 4), null);
  for (const value of [0, 26, Number.NaN, Infinity]) assert.equal(fuelEstimate(300, value, 3), null);
  for (const value of [0.49, 20.01, Infinity]) assert.equal(fuelEstimate(300, 5, value), null);
});

test("assistant opens the right tool and never issues an order for a driving request", async () => {
  for (const [q, topic] of [
    ["Open the garage", "garage"],
    ["hub map", "map"],
    ["Find nearby hubs", "map"],
    ["Start pre-trip check", "check"],
    ["open service log", "service"],
    ["estimate fuel cost from Dallas to Chicago", "trip"],
    ["plan a trip to Seattle", "trip"],
  ] as const) {
    const i = await identify(q, summit, ctx, options);
    assert.deepEqual(i, { kind: "fleet", topic });
    const answer = fleetAnswer(summit, ctx, [], topic, q);
    assert.ok(answer.message.length > 40);
    assert.ok(!answer.quote && !answer.proof && !answer.reviewProof);
    if (topic === "trip")
      assert.deepEqual(answer.trip, { from: "DAL", to: q.includes("Chicago") ? "CHI" : "SEA" });
  }
  assert.equal((await identify("plan a trip to Phoenix", summit, ctx, options)).kind, "choices");
  assert.equal(fleetAnswer(summit, ctx, [], "trip", "plan a trip to Atlantis").trip, undefined);
});

test("Detroit engine mentions are separate from the Michigan hub", async () => {
  for (const question of [
    "How much oil does my Detroit DD15 take?",
    "Detroit DD15 oil filter",
    "Detroit Diesel oil filter",
  ]) {
    const match = await identify(question, summit, ctx, options);
    assert.ok(match.kind === "part" && !match.otherHub, question);
  }
  for (const question of [
    "Detroit DD15 oil filter in Detroit",
    "oil filter at Detroit Hub",
    "P582506 in Detroit, MI",
  ]) {
    const match = await identify(question, summit, ctx, options);
    assert.ok(match.kind === "part" && match.otherHub === "Detroit, MI", question);
  }
});

test("other counters retain the requested city plus nearby and fastest options without exposing a different fleet", () => {
  const q = requiredRecord(quotePart(summit, ctx, "1231MF", []));
  const hubs = alternateHubs(summit, q, [], "Seattle, WA");
  assert.equal(hubs.length, 4);
  assert.equal(hubs[0].hub_id, "SEA");
  assert.equal(hubs[1].hub_id, "FTW");
  assert.ok(hubs.some((h) => h.hub_id === "MEM"));
  assert.ok(hubs.every((h) => h.available && h.hub_id !== "PHX" && h.hub_id !== "DAL"));
});

const base = unitRecord(blankBook(), truck);
const visit: ServiceEntry = {
  id: "log-4821-0001",
  kind: "service",
  at: Date.UTC(2026, 4, 18),
  odometer: base.odometer + 100,
  next: base.odometer + 5000,
  flags: [],
  note: "Oil & filter",
};
test("driver logs validate readings, retain inspections, clear completed drafts and cap at 40", () => {
  assert.equal(maintenance(base).tone, "soon");
  assert.equal(maintenance({ ...base, odometer: base.next }).text, "Service due now");
  assert.equal(maintenance({ ...base, odometer: base.next + 12 }).text, "12 mi past due");
  for (const invalid of [
    { odometer: 1 },
    { odometer: base.odometer + 0.5 },
    { note: "  " },
    { next: base.odometer },
  ]) {
    assert.throws(() => appendEntry(base, { ...visit, ...invalid }));
  }
  assert.throws(() => appendEntry(base, { ...visit, kind: "check", flags: [0], note: "" }), /flagged/);
  const unit = appendEntry({ ...base, draft: emptyInspection() }, visit);
  assert.equal(maintenance(unit).tone, "normal");
  assert.ok(unit.draft);
  let history = appendEntry(unit, { ...visit, kind: "check", flags: [1], note: "Tire check" });
  assert.equal(history.draft, undefined);
  assert.equal(history.entries[0].flags[0], 1);
  for (let i = 0; i < 50; i++)
    history = appendEntry(history, { ...visit, kind: "mileage", odometer: visit.odometer + i, next: 0 });
  assert.equal(history.next, visit.next);
  assert.equal(history.entries.length, 40);
  assert.equal(history.entries[0].odometer, visit.odometer + 49);
});

test("restoring notes, stars and saved plans only accepts authorized units, hubs and catalog entries", () => {
  const trip = { from: "DAL", to: "SEA", mpg: 7.4, price: 3.85, sku: "P582506" };
  const raw = {
    favorites: ["DAL", "DAL", "PHX", "XYZ", "SEA"],
    units: { "4821": { ...base, trip, draft: emptyInspection() }, "0000": base },
  };
  const restored = restoreBook(summit, raw);
  assert.notEqual(bookKey("summit"), bookKey("pioneer"));
  assert.deepEqual(restored.favorites, ["DAL", "SEA"]);
  assert.deepEqual(Object.keys(restored.units), ["4821"]);
  assert.deepEqual(restored.units["4821"].trip, trip);
  assert.deepEqual(restoreBook(pioneer, raw).units, {});
  for (const mod of [{ from: "PHX" }, { to: "DAL" }, { sku: "XXXX" }]) {
    assert.equal(
      restoreBook(summit, { units: { "4821": { ...base, trip: { ...trip, ...mod } } } }).units["4821"].trip,
      undefined,
    );
  }
  assert.deepEqual(restoreBook(summit, { units: { "4821": { ...base, odometer: 1 } } }), blankBook());
  assert.deepEqual(restoreBook(summit, null), blankBook());
});

test("export quotes CSV fields, protects formulas, and includes the correct unit and flags", () => {
  const csv = logCsv(truck, [{ ...visit, kind: "check", flags: [0, 1], note: '  =SUM(2,3)"\nNext line' }]);
  assert.match(csv, /"4821"/);
  assert.match(csv, /Lights & reflectors \/ Wheels & tires/);
  assert.ok(csv.includes('"\'  =SUM(2,3)""\nNext line"'));
  assert.ok(csv.endsWith("\r\n"));
});
