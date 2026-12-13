import {
  ArrowRight,
  Check,
  Clock3,
  CreditCard,
  LocateFixed,
  MapPin,
  MessageCircle,
  Navigation,
  Send,
  ShieldCheck,
  Store,
  Truck,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { destination as destinationField, po as poField } from "@/mock/records";
import type { DemoFleet, Part } from "@/mock/schema";
import {
  type Decision,
  type DemoOrder,
  type DemoQuote,
  inventory,
  money,
  type OrderDetails,
} from "@/mock/simulation";
import { city, coverageLabel, dollars } from "@/mock/worklist";
import type { Turn } from "./api";
import { Alternatives, Breakdown, PartDetails, ProductLine, useExpiry } from "./Commercial";
import { FitBadge } from "./PartCards";

export function OrderDrawer({
  fleet,
  q,
  orders,
  turn,
  expanded,
  error,
  status,
  busy,
  onReview,
  onRoadside,
  onAsk,
  onSwitchHub,
  onSubmit,
  onOrders,
  onEdit,
}: {
  fleet: DemoFleet;
  q: DemoQuote;
  orders: DemoOrder[];
  turn?: Turn;
  expanded: boolean;
  error: string;
  status: string;
  busy: boolean;
  onReview: (part: Part) => void;
  onRoadside: () => void;
  onAsk: () => void;
  onSwitchHub: (hub: string) => void;
  onSubmit: (turn: Turn, details: OrderDetails) => void;
  onOrders: () => void;
  onEdit: () => void;
}) {
  const { hub, truck, part } = q;
  const [po, setPO] = useState("");
  const homeHub = truck.home_hub === hub.hub_id;
  const [markers, setMarkers] = useState<Record<string, string>>({});
  const destination = markers[hub.hub_id] ?? (homeHub ? truck.roadside_location : "");
  const setDestination = (marker: string) => setMarkers({ ...markers, [hub.hub_id]: marker });
  const [problem, setProblem] = useState("");
  const proof = turn?.answer.proof ?? turn?.answer.reviewProof;
  const expired = useExpiry(proof?.expires_at);
  const stale = turn && q.stock.available !== turn.answer.quote?.stock.available;
  const standard = !q.priority;
  const excluded = q.rule?.coverage.kind === "uncovered" && !q.approval;
  const pending = orders.find(
    (o) =>
      o.sku === part.sku &&
      o.hub_id === q.hub_id &&
      o.unit_number === q.unit_number &&
      o.status === "review",
  );
  const ready = !!proof && !expired && !stale && !busy;
  const retry = !!error || expired || stale;
  const fit = q.fit === "verify";
  const canAct = q.canOrder || q.canReview;
  const submit = (mode: Decision) => {
    if (!ready || !turn) return;
    const number = po.trim();
    const marker = destination.trim();
    if (number && !poField.safeParse(number).success) {
      setProblem("Use letters, numbers, spaces or # . _ / - in the PO number.");
      return;
    }
    if (
      !standard &&
      (!destinationField.safeParse(marker).success || (!homeHub && marker === truck.roadside_location))
    ) {
      setProblem(`Enter a sample GPS location or highway and mile marker near ${city(hub)}.`);
      return;
    }
    setProblem("");
    onSubmit(turn, { mode, po: number || undefined, ...(!standard ? { destination: marker } : {}) });
  };
  return (
    <div className="order-sheet">
      <section className="summary-block">
        <ProductLine part={part} />
        <div className="inline-facts">
          <FitBadge quote={q} />
          <span className={q.stock.available <= 3 ? "warning" : ""}>
            {q.stock.available ? `${q.stock.available} in stock` : "Out of stock"}
          </span>
          <span>Bin {q.bin}</span>
        </div>
      </section>
      <div className="order-unit">
        <Truck size={19} />
        <span>
          <b>
            Unit #{q.unit_number} · {truck.year} {truck.make} {truck.model}
          </b>
          <small className="sku">VIN {truck.vin}</small>
        </span>
      </div>
      <PartDetails part={part} open={expanded} key={part.sku} />
      {!q.fits && (
        <p className="blocked">
          {fit
            ? `Confirm the VIN and installed part with the fleet before ordering. ${part.fit_note}`
            : `This part is not compatible with unit #${q.unit_number}. Select a matching part or another truck.`}
        </p>
      )}
      {q.fits && !q.stock.available && (
        <div className="hub-fallback">
          <p>No stock at {city(hub)}. Select an available hub to get a new quote.</p>
          {fleet.hubs
            .filter((h) => h.hub_id !== q.hub_id)
            .map((h) => {
              const stock = inventory(part, { ...q, hub_id: h.hub_id }, orders);
              return stock.available > 0 ? (
                <button
                  type="button"
                  key={h.hub_id}
                  disabled={busy}
                  className="secondary"
                  onClick={() => onSwitchHub(h.hub_id)}
                >
                  Use {city(h)} · {stock.available} in stock
                </button>
              ) : null;
            })}
        </div>
      )}
      {(!canAct || expanded) && (
        <Alternatives q={q} fleet={fleet} orders={orders} onChange={onReview} busy={busy} />
      )}
      {canAct && (
        <>
          <section className="delivery">
            <div className="sheet-heading">
              <h3>Fulfillment</h3>
              <button
                type="button"
                className="delivery-toggle"
                role="switch"
                aria-checked={!standard}
                aria-label="Roadside courier in Quick Order"
                disabled={busy}
                onClick={onRoadside}
              >
                <Zap size={14} /> Roadside <span className="switch-track" />
              </button>
            </div>
            {standard ? (
              <div className="delivery-card">
                <Store size={19} />
                <div>
                  <strong>{city(hub)} Distribution Hub</strong>
                  <p>
                    {hub.address} · {hub.name}
                  </p>
                  <span className="fulfillment-time">
                    <Clock3 size={14} />
                    Ready in {hub.pickup_minutes} min{" "}
                    {q.approval ? "after approval" : q.due ? "after payment" : "after release"}
                  </span>
                  <small>{hub.instructions}</small>
                </div>
              </div>
            ) : (
              <div className="delivery-card roadside-card">
                <Navigation size={19} />
                <div>
                  <strong>Emergency courier · {hub.express_minutes} min ETA</strong>
                  <p>
                    From {city(hub)} Hub · {money(q.rush)} rush fee
                  </p>
                  <small>
                    {homeHub
                      ? "ETA starts after release. Sample truck location only."
                      : `Truck location is outside the ${city(hub)} area. Enter a local stop for this ETA.`}{" "}
                    No real GPS or dispatch.
                  </small>
                  <label className="field">
                    <span>
                      <MapPin size={14} />
                      GPS / mile marker
                    </span>
                    <input
                      value={destination}
                      maxLength={96}
                      onChange={(e) => {
                        setDestination(e.target.value);
                        setProblem("");
                      }}
                      autoComplete="off"
                      placeholder="Highway, direction and exit"
                    />
                  </label>
                  {homeHub && destination !== truck.roadside_location && (
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => {
                        setDestination(truck.roadside_location);
                        setProblem("");
                      }}
                    >
                      <LocateFixed size={14} /> Use truck location
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>
          <label className="field">
            <span>
              Work Order / PO # <small>Optional</small>
            </span>
            <input
              value={po}
              maxLength={36}
              autoComplete="off"
              placeholder="e.g. WO-18294"
              onChange={(e) => {
                setPO(e.target.value);
                setProblem("");
              }}
            />
          </label>
          <section className="order-costs">
            <div className="sheet-heading">
              <h3>Cost breakdown</h3>
              <span className={q.due === 0 ? "good" : q.approval || excluded ? "warning" : ""}>
                <ShieldCheck size={14} /> {coverageLabel(q, fleet)}
              </span>
            </div>
            <Breakdown
              total={q.total}
              core={q.core}
              rush={q.rush}
              due={q.due}
              deductible={q.rule?.coverage.kind === "deductible"}
            />
            {q.approval ? (
              <p className="policy-note">
                {q.managerOnly
                  ? "This unit requires approval on every order."
                  : q.overLimit
                    ? `The fleet share exceeds the ${dollars(truck.preapproval_cents)} limit.`
                    : q.rule?.text}{" "}
                {fleet.manager} reviews the request. No stock is held.
              </p>
            ) : excluded ? (
              <p className="policy-note">
                {fleet.name} excludes this item. Request an exception from {fleet.manager} or cover the
                total yourself.
              </p>
            ) : (
              <small>
                {q.rule?.text}{" "}
                {q.rush || q.core ? "The fleet advances applicable courier fees and core deposits." : ""}
              </small>
            )}
          </section>
          {!expanded && (
            <Alternatives q={q} fleet={fleet} orders={orders} onChange={onReview} busy={busy} />
          )}
        </>
      )}
      <button type="button" className="ask-detail text-button" disabled={busy} onClick={onAsk}>
        <MessageCircle size={17} />
        Ask Assistant about this part
      </button>
      <div className="sheet-foot">
        {busy && (
          <span role="status" className="sheet-busy">
            {status}
          </span>
        )}
        {problem && (
          <p className="blocked" role="alert">
            {problem}
          </p>
        )}
        {retry && (
          <p className="blocked" role="alert">
            {error || (expired ? "This quote expired." : "Stock changed in another tab.")} Refresh before
            confirming.
          </p>
        )}
        {retry ? (
          <button className="secondary" type="button" disabled={busy} onClick={() => onReview(part)}>
            Refresh quote
          </button>
        ) : !canAct ? (
          <button type="button" className="primary" onClick={fit ? onAsk : onEdit} disabled={busy}>
            {fit ? "Review VIN in chat" : "Change truck or hub"} <ArrowRight size={17} />
          </button>
        ) : (
          <>
            {pending ? (
              <button className="secondary" type="button" onClick={onOrders}>
                <Clock3 size={17} />
                Pending review · My orders
              </button>
            ) : (
              (excluded || q.approval) && (
                <button
                  type="button"
                  className={excluded ? "secondary" : "primary"}
                  disabled={!ready}
                  onClick={() => submit(excluded ? "exception" : "approval")}
                >
                  <Send size={17} />
                  {excluded ? "Request Policy Exception" : "Submit for Manager Approval"}
                </button>
              )
            )}
            {q.canOrder && (
              <button type="button" className="primary" disabled={!ready} onClick={() => submit("order")}>
                {q.due === 0 ? (
                  <>
                    <Check size={18} />
                    Place order · $0.00 due
                  </>
                ) : (
                  <>
                    <CreditCard size={18} />
                    {excluded ? "Pay Out-of-Pocket" : "Continue to payment"} · {money(q.due ?? 0)}
                  </>
                )}
              </button>
            )}
          </>
        )}
        <small>Simulation only · No real order, charge or dispatch</small>
      </div>
    </div>
  );
}
