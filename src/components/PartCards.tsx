import {
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock3,
  LayoutGrid,
  MapPin,
  MessageCircle,
  ShieldCheck,
  ShoppingCart,
  Wrench,
  Zap,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { AssistantAnswer } from "@/agent/contracts";
import type { DemoFleet, Part, Selection } from "@/mock/schema";
import { candidates, popularParts } from "@/mock/catalog";
import { requiredRecord, truckDetails } from "@/mock/selection";
import { type DemoOrder, type DemoQuote, money, quotePart } from "@/mock/simulation";
import {
  city,
  coverageLabel,
  fitLabel,
  pickupLabel,
  hasLine,
  lineFor,
  type OrderLine,
} from "@/mock/worklist";
import { PartPhoto } from "./Visuals";

export function FitBadge({ quote: q }: { quote: DemoQuote }) {
  return (
    <span className={`fit-tag ${q.fit}`}>
      {q.fits ? <CircleCheck size={13} /> : <CircleAlert size={13} />}
      {fitLabel(q)}
    </span>
  );
}

function Stock({ amount }: { amount: number }) {
  const low = amount > 0 && amount <= 3;
  return (
    <span className={low ? "stock-tag low" : amount === 0 ? "stock-tag out" : "stock-tag"}>
      {low ? <CircleAlert size={12} /> : <span className="stock-dot" />}
      {amount === 0 ? "Sold out" : low ? `Only ${amount} left` : `${amount} in stock`}
    </span>
  );
}

function PartCard({
  q,
  fleet,
  onAsk,
  onQuick,
  busy,
}: {
  q: DemoQuote;
  fleet: DemoFleet;
  onAsk: (q: string) => void;
  onQuick: (part: Part, details?: boolean) => void;
  busy: boolean;
}) {
  const { part, stock, hub } = q;
  const coverage = coverageLabel(q, fleet);
  const fulfillment =
    !stock.available && q.fits
      ? "Check other hubs"
      : q.fit === "incompatible"
        ? "Unavailable"
        : pickupLabel(q);
  const choose = () => onQuick(part, true);
  const quickLabel = !q.fits ? "Check fit" : !stock.available ? "Find stock" : "Quick Order";
  return (
    <article className="part-card" aria-label={part.name}>
      <button
        type="button"
        className="part-lookup"
        aria-haspopup="dialog"
        title={`View ${part.brand} details, warranty and sourcing options`}
        aria-describedby={`part-details-${part.sku}`}
        onClick={choose}
        disabled={busy}
      >
        <span className="part-name">
          <strong>{part.name}</strong>
          <b>{money(part.price_cents)}</b>
        </span>
        <span className="part-meta">
          <span>{part.brand}</span>
          <span className="sku">
            {part.sku === part.oem ? "OEM " : ""}
            {part.sku}
          </span>
        </span>
        <span className="part-media">
          <FitBadge quote={q} />
          <PartPhoto part={part} />
          <Stock amount={stock.available} />
        </span>
      </button>
      <div className="card-details" id={`part-details-${part.sku}`}>
        <span className={q.due === 0 ? "covered" : q.approval ? "review-needed" : ""}>
          <ShieldCheck size={15} />
          {coverage}
        </span>
        <span className={q.priority && q.canOrder ? "urgent" : ""}>
          {q.priority ? <Zap size={15} /> : <MapPin size={15} />}
          {city(hub)} Hub · {fulfillment}
        </span>
      </div>
      <div className="part-tools">
        <button
          type="button"
          className="quick-button"
          aria-label={`${quickLabel} · ${part.name}`}
          aria-haspopup="dialog"
          onClick={() => onQuick(part)}
          disabled={busy}
        >
          {q.fits && stock.available > 0 ? <ShoppingCart size={15} /> : <ArrowUpRight size={15} />}
          {quickLabel}
        </button>
        <button
          type="button"
          className="ask-button"
          aria-label={`Ask Assistant · ${part.name}`}
          title={`Ask Assistant about ${part.name}`}
          disabled={busy}
          onClick={() => onAsk(`Will ${part.sku} fit unit #${q.unit_number}, and what will I pay?`)}
        >
          <MessageCircle size={15} />
          <span>Ask Assistant</span>
        </button>
      </div>
    </article>
  );
}

export function PopularParts({
  fleet,
  selection,
  orders,
  onAsk,
  onQuick,
  onBrowse,
  busy,
}: {
  fleet: DemoFleet;
  selection: Selection;
  orders: DemoOrder[];
  onAsk: (text: string) => void;
  onQuick: (part: Part, details?: boolean) => void;
  onBrowse: () => void;
  busy: boolean;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [ends, setEnds] = useState({ first: true, last: false });
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const update = () =>
      setEnds({ first: el.scrollLeft < 3, last: el.scrollWidth - el.clientWidth - el.scrollLeft < 3 });
    const observer = new ResizeObserver(update);
    observer.observe(el);
    el.addEventListener("scroll", update);
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, []);
  function advance(delta: number) {
    const el = track.current;
    if (!el?.firstElementChild) return;
    const width =
      el.firstElementChild.getBoundingClientRect().width + parseFloat(getComputedStyle(el).columnGap);
    el.scrollBy({
      left: delta * width,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }
  return (
    <section aria-label="Popular parts" className="popular-section">
      <div className="section-head popular-head">
        <h1>Popular parts</h1>
        <button
          type="button"
          className="text-button"
          onClick={onBrowse}
          aria-haspopup="dialog"
          disabled={busy}
        >
          <LayoutGrid size={16} />
          Browse all parts
        </button>
      </div>
      <div className="popular-parts" ref={track}>
        {popularParts(fleet.parts, truckDetails(fleet, selection).truck).map((part) => (
          <PartCard
            key={part.sku}
            q={requiredRecord(quotePart(fleet, selection, part.sku, orders))}
            fleet={fleet}
            onAsk={onAsk}
            onQuick={onQuick}
            busy={busy}
          />
        ))}
      </div>
      <div className="rail-controls">
        <button
          type="button"
          className="icon-button"
          aria-label="Previous part"
          onClick={() => advance(-1)}
          disabled={ends.first}
        >
          <ChevronLeft size={18} />
        </button>
        <span>Swipe for more parts</span>
        <button
          type="button"
          className="icon-button"
          aria-label="Next part"
          onClick={() => advance(1)}
          disabled={ends.last}
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </section>
  );
}

export function Starters({
  fleet,
  selection,
  onAsk,
  busy,
}: {
  fleet: DemoFleet;
  selection: Selection;
  onAsk: (text: string) => void;
  busy: boolean;
}) {
  const { truck, hub } = truckDetails(fleet, selection);
  const location = city(hub);
  const pads = candidates(fleet.parts, truck, "brakes");
  const air = candidates(fleet.parts, truck, "air_filter");
  const lighting = candidates(fleet.parts, truck, "lighting");
  const prompts = [
    pads.length
      ? {
          icon: Wrench,
          title: `Brake pads for #${truck.unit_number}?`,
          text: `Which brake pads fit Unit #${truck.unit_number}?`,
        }
      : {
          icon: Wrench,
          title: `Oil filter for #${truck.unit_number}?`,
          text: `Which oil filter fits unit #${truck.unit_number}?`,
        },
    {
      icon: MapPin,
      title: `${location} pickup availability`,
      text: `Check ${location} hub pickup availability`,
    },
    new Set(air.map((p) => p.sourcing)).size > 1
      ? {
          icon: ArrowLeftRight,
          title: "Compare air filters",
          text: "Compare OEM vs. aftermarket air filters",
        }
      : air.length
        ? {
            icon: Wrench,
            title: "Check air filter fit",
            text: `Will ${air[0].sku} fit unit #${truck.unit_number}?`,
          }
        : { icon: MapPin, title: "Plan a trip", text: "Open my trip planner" },
    lighting.length
      ? {
          icon: ShieldCheck,
          title: "Is a headlight covered?",
          text: "Is a headlight replacement covered by fleet policy?",
        }
      : {
          icon: ShieldCheck,
          title: "Is a battery covered?",
          text: "Is a battery replacement covered by fleet policy?",
        },
  ];
  return (
    <fieldset className="starters" aria-label="Starter questions">
      {prompts.map(({ icon: Icon, title, text }) => (
        <button
          key={text}
          type="button"
          className="prompt-chip"
          title={text}
          disabled={busy}
          onClick={() => onAsk(text)}
        >
          <Icon size={15} />
          {title}
        </button>
      ))}
    </fieldset>
  );
}

export function ListingChoices({
  answer,
  fleet,
  onAsk,
  lines,
  onAdd,
  onOrders,
  busy,
}: {
  answer: AssistantAnswer;
  fleet: DemoFleet;
  onAsk: (text: string) => void;
  lines: OrderLine[];
  onAdd: (line: OrderLine) => void;
  onOrders: () => void;
  busy: boolean;
}) {
  const { listings = [], comparison } = answer;
  const [oem, alternative] = listings;
  const difference =
    comparison && listings.length === 2 ? oem.part.price_cents - alternative.part.price_cents : 0;
  return (
    <div className="listing-results">
      <h3>{comparison ? "OEM vs. aftermarket" : "Matching parts"}</h3>

      <div className="listing-grid">
        {listings.map((q) => {
          const line = lineFor(q);
          const added = hasLine(lines, q);
          return (
            <article className="result-card" key={q.part.sku}>
              <button
                type="button"
                className="result-view"
                disabled={busy}
                onClick={() => onAsk(q.part.sku)}
              >
                <span className="product-line">
                  <PartPhoto part={q.part} />
                  <span>
                    <strong>{comparison ? q.part.sourcing : q.part.name}</strong>
                    <small className="sku">
                      {q.part.brand} · {q.part.sku}
                    </small>
                  </span>
                  <b>{money(q.part.price_cents)}</b>
                </span>
                <span className="result-stock">
                  <FitBadge quote={q} />
                  <Stock amount={q.stock.available} />
                </span>
                <span className="result-term">
                  <ShieldCheck size={15} />
                  {coverageLabel(q, fleet)}
                </span>
                <span className="result-term">
                  <Clock3 size={15} />
                  {city(q.hub)} · Bin {q.bin} · {pickupLabel(q)}
                </span>
                <span className="result-cost">
                  {q.due === null
                    ? q.approval
                      ? "Pending review"
                      : "Fit check needed"
                    : `You pay ${money(q.due)}`}
                  <span>
                    View quote <ArrowUpRight size={15} />
                  </span>
                </span>
              </button>
              {line?.action === "saved" && (
                <button
                  type="button"
                  className={added ? "result-add saved-line" : "result-add"}
                  disabled={busy}
                  onClick={() => (added ? onOrders() : onAdd(line))}
                >
                  {added ? <Check size={15} /> : <ShoppingCart size={15} />}
                  {added ? "Added · My orders" : "Add to Order"}
                  <span className="sr-only"> · {q.part.name}</span>
                </button>
              )}
            </article>
          );
        })}
      </div>
      {difference > 0 && (
        <p className="comparison-note">
          <Check size={16} />
          The aftermarket option costs {money(difference)} less before coverage.
        </p>
      )}
    </div>
  );
}
