import { downloadCsv } from "./download";
import { useState } from "react";
import { AlertTriangle, Check, ClipboardCheck, Download, Flag, Gauge, Search, Wrench } from "lucide-react";
import {
  appendEntry,
  checks,
  emptyInspection,
  logCsv,
  maintenance,
  unitRecord,
  type ServiceEntry,
  type Inspection,
} from "@/mock/driver";
import { candidates } from "@/mock/catalog";
import { milesLabel } from "@/mock/network";
import type { DemoFleet, Part, Truck } from "@/mock/schema";
import { Dialog } from "./Dialogs";
import type { DriverTools } from "./useDriverBook";
import { UnitSummary, type LogTab } from "./Garage";

const readings: Record<ServiceEntry["kind"], string> = {
  check: "Pre-trip check",
  service: "Service visit",
  mileage: "Odometer update",
};
export function UnitLog({
  truck,
  fleet,
  tools,
  initial,
  onClose,
  onPart,
}: {
  truck: Truck;
  fleet: DemoFleet;
  tools: DriverTools;
  initial: LogTab;
  onClose: () => void;
  onPart: (t: Truck, p: Part) => void;
}) {
  const [tab, setTab] = useState(initial);
  const unit = unitRecord(tools.book, truck);
  const status = maintenance(unit);
  const draft = unit.draft ?? emptyInspection();
  const marked = draft.results.filter(Boolean).length;
  const flags = draft.results.flatMap((r, i) => (r === "flag" ? [i] : []));
  const [visit, setVisit] = useState(false);
  const [reading, setReading] = useState(String(unit.odometer));
  const [next, setNext] = useState(unit.next > unit.odometer ? String(unit.next) : "");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [viewKey, setKey] = useState(0);
  function changeTab(next: LogTab) {
    setTab(next);
    setError("");
    setSaved("");
    setKey((n) => n + 1);
  }
  function edit(diff: Partial<Inspection>) {
    tools.change(truck, (record) => ({
      ...record,
      draft: { ...(record.draft ?? emptyInspection()), ...diff },
    }));
    setError("");
  }
  function submit(kind: ServiceEntry["kind"]) {
    if (kind === "check" && marked !== checks.length) {
      setError("Record each of the six checks.");
      return;
    }
    try {
      const item: ServiceEntry = {
        id: crypto.randomUUID(),
        at: Date.now(),
        kind,
        odometer: kind === "check" ? unit.odometer : Number(reading),
        next: kind === "service" ? Number(next) : unit.next,
        flags: kind === "check" ? flags : [],
        note: kind === "check" ? draft.note : description,
      };
      tools.change(truck, (latest) => {
        if (kind === "check" && JSON.stringify(latest.draft) !== JSON.stringify(unit.draft))
          throw new Error("Another tab updated the check. Review the entries before saving.");
        return appendEntry(latest, item);
      });
      setReading(String(item.odometer));
      setDescription("");
      setVisit(false);
      setNext(item.next > item.odometer ? String(item.next) : "");
      changeTab("history");
      setSaved(`${readings[kind]} saved for unit #${truck.unit_number}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t save this entry.");
    }
  }
  const isChecked = tab === "check";
  return (
    <Dialog title={`Unit #${truck.unit_number} log`} onClose={onClose} drawer variant="log-sheet">
      <div className="log-body">
        <UnitSummary truck={truck} />
        <div className="log-stats">
          <span>
            <Gauge size={15} />
            {milesLabel(unit.odometer)}
          </span>
          <span className="service-line" data-tone={status.tone}>
            <Wrench size={14} />
            {status.text}
          </span>
        </div>
        <fieldset className="log-tabs" aria-label="Unit log sections">
          {(["check", "service", "history"] as const).map((v, i) => (
            <button type="button" key={v} aria-pressed={v === tab} onClick={() => changeTab(v)}>
              {["Pre-trip", "Service", "History"][i]}
            </button>
          ))}
        </fieldset>
        {tools.volatile && (
          <p className="blocked" role="status">
            Storage is unavailable. Keep this tab open to retain your log.
          </p>
        )}
        <div key={viewKey} className="log-content">
          {tab === "history" ? (
            <>
              {saved && (
                <p role="status" className="saved-msg">
                  <Check size={17} />
                  {saved}
                </p>
              )}
              <div className="row-title">
                <h3>Unit history</h3>
                {!!unit.entries.length && (
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => downloadCsv(`${truck.unit_number}-history`, logCsv(truck, unit.entries))}
                  >
                    <Download size={16} />
                    Export CSV
                  </button>
                )}
              </div>
              {!unit.entries.length ? (
                <div className="road-empty">
                  <ClipboardCheck size={30} />
                  <b>No entries yet</b>
                  <p>Record this unit’s first check or update the odometer.</p>
                </div>
              ) : (
                unit.entries.map((item) => (
                  <section key={item.id} className="entry-item">
                    <div className="row-title">
                      <b>{readings[item.kind]}</b>
                      <small>{milesLabel(item.odometer)}</small>
                    </div>
                    <small>
                      {new Date(item.at).toLocaleString("en-US", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}{" "}
                      · Local time
                    </small>
                    {item.kind === "check" &&
                      (item.flags.length > 0 ? (
                        <div className="flag-list">
                          <b>
                            <AlertTriangle size={15} />
                            Report these issues to your fleet
                          </b>
                          {item.flags.map((idx) => {
                            const { name, part } = checks[idx];
                            const candidate = part ? candidates(fleet.parts, truck, part)[0] : null;
                            return (
                              <div key={name}>
                                <span>{name}</span>
                                {candidate && idx !== 4 && (
                                  <button
                                    type="button"
                                    className="text-button"
                                    onClick={() => onPart(truck, candidate)}
                                    aria-label={`View part · Find parts for ${name} on #${truck.unit_number}`}
                                  >
                                    <Search size={14} />
                                    View part
                                  </button>
                                )}
                              </div>
                            );
                          })}
                          <small>Follow your fleet’s defect reporting process. No report was sent.</small>
                        </div>
                      ) : (
                        <small className="checked-line">Six checks recorded · No flags</small>
                      ))}
                    {item.kind === "service" && <small>Next service at {milesLabel(item.next)}</small>}
                    {item.note && <p>{item.note}</p>}
                  </section>
                ))
              )}
              <button type="button" className="primary" onClick={() => changeTab("check")}>
                <ClipboardCheck size={17} />
                {unit.draft ? "Resume check" : "New pre-trip check"}
              </button>
              <small>Most recent 40 entries on this device. Export a copy to keep older records.</small>
            </>
          ) : (
            <form
              className="log-form"
              onSubmit={(e) => {
                e.preventDefault();
                submit(isChecked ? "check" : visit ? "service" : "mileage");
              }}
            >
              {isChecked ? (
                <>
                  <div className="row-title">
                    <h3>Walkaround</h3>
                    <b>
                      {marked} / {checks.length}
                    </b>
                  </div>
                  <progress aria-label="Checks recorded" value={marked} max={checks.length} />
                  <small>
                    Use while parked. This sample log cannot certify roadworthiness or replace a required
                    inspection.
                  </small>
                  <div className="checklist">
                    {checks.map((c, i) => (
                      <div key={c.name}>
                        <span>{c.name}</span>
                        {(["ok", "flag"] as const).map((v) => (
                          <button
                            key={v}
                            type="button"
                            className={`mark-${v}`}
                            aria-label={`${v === "ok" ? "OK" : "Flag"} · ${c.name}`}
                            aria-pressed={draft.results[i] === v}
                            onClick={() =>
                              edit({
                                results: draft.results.map((r, k) => (k === i ? (r === v ? "" : v) : r)),
                              })
                            }
                          >
                            {v === "ok" ? (
                              <>
                                <Check size={14} />
                                OK
                              </>
                            ) : (
                              <>
                                <Flag size={14} />
                                Flag
                              </>
                            )}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                  <label>
                    Driver notes {flags.length ? "· Required for flagged items" : "· Optional"}
                    <textarea
                      rows={2}
                      maxLength={360}
                      value={draft.note}
                      onChange={(e) => edit({ note: e.target.value })}
                      placeholder="Describe anything the fleet should review"
                    />
                  </label>
                  {flags.length > 0 && (
                    <p className="caution-msg">
                      Resolve safety concerns with your fleet before driving. Saving records them on this
                      device only.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <h3>Maintenance</h3>
                  <fieldset className="choice-rail" aria-label="Entry type">
                    <button
                      type="button"
                      aria-pressed={!visit}
                      onClick={() => {
                        setVisit(false);
                        setError("");
                      }}
                    >
                      Update mileage
                    </button>
                    <button
                      type="button"
                      aria-pressed={visit}
                      onClick={() => {
                        setVisit(true);
                        setError("");
                      }}
                    >
                      Log service
                    </button>
                  </fieldset>
                  <label>
                    Odometer (mi)
                    <input
                      type="number"
                      inputMode="numeric"
                      step={1}
                      required
                      min={unit.odometer}
                      max={9999999}
                      value={reading}
                      onChange={(e) => setReading(e.target.value)}
                    />
                  </label>
                  {visit ? (
                    <label>
                      Next service at (mi)
                      <input
                        type="number"
                        inputMode="numeric"
                        step={1}
                        required
                        min={Number(reading) + 1}
                        max={9999999}
                        value={next}
                        onChange={(e) => setNext(e.target.value)}
                      />
                    </label>
                  ) : (
                    <p className="muted-box">
                      Current service target <b>{milesLabel(unit.next)}</b>
                    </p>
                  )}
                  <label>
                    {visit ? "Service description" : "Notes · Optional"}
                    <textarea
                      rows={3}
                      maxLength={360}
                      required={visit}
                      placeholder={
                        visit ? "Service performed and work order" : "Add a note for this reading"
                      }
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                    />
                  </label>
                  <small>
                    Use sample data. Service targets are fleet examples. Confirm actual intervals with the
                    engine and chassis manuals.
                  </small>
                </>
              )}
              {error && (
                <p role="alert" className="blocked">
                  {error}
                </p>
              )}
              <button className="primary" type="submit">
                {isChecked ? "Save pre-trip check" : visit ? "Save service visit" : "Save mileage"}
              </button>
              <small>
                {isChecked ? "Your draft is kept locally until you save. " : ""}No records leave this
                browser.
              </small>
            </form>
          )}
        </div>
      </div>
    </Dialog>
  );
}
