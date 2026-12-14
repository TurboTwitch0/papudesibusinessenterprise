import {
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleDot,
  Clock3,
  CloudSun,
  Construction,
  Fuel,
  Download,
  Map as MapIcon,
  MapPin,
  MapPinned,
  Navigation,
  Package,
  Route,
  Search,
  ShoppingCart,
  Star,
  Trash2,
  Truck,
  Warehouse,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { TripRequest } from "@/agent/contracts";
import { fitsTruck, normalize } from "@/mock/catalog";
import { downloadCsv } from "./download";
import { tripCsv } from "@/mock/reports";
import { unitRecord, type Trip } from "@/mock/driver";
import { directMiles, fuelEstimate, localClock, milesLabel, planTrip } from "@/mock/network";
import type { DemoFleet, Hub, Part, Selection } from "@/mock/schema";
import { roadResources } from "@/mock/road-resources";
import { truckDetails } from "@/mock/selection";
import { type DemoOrder, inventory, money, quotePart } from "@/mock/simulation";
import { city, coverageLabel, dollars } from "@/mock/worklist";
import { NetworkMap } from "./NetworkMap";
import { PartPhoto } from "./Visuals";
import type { DriverTools } from "./useDriverBook";

export type HubView = "hubs" | "trip";
type NetworkProps = {
  fleet: DemoFleet;
  selection: Selection;
  tools: DriverTools;
  orders: DemoOrder[];
  mode: HubView;
  sku: string;
  requestedTrip?: TripRequest;
  onMode: (mode: HubView, sku: string) => void;
  onUse: (hub: Hub, part?: Part) => void;
  onEdit: () => void;
  busy: boolean;
};
const sorted = (hubs: Hub[]) => [...hubs].sort((a, b) => a.name.localeCompare(b.name, "en-US"));
function HubSelect({
  label,
  name,
  hubs,
  value,
  change,
}: {
  label: string;
  name: string;
  hubs: Hub[];
  value: string;
  change: (id: string) => void;
}) {
  return (
    <label className="hub-field">
      {label}
      <select aria-label={name} value={value} onChange={(e) => change(e.target.value)}>
        {hubs.map((h) => (
          <option key={h.hub_id} value={h.hub_id}>
            {h.name}
          </option>
        ))}
      </select>
    </label>
  );
}
function FieldIcon({ children }: { children: ReactNode }) {
  return (
    <span className="field-icon" aria-hidden="true">
      {children}
    </span>
  );
}
function HubTime({ hub }: { hub: Hub }) {
  const [time, setTime] = useState(0);
  useEffect(() => {
    const tick = () => setTime(Date.now());
    tick();
    const clock = window.setInterval(tick, 15000);
    return () => window.clearInterval(clock);
  }, []);
  return (
    <span>
      <Clock3 size={15} />
      {time ? localClock(time, hub) : "Local time"}
    </span>
  );
}
function Stock({ value }: { value: number | null }) {
  return value === null ? null : (
    <b className="stock-chip" data-stock={value === 0 ? "out" : value <= 3 ? "low" : "in"}>
      {value === 0 ? "Out of stock" : value <= 3 ? `Only ${value} left` : `${value} in stock`}
    </b>
  );
}
function Favorite({ hub, starred, onClick }: { hub: Hub; starred: boolean; onClick: () => void }) {
  return (
    <button
      className="icon-button fav-hub"
      type="button"
      aria-pressed={starred}
      aria-label={`Favorite ${hub.name}${starred ? " · Saved" : ""}`}
      onClick={onClick}
    >
      <Star size={18} fill={starred ? "currentColor" : "none"} />
    </button>
  );
}
export function HubNetwork({
  fleet,
  selection,
  tools,
  orders,
  mode,
  sku: initial,
  requestedTrip,
  onMode,
  onUse,
  onEdit,
  busy,
}: NetworkProps) {
  const { truck, hub } = truckDetails(fleet, selection);
  const saved = unitRecord(tools.book, truck).trip;
  const planning = mode === "trip";
  const every = sorted(fleet.hubs);
  const initialTrip = planning
    ? requestedTrip
      ? { ...requestedTrip, mpg: truck.mpg, price: 3.85, sku: "" }
      : saved
    : undefined;
  const [from, setFrom] = useState(initialTrip?.from ?? hub.hub_id);
  const [to, setTo] = useState(
    initialTrip?.to ??
      (hub.hub_id === "CHI"
        ? "DAL"
        : fleet.hubs.some((h) => h.hub_id === "CHI")
          ? "CHI"
          : (every.find((h) => h.hub_id !== hub.hub_id)?.hub_id ?? "")),
  );
  const [mpg, setMpg] = useState(String(initialTrip?.mpg ?? truck.mpg));
  const [price, setPrice] = useState(String(initialTrip?.price ?? 3.85));
  const [looking, setLooking] = useState(initialTrip?.from ?? hub.hub_id);
  const [text, setText] = useState("");
  const [sort, setSort] = useState("near");
  const [fav, setFav] = useState(false);
  const [onlyStock, setOnlyStock] = useState(false);
  const matching = fleet.parts.filter((p) => fitsTruck(p, truck));
  const [sku, setSku] = useState(initial || initialTrip?.sku || "");
  const part = matching.find((p) => p.sku === sku);
  const selected = fleet.hubs.find((h) => h.hub_id === looking) ?? hub;
  const details = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const isStar = (h: Hub) => tools.book.favorites.includes(h.hub_id);
  const known = (h: Hub) =>
    !part ? null : inventory(part, { ...selection, hub_id: h.hub_id }, orders).available;
  const stock = known(selected);
  const q = part && quotePart(fleet, { ...selection, hub_id: looking }, part.sku, orders);
  const trip = planning ? planTrip(fleet.hubs, from, to) : null;
  const fuel =
    trip && /^\d*(?:\.\d{0,3})?$/.test(price) ? fuelEstimate(trip.miles, Number(mpg), Number(price)) : null;
  const route: Trip = { from, to, mpg: Number(mpg), price: Number(price), sku: part?.sku ?? "" };
  const same =
    !!saved && Object.keys(route).every((k) => route[k as keyof Trip] === saved[k as keyof Trip]);
  const filtered = every.filter((h) => {
    const index = normalize([h.name, h.hub_id, h.address, h.corridor, h.service].join(" "));
    return (
      (!fav || isStar(h)) &&
      (!onlyStock || !part || known(h) !== 0) &&
      normalize(text)
        .split(" ")
        .every((t) => index.includes(t))
    );
  });
  const time = (h: Hub) => (selection.priority ? h.express_minutes : h.pickup_minutes);
  const choices = [...filtered].sort((a, b) => {
    if (sort === "stock") return (known(b) ?? 0) - (known(a) ?? 0);
    if (sort === "time") return time(a) - time(b);
    if (sort === "near") return directMiles(hub, a) - directMiles(hub, b);
    return 0;
  });
  const pins = every.map((h) => ({
    hub: h,
    stock: known(h),
    favorite: isStar(h),
    stop: (trip?.stops.indexOf(h) ?? -1) + 1,
    visible: planning ? !trip || trip.stops.includes(h) : filtered.includes(h),
  }));
  function choose(h: Hub, fromList = false) {
    setLooking(h.hub_id);
    if ((fromList || planning) && window.matchMedia("(max-width: 880px)").matches)
      details.current?.scrollIntoView({ block: "center" });
    if (!fromList && !planning) {
      if (!filtered.includes(h)) {
        setText("");
        setFav(false);
        setOnlyStock(false);
      }
      requestAnimationFrame(() => {
        const el = list.current;
        const item = el?.querySelector("li[data-chosen=true]");
        if (!el || !item) return;
        const rect = el.getBoundingClientRect(),
          marker = item.getBoundingClientRect();
        if (marker.bottom > rect.bottom || marker.top < rect.top)
          el.scrollTop += marker.top - rect.top - el.clientHeight / 2 + marker.height / 2;
      });
    }
  }
  function setPart(id: string) {
    setSku(id);
    setOnlyStock(false);
    if (!id && sort === "stock") setSort("near");
  }
  function restore(t: Trip) {
    setFrom(t.from);
    setTo(t.to);
    setMpg(String(t.mpg));
    setPrice(String(t.price));
    setPart(t.sku);
    setLooking(t.from);
  }
  function switchMode() {
    if (!planning && saved) restore(saved);
    else if (!planning) setLooking(from);
    onMode(planning ? "hubs" : "trip", sku);
  }
  const local = selected.hub_id === hub.hub_id;
  const { forecast, traffic, state } = roadResources(selected);
  const scoped = part && stock !== 0;
  const inStock = part ? fleet.hubs.filter((h) => known(h) !== 0).length : 0;
  return (
    <section className="hub-workspace" aria-label={planning ? "Trip planner" : "Fleet hub map"}>
      <div className="workspace-heading">
        <div>
          <button type="button" className="overline" onClick={onEdit}>
            <Truck size={16} />
            Unit #{truck.unit_number} · {truck.make} {truck.model}
            <ArrowUpRight size={14} />
          </button>
          <h1>{planning ? "Trip planner" : "Hub map"}</h1>
          <p>
            {planning
              ? `${city(hub)} Hub active · ${fleet.name}`
              : `${fleet.name} · ${every.length} locations${part ? ` · ${inStock} with stock` : ""}`}
          </p>
        </div>
        <button type="button" className={planning ? "secondary" : "primary"} onClick={switchMode}>
          {planning ? (
            <>
              <MapIcon size={17} />
              All hubs
            </>
          ) : (
            <>
              <Route size={18} />
              {saved ? "Saved trip" : "Plan a trip"}
            </>
          )}
        </button>
      </div>
      <div className="network-layout">
        <div className="network-main">
          <div className="panel map-card">
            <div className="part-focus">
              {part ? (
                <PartPhoto part={part} />
              ) : (
                <FieldIcon>
                  <Package size={19} />
                </FieldIcon>
              )}
              <label>
                <span>
                  {part
                    ? `Exact Fit · ${part.sku} · ${money(part.price_cents)}`
                    : `Compare stock for unit #${truck.unit_number}`}
                </span>
                <select
                  aria-label="Compare parts at hubs"
                  value={part?.sku ?? ""}
                  onChange={(e) => setPart(e.target.value)}
                >
                  <option value="">Choose a compatible part</option>
                  {matching.map((p) => (
                    <option key={p.sku} value={p.sku}>
                      {p.name} · {p.sku}
                    </option>
                  ))}
                </select>
              </label>
              {part && (
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Clear stock comparison"
                  onClick={() => setPart("")}
                >
                  <X size={17} />
                </button>
              )}
            </div>
            <NetworkMap
              pins={pins}
              selected={selected}
              active={hub}
              pick={choose}
              route={trip?.legs ?? []}
              stock={!!part}
            />
          </div>
          <div className="panel hub-preview" ref={details}>
            <div className="hub-name">
              <FieldIcon>
                <Warehouse size={22} />
              </FieldIcon>
              <div>
                <div className="hub-titles">
                  <h2>{selected.name}</h2>
                  {local && (
                    <span className="active-tag">
                      <CircleDot size={12} />
                      Active hub
                    </span>
                  )}
                </div>
                <p>
                  {selected.address} · {selected.corridor}
                </p>
              </div>
              <Favorite
                hub={selected}
                starred={isStar(selected)}
                onClick={() => tools.star(selected.hub_id)}
              />
            </div>
            <div className="hub-facts">
              <HubTime hub={selected} />
              <span>
                <MapPin size={15} />
                {selected.service}
              </span>
              <span>
                <Package size={15} />
                Pickup {selected.pickup_minutes} min
              </span>
              <span>
                <Zap size={15} />
                Courier {selected.express_minutes} min · {dollars(selected.rush_cents)}
              </span>
            </div>
            <p>{selected.instructions}</p>
            <div className="road-links">
              <a
                href={traffic.url}
                target="_blank"
                rel="noreferrer noopener"
                title={`${state} road conditions · ${traffic.name}`}
              >
                <Construction size={15} />
                {traffic.name}
                <ArrowUpRight size={14} />
              </a>
              <a
                href={forecast}
                target="_blank"
                rel="noreferrer noopener"
                title="National Weather Service point forecast"
              >
                <CloudSun size={15} />
                {city(selected)} forecast
                <ArrowUpRight size={14} />
              </a>
            </div>
            {part && q && (
              <div className="bin-info">
                <Stock value={stock} />
                <span>
                  {stock ? `Bin ${part.bins[looking]} · ` : ""}
                  {coverageLabel(q, fleet)}
                </span>
              </div>
            )}
            <div className="hub-actions">
              <button
                type="button"
                className={scoped ? "secondary" : "primary"}
                disabled={busy}
                onClick={() => onUse(selected)}
              >
                {local ? `View ${city(selected)} parts` : `Use ${city(selected)} hub`}
                <ArrowRight size={16} />
              </button>
              {scoped ? (
                <button
                  type="button"
                  className="primary"
                  disabled={busy}
                  onClick={() => onUse(selected, part)}
                >
                  <ShoppingCart size={16} />
                  Quick Order
                </button>
              ) : (
                <button
                  type="button"
                  className="secondary"
                  disabled={planning && to === looking}
                  onClick={() => {
                    if (from === looking) {
                      setFrom(to);
                    }
                    setTo(looking);
                    onMode("trip", sku);
                    window.scrollTo(0, 0);
                  }}
                >
                  <Navigation size={16} />
                  {planning && to === looking ? "Destination" : "Plan to here"}
                </button>
              )}
            </div>
          </div>
        </div>

        {planning ? (
          <div className="panel map-sidebar route-sidebar">
            <div className="row-title">
              <h2>Route & fuel</h2>
              <Route size={19} />
            </div>
            <div className="choose-stops">
              <HubSelect
                label="From"
                name="Trip origin"
                hubs={every}
                value={from}
                change={(id) => {
                  setFrom(id);
                  setLooking(id);
                }}
              />
              <button
                className="icon-button"
                type="button"
                aria-label="Reverse trip"
                onClick={() => {
                  setFrom(to);
                  setTo(from);
                  setLooking(to);
                }}
              >
                <ArrowLeftRight size={17} />
              </button>
              <HubSelect
                label="To"
                name="Trip destination"
                hubs={every}
                value={to}
                change={(id) => {
                  setTo(id);
                  setLooking(id);
                }}
              />
            </div>
            <div className="fuel-fields">
              <label className="hub-field">
                Truck MPG
                <input
                  inputMode="decimal"
                  type="number"
                  min={1}
                  max={25}
                  step="any"
                  value={mpg}
                  onChange={(e) => setMpg(e.target.value)}
                />
              </label>
              <label className="hub-field">
                Diesel ($/gal)
                <input
                  inputMode="decimal"
                  type="number"
                  min={0.5}
                  max={20}
                  step={0.001}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </label>
            </div>
            <div aria-live="polite">
              {trip && fuel ? (
                <div className="route-metrics">
                  <div>
                    <small>Distance</small>
                    <b>{milesLabel(trip.miles)}</b>
                  </div>
                  <div>
                    <small>Diesel</small>
                    <b>{fuel.gallons} gal</b>
                  </div>
                  <div>
                    <small>Fuel cost</small>
                    <b>{money(fuel.cents)}</b>
                  </div>
                </div>
              ) : (
                <p className="caution-msg">
                  {trip
                    ? "Enter 1–25 MPG and $0.50–20 per gallon, with up to three decimal places for diesel."
                    : from === to
                      ? "Choose two different hubs."
                      : "No route connects those fleet hubs."}
                </p>
              )}
            </div>
            <div className="save-trip">
              <button
                className={same ? "secondary" : "primary"}
                type="button"
                disabled={!trip || !fuel || same}
                onClick={() => tools.change(truck, (r) => ({ ...r, trip: route }))}
              >
                {same ? (
                  <>
                    <Check size={17} />
                    Trip saved
                  </>
                ) : (
                  <>
                    <MapPinned size={17} />
                    {saved ? "Update trip" : `Save trip for #${truck.unit_number}`}
                  </>
                )}
              </button>
              {saved && !same && (
                <button type="button" className="text-button" onClick={() => restore(saved)}>
                  Revert
                </button>
              )}
              {saved && (
                <button
                  className="icon-button"
                  type="button"
                  aria-label="Remove saved trip"
                  title="Remove saved trip"
                  onClick={() => tools.change(truck, (r) => ({ ...r, trip: undefined }))}
                >
                  <Trash2 size={17} />
                </button>
              )}
            </div>
            {trip && (
              <>
                <div className="row-title">
                  <h3>Hubs along the way</h3>
                  <small>{trip.stops.length} stops</small>
                </div>
                <ol className="route-stops">
                  {trip.stops.map((h, i) => {
                    const leg = trip.legs[i - 1];
                    return (
                      <li key={h.hub_id}>
                        {leg && (
                          <small>
                            {leg.via} · {milesLabel(leg.miles)}
                          </small>
                        )}
                        <button type="button" aria-pressed={h === selected} onClick={() => choose(h, true)}>
                          <span className="stop-no">
                            <span className="sr-only">Stop </span>
                            {i + 1}
                          </span>
                          <b>{h.name}</b>
                          {part ? <Stock value={known(h)} /> : <small>{time(h)} min</small>}
                        </button>
                      </li>
                    );
                  })}
                </ol>
                {fuel && (
                  <button
                    className="text-button trip-export"
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        `${truck.unit_number}-${from}-${to}`,
                        tripCsv(truck, trip, route, part, known),
                      )
                    }
                  >
                    <Download size={16} />
                    Export trip sheet · CSV
                  </button>
                )}
              </>
            )}
            <small className="map-note">
              <Fuel size={16} />
              Sample highway miles and fuel estimates. Check truck restrictions, conditions and fuel stops
              with dispatch before travel.
            </small>
          </div>
        ) : (
          <div className="panel map-sidebar">
            <div className="row-title">
              <h2>Locations</h2>
              <small role="status">
                {choices.length} of {every.length} hubs
              </small>
            </div>
            <label className="catalog-search">
              <Search size={17} />
              <input
                type="search"
                placeholder="City, state or interstate"
                aria-label="Find hubs"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              {text && (
                <button
                  type="button"
                  aria-label="Clear hub search"
                  className="icon-button"
                  onClick={() => setText("")}
                >
                  <X size={15} />
                </button>
              )}
            </label>
            <div className="hub-filters">
              <select aria-label="Sort hubs" value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="near">Nearest</option>
                <option value="name">City A–Z</option>
                <option value="time">{selection.priority ? "Fastest courier" : "Fastest pickup"}</option>
                {part && <option value="stock">Most stock</option>}
              </select>
              {part && (
                <button type="button" onClick={() => setOnlyStock(!onlyStock)} aria-pressed={onlyStock}>
                  In stock
                </button>
              )}
              <button
                type="button"
                aria-label="Saved · Favorite hubs only"
                aria-pressed={fav}
                onClick={() => setFav(!fav)}
              >
                <Star size={14} fill={fav ? "currentColor" : "none"} />
                Saved
              </button>
            </div>
            {!choices.length ? (
              <div className="road-empty">
                <MapPinned size={29} />
                <b>{fav ? "No saved hubs match" : "No matching hubs"}</b>
                <p>
                  {fav
                    ? "Use the star beside a location to save it here."
                    : "Try a city like Dallas or a highway like I-35."}
                </p>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    setFav(false);
                    setText("");
                    setOnlyStock(false);
                  }}
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <ul ref={list} className="hub-list">
                {choices.map((h) => {
                  const current = h === selected;
                  return (
                    <li key={h.hub_id} data-chosen={current}>
                      <button type="button" aria-pressed={current} onClick={() => choose(h, true)}>
                        <span className="list-hub-top">
                          <b>
                            <span className="sr-only">Show </span>
                            {h.name}
                          </b>
                          {part ? (
                            <Stock value={known(h)} />
                          ) : (
                            <small>
                              {time(h)} min {selection.priority ? "courier" : "pickup"}
                            </small>
                          )}
                        </span>
                        <small>
                          {h === hub ? "Active hub" : milesLabel(directMiles(hub, h))} · {h.corridor}
                        </small>
                      </button>
                      <Favorite hub={h} starred={isStar(h)} onClick={() => tools.star(h.hub_id)} />
                    </li>
                  );
                })}
              </ul>
            )}
            <small className="map-note">
              <MapPin size={15} />
              Straight-line miles from {city(hub)}. Sample locations and times.
            </small>
          </div>
        )}
      </div>
    </section>
  );
}
