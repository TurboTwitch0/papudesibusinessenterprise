import {
  Archive,
  ArrowUpRight,
  Check,
  CircleCheck,
  CircleSlash,
  Clock3,
  FileText,
  MapPin,
  Navigation,
  PackageOpen,
  Printer,
  Search,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { useState } from "react";
import type { DemoFleet, Hub } from "@/mock/schema";
import { requiredRecord, truckDetails } from "@/mock/selection";
import { type DemoOrder, isReview, money, quotePart } from "@/mock/simulation";
import { city, lineKey, type OrderLine, pickupLabel } from "@/mock/worklist";
import { Breakdown, ProductLine } from "./Commercial";

export function statusOf(order: DemoOrder, fleet: DemoFleet) {
  if (order.status === "review") return `Pending Fleet Manager · ${fleet.manager}`;
  if (order.status === "pending") return "Payment pending";
  if (order.status === "cancelled") return isReview(order) ? "Request withdrawn" : "Draft cancelled";
  return order.priority ? "Approved · Courier dispatched" : "Approved · Ready for Pickup";
}
function stamp(at: number, hub: Hub, brief = false) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: hub.timezone,
    ...(!brief ? { month: "short", day: "numeric", year: "numeric" } : {}),
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(at);
}
function State({ order, fleet }: { order: DemoOrder; fleet: DemoFleet }) {
  const ok = order.status === "confirmed",
    cancelled = order.status === "cancelled";
  const Icon = ok ? CircleCheck : cancelled ? CircleSlash : Clock3;
  return (
    <span className={ok ? "good" : cancelled ? "cancelled" : "warning"}>
      <Icon size={17} />
      {statusOf(order, fleet)}
    </span>
  );
}
function Timeline({ order, hub }: { order: DemoOrder; hub: Hub }) {
  const approved = order.status === "confirmed",
    cancelled = order.status === "cancelled",
    review = isReview(order);
  const steps = [
    { text: review ? "Requested" : "Submitted", at: order.created_at },
    {
      text: cancelled
        ? review
          ? "Withdrawn"
          : "Cancelled"
        : review
          ? "Fleet review"
          : order.tag === "driver-share"
            ? approved
              ? "Paid"
              : "Payment due"
            : "Approved",
      at: approved || cancelled ? order.updated_at : null,
    },
    {
      text: cancelled ? "Closed" : review ? "Decision" : order.priority ? "Courier" : "Pickup",
      at: approved || cancelled ? order.updated_at : null,
    },
  ];
  return (
    <ol className="timeline" aria-label="Status timeline">
      {steps.map((s, i) => (
        <li
          key={s.text}
          className={s.at ? (cancelled && i > 0 ? "stopped" : "complete") : i === 1 ? "current-step" : ""}
        >
          <span>{s.at ? <Check size={11} /> : null}</span>
          <b>{s.text}</b>
          <small>{s.at ? stamp(s.at, hub, true) : i === 1 ? "Pending" : "Waiting"}</small>
        </li>
      ))}
    </ol>
  );
}
function Fulfillment({
  order,
  hub,
  full = false,
  archived = false,
}: {
  order: DemoOrder;
  hub: Hub;
  full?: boolean;
  archived?: boolean;
}) {
  const ready = order.status === "confirmed" && !archived;
  if (order.status === "cancelled")
    return (
      <small>
        {isReview(order)
          ? "Approval request closed. No stock held."
          : "Inventory hold released. No payment made."}
      </small>
    );
  return (
    <div className={order.priority ? "order-route courier" : "order-route"}>
      {order.priority ? <Navigation size={17} /> : <MapPin size={17} />}
      <div>
        <b>
          {order.priority
            ? `Emergency courier · ${hub.express_minutes} min ETA`
            : `${city(hub)} Distribution Hub`}
        </b>
        <small>{order.priority ? order.destination : `${hub.address} · ${hub.name}`}</small>
        {full && (
          <small>
            {order.priority
              ? `From ${hub.name} · ${money(order.rush_cents)} rush fee. ${ready ? `Estimated arrival ${stamp(order.updated_at + hub.express_minutes * 60000, hub, true)}` : "ETA starts after release."}`
              : `Allow ${hub.pickup_minutes} min for preparation. ${hub.instructions}`}
          </small>
        )}
      </div>
      {ready && order.pickup_code && (
        <span className="pickup-code">
          <small>Pickup code</small>
          <strong>{order.pickup_code}</strong>
        </span>
      )}
    </div>
  );
}

