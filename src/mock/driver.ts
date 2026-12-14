import { csv } from "./reports";
import { z } from "zod";
import type { DemoFleet, Truck, Part } from "./schema";
import { milesLabel } from "./network";

export const checks = [
  { name: "Lights & reflectors", part: "lighting" },
  { name: "Wheels & tires", part: "tire" },
  { name: "Brakes & air system", part: "brakes" },
  { name: "Glass, mirrors & wipers", part: "wipers" },
  { name: "Fluids & leaks", part: "oil_filter" },
  { name: "Coupling, body & load", part: null },
] as const satisfies ReadonlyArray<{ name: string; part: Part["category"] | null }>;

const reading = z.int().min(0).max(9_999_999);
const trip = z.strictObject({
  from: z.string(),
  to: z.string(),
  mpg: z.number().min(1).max(25),
  price: z.number().min(0.5).max(20),
  sku: z.string().max(40),
});
const entry = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]{12,50}$/),
  at: z.int().positive().max(8640000000000000),
  kind: z.enum(["check", "mileage", "service"]),
  odometer: reading,
  next: reading,
  flags: z
    .array(
      z
        .int()
        .min(0)
        .max(checks.length - 1),
    )
    .max(checks.length),
  note: z.string().max(360),
});
const draft = z.strictObject({
  results: z.array(z.enum(["ok", "flag", ""])).length(checks.length),
  note: z.string().max(360),
});
const record = z.strictObject({
  odometer: reading,
  next: reading,
  entries: z.array(entry).max(40),
  trip: trip.optional(),
  draft: draft.optional(),
});
export type Trip = z.infer<typeof trip>;
export type ServiceEntry = z.infer<typeof entry>;
export type Inspection = z.infer<typeof draft>;
export type UnitRecord = z.infer<typeof record>;
export type DriverBook = { favorites: string[]; units: Record<string, UnitRecord> };
export const bookKey = (company: string) => `orbittrucks:driver:v1:${company}`;
export const blankBook = (): DriverBook => ({ favorites: [], units: {} });
export const emptyInspection = (): Inspection => ({ results: checks.map(() => ""), note: "" });
export function unitRecord(book: DriverBook, t: Truck): UnitRecord {
  return book.units[t.unit_number] ?? { odometer: t.odometer, next: t.service_at, entries: [] };
}
export function restoreBook(fleet: DemoFleet, raw: unknown): DriverBook {
  const result = blankBook();
  if (!raw || typeof raw !== "object") return result;
  const { favorites, units } = raw as DriverBook;
  const ids = new Set(fleet.hubs.map((h) => h.hub_id));
  if (Array.isArray(favorites)) result.favorites = [...new Set(favorites.filter((id) => ids.has(id)))];
  for (const t of fleet.trucks) {
    const parsed = record.safeParse(units?.[t.unit_number]);
    if (!parsed.success || parsed.data.odometer < t.odometer) continue;
    const unit = parsed.data;
    const trip = unit.trip;
    if (
      trip &&
      (!ids.has(trip.from) ||
        !ids.has(trip.to) ||
        trip.from === trip.to ||
        (trip.sku && !fleet.parts.some((p) => p.sku === trip.sku)))
    )
      delete unit.trip;
    result.units[t.unit_number] = unit;
  }
  return result;
}
export function maintenance(record: UnitRecord) {
  const left = record.next - record.odometer;
  if (left <= 0)
    return { tone: "late", text: left < 0 ? `${milesLabel(-left)} past due` : "Service due now" };
  return { tone: left <= 2000 ? "soon" : "normal", text: `Due in ${milesLabel(left)}` };
}
export function appendEntry(unit: UnitRecord, entry: ServiceEntry): UnitRecord {
  if (entry.odometer < unit.odometer || !Number.isInteger(entry.odometer) || entry.odometer > 9_999_999)
    throw new Error(
      `Enter a whole odometer reading from ${unit.odometer.toLocaleString("en-US")} to 9,999,999 mi.`,
    );
  if (
    entry.kind === "service" &&
    (!Number.isInteger(entry.next) || entry.next <= entry.odometer || entry.next > 9_999_999)
  )
    throw new Error("The next service must be above this reading and at most 9,999,999 mi.");
  if ((entry.kind === "service" || entry.flags.length > 0) && !entry.note.trim())
    throw new Error(
      entry.kind === "service"
        ? "Add a service description."
        : "Describe the flagged items before saving the check.",
    );
  const next = entry.kind === "service" ? entry.next : unit.next;
  const log = { ...entry, next, note: entry.note.trim() };
  return {
    ...unit,
    next,
    odometer: log.odometer,
    entries: [log, ...unit.entries].slice(0, 40),
    ...(entry.kind === "check" ? { draft: undefined } : {}),
  };
}

export function logCsv(truck: Truck, entries: ServiceEntry[]) {
  return csv([
    [
      "Unit",
      "Truck",
      "Timestamp (UTC)",
      "Entry",
      "Odometer (mi)",
      "Next service (mi)",
      "Flagged items",
      "Notes",
    ],
    ...entries.map((e) => [
      truck.unit_number,
      `${truck.year} ${truck.make} ${truck.model}`,
      new Date(e.at).toISOString(),
      e.kind,
      String(e.odometer),
      String(e.next),
      e.flags.map((i) => checks[i].name).join(" / "),
      e.note,
    ]),
  ]);
}
