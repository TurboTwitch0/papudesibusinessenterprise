import type { DemoFleet, Part, Truck } from "./schema";
import type { DemoOrder } from "./simulation";
import type { Trip } from "./driver";
import { fuelEstimate, type Itinerary } from "./network";
import { requiredRecord } from "./selection";

// Keep spreadsheet software from evaluating formulas inside free-text notes or references.
function field(value: string | number) {
  const s = String(value);
  const safe = /^[\s\p{Cc}]*[=+@-]/u.test(s) ? `'${s}` : s;
  return `"${safe.replaceAll('"', '""')}"`;
}
export function csv(rows: (string | number)[][]) {
  return `${rows.map((row) => row.map(field).join(",")).join("\r\n")}\r\n`;
}
const dollars = (n: number) => (n / 100).toFixed(2);
export function spend(records: DemoOrder[]) {
  const confirmed = records.filter((o) => o.status === "confirmed");
  const gross = confirmed.reduce((sum, o) => sum + o.total_cents, 0);
  const driver = confirmed.reduce((sum, o) => sum + (o.driver_cents ?? 0), 0);
  return { gross, driver, company: gross - driver, confirmed: confirmed.length };
}

export function ordersCsv(fleet: DemoFleet, orders: DemoOrder[], archived: DemoOrder[]) {
  return csv([
    [
      "Fleet simulation",
      "Order ID",
      "Archived",
      "Unit",
      "Created (UTC)",
      "PO",
      "Hub",
      "Method",
      "Status",
      "Received (UTC)",
      "Source",
      "SKU",
      "Part",
      "Quoted total (USD)",
      "Core (USD)",
      "Rush (USD)",
      "Approved fleet share (USD)",
      "Driver paid (USD)",
    ],
    ...orders.map((o) => {
      const hub = requiredRecord(fleet.hubs.find((h) => h.hub_id === o.hub_id));
      const part = requiredRecord(fleet.parts.find((p) => p.sku === o.sku));
      const approved = o.status === "confirmed";
      return [
        fleet.name,
        o.id,
        archived.includes(o) ? "yes" : "no",
        o.unit_number,
        new Date(o.created_at).toISOString(),
        o.po ?? "",
        hub.name,
        o.priority ? "Courier" : "Pickup",
        o.received_at ? "completed" : o.status,
        o.received_at ? new Date(o.received_at).toISOString() : "",
        o.tag,
        o.sku,
        part.name,
        dollars(o.total_cents),
        dollars(o.core_cents),
        dollars(o.rush_cents),
        approved ? dollars(o.total_cents - (o.driver_cents ?? 0)) : "",
        approved ? dollars(o.driver_cents ?? 0) : "",
      ];
    }),
  ]);
}

export function tripCsv(
  truck: Truck,
  trip: Itinerary,
  params: Trip,
  part: Part | undefined,
  stock: (h: Itinerary["stops"][number]) => number | null,
) {
  const fuel = requiredRecord(fuelEstimate(trip.miles, params.mpg, params.price));
  let miles = 0;
  return csv([
    [
      "Sample trip · Verify with dispatch",
      "Unit",
      "Order",
      "Hub",
      "Counter address",
      "Service",
      "Incoming highway",
      "Leg mi",
      "Cumulative mi",
      "Pickup min",
      "Instructions",
      "SKU",
      "Bin",
      "Available",
      "Truck MPG",
      "Diesel USD/gal",
      "Trip gallons",
      "Trip fuel USD",
    ],
    ...trip.stops.map((h, i) => {
      const leg = trip.legs[i - 1];
      miles += leg?.miles ?? 0;
      return [
        `${params.from} to ${params.to}`,
        truck.unit_number,
        i + 1,
        h.name,
        h.address,
        h.service,
        leg?.via ?? "",
        leg?.miles ?? 0,
        miles,
        h.pickup_minutes,
        h.instructions,
        part?.sku ?? "",
        part?.bins[h.hub_id] ?? "",
        stock(h) ?? "",
        params.mpg,
        params.price,
        fuel.gallons,
        dollars(fuel.cents),
      ];
    }),
  ]);
}
