import type { DemoFleet, Selection } from "./schema";

/** UI selections must resolve within the already validated demo snapshot. */
export function requiredRecord<T>(record: T | null | undefined): T {
  if (record == null) throw new Error("Expected a record in the selected fleet.");
  return record;
}

export function truckDetails(fleet: DemoFleet, selection: Selection) {
  if (fleet.company_id !== selection.company_id) throw new Error("Wrong demo fleet.");
  return {
    truck: requiredRecord(fleet.trucks.find((t) => t.unit_number === selection.unit_number)),
    hub: requiredRecord(fleet.hubs.find((h) => h.hub_id === selection.hub_id)),
  };
}
