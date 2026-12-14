import { LocateFixed, Maximize, Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { fleetRoads, type Leg } from "@/mock/network";
import type { Hub } from "@/mock/schema";
import { city } from "@/mock/worklist";
import mapData from "../../data/mock/map.json";

const points: Record<string, number[]> = mapData.points;
const levels = [1, 1.65, 2.5, 4, 6];
const anchor = (id: string) => [points[id][0] / 960, points[id][1] / 576];
const cities = new Set([
  "SEA",
  "OAK",
  "ONT",
  "DEN",
  "MSP",
  "CHI",
  "EWR",
  "ATL",
  "MIA",
  "HOU",
  "PHX",
  "MEM",
  "SLC",
]);
const roadsPath = (roads: Leg[]) => roads.map((r) => `M${points[r.from]} L${points[r.to]}`).join(" ");
export type HubMarker = {
  hub: Hub;
  stock: number | null;
  visible: boolean;
  favorite: boolean;
  stop: number;
};

// Independent buttons over a projected map keep keyboard selection available at every zoom level.
// The hub list below offers the same destinations with full text and larger targets.
export function NetworkMap({
  pins,
  selected,
  pick,
  active,
  route,
  stock,
}: {
  pins: HubMarker[];
  selected: Hub;
  active: Hub;
  pick: (hub: Hub) => void;
  route: Leg[];
  stock: boolean;
}) {
  const [step, setStep] = useState(0);
  const [focus, setFocus] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number; left: number; top: number; id: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const zoom = levels[step];
  const id = selected.hub_id;
  const base = roadsPath(fleetRoads(pins.map((p) => p.hub)));
  useEffect(() => {
    const el = box.current;
    if (!el || zoom === 1) return;
    const [x, y] = anchor(id);
    el.scrollTo({
      left: x * el.scrollWidth - el.clientWidth / 2,
      top: y * el.scrollHeight - el.clientHeight / 2,
    });
  }, [zoom, id]);
  function keyboardPick(key: string) {
    const pair = (
      { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<
        string,
        number[]
      >
    )[key];
    if (!pair) return false;
    const [dx, dy] = pair;
    const [x, y] = points[id];
    const ranked = pins
      .filter((p) => p.visible)
      .map(({ hub }) => {
        const [a, b] = points[hub.hub_id];
        const forward = (a - x) * dx + (b - y) * dy;
        const across = Math.abs((a - x) * dy - (b - y) * dx);
        return { hub, forward, score: forward + across * 2.4 };
      })
      .filter((r) => r.forward > 0)
      .sort((a, b) => a.score - b.score);
    if (ranked.length) {
      const next = ranked[0].hub;
      pick(next);
      box.current
        ?.querySelector<HTMLButtonElement>(`button[data-hub="${next.hub_id}"]`)
        ?.focus({ preventScroll: true });
    }
    return true;
  }
  function release() {
    drag.current = null;
    setDragging(false);
  }
  return (
    <div className="network-map" data-route={route.length > 0}>
      <span id="map-help" className="sr-only">
        Use the arrow keys to select nearby hubs or select a location in the list.
      </span>
      <div
        className="map-window"
        ref={box}
        data-zoom={step > 0}
        data-panning={dragging}
        onPointerDown={(e) => {
          if (
            step === 0 ||
            e.pointerType !== "mouse" ||
            e.button !== 0 ||
            (e.target as HTMLElement).closest("button")
          )
            return;
          const el = e.currentTarget;
          drag.current = {
            x: e.clientX,
            y: e.clientY,
            left: el.scrollLeft,
            top: el.scrollTop,
            id: e.pointerId,
          };
          el.setPointerCapture(e.pointerId);
          setDragging(true);
        }}
        onPointerMove={(e) => {
          const hand = drag.current;
          if (!hand || e.pointerId !== hand.id) return;
          e.currentTarget.scrollTo(hand.left + hand.x - e.clientX, hand.top + hand.y - e.clientY);
        }}
        onPointerUp={release}
        onLostPointerCapture={release}
        onPointerCancel={release}
      >
        <div className="map-plane" style={{ width: `${100 * zoom}%`, height: `${100 * zoom}%` }}>
          <svg viewBox="0 0 960 576" className="geo" aria-hidden="true">
            <path d={mapData.land} className="geo-land" />
            <path d={mapData.borders} className="geo-borders" />
            {step >= 1 &&
              Object.entries(mapData.labels).map(([state, [x, y]]) => (
                <text key={state} x={x} y={y} textAnchor="middle" fontSize={13 / zoom}>
                  {state}
                </text>
              ))}
            <path d={base} className="geo-roads" vectorEffect="non-scaling-stroke" />
            {route.length > 0 && (
              <>
                <path d={roadsPath(route)} className="geo-track" vectorEffect="non-scaling-stroke" />
                <path d={roadsPath(route)} className="geo-route" vectorEffect="non-scaling-stroke" />
              </>
            )}
          </svg>
          {pins.map(({ hub, stock, visible, favorite, stop }) => {
            const code = hub.hub_id;
            const [x, y] = anchor(code);
            const current = code === id;
            const show = focus ? focus === code : current;
            const type = stock === null ? "hub" : !stock ? "empty" : stock <= 3 ? "low" : "available";
            const stockText = stock === null ? "" : stock ? ` · ${stock} in stock` : " · Out of stock";
            const offset = (code === "DAL" ? 1 : code === "FTW" ? -1 : 0) * Math.max(0, 11 - zoom * 2);
            const label =
              step === 0 &&
              !route.length &&
              cities.has(code) &&
              visible &&
              Math.hypot(x - anchor(id)[0], y - anchor(id)[1]) > 0.115;
            return (
              <button
                type="button"
                key={code}
                className="hub-pin"
                aria-label={`Map · ${stop ? `${stop} ` : ""}${stockText ? `${city(hub)}${stockText} · ${code}` : hub.name}`}
                aria-pressed={current}
                tabIndex={current ? 0 : -1}
                data-hub={code}
                aria-describedby="map-help"
                onKeyDown={(e) => {
                  if (keyboardPick(e.key)) e.preventDefault();
                }}
                data-kind={type}
                data-stop={stop > 0}
                data-home={active.hub_id === code}
                data-favorite={favorite}
                data-shown={visible}
                data-peek={show}
                data-focus={focus === code}
                data-below={y < 0.15}
                style={{ left: `calc(${x * 100}% + ${offset}px)`, top: `${y * 100}%` }}
                onMouseEnter={() => setFocus(code)}
                onMouseLeave={() => setFocus(null)}
                onBlur={() => setFocus(null)}
                onFocus={() => setFocus(code)}
                onClick={() => {
                  setFocus(null);
                  pick(hub);
                }}
              >
                <span className="pin-dot">{stop > 0 ? stop : null}</span>
                {show ? (
                  <span
                    aria-hidden="true"
                    className="map-callout"
                    data-edge={x > 0.77 ? "east" : x < 0.23 ? "west" : "center"}
                  >
                    {city(hub)}
                    {stockText}
                  </span>
                ) : label ? (
                  <span className="map-city">{city(hub)}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
      <div className="map-zoom">
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => setStep(step + 1)}
          disabled={step === levels.length - 1}
        >
          <Plus size={16} />
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => setStep(step - 1)} disabled={!step}>
          <Minus size={16} />
        </button>
        <button type="button" aria-label="Fit US map" onClick={() => setStep(0)} disabled={!step}>
          <Maximize size={15} />
        </button>
      </div>
      <button
        type="button"
        className="map-center"
        title={`Show active hub in ${city(active)}`}
        aria-label="Locate active hub"
        onClick={() => {
          pick(active);
          setStep(1);
        }}
      >
        <LocateFixed size={17} />
      </button>
      <div className="map-key" aria-hidden="true">
        <span data-kind="picked">{selected.hub_id}</span>
        {stock ? (
          <>
            <span data-kind="available">In stock</span>
            <span data-kind="low">Low</span>
            <span data-kind="empty">Out</span>
          </>
        ) : (
          <>
            <span data-kind="hub">Fleet hub</span>
            {route.length > 0 && <span data-kind="route">Trip</span>}
          </>
        )}
      </div>
    </div>
  );
}
