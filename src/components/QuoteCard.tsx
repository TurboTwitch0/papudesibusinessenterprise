import { ArrowUpRight, Check, Clock3, ShieldCheck, ShoppingCart, Zap } from "lucide-react";
import type { AssistantAnswer } from "@/agent/contracts";
import type { DemoFleet, Part } from "@/mock/schema";
import { type DemoOrder, type DemoQuote, inventory, money } from "@/mock/simulation";
import { alternateHubs, city, dollars, hasLine, lineFor, type OrderLine } from "@/mock/worklist";
import { Alternatives, Breakdown, PartDetails, ProductLine, useExpiry, revealDetails } from "./Commercial";
import { FitBadge } from "./PartCards";

export function QuoteCard({
  fleet,
  quote: q,
  orders,
  lines,
  onAdd,
  onOrders,
  answer,
  busy,
  onRefresh,
  onSwitchHub,
  onMap,
  onReview,
  onQuick,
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
  onMap: (sku: string) => void;
  onReview: () => void;
  onQuick: (part: Part) => void;
  onEdit: () => void;
}) {
  const { part, fits, stock, hub, rule, due, canOrder } = q;
  const source = answer.citation;
  const line = answer.requiresHubChange ? null : lineFor(q);
  const added = hasLine(lines, q);
  const expires = answer.proof?.expires_at ?? answer.reviewProof?.expires_at;
  const expired = useExpiry(expires);
  const stale = inventory(part, q, orders).available !== stock.available;
  const existing =
    q.approval &&
    orders.some(
      (o) =>
        o.status === "review" &&
        o.sku === part.sku &&
        o.hub_id === q.hub_id &&
        o.unit_number === q.unit_number,
    );
  const alternatives = alternateHubs(fleet, q, orders, answer.requestedHub);

  return (
    <section className="quote" aria-label="Part quote">
      <ProductLine part={part} />
      <div className="inline-facts">
        <FitBadge quote={q} />
        <span>Unit #{q.unit_number}</span>
        <span>
          {stock.available ? `${stock.available} in stock` : "Out of stock"}
          {stock.held ? ` (${stock.held} held for payment)` : ""}
        </span>
        <span>
          {city(hub)} · Bin {q.bin}
        </span>
      </div>
      {stock.available > 0 && fits && (
        <div className={q.priority ? "pickup-line urgent" : "pickup-line"}>
          {q.priority ? <Zap size={16} /> : <Clock3 size={16} />}
          {q.priority
            ? `Roadside · Courier in about ${hub.express_minutes} min`
            : `Pickup today · ${hub.address} · ${hub.pickup_minutes} min`}{" "}
          after release
        </div>
      )}

      {fits && (
        <Breakdown
          total={q.total}
          core={q.core}
          rush={q.rush}
          due={due}
          deductible={rule?.coverage.kind === "deductible"}
        />
      )}
      {q.overLimit && (
        <p className="blocked">
          This exceeds the {dollars(q.truck.preapproval_cents)} limit. Manager approval required.
        </p>
      )}
      {q.approval && !q.overLimit && (
        <p className="blocked">Fleet manager approval required · {fleet.manager}</p>
      )}
      {expired || stale ? (
        <>
          <p className="blocked" role="status">
            {expired ? "This quote expired." : "Stock changed."} Check the price and stock again before
            confirming.
          </p>
          <button type="button" className="secondary" disabled={busy} onClick={onRefresh}>
            Refresh quote
          </button>
        </>
      ) : (
        line && (
          <div className="quote-actions">
            {existing ? (
              <button type="button" className="secondary" onClick={onOrders}>
                Pending approval · My orders
              </button>
            ) : (
              <>
                {line.action !== "approval" &&
                  (added ? (
                    <button type="button" className="secondary saved-line" onClick={onOrders}>
                      <Check size={16} />
                      {line.action === "saved" ? "Added" : "Pending review"} · My orders
                    </button>
                  ) : (
                    <button type="button" className="secondary" disabled={busy} onClick={() => onAdd(line)}>
                      <ShoppingCart size={16} />
                      {line.action === "vin" ? "Request VIN check" : "Add to Order"}
                    </button>
                  ))}
                {(canOrder || q.canReview) && (
                  <button type="button" className="primary" disabled={busy || !expires} onClick={onReview}>
                    {q.approval
                      ? "Submit for Manager Approval"
                      : rule?.coverage.kind === "uncovered"
                        ? "Review payment options"
                        : "Order recommended part"}
                    <ArrowUpRight size={16} />
                  </button>
                )}
              </>
            )}
          </div>
        )
      )}
      {added && line && (
        <small role="status">
          {line.action === "saved"
            ? "Saved for review. No stock is held until confirmation."
            : "Saved for a simulated VIN check. No message was sent."}
        </small>
      )}
      {fits && rule && source && (
        <details className="policy-box" open={!!answer.showPolicy} onToggle={revealDetails}>
          <summary>
            <ShieldCheck size={16} />
            <strong>{fleet.name} coverage</strong>
            <small>
              {source.document_id} · §{source.section}
            </small>
          </summary>
          <p>{source.excerpt}</p>
          <small>
            {source.title} · {source.format === "pdf" ? "PDF" : "Markdown"} · v{source.version}
          </small>
        </details>
      )}
      <PartDetails part={part} />
      {!fits && <Alternatives q={q} fleet={fleet} orders={orders} onChange={onQuick} busy={busy} />}
      {fits && fleet.hubs.length > 1 && (
        <details
          className="hub-choices"
          onToggle={revealDetails}
          open={!stock.available || answer.showLocations || answer.requiresHubChange || !!q.priority}
        >
          <summary>{q.priority ? "Other dispatch hubs" : "Other pickup locations"}</summary>
          {alternatives.map((h) => (
            <div key={h.hub_id}>
              <span>
                {h.name} · {h.miles.toLocaleString("en-US")} mi direct
                <small>
                  {h.available ? `${h.available} in stock · ${h.address}` : "Out of stock"}
                  {h.available > 0 && q.priority
                    ? ` · Courier in ${h.express_minutes} min · ${money(h.rush_cents)}`
                    : ""}
                </small>
              </span>
              {h.available > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  className="secondary"
                  onClick={() => onSwitchHub(h.hub_id, part.sku)}
                >
                  Use {city(h)}
                </button>
              )}
            </div>
          ))}
          <button type="button" className="text-button" disabled={busy} onClick={() => onMap(part.sku)}>
            Compare all hubs <ArrowUpRight size={16} />
          </button>
        </details>
      )}
      {(!fits || !stock.available) && (
        <button type="button" className="secondary" disabled={busy} onClick={onEdit}>
          Change truck or hub
        </button>
      )}
    </section>
  );
}
