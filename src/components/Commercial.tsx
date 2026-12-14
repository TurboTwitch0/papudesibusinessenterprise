import { ArrowUpRight, ChevronDown, ChevronRight, PackageCheck, ShieldCheck } from "lucide-react";
import { type ToggleEvent, useEffect, useState } from "react";
import { candidates, fitment } from "@/mock/catalog";
import type { DemoFleet, Part } from "@/mock/schema";
import type { DemoOrder, DemoQuote } from "@/mock/simulation";
import { inventory, money } from "@/mock/simulation";
import { PartPhoto } from "./Visuals";

export function useExpiry(expires?: number) {
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    setExpired(false);
    if (!expires) return;
    const refresh = () => setExpired(Date.now() >= expires);
    refresh();
    const handle = window.setTimeout(refresh, Math.max(0, expires - Date.now() + 25));
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(handle);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [expires]);
  return expired;
}

export function ProductLine({ part, price }: { part: Part; price?: number }) {
  return (
    <div className="product-line product-summary">
      <PartPhoto part={part} />
      <div>
        <h3>{part.name}</h3>
        <small>
          {part.brand} · {part.sourcing} · Qty 1
        </small>
        <small className="sku">SKU {part.sku}</small>
      </div>
      <strong>{money(price ?? part.price_cents)}</strong>
    </div>
  );
}

// Reveal newly opened content in the scrollable chat without moving the page for a pre-opened panel.
export function revealDetails(event: ToggleEvent<HTMLDetailsElement>) {
  const details = event.currentTarget;
  if (details.open && details.querySelector("summary") === document.activeElement)
    details.scrollIntoView({ block: "nearest" });
}

export function PartDetails({ part, open = false }: { part: Part; open?: boolean }) {
  return (
    <details className="product-details" open={open} onToggle={revealDetails}>
      <summary>
        <PackageCheck size={16} />
        Part details &amp; warranty
        <ChevronDown size={16} />
      </summary>
      <div className="detail-body">
        <dl>
          <div>
            <dt>OEM reference</dt>
            <dd className="sku">{part.oem}</dd>
          </div>
          <div>
            <dt>Catalog warranty</dt>
            <dd>{part.warranty_months ? `${part.warranty_months} months` : "Consumable · none"}</dd>
          </div>
          <div>
            <dt>Core charge</dt>
            <dd>{part.core_cents ? `${money(part.core_cents)} refundable` : "None"}</dd>
          </div>
        </dl>
        <p>
          <b>In the box</b> {part.in_box}
        </p>
        <p>
          <b>Fitment</b> {part.fit_note}
        </p>
        {part.reference && (
          <aside className="cross-reference">
            <strong>
              {part.reference.description} · {part.reference.code}
            </strong>
            <p>{part.reference.note}</p>
          </aside>
        )}
        <small>
          Illustrative photo and sample supplier terms. Verify the VIN and installed part before service.
        </small>
        {part.source && (
          <a href={part.source} rel="noopener noreferrer" target="_blank">
            Check parts reference <ArrowUpRight size={14} />
          </a>
        )}
      </div>
    </details>
  );
}

export function Alternatives({
  q,
  fleet,
  orders,
  onChange,
  busy,
}: {
  q: DemoQuote;
  fleet: DemoFleet;
  orders: DemoOrder[];
  onChange: (part: Part) => void;
  busy: boolean;
}) {
  const others = candidates(fleet.parts, q.truck, q.part.category).filter((p) => p.sku !== q.part.sku);
  if (!others.length) return null;
  return (
    <section className="part-alternatives">
      <h3>{q.fits ? "Other sourcing options" : `Options for unit #${q.unit_number}`}</h3>
      {others.map((part) => {
        const available = inventory(part, q, orders).available;
        const verify = fitment(part, q.truck) === "verify";
        return (
          <button type="button" disabled={busy} key={part.sku} onClick={() => onChange(part)}>
            <span>
              <b>
                {part.brand} · {part.sourcing}
              </b>
              <small>
                {part.sku} · {verify ? "Verify VIN" : `${available} in stock`}
              </small>
            </span>
            <strong>{money(part.price_cents)}</strong>
            <ChevronRight size={16} />
          </button>
        );
      })}
    </section>
  );
}

export function Breakdown({
  total,
  rush,
  core,
  due,
  driverLabel = "You pay",
  deductible = false,
}: {
  total: number;
  rush: number;
  core: number;
  due: number | null;
  driverLabel?: string;
  deductible?: boolean;
}) {
  return (
    <dl className="totals breakdown">
      <div>
        <dt>Part total</dt>
        <dd>{money(total - rush - core)}</dd>
      </div>
      {core > 0 && (
        <div>
          <dt>Refundable core deposit</dt>
          <dd>{money(core)}</dd>
        </div>
      )}
      {rush > 0 && (
        <div>
          <dt>Emergency courier fee</dt>
          <dd>{money(rush)}</dd>
        </div>
      )}
      {(rush > 0 || core > 0) && (
        <div className="grand-total">
          <dt>Order total</dt>
          <dd>{money(total)}</dd>
        </div>
      )}
      <div className="fleet-share">
        <dt>
          <ShieldCheck size={14} />
          Fleet pays
        </dt>
        <dd>{due === null ? "Pending review" : money(total - due)}</dd>
      </div>
      <div>
        <dt>
          {driverLabel}
          {deductible && due !== null ? " · Deductible" : ""}
        </dt>
        <dd>{due === null ? "Pending review" : money(due)}</dd>
      </div>
    </dl>
  );
}