type ReceiptProps = {
  fleet: DemoFleet;
  order: DemoOrder;
  onCheckout: (order: DemoOrder) => void;
  onDocument: (order: DemoOrder, archived?: boolean) => void;
  archived?: boolean;
  busy?: boolean;
};
export function Receipt({ fleet, order, onCheckout, onDocument, archived = false, busy }: ReceiptProps) {
  const part = requiredRecord(fleet.parts.find((p) => p.sku === order.sku));
  const { hub } = truckDetails(fleet, order);
  const pending = order.status === "pending";
  return (
    <article className="receipt order-card" aria-label={`Order #${order.id}`}>
      <header>
        {archived ? (
          <span className="cancelled">
            <Archive size={16} />
            Archived
          </span>
        ) : (
          <State order={order} fleet={fleet} />
        )}
        <small>#{order.id}</small>
      </header>
      <ProductLine part={part} price={order.total_cents} />
      <div className="order-caption">
        <strong>Unit #{order.unit_number}</strong>
        {order.po && <span>PO {order.po}</span>}
        <small>{stamp(order.created_at, hub)}</small>
      </div>
      <Timeline order={order} hub={hub} />
      <Fulfillment order={order} hub={hub} archived={archived} />
      <p>
        {archived
          ? "Read-only copy from a previous session."
          : order.status === "review"
            ? `${order.tag === "exception" ? "Policy exception" : "Approval request"} · No stock held or messages sent.`
            : order.status === "cancelled"
              ? "No charge."
              : pending
                ? `Your share is ${money(order.driver_cents ?? 0)}. One item is on hold.`
                : order.tag === "fleet-covered"
                  ? "Fully fleet-covered · You paid $0.00"
                  : `Simulated payment of ${money(order.driver_cents ?? 0)} received.`}
      </p>
      <div className="line-actions">
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={() => onDocument(order, archived)}
        >
          <FileText size={16} />
          {isReview(order)
            ? "View request"
            : order.status === "confirmed"
              ? "View invoice"
              : "View summary"}
          <ArrowUpRight size={14} />
        </button>
        {pending && !archived && (
          <button type="button" className="primary" disabled={busy} onClick={() => onCheckout(order)}>
            Resume payment
          </button>
        )}
      </div>
    </article>
  );
}

export function OrderDocument({
  fleet,
  order,
  archived = false,
  busy,
  onWithdraw,
  onOrders,
  onCheckout,
  error,
}: Omit<ReceiptProps, "onDocument"> & {
  onWithdraw: (order: DemoOrder) => void;
  onOrders: () => void;
  error: string;
}) {
  const [confirm, setConfirm] = useState(false);
  const q = requiredRecord(quotePart(fleet, order, order.sku, []));
  const review = isReview(order);
  const settled = order.status === "confirmed";
  const title = review
    ? order.tag === "exception"
      ? "Policy exception"
      : "Approval request"
    : settled
      ? "Invoice"
      : "Order summary";
  return (
    <section className="order-document">
      <div className="order-masthead">
        <div>
          <span className="doc-kicker">OrbitTrucks · {fleet.name}</span>
          <h3>
            {title} #{order.id}
          </h3>
          <small>
            {stamp(order.created_at, q.hub)} · {archived ? "Archive · " : ""}USD
          </small>
        </div>
        <State order={order} fleet={fleet} />
      </div>
      <div className="doc-meta">
        <div>
          <Truck size={18} />
          <div>
            <b>
              Unit #{q.unit_number} · {q.truck.year} {q.truck.make} {q.truck.model}
            </b>
            <small>
              VIN {q.truck.vin} · {q.truck.engine}
            </small>
          </div>
        </div>
        <div>
          <FileText size={18} />
          <span>
            Work Order / PO # <b>{order.po ?? "Unassigned"}</b>
          </span>
        </div>
      </div>
      <ProductLine part={q.part} />
      <Timeline order={order} hub={q.hub} />
      <Fulfillment order={order} hub={q.hub} full archived={archived} />
      <div className="doc-policy">
        <b>
          <ShieldCheck size={16} />
          {fleet.name} · {fleet.policy.document_id} §{q.rule?.section}
        </b>
        <p>{q.rule?.text}</p>
        {review && (
          <small>
            {order.status === "review"
              ? `Awaiting ${fleet.manager}’s review. No stock reserved.`
              : "Request closed."}{" "}
            No message sent or payment collected.
          </small>
        )}
      </div>
      <Breakdown
        total={order.total_cents}
        core={order.core_cents}
        rush={order.rush_cents}
        due={order.driver_cents}
        driverLabel={
          order.status === "cancelled" ? "Original driver quote" : settled ? "You paid" : "Your share"
        }
        deductible={q.rule?.coverage.kind === "deductible"}
      />
      <small>
        Simulation · No real order, charge, fleet request or courier dispatch. This document is for testing
        only.
      </small>
      <div className="document-actions no-print">
        {error && (
          <p className="blocked" role="alert">
            {error}
          </p>
        )}
        {order.status === "pending" && !archived && (
          <button type="button" disabled={busy} className="primary" onClick={() => onCheckout(order)}>
            Resume payment
          </button>
        )}
        <button
          type="button"
          className={order.status === "pending" ? "secondary" : "primary"}
          onClick={() => window.print()}
          disabled={busy}
        >
          <Printer size={17} />
          {settled ? "Print invoice" : "Print summary"}
        </button>
        <button type="button" className="secondary" disabled={busy} onClick={onOrders}>
          My orders
        </button>
        {!archived && order.status === "review" && (
          <button
            className="text-button"
            type="button"
            disabled={busy}
            onClick={() => (confirm ? onWithdraw(order) : setConfirm(true))}
          >
            {confirm ? "Confirm withdrawal" : "Withdraw request"}
          </button>
        )}
      </div>
    </section>
  );
}

