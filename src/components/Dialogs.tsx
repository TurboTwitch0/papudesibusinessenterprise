import { Check, CreditCard, RotateCcw, Search, Truck, X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import type { DemoFleet, FleetOption, Part, Selection } from "@/mock/schema";
import { requiredRecord, truckDetails } from "@/mock/selection";
import { type DemoOrder, fitsTruck, inventory, money, quotePart } from "@/mock/simulation";
import { dollars, fitLabel, pickupLabel } from "@/mock/worklist";
import { PartPhoto } from "./Visuals";

export function Dialog({
  title,
  onClose,
  children,
  drawer = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  drawer?: boolean;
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
      className={drawer ? "dialog drawer" : "dialog"}
      ref={ref}
      aria-labelledby={id}
      onCancel={onClose}
      closedby="any"
    >
      <div className="dialog-content">
        <header className="section-head">
          <h2 id={id}>{title}</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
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
              #{t.unit_number} · {t.year} {t.make} {t.model}
            </option>
          ))}
        </select>
      </label>
      <div className="unit-summary" aria-live="polite">
        <strong>
          {unit.engine} · VIN ···{unit.vin_tail}
        </strong>
        <small>
          Fleet pre-approval up to {dollars(unit.preapproval_cents)} per eligible part. Some parts always
          require review.
        </small>
      </div>
      <label>
        Pickup hub
        <select
          name="hub_id"
          value={next.hub_id}
          onChange={(e) => setNext({ ...next, hub_id: e.target.value })}
        >
          {company.hubs.map((h) => (
            <option key={h.hub_id} value={h.hub_id}>
              {h.name}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="primary">
        <Check size={18} /> Use this truck
      </button>
      {!unchanged && (
        <small>
          Changing these details starts a new chat. Your sample orders stay with their fleet in this tab.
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
  onSelect: (part: Part) => void;
}) {
  const { truck, hub } = truckDetails(fleet, selection);
  const [query, setQuery] = useState("");
  const [availableOnly, setAvailableOnly] = useState(false);
  const term = query.toLowerCase().replace(/[^a-z0-9]/g, "");
  const filtered = fleet.parts.filter(
    (part) =>
      (!availableOnly || (fitsTruck(part, truck) && inventory(part, selection, orders).available > 0)) &&
      [part.sku, part.name, ...part.aliases].some((value) =>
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
        return (
          <button type="button" key={part.sku} onClick={() => onSelect(part)} className="catalog-item">
            <PartPhoto part={part} />
            <span>
              <strong>{part.name}</strong>
              <small>
                {part.sku} ·{" "}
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
}: {
  fleet: DemoFleet;
  onEdit: () => void;
  onReset: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  if (confirm)
    return (
      <div className="stack">
        <p>
          Clear the chat, saved items, requests and sample orders for {fleet.name} in this tab? This will
          restore this fleet’s original stock counts.
        </p>
        <button type="button" className="primary" onClick={onReset}>
          Reset this fleet
        </button>
        <button type="button" className="secondary" onClick={() => setConfirm(false)}>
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
          <small>Demo driver · {fleet.name}</small>
        </span>
      </div>
      <p>
        Ask “Which parts are fully covered?” or choose a starter question. Add a part to My orders to review
        it later. Only confirming a quote creates a sample order.
      </p>
      <p>
        All fleet data, stock, pickup times, approvals and payments are simulated. Roadside prioritizes
        pickup in the demo. No assistance is dispatched. Use only while safely parked.
      </p>
      <button type="button" className="primary" onClick={onEdit}>
        <Truck size={18} /> Change truck or fleet
      </button>
      <button type="button" className="secondary" onClick={() => setConfirm(true)}>
        <RotateCcw size={17} /> Reset local demo
      </button>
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
  return (
    <div className="stack">
      <p>
        Sample order #{order.id} · Unit #{order.unit_number} · {truckDetails(fleet, order).hub.name}
        {order.priority ? " · Priority pickup" : ""}
      </p>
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
