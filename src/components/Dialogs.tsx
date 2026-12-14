import { Check, CreditCard, RotateCcw, Search, Truck, X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { compact, referenceCodes, searchableNames } from "@/mock/catalog";
import type { DemoFleet, FleetOption, Part, Selection } from "@/mock/schema";
import { requiredRecord, truckDetails } from "@/mock/selection";
import { type DemoOrder, fitsTruck, inventory, money, quotePart } from "@/mock/simulation";
import { city, dollars, fitLabel, pickupLabel } from "@/mock/worklist";
import { PartPhoto } from "./Visuals";

export function Dialog({
  title,
  onClose,
  children,
  drawer = false,
  variant = "",
  locked = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  drawer?: boolean;
  variant?: string;
  locked?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      className={`${drawer ? "dialog drawer" : "dialog"} ${variant}`}
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        if (locked) {
          e.preventDefault();
          return;
        }
        onClose();
      }}
      closedby={locked ? "none" : "any"}
    >
      <div className="dialog-content">
        <header className="section-head">
          <h2 id={id}>{title}</h2>
          <button
            type="button"
            className="icon-button"
            aria-label="Close"
            disabled={locked}
            onClick={onClose}
          >
            <X size={21} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function TruckForm({
  directory,
  selection,
  onClose,
  onApply,
}: {
  directory: FleetOption[];
  selection: Selection;
  onClose: () => void;
  onApply: (next: Selection) => void;
}) {
  const [next, setNext] = useState(selection);
  const company = requiredRecord(directory.find((c) => c.company_id === next.company_id));
  const unit = requiredRecord(company.trucks.find((t) => t.unit_number === next.unit_number));
  const hub = requiredRecord(company.hubs.find((h) => h.hub_id === next.hub_id));
  const unchanged = Object.keys(next).every((field) => {
    const key = field as keyof Selection;
    return next[key] === selection[key];
  });

  return (
    <form
      action="/"
      method="get"
      className="truck-form"
      onSubmit={(event) => {
        if (unchanged) {
          event.preventDefault();
          onClose();
        } else if (next.company_id === selection.company_id) {
          event.preventDefault();
          onApply(next);
        }
      }}
    >
      <p>Select a unit to load its engine, pickup hub and fleet rules.</p>
      {selection.priority && <input type="hidden" name="priority" value={selection.priority} />}
      <label>
        Fleet company
        <select
          name="company_id"
          value={next.company_id}
          onChange={(event) => {
            const fleet = directory.find((c) => c.company_id === event.target.value);
            if (!fleet) return;
            setNext({
              company_id: fleet.company_id,
              unit_number: fleet.trucks[0].unit_number,
              hub_id: fleet.trucks[0].home_hub,
              ...(selection.priority ? { priority: selection.priority } : {}),
            });
          }}
        >
          {directory.map((c) => (
            <option key={c.company_id} value={c.company_id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Truck and unit
        <select
          name="unit_number"
          value={next.unit_number}
          onChange={(e) => {
            const unit = requiredRecord(company.trucks.find((t) => t.unit_number === e.target.value));
            setNext({ ...next, unit_number: unit.unit_number, hub_id: unit.home_hub });
          }}
        >
          {company.trucks.map((t) => (
            <option key={t.unit_number} value={t.unit_number}>
              #{t.unit_number} · {t.year} {t.make} {t.model} ·{" "}
              {city(requiredRecord(company.hubs.find((h) => h.hub_id === t.home_hub)))}
            </option>
          ))}
        </select>
      </label>
      <div className="unit-summary" aria-live="polite">
        <strong>
          {unit.engine} · VIN ···{unit.vin_tail}
        </strong>
        <small>
          {unit.preapproval_cents
            ? `Fleet pre-approval up to ${dollars(unit.preapproval_cents)} per eligible part.`
            : "Manager approval required for every order."}
        </small>
      </div>
      <label>
        Pickup hub
        <select
          name="hub_id"
          value={next.hub_id}
          onChange={(e) => setNext({ ...next, hub_id: e.target.value })}
        >
          {[...company.hubs]
            .sort((a, b) => a.name.localeCompare(b.name, "en-US"))
            .map((h) => (
              <option key={h.hub_id} value={h.hub_id}>
                {h.name}
              </option>
            ))}
        </select>
      </label>
      <div className="hub-summary" aria-live="polite">
        <strong>{city(hub)} Distribution Hub</strong>
        <small>
          {hub.address} · {hub.name} · {hub.pickup_minutes} min pickup
        </small>
      </div>
      <button type="submit" className="primary">
        <Check size={18} /> Use this truck
      </button>
      {!unchanged && (
        <small>
          Changing these details starts a new chat. Orders stay with the selected fleet on this device.
        </small>
      )}
    </form>
  );
}

export function Catalog({
  fleet,
  selection,
  orders,
  onSelect,
}: {
  fleet: DemoFleet;
  selection: Selection;
  orders: DemoOrder[];
  onSelect: (part: Part, reference?: string) => void;
}) {
  const { truck, hub } = truckDetails(fleet, selection);
  const [query, setQuery] = useState("");
  const [availableOnly, setAvailableOnly] = useState(false);
  const term = query.toLowerCase().replace(/[^a-z0-9]/g, "");
  const filtered = fleet.parts.filter(
    (part) =>
      (!availableOnly || (fitsTruck(part, truck) && inventory(part, selection, orders).available > 0)) &&
      searchableNames(part).some((value) =>
        value
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "")
          .includes(term),
      ),
  );
  return (
    <div className="catalog-list">
      <p>
        {fleet.name} · Unit #{truck.unit_number} · {hub.name}
        <small>
          {hub.address} · {hub.pickup_minutes} min pickup
        </small>
      </p>
      <div className="catalog-filters">
        <label className="catalog-search">
          <Search size={18} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by part name or SKU"
            aria-label="Search catalog"
            type="search"
            maxLength={80}
            autoComplete="off"
          />
        </label>
        <div>
          <label className="filter-toggle">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => setAvailableOnly(e.target.checked)}
            />
            Fits and in stock
          </label>
          <small role="status">
            {filtered.length} {filtered.length === 1 ? "part" : "parts"}
          </small>
        </div>
      </div>
      {!filtered.length && (
        <div className="no-parts">
          <p>No matching parts for this search.</p>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setQuery("");
              setAvailableOnly(false);
            }}
          >
            Clear filters
          </button>
        </div>
      )}
      {filtered.map((part) => {
        const { available } = inventory(part, selection, orders);
        const q = requiredRecord(quotePart(fleet, selection, part.sku, orders));
        const reference =
          referenceCodes(part).find((code) => compact(code) === term) ??
          (part.reference && compact(part.reference.description) === term
            ? part.reference.code
            : undefined);
        return (
          <button
            type="button"
            key={part.sku}
            onClick={() => onSelect(part, reference)}
            className="catalog-item"
          >
            <PartPhoto part={part} />
            <span>
              <strong>{part.name}</strong>
              {reference && <small className="warning">{reference} · Check replacement reference</small>}
              <small>
                {part.brand} · {part.sku} ·{" "}
                {q.fits ? (available > 0 ? `${available} in stock` : "Out of stock") : fitLabel(q)}
              </small>
              <small>
                {q.fit === "verify"
                  ? "Request a VIN check"
                  : !q.fits
                    ? "Check another truck"
                    : !available
                      ? "Check other hubs"
                      : q.approval
                        ? "Manager approval"
                        : pickupLabel(q)}
              </small>
            </span>
            <b>{money(part.price_cents)}</b>
          </button>
        );
      })}
    </div>
  );
}

export function DemoSettings({
  fleet,
  onEdit,
  onReset,
  onArchive,
  canArchive,
}: {
  fleet: DemoFleet;
  onEdit: () => void;
  onReset: () => void;
  onArchive: () => void;
  canArchive: boolean;
}) {
  const [confirm, setConfirm] = useState<"reset" | "archive" | null>(null);
  if (confirm)
    return (
      <div className="stack">
        <p>
          {confirm === "reset"
            ? `Clear saved parts, requests, orders, archives, service logs, trip plans and favorites for ${fleet.name} on this device? This restores the original stock counts.`
            : "Move current orders to read-only history? This starts a fresh session and releases local stock holds. The archive keeps the most recent 500 records."}
        </p>
        <button type="button" className="primary" onClick={confirm === "reset" ? onReset : onArchive}>
          {confirm === "reset" ? "Reset this fleet" : "Archive and start fresh"}
        </button>
        <button type="button" className="secondary" onClick={() => setConfirm(null)}>
          Keep my orders
        </button>
      </div>
    );
  return (
    <div className="stack">
      <div className="demo-profile">
        <span className="avatar">JD</span>
        <span>
          <strong>Jordan Davis</strong>
          <small>Driver · {fleet.name}</small>
        </span>
      </div>
      <p>
        <strong>Fleet manager</strong> · {fleet.manager}
      </p>
      <p>
        Orders and stock sync across tabs on this device. Fleet data, warehouse stock and service terms are
        examples. No real orders, charges, dispatches or messages. Use only while parked.
      </p>
      <button type="button" className="primary" onClick={onEdit}>
        <Truck size={18} /> Change truck or fleet
      </button>
      {canArchive && (
        <button type="button" className="secondary" onClick={() => setConfirm("archive")}>
          Archive current session
        </button>
      )}
      <button type="button" className="secondary" onClick={() => setConfirm("reset")}>
        <RotateCcw size={17} /> Reset Demo Data
      </button>
      <small className="profile-links">
        <a href="/map-notices.txt" rel="noopener noreferrer" target="_blank">
          Map credits
        </a>
        <a
          href="https://github.com/TurboTwitch0/papudesibusinessenterprise"
          rel="noopener noreferrer"
          target="_blank"
        >
          GitHub repository
        </a>
      </small>
    </div>
  );
}

export function MockCheckout({
  fleet,
  order,
  onPay,
  onCancel,
}: {
  fleet: DemoFleet;
  order: DemoOrder;
  onPay: () => void;
  onCancel: () => void;
}) {
  const part = requiredRecord(fleet.parts.find((p) => p.sku === order.sku));
  if (order.driver_cents === null) return null;
  return (
    <div className="stack">
      <p>
        Sample order #{order.id} · Unit #{order.unit_number} · {truckDetails(fleet, order).hub.name}
        {order.priority ? " · Emergency courier" : ""}
      </p>
      {order.po && <small>Work Order / PO # {order.po}</small>}
      <div className="checkout-item">
        <PartPhoto part={part} />
        <strong>{part.name}</strong>
        <b>{money(order.total_cents)}</b>
      </div>
      <dl className="totals">
        <div>
          <dt>Fleet share</dt>
          <dd>{money(order.total_cents - order.driver_cents)}</dd>
        </div>
        <div>
          <dt>Your share</dt>
          <dd>{money(order.driver_cents)}</dd>
        </div>
      </dl>
      <p className="demo-note">
        No card is needed. This simulates a successful payment without charging anyone.
      </p>
      <button type="button" className="primary" onClick={onPay}>
        <CreditCard size={19} /> Simulate payment of {money(order.driver_cents)}
      </button>
      <button type="button" className="secondary" onClick={onCancel}>
        Cancel draft
      </button>
      <small>Close this window to keep the draft and finish later in My orders.</small>
    </div>
  );
}