export function OrderHistory({
  fleet,
  orders,
  archived,
  lines,
  onRemove,
  onReview,
  status,
  onCheckout,
  onDocument,
  onFind,
}: {
  fleet: DemoFleet;
  orders: DemoOrder[];
  archived: DemoOrder[];
  lines: OrderLine[];
  onRemove: (line: OrderLine) => void;
  onReview: (line: OrderLine) => void;
  status: string;
  onCheckout: ReceiptProps["onCheckout"];
  onDocument: ReceiptProps["onDocument"];
  onFind: () => void;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const all = [...orders, ...archived].sort((a, b) => b.created_at - a.created_at);
  const shown = all.filter((o) => {
    const part = fleet.parts.find((p) => p.sku === o.sku);
    const visible =
      filter === "all" || (archived.includes(o) ? filter === "archived" : o.status === filter);
    return (
      visible &&
      [o.id, o.unit_number, o.po, o.sku, part?.name, part?.brand, o.pickup_code]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().replace(/^#/, "").toLowerCase())
    );
  });
  return (
    <section className="panel history" aria-label="My orders">
      <div className="section-head">
        <h1>My orders</h1>
        <span>{fleet.name}</span>
      </div>
      {status && (
        <div role="status" className="request-status">
          {status}
        </div>
      )}
      {lines.length > 0 && (
        <div className="order-list worklist">
          <h2>
            Items to review <span>{lines.length} saved</span>
          </h2>
          {lines.map((item) => {
            const q = requiredRecord(quotePart(fleet, item.context, item.sku, orders));
            const vin = item.action === "vin";
            return (
              <article className="receipt" key={lineKey(item.context, item.sku)}>
                <header>
                  <span className={vin ? "warning" : "good"}>
                    <Clock3 size={16} />
                    {vin ? "VIN check pending" : "Added to order"}
                  </span>
                  <small>Unit #{q.unit_number}</small>
                </header>
                <ProductLine part={q.part} price={q.total} />
                <p>
                  {q.hub.name} · {q.priority ? "Roadside · " : ""}
                  {pickupLabel(q)}
                </p>
                <p>
                  {vin
                    ? "Simulated VIN request. No stock held or message sent."
                    : q.due !== null
                      ? `You pay ${money(q.due)}. Review the latest quote before confirming.`
                      : "Submit for manager approval to proceed."}
                </p>
                <div className="line-actions">
                  <button
                    type="button"
                    className="secondary"
                    disabled={!!status}
                    onClick={() => onRemove(item)}
                  >
                    {vin ? "Withdraw request" : "Remove"}
                  </button>
                  <button
                    type="button"
                    className="primary"
                    disabled={!!status}
                    onClick={() => onReview(item)}
                  >
                    {vin ? "View details" : "Review order"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {!all.length && !lines.length ? (
        <div className="empty">
          <PackageOpen size={38} strokeWidth={1.6} />
          <h2>No orders yet</h2>
          <p>Save a part, request a fleet review or confirm an order to see it here.</p>
          <button type="button" className="primary" onClick={onFind}>
            Find a part
          </button>
        </div>
      ) : (
        all.length > 0 && (
          <>
            <div className="history-heading">
              <h2>Order history</h2>
              <div className="history-filters">
                <label className="catalog-search">
                  <Search size={17} />
                  <input
                    type="search"
                    aria-label="Search order history"
                    placeholder="PO, order, unit or SKU"
                    maxLength={80}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
                <select
                  aria-label="Order status"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="all">All statuses</option>
                  <option value="confirmed">Approved</option>
                  <option value="review">Pending approval</option>
                  <option value="pending">Payment pending</option>
                  <option value="cancelled">Cancelled / withdrawn</option>
                  {archived.length > 0 && <option value="archived">Archived</option>}
                </select>
              </div>
            </div>
            <div className="order-list">
              {shown.map((order) => (
                <Receipt
                  key={order.id}
                  order={order}
                  fleet={fleet}
                  archived={archived.includes(order)}
                  busy={!!status}
                  onDocument={onDocument}
                  onCheckout={onCheckout}
                />
              ))}
            </div>
            {shown.length === 0 && (
              <div className="empty">
                <p>No matching orders.</p>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    setSearch("");
                    setFilter("all");
                  }}
                >
                  Clear filters
                </button>
              </div>
            )}
          </>
        )
      )}
    </section>
  );
}
