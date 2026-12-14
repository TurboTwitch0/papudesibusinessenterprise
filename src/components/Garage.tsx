import { useState } from "react";
import {
  Check,
  CircleCheck,
  ClipboardCheck,
  ClipboardList,
  Gauge,
  MapPinned,
  MapPin,
  Search,
  SlidersHorizontal,
  Truck as TruckIcon,
  Wrench,
  X,
} from "lucide-react";
import { type DriverBook, maintenance, unitRecord } from "@/mock/driver";
import { normalize } from "@/mock/catalog";
import { milesLabel } from "@/mock/network";
import type { Truck, DemoFleet, Selection } from "@/mock/schema";
import { truckDetails } from "@/mock/selection";
import { city, dollars } from "@/mock/worklist";
import { TruckImage } from "./Visuals";

export type LogTab = "check" | "service" | "history";
export type OpenLog = (truck: Truck, tab: LogTab) => void;
type GarageProps = {
  fleet: DemoFleet;
  selection: Selection;
  book: DriverBook;
  onUse: (t: Truck) => void;
  onLog: OpenLog;
  onEdit: () => void;
};
export function Garage({ fleet, selection, book, onUse, onLog, onEdit }: GarageProps) {
  const [text, setText] = useState("");
  const [duty, setDuty] = useState("All");
  const [soon, setSoon] = useState(false);
  const need = (t: Truck) => maintenance(unitRecord(book, t)).tone !== "normal";
  const hubs = new Map(fleet.hubs.map((h) => [h.hub_id, h.name]));
  const active = (t: Truck) => t.unit_number === selection.unit_number;
  const choices = fleet.trucks
    .filter((t) => {
      const name = normalize(
        [
          t.unit_number,
          t.vin,
          t.make,
          t.model,
          t.engine,
          t.body,
          t.duty,
          t.year,
          hubs.get(t.home_hub),
        ].join(" "),
      );
      return (
        (duty === "All" || t.duty === duty) &&
        (!soon || need(t)) &&
        normalize(text)
          .split(" ")
          .every((w) => name.includes(w))
      );
    })
    .sort((a, b) => Number(active(b)) - Number(active(a)));
  const clear = () => {
    setText("");
    setDuty("All");
    setSoon(false);
  };
  const count = fleet.trucks.filter(need).length;
  return (
    <section className="garage-view" aria-label="Fleet garage">
      <div className="workspace-heading">
        <div>
          <span className="overline">
            <TruckIcon size={16} />
            {fleet.name}
          </span>
          <h1>Fleet garage</h1>
          <p>
            {fleet.trucks.length} units · {count} due within 2,000 mi or overdue
          </p>
        </div>
        <button type="button" className="secondary" onClick={onEdit}>
          <SlidersHorizontal size={16} />
          Switch fleet
        </button>
      </div>
      <div className="garage-filters">
        <label className="catalog-search">
          <Search size={18} />
          <input
            type="search"
            aria-label="Search fleet"
            placeholder="Unit, VIN or city"
            title="Search by unit, model, engine, VIN, duty or city"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {text && (
            <button
              type="button"
              className="icon-button"
              aria-label="Clear truck search"
              onClick={() => setText("")}
            >
              <X size={16} />
            </button>
          )}
        </label>
        <fieldset className="choice-rail" aria-label="Truck use">
          {["All", ...new Set(fleet.trucks.map((t) => t.duty))].map((d) => (
            <button
              key={d}
              type="button"
              aria-label={d === "All" ? "All trucks" : d}
              aria-pressed={duty === d}
              onClick={() => setDuty(d)}
            >
              {d === "All" ? (
                <>
                  All<span> trucks</span>
                </>
              ) : d === "Local delivery" ? (
                <>
                  Local<span> delivery</span>
                </>
              ) : (
                d
              )}
            </button>
          ))}
        </fieldset>
        <button className="due-filter" type="button" aria-pressed={soon} onClick={() => setSoon(!soon)}>
          <Wrench size={15} />
          Service due <b>{count}</b>
        </button>
      </div>
      <span className="sr-only" role="status">
        {choices.length} units found
      </span>
      {!choices.length ? (
        <div className="panel road-empty">
          <TruckIcon size={36} />
          <h2>No matching units</h2>
          <p>Try a different truck type or clear the filters.</p>
          <button type="button" className="secondary" onClick={clear}>
            Clear filters
          </button>
        </div>
      ) : (
        <div className="rig-grid">
          {choices.map((t) => {
            const record = unitRecord(book, t);
            const service = maintenance(record);
            return (
              <article
                key={t.unit_number}
                className="rig-card"
                aria-label={`Unit #${t.unit_number} ${t.make} ${t.model}`}
                data-active={active(t)}
              >
                <button
                  type="button"
                  className="rig-cover"
                  title="See unit log"
                  aria-label={`Open unit #${t.unit_number}${active(t) ? " Active truck" : ""} log`}
                  onClick={() => onLog(t, "history")}
                >
                  <TruckImage truck={t} />
                  <span className="rig-id">#{t.unit_number}</span>
                  {active(t) && (
                    <span className="rig-active">
                      <CircleCheck size={14} /> Active truck
                    </span>
                  )}
                </button>
                <div className="rig-copy">
                  <h2>
                    {t.year} {t.make} {t.model}
                  </h2>
                  <p>
                    {t.body} · {t.engine}
                  </p>
                  <div className="rig-meta">
                    <span>
                      <MapPin size={15} />
                      {hubs.get(t.home_hub)}
                    </span>
                    <span>
                      <Gauge size={15} />
                      {milesLabel(record.odometer)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="service-line"
                    data-tone={service.tone}
                    onClick={() => onLog(t, "service")}
                  >
                    <Wrench size={15} />
                    {service.text}
                  </button>
                  <div className="rig-actions">
                    <button
                      type="button"
                      className={active(t) ? "primary" : "secondary"}
                      onClick={() => onUse(t)}
                      aria-label={`${active(t) ? "View parts" : "Use truck"} · #${t.unit_number}`}
                    >
                      {active(t) ? (
                        <>
                          <Check size={16} />
                          View parts
                        </>
                      ) : (
                        "Use truck"
                      )}
                    </button>
                    <button
                      className="secondary"
                      type="button"
                      onClick={() => onLog(t, "check")}
                      aria-label={`Pre-trip check · #${t.unit_number}`}
                    >
                      <ClipboardCheck size={16} />
                      Pre-trip
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function RoadTools({
  fleet,
  selection,
  book,
  onLog,
  onPlan,
}: Pick<GarageProps, "fleet" | "selection" | "book" | "onLog"> & { onPlan: () => void }) {
  const { truck, hub } = truckDetails(fleet, selection);
  const record = unitRecord(book, truck);
  const check = record.entries.find((e) => e.kind === "check");
  const label = record.draft?.results.some(Boolean)
    ? "Continue check"
    : check
      ? check.flags.length
        ? `${check.flags.length} flagged · View log`
        : "Review latest check"
      : "Start walkaround";
  const showLog = check && !record.draft?.results.some(Boolean);
  const name = (id: string) => fleet.hubs.find((h) => h.hub_id === id)?.name.split(",")[0];
  return (
    <section className="road-tools" aria-label={`Driver tools for unit #${truck.unit_number}`}>
      <button type="button" onClick={() => onLog(truck, showLog ? "history" : "check")}>
        <span>
          <ClipboardList size={19} />
        </span>
        <div>
          <b>Pre-trip check</b>
          <small>{label}</small>
        </div>
      </button>
      <button type="button" onClick={() => onLog(truck, "service")}>
        <span>
          <Wrench size={19} />
        </span>
        <div>
          <b>Service log</b>
          <small>
            {maintenance(record).text} · #{truck.unit_number}
          </small>
        </div>
      </button>
      <button type="button" onClick={onPlan}>
        <span>
          <MapPinned size={19} />
        </span>
        <div>
          <b>{record.trip ? "Saved trip" : "Plan a trip"}</b>
          <small>
            {record.trip
              ? `${name(record.trip.from)} to ${name(record.trip.to)}`
              : `From ${city(hub)} · Fuel & stops`}
          </small>
        </div>
      </button>
    </section>
  );
}

export function UnitSummary({ truck: t }: { truck: Truck }) {
  return (
    <div className="unit-overview">
      <span>
        <TruckImage truck={t} />
      </span>
      <div>
        <strong>
          {t.year} {t.make} {t.model}
        </strong>
        <small>
          {t.body} · {t.engine}
        </small>
        <small>
          {t.preapproval_cents
            ? `${dollars(t.preapproval_cents)} pre-approval limit`
            : "Manager approval required"}
        </small>
      </div>
    </div>
  );
}
