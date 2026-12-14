import { normalize } from "../mock/catalog";
import type { Hub } from "../mock/schema";

// Detroit is both a city and a powertrain brand. Keep location phrases ("at Detroit",
// "Detroit hub") and remove manufacturer qualifiers before matching pickup locations.
export function locationText(message: string) {
  return ` ${normalize(message)
    .replace(
      /\bdetroit (?=(?:diesel|dd ?\d{2}|engine|oem|genuine|brand|filters?|cartridge|oil|fuel|parts?|a\d{7,})\b)/g,
      "",
    )
    .replace(
      /\b(?:my|the|genuine|oem) detroit\b(?! (?:mi|hub|warehouse|counter|location|pickup|distribution))/g,
      "",
    )} `;
}
export function hubPosition(text: string, h: Hub) {
  const name = text.indexOf(` ${normalize(h.name.split(",")[0])} `);
  const id = text.indexOf(` ${normalize(h.hub_id)} `);
  return name < 0 ? id : id < 0 ? name : Math.min(name, id);
}
