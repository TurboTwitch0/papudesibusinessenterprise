import { CircleCheck, CircleSlash, Clock3, PackageOpen, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import type { AssistantAnswer } from "@/agent/contracts";
import type { DemoFleet } from "@/mock/schema";
import { requiredRecord, truckDetails } from "@/mock/selection";
import { type DemoOrder, type DemoQuote, inventory, money } from "@/mock/simulation";
import { PartPhoto } from "./Visuals";

export function QuoteCard({
  fleet,
  quote,
  orders,
  answer,
  busy,
  onRefresh,
  onSwitchHub,
  onConfirm,
  onEdit,
}: {
  fleet: DemoFleet;
  quote: DemoQuote;
  orders: DemoOrder[];
  answer: AssistantAnswer;
  busy: boolean;
  onRefresh: () => void;
  onSwitchHub: (hubId: string, sku: string) => void;
  onConfirm: () => void;
  onEdit: () => void;
}) {
  const { part, fits, truck, stock, hub, rule, due, canOrder } = quote;
  const source = answer.citation;
  const expires = answer.proof?.expires_at;
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (!expires) return;
    const handle = window.setTimeout(() => setExpired(true), Math.max(0, expires - Date.now()));
    return () => window.clearTimeout(handle);
  }, [expires]);
  const alternatives = fleet.hubs
    .filter((h) => h.hub_id !== hub.hub_id)
    .map((h) => ({
      ...h,
      available: inventory(
        part,
        { company_id: quote.company_id, unit_number: quote.unit_number, hub_id: h.hub_id },
        orders,
      ).available,
    }));
  const blocked = !fits
    ? "This part doesn’t fit the selected truck."
    : !stock.available
      ? "No units are available at this hub."
      : !rule
        ? "No coverage rule was found. Check with your fleet manager before ordering."
        : due === null
          ? "Fleet manager approval required. Ordering is on hold."
          : null;

  return (
    <section className="quote" aria-label="Part quote">
      {answer.message && <p className="blocked">{answer.message}</p>}
      <div className="product-line">
        <PartPhoto part={part} />
        <div>
          <h3>{part.name}</h3>
          <small>SKU {part.sku} · Qty 1</small>
        </div>
        <strong>{money(part.price_cents)}</strong>
      </div>
      <ul className="fit-details">
        <li className={fits ? "good" : "warning"}>
          {fits ? <CircleCheck size={16} /> : <CircleSlash size={16} />}
          {fits ? "Fits" : "Doesn’t fit"} {truck.year} {truck.make} {truck.model} · Unit #
          {truck.unit_number}
        </li>
        <li className={stock.available ? "good" : "warning"}>
          {stock.available ? <CircleCheck size={16} /> : <CircleSlash size={16} />}
          {stock.available ? `${stock.available} in stock` : "Out of stock"} · {hub.name} pickup
          {stock.held > 0 && ` (${stock.held} held for payment)`}
        </li>
      </ul>
      {fits && rule && source && (
        <div className="policy-box">
          <strong>
            <ShieldCheck size={17} /> {fleet.name} coverage
          </strong>
          <p>{source.excerpt}</p>
          <small>
            {source.document_id} · v{source.version} · §{source.section}
          </small>
          {answer.showPolicy && (
            <small>
              {source.title} · {source.format === "pdf" ? "PDF" : "Markdown"}
            </small>
          )}
        </div>
      )}
      {fits && (
        <dl className="totals">
          <div>
            <dt>Part total</dt>
            <dd>{money(part.price_cents)}</dd>
          </div>
          {due !== null && (
            <div>
              <dt>Fleet pays</dt>
              <dd>{money(part.price_cents - due)}</dd>
            </div>
          )}
          <div>
            <dt>You pay</dt>
            <dd>{due !== null ? money(due) : "Pending review"}</dd>
          </div>
        </dl>
      )}
      {blocked && <p className="blocked">{blocked}</p>}
      {fits && (due !== null || answer.showLocations) && alternatives.length > 0 && (
        <details
          key={hub.hub_id}
          className="hub-choices"
          open={stock.available === 0 || answer.showLocations}
        >
          <summary>Other pickup locations</summary>
          {alternatives.map((other) => (
            <div key={other.hub_id}>
              <span>
                {other.name}
                <small>{other.available ? `${other.available} in stock` : "Out of stock"}</small>
              </span>
              {other.available > 0 && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => onSwitchHub(other.hub_id, part.sku)}
                >
                  Use {other.name.split(",")[0]}
                </button>
              )}
            </div>
          ))}
        </details>
      )}
      {canOrder && expired && (
        <>
          <p className="blocked" role="status">
            This quote expired. Check the price and stock again before confirming.
          </p>
          <button type="button" className="secondary" disabled={busy} onClick={onRefresh}>
            Refresh quote
          </button>
        </>
      )}
      {canOrder && due !== null && !expired && (
        <button type="button" className="primary" disabled={busy || !answer.proof} onClick={onConfirm}>
          {due === 0 ? "Confirm fleet order" : `Confirm order · ${money(due)} due`}
        </button>
      )}
      {(!fits || !stock.available) && (
        <button type="button" className="secondary" onClick={onEdit}>
          Change truck or hub
        </button>
      )}
    </section>
  );
}

