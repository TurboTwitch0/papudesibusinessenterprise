import assert from "node:assert/strict";
import { test } from "node:test";
import companies from "../data/mock/companies.json";
import catalog from "../data/mock/parts.json";
import pioneer from "../data/mock/policies/pioneer.json";
import summit from "../data/mock/policies/summit.json";
import { data } from "../src/mock/data";
import { mockEnabled, readFixtures, selectDemo } from "../src/mock/fixtures";
import { catalogSchema, coverageSchema, policySchema } from "../src/mock/schema";
import { requiredRecord } from "../src/mock/selection";

test("a fresh clone runs offline, false or a typo cannot enable providers", () => {
  assert.equal(mockEnabled(undefined), true);
  assert.equal(mockEnabled("true"), true);
  for (const value of ["false", "1", "yes", "production", ""]) assert.equal(mockEnabled(value), false);
});

test("only the selected company's prices, SKUs, hubs and policy are in its snapshot", () => {
  const a = requiredRecord(selectDemo(data, {}));
  const b = requiredRecord(selectDemo(data, { company_id: "pioneer" }));
  assert.equal(a.fleet.parts[0].price_cents, 4295);
  assert.equal(b.fleet.parts[0].price_cents, 4895);
  assert.deepEqual(Object.keys(a.fleet.parts[0].stock), companies[0].hub_ids);
  assert.deepEqual(Object.keys(b.fleet.parts[0].stock), companies[1].hub_ids);
  assert.deepEqual(
    Object.entries(a.fleet.parts[0].stock).slice(0, 4),
    Object.entries({ DAL: 18, FTW: 4, HOU: 6, MEM: 5 }),
  );
  assert.deepEqual(Object.entries(b.fleet.parts[0].stock).slice(0, 2), Object.entries({ PHX: 8, DAL: 18 }));
  assert.equal(a.fleet.parts[0].stock.PHX, undefined);
  assert.equal(b.fleet.parts[0].stock.MEM, undefined);
  assert.doesNotMatch(JSON.stringify(a), /PT-SERVICE-02|8600203|Pioneer covers/);
  assert.doesNotMatch(JSON.stringify(b), /SF-MAINT-01|P582831|Summit covers/);
});

test("missing IDs use defaults, unknown or conflicting IDs fail closed", () => {
  assert.deepEqual(requiredRecord(selectDemo(data, {})).selection, {
    company_id: "summit",
    unit_number: "4821",
    hub_id: "DAL",
  });
  for (const params of [
    { company_id: "../summit" },
    { company_id: ["summit", "pioneer"] },
    { unit_number: "7920" },
    { hub_id: "PHX" },
    { company_id: "pioneer", unit_number: "4821" },
    { company_id: "__proto__" },
  ])
    assert.equal(selectDemo(data, params), null);
});

test("schemas reject invalid cents, stock, coverage and price fields in policy", () => {
  const part = catalog.parts[0];
  for (const change of [{ price_cents: 2.3 }, { price_cents: -20 }, { stock: { DAL: -1 } }]) {
    assert.equal(catalogSchema.safeParse({ ...catalog, parts: [{ ...part, ...change }] }).success, false);
  }
  assert.equal(coverageSchema.safeParse({ kind: "approval", deductible_cents: 0 }).success, false);
  assert.equal(coverageSchema.safeParse({ kind: "percentage", fleet_percent: 120 }).success, false);
  assert.equal(policySchema.safeParse({ ...summit, price_cents: 5 }).success, false);
});

test("reject ambiguous rules, unknown references and incomplete data at load time", () => {
  assert.throws(() => readFixtures(catalog, companies, [summit, summit]), /Duplicate company policy/);
  assert.throws(() => readFixtures(catalog, companies, [summit]), /one policy per fleet/);
  assert.throws(
    () =>
      readFixtures(catalog, companies, [pioneer, { ...summit, rules: [...summit.rules, summit.rules[0]] }]),
    /policy category/,
  );
  assert.throws(
    () => readFixtures(catalog, [{ ...companies[0], catalog: [{ sku: "MISSING" }] }], [summit]),
    /Unknown fleet SKU/,
  );
  assert.throws(
    () => readFixtures(catalog, [{ ...companies[0], hub_ids: ["XYZ"] }], [summit]),
    /Unknown fleet hub/,
  );
  const parts = [{ ...catalog.parts[0], stock: { DAL: 0 } }, ...catalog.parts.slice(1)];
  assert.throws(() => readFixtures({ ...catalog, parts }, companies, [summit, pioneer]), /Missing stock/);
});
