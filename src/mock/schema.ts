import { z } from "zod";

const label = z.string().trim().min(1);
const companyId = z.string().regex(/^[a-z][a-z0-9_-]*$/);
const sku = z.string().regex(/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/);
const hubId = z.string().regex(/^[A-Z]{3}$/);
const year = z.int().min(1980).max(2100);
const price = z.int().positive().max(100_000_000);
const category = z.enum([
  "oil_filter",
  "brakes",
  "air_filter",
  "lighting",
  "belt",
  "battery",
  "fuel_filter",
  "alternator",
  "wipers",
  "dryer",
  "def",
  "tire",
]);

const truck = z.strictObject({
  unit_number: label,
  year,
  make: label,
  model: label,
  engine: label,
  brakes: label,
  vin: z.string().regex(/^[0-9A-HJ-NPR-Z]{17}$/),
  vin_tail: z.string().regex(/^[0-9A-HJ-NPR-Z]{6}$/),
  home_hub: hubId,
  roadside_location: label,
  preapproval_cents: z.int().min(0).max(100_000_000),
  photo: z.int().min(0).max(11),
  body: label,
  duty: label,
  odometer: z.int().min(0).max(9_999_999),
  service_at: z.int().positive().max(9_999_999),
  mpg: z.number().positive().max(50),
});

const fitment = z
  .strictObject({
    make: label,
    model: label,
    from: year,
    to: year,
    verify_vin: z.literal(true).optional(),
    engines: z.array(label).min(1).optional(),
    brakes: label.optional(),
  })
  .refine((range) => range.from <= range.to, "Invalid fitment year range");

export const catalogSchema = z.strictObject({
  currency: z.literal("USD"),
  hubs: z
    .array(
      z.strictObject({
        hub_id: hubId,
        name: label,
        address: label,
        instructions: label,
        pickup_minutes: z.int().min(5).max(240),
        express_minutes: z.int().min(5).max(180),
        rush_cents: price,
        timezone: label,
        latitude: z.number().min(24).max(50),
        longitude: z.number().min(-125).max(-66),
        corridor: label,
        service: z.enum(["Full service", "Parts counter", "Parts & tires"]),
      }),
    )
    .min(1),
  parts: z
    .array(
      z.strictObject({
        sku,
        name: label,
        category,
        sourcing: z.enum(["OEM", "Aftermarket"]),
        brand: label,
        oem: sku,
        legacy_sku: sku.optional(),
        reference: z
          .strictObject({ code: sku, previous: z.array(sku).optional(), description: label, note: label })
          .optional(),
        warranty_months: z.int().min(0).max(120),
        in_box: label,
        fit_note: label,
        source: z.url({ protocol: /^https$/ }).optional(),
        core_cents: z.int().min(0).max(1_000_000),
        bins: z.record(hubId, label),
        aliases: z.array(label),
        price_cents: price,
        stock: z.record(hubId, z.int().nonnegative()),
        fits: z.array(fitment).min(1),
      }),
    )
    .min(1),
});

export const companiesSchema = z
  .array(
    z.strictObject({
      company_id: companyId,
      name: label,
      manager: label,
      trucks: z.array(truck).min(1),
      hub_ids: z.array(hubId).min(1),
      // A listing explicitly grants access. A missing override uses the catalog price.
      catalog: z.array(z.strictObject({ sku, price_cents: price.optional() })).min(1),
    }),
  )
  .min(1);

export const coverageSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("fleet") }),
  z.strictObject({ kind: z.literal("deductible"), deductible_cents: price }),
  z.strictObject({ kind: z.literal("percentage"), fleet_percent: z.int().min(1).max(99) }),
  z.strictObject({ kind: z.literal("approval") }),
  z.strictObject({ kind: z.literal("uncovered") }),
]);

export const policySchema = z.strictObject({
  company_id: companyId,
  document_id: label,
  title: label,
  version: label,
  rules: z
    .array(
      z.strictObject({
        section: label,
        category,
        text: label,
        coverage: coverageSchema,
      }),
    )
    .min(1),
});

export type Catalog = z.infer<typeof catalogSchema>;
export type Part = Catalog["parts"][number];
export type Hub = Catalog["hubs"][number];
export type Company = z.infer<typeof companiesSchema>[number];
export type Truck = Company["trucks"][number];
export type Policy = z.infer<typeof policySchema>;
export type Coverage = z.infer<typeof coverageSchema>;

export type FleetOption = Pick<Company, "company_id" | "name" | "trucks"> & {
  hubs: Hub[];
};

export type DemoFleet = FleetOption & {
  manager: string;
  currency: Catalog["currency"];
  parts: Part[];
  policy: Policy;
};

export type Selection = {
  company_id: string;
  unit_number: string;
  hub_id: string;
  priority?: "roadside";
};