type ReceiptProps = {
  fleet: DemoFleet;
  order: DemoOrder;
  onCheckout: (order: DemoOrder) => void;
};

export function Receipt({ fleet, order, onCheckout }: ReceiptProps) {
  const part = requiredRecord(fleet.parts.find((p) => p.sku === order.sku));
  const { hub } = truckDetails(fleet, order);
  const pending = order.status === "pending";
  const cancelled = order.status === "cancelled";
  return (
    <article className="receipt">
      <header>
        <span className={pending ? "warning" : cancelled ? "cancelled" : "good"}>
          {pending ? (
            <Clock3 size={17} />
          ) : cancelled ? (
            <CircleSlash size={17} />
          ) : (
            <CircleCheck size={17} />
          )}
          {pending ? "Payment pending" : cancelled ? "Draft cancelled" : "Order confirmed"}
        </span>
        <small>#{order.id}</small>
      </header>
      <div className="product-line">
        <PartPhoto part={part} />
        <div>
          <h3>{part.name}</h3>
          <small>{part.sku} · Qty 1</small>
        </div>
        <strong>{money(order.total_cents)}</strong>
      </div>
      <p>
        {fleet.name} · Unit #{order.unit_number} · {hub.name} pickup
      </p>
      <p>
        {pending
          ? `Your share is ${money(order.driver_cents)}. One item is on hold.`
          : cancelled
            ? "Your hold was released. No payment was made."
            : order.tag === "fleet-covered"
              ? "Fully fleet-covered · You paid $0.00"
              : `Simulated payment of ${money(order.driver_cents)} received.`}
      </p>
      {pending && (
        <button type="button" className="primary" onClick={() => onCheckout(order)}>
          Resume payment
        </button>
      )}
    </article>
  );
}

export function OrderHistory({
  fleet,
  orders,
  onCheckout,
  onFind,
}: Omit<ReceiptProps, "order"> & {
  orders: DemoOrder[];
  onFind: () => void;
}) {
  return (
    <section className="panel history" aria-label="My orders">
      <div className="section-head">
        <h1>My orders</h1>
        <span>{fleet.name}</span>
      </div>
      {orders.length === 0 ? (
        <div className="empty">
          <PackageOpen size={38} strokeWidth={1.6} />
          <h2>No orders yet</h2>
          <p>Sample orders for this fleet will appear here after you confirm a quote.</p>
          <button type="button" className="primary" onClick={onFind}>
            Find a part
          </button>
        </div>
      ) : (
        <div className="order-list">
          {orders
            .slice()
            .reverse()
            .map((order) => (
              <Receipt key={order.id} fleet={fleet} order={order} onCheckout={onCheckout} />
            ))}
        </div>
      )}
    </section>
  );
}
