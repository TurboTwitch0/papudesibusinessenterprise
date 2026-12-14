import { distance } from "@turf/distance";
import corridors from "../../data/mock/corridors.json";
import type { Hub } from "./schema";

export type Leg = (typeof corridors)[number];
export type Itinerary = { stops: Hub[]; legs: Leg[]; miles: number };

export function directMiles(a: Hub, b: Hub) {
  return Math.round(distance([a.longitude, a.latitude], [b.longitude, b.latitude], { units: "miles" }));
}

export function fleetRoads(hubs: Hub[]) {
  const ids = new Set(hubs.map((h) => h.hub_id));
  return corridors.filter((road) => ids.has(road.from) && ids.has(road.to));
}

// Dijkstra's algorithm on the fictional fleet's highway legs. Hub proximity uses straight-line miles.
export function planTrip(hubs: Hub[], from: string, to: string): Itinerary | null {
  const index = new Map(hubs.map((h) => [h.hub_id, h]));
  if (!index.has(from) || !index.has(to) || from === to) return null;
  const roads = fleetRoads(hubs);
  const pending = new Set(index.keys());
  const miles = new Map([[from, 0]]);
  const prior = new Map<string, Leg>();
  while (pending.size) {
    let nearest = "";
    let cost = Number.POSITIVE_INFINITY;
    for (const id of pending) {
      const d = miles.get(id) ?? Number.POSITIVE_INFINITY;
      if (d < cost) {
        nearest = id;
        cost = d;
      }
    }
    if (!nearest || nearest === to) break;
    pending.delete(nearest);
    for (const road of roads) {
      if (road.from !== nearest && road.to !== nearest) continue;
      const end = road.from === nearest ? road.to : road.from;
      const distance = cost + road.miles;
      if (pending.has(end) && (miles.get(end) ?? Number.POSITIVE_INFINITY) > distance) {
        prior.set(end, { ...road, from: nearest, to: end });
        miles.set(end, distance);
      }
    }
  }
  const total = miles.get(to);
  if (!total) return null;
  const legs: Leg[] = [];
  let cursor = to;
  while (cursor !== from) {
    const leg = prior.get(cursor);
    if (!leg) return null;
    legs.unshift(leg);
    cursor = leg.from;
  }
  return {
    miles: total,
    legs,
    stops: [from, ...legs.map((leg) => leg.to)].map((id) => {
      const hub = index.get(id);
      if (!hub) throw new Error("Unknown stop.");
      return hub;
    }),
  };
}

export function fuelEstimate(miles: number, mpg: number, price: number) {
  if (!(miles > 0 && Number.isFinite(miles) && mpg >= 1 && mpg <= 25 && price >= 0.5 && price <= 20))
    return null;
  const gallons = miles / mpg;
  return { gallons: Math.round(gallons * 10) / 10, cents: Math.round(gallons * price * 100) };
}

export const milesLabel = (value: number) => `${value.toLocaleString("en-US")} mi`;
export function localClock(time: number, hub: Hub) {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
    timeZone: hub.timezone,
  }).format(time);
}
