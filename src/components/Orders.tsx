import {
  CircleCheck,
  CircleSlash,
  Clock3,
  PackageOpen,
  ShieldCheck,
  ShoppingCart,
  Check,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { AssistantAnswer } from "@/agent/contracts";
import type { DemoFleet } from "@/mock/schema";
import { requiredRecord, truckDetails } from "@/mock/selection";
import { type DemoOrder, type DemoQuote, inventory, money, quotePart } from "@/mock/simulation";
import { dollars, hasLine, lineFor, lineKey, type OrderLine, pickupLabel } from "@/mock/worklist";
import { PartPhoto } from "./Visuals";

export function QuoteCard({
  fleet,
  quote,
  orders,
  lines,
  onAdd,
  onOrders,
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
  lines: OrderLine[];
  onAdd: (line: OrderLine) => void;
  onOrders: () => void;
  answer: AssistantAnswer;
  busy: boolean;
  onRefresh: () => void;
  onSwitchHub: (hubId: string, sku: string) => void;
  onConfirm: () => void;
  onEdit: () => void;
}) {
  const { part, fits, truck, stock, hub, rule, due, canOrder } = quote;
  const source = answer.citation;
  const line = answer.requiresHubChange ? null : lineFor(quote);
  const added = hasLine(lines, quote);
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
    }))
    .sort(
      (a, b) => Number(b.available > 0) - Number(a.available > 0) || a.express_minutes - b.express_minutes,
    );
  const blocked =
    quote.fit === "verify"
      ? "This model has more than one fitment. Ask for a VIN check before ordering."
      : !fits
        ? "This part doesn’t fit the selected truck."
        : !stock.available
          ? "No units are available at this hub."
          : !rule
            ? "No coverage rule was found. Check with your fleet manager before ordering."
            : quote.overLimit
              ? `The fleet share exceeds unit #${truck.unit_number}’s ${dollars(truck.preapproval_cents)} limit. Manager approval required.`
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
          <small>
            SKU {part.sku} · Qty 1{part.sourcing ? ` · ${part.sourcing}` : ""}
          </small>
        </div>
        <strong>{money(part.price_cents)}</strong>
      </div>
      <ul className="fit-details">
        <li className={fits ? "good" : "warning"}>
          {fits ? <CircleCheck size={16} /> : <CircleSlash size={16} />}
          {fits ? "Exact Fit ·" : quote.fit === "verify" ? "Verify VIN ·" : "Doesn’t fit"} {truck.year}{" "}
          {truck.make} {truck.model} · Unit #{truck.unit_number}
        </li>
        <li className={stock.available ? "good" : "warning"}>
          {stock.available ? <CircleCheck size={16} /> : <CircleSlash size={16} />}
          {stock.available ? `${stock.available} in stock` : "Out of stock"} · {hub.name} pickup
          {stock.held > 0 && ` (${stock.held} held for payment)`}
        </li>
      </ul>
      {stock.available > 0 && canOrder && (
        <p className={quote.priority ? "pickup-line urgent" : "pickup-line"}>
          {quote.priority ? <Zap size={16} /> : <Clock3 size={16} />}
          {quote.priority
            ? `Roadside · Priority pickup in about ${hub.express_minutes} min`
            : "Pickup today"}{" "}
          · {truck.engine}
        </p>
      )}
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
      {fits && (due !== null || answer.showLocations || !stock.available) && alternatives.length > 0 && (
        <details
          key={hub.hub_id}
          className="hub-choices"
          open={stock.available === 0 || answer.showLocations || !!quote.priority}
        >
          <summary>Other pickup locations</summary>
          {alternatives.map((other) => (
            <div key={other.hub_id}>
              <span>
                {other.name}
                <small>
                  {other.available ? `${other.available} in stock` : "Out of stock"}
                  {other.available > 0 && quote.priority && !quote.approval
                    ? ` · Priority pickup in ${other.express_minutes} min`
                    : ""}
                </small>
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
      {line && !expired && (
        <div className="quote-actions">
          {added ? (
            <button type="button" className="secondary saved-line" onClick={onOrders}>
              <Check size={17} /> {line.action === "saved" ? "Added" : "Pending review"} · My orders
            </button>
          ) : (
            <button
              className={canOrder ? "secondary" : "primary"}
              type="button"
              onClick={() => onAdd(line)}
              disabled={busy}
            >
              {line.action === "saved" ? (
                <>
                  <ShoppingCart size={17} />
                  Add to Order
                </>
              ) : line.action === "approval" ? (
                "Request approval"
              ) : (
                "Request VIN check"
              )}
            </button>
          )}
          {canOrder && due !== null && (
            <button type="button" className="primary" disabled={busy || !answer.proof} onClick={onConfirm}>
              {due === 0 ? "Confirm fleet order" : `Confirm order · ${money(due)} due`}
            </button>
          )}
        </div>
      )}
      {added && line && (
        <small role="status">
          {line.action === "saved"
            ? "Saved for review. Stock is held only after confirmation."
            : "Saved in this tab for a simulated fleet review. No message was sent."}
        </small>
      )}
      {(quote.fit === "incompatible" || !stock.available) && (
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
      {order.priority && !cancelled && (
        <p className="pickup-line urgent">
          <Zap size={15} />
          Roadside · Priority pickup in about {hub.express_minutes} min{pending ? " after payment" : ""}
        </p>
      )}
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
  lines,
  onReview,
  onRemove,
  status,
  onCheckout,
  onFind,
}: Omit<ReceiptProps, "order"> & {
  orders: DemoOrder[];
  lines: OrderLine[];
  status: string;
  onReview: (line: OrderLine) => void;
  onRemove: (line: OrderLine) => void;
  onFind: () => void;
}) {
  return (
    <section className="panel history" aria-label="My orders">
      <div className="section-head">
        <h1>My orders</h1>
        <span>{fleet.name}</span>
      </div>
      {status && (
        <div className="request-status" role="status">
          {status}
        </div>
      )}
      {lines.length > 0 && (
        <div className="order-list worklist">
          <h2>
            Items to review{" "}
            <span>{lines.filter((l) => l.action !== "saved").length} pending approval or VIN check</span>
          </h2>
          {lines.map((item) => {
            const q = requiredRecord(quotePart(fleet, item.context, item.sku, orders));
            const submitted = item.action !== "saved";
            return (
              <article className="receipt" key={lineKey(item.context, item.sku)}>
                <header>
                  <span className={submitted ? "warning" : "good"}>
                    <Clock3 size={16} />
                    {item.action === "vin"
                      ? "VIN check pending"
                      : submitted
                        ? "Pending approval"
                        : "Added to order"}
                  </span>
                  <small>Unit #{q.unit_number}</small>
                </header>
                <div className="product-line">
                  <PartPhoto part={q.part} />
                  <div>
                    <h3>{q.part.name}</h3>
                    <small>{q.part.sku} · Qty 1</small>
                  </div>
                  <strong>{money(q.part.price_cents)}</strong>
                </div>
                <p>
                  {q.hub.name} · {q.priority ? "Roadside · " : ""}
                  {pickupLabel(q)}
                </p>
                <p>
                  {submitted
                    ? "Simulated request only. No stock held or message sent."
                    : q.due !== null
                      ? `You pay ${money(q.due)}. Review the latest quote before confirming.`
                      : "A new quote is required."}
                </p>
                <div className="line-actions">
                  <button
                    type="button"
                    className="secondary"
                    disabled={!!status}
                    onClick={() => onRemove(item)}
                  >
                    {submitted ? "Withdraw request" : "Remove"}
                  </button>
                  <button
                    type="button"
                    className="primary"
                    disabled={!!status}
                    onClick={() => onReview(item)}
                  >
                    {submitted ? "View details" : "Review order"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {orders.length === 0 && lines.length === 0 ? (
        <div className="empty">
          <PackageOpen size={38} strokeWidth={1.6} />
          <h2>No orders yet</h2>
          <p>Save a quote, request a fleet review or confirm a sample order to see it here.</p>
          <button type="button" className="primary" onClick={onFind}>
            Find a part
          </button>
        </div>
      ) : orders.length > 0 ? (
        <div className="order-list">
          <h2>Order history</h2>
          {orders
            .slice()
            .reverse()
            .map((order) => (
              <Receipt key={order.id} fleet={fleet} order={order} onCheckout={onCheckout} />
            ))}
        </div>
      ) : null}
    </section>
  );
}
