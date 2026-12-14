import type { Hub } from "./schema";
import sources from "../../data/mock/road-resources.json";

const states: Record<string, { name: string; url: string }> = sources;
export function roadResources(hub: Hub) {
  const state = hub.name.split(", ")[1];
  const traffic = states[state];
  const forecast = new URL("https://forecast.weather.gov/MapClick.php");
  forecast.searchParams.set("lat", String(hub.latitude));
  forecast.searchParams.set("lon", String(hub.longitude));
  return { traffic, forecast: forecast.href, state };
}
