import type { DemoFleet, FleetOption, Selection } from "./schema";
import { catalogSchema, companiesSchema, policySchema } from "./schema";

function requireUnique(keys: string[], field: string) {
  if (new Set(keys).size !== keys.length) throw new Error(`Duplicate ${field}`);
}

/** Validate references and scope data before passing any catalog or policy to the browser. */
export function readFixtures(rawCatalog: unknown, rawCompanies: unknown, documents: unknown[]) {
  const catalog = catalogSchema.parse(rawCatalog);
  const companies = companiesSchema.parse(rawCompanies);
  const policies = documents.map((doc) => policySchema.parse(doc));

  requireUnique(
    catalog.parts.map((p) => p.sku),
    "part SKU",
  );
  requireUnique(
    catalog.hubs.map((h) => h.hub_id),
    "hub",
  );
  requireUnique(
    companies.map((c) => c.company_id),
    "company_id",
  );
  requireUnique(
    policies.map((p) => p.company_id),
    "company policy",
  );
  requireUnique(
    policies.map((p) => p.document_id),
    "document_id",
  );
  if (policies.length !== companies.length) throw new Error("Expected one policy per fleet");

  for (const part of catalog.parts) {
    if (Object.keys(part.stock).some((id) => !catalog.hubs.some((h) => h.hub_id === id))) {
      throw new Error(`Unknown stock location for ${part.sku}`);
    }
  }

  const directory: FleetOption[] = [];
  const fleets = new Map<string, DemoFleet>();

  for (const company of companies) {
    const { company_id, name, trucks, hub_ids } = company;
    requireUnique(
      trucks.map((t) => t.unit_number),
      "fleet unit",
    );
    requireUnique(hub_ids, "fleet hub");
    requireUnique(
      company.catalog.map((p) => p.sku),
      "fleet listing",
    );
    const policy = policies.find((p) => p.company_id === company_id);
    if (!policy) throw new Error(`Missing policy for ${company_id}`);
    requireUnique(
      policy.rules.map((r) => r.category),
      "policy category",
    );
    requireUnique(
      policy.rules.map((r) => r.section),
      "policy section",
    );

    const hubs = hub_ids.map((id) => {
      const hub = catalog.hubs.find((h) => h.hub_id === id);
      if (!hub) throw new Error(`Unknown fleet hub ${id}`);
      return hub;
    });
    if (trucks.some((truck) => !hub_ids.includes(truck.home_hub))) {
      throw new Error("Unit home hub must belong to the fleet");
    }
    requireUnique(
      trucks.map((truck) => truck.vin),
      "fleet VIN",
    );
    if (trucks.some((truck) => !truck.vin.endsWith(truck.vin_tail))) {
      throw new Error("Invalid VIN suffix");
    }
    const parts = company.catalog.map((listing) => {
      const part = catalog.parts.find((p) => p.sku === listing.sku);
      if (!part) throw new Error(`Unknown fleet SKU ${listing.sku}`);
      const stock: Record<string, number> = {};
      const bins: Record<string, string> = {};
      for (const id of hub_ids) {
        if (part.stock[id] === undefined) throw new Error(`Missing stock for ${part.sku} at ${id}`);
        if (!part.bins[id]) throw new Error(`Missing bin for ${part.sku} at ${id}`);
        stock[id] = part.stock[id];
        bins[id] = part.bins[id];
      }
      return { ...part, stock, bins, price_cents: listing.price_cents ?? part.price_cents };
    });

    const option = { company_id, name, trucks, hubs };
    directory.push(option);
    fleets.set(company_id, {
      ...option,
      parts,
      policy,
      manager: company.manager,
      currency: catalog.currency,
    });
  }

  return { directory, fleets };
}

type Params = Record<string, string | string[] | undefined>;

// The selector is intentionally open for fictional fleets. It is not authentication.
export function selectDemo(source: ReturnType<typeof readFixtures>, params: Params) {
  const company_id = params.company_id ?? source.directory[0].company_id;
  if (typeof company_id !== "string") return null;
  const fleet = source.fleets.get(company_id);
  if (!fleet) return null;
  const truck = fleet.trucks.find(
    (t) => t.unit_number === (params.unit_number ?? fleet.trucks[0].unit_number),
  );
  const hub = fleet.hubs.find((h) => h.hub_id === (params.hub_id ?? truck?.home_hub));
  if (!truck || !hub || (params.priority !== undefined && params.priority !== "roadside")) return null;
  const selection: Selection = { company_id, unit_number: truck.unit_number, hub_id: hub.hub_id };
  if (params.priority === "roadside") selection.priority = "roadside";
  return { directory: source.directory, fleet, selection };
}

export function mockEnabled(value: string | undefined) {
  // An absent .env is safe for a fresh clone. No other value enables a live service.
  return value === undefined || value === "true";
}
