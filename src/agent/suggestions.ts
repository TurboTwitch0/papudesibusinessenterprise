import "server-only";
import type { Part } from "../mock/schema";

// Only descriptions of the catalog items belong here. No diagnosis, coverage or prices.
const examples: Record<Part["category"], string[]> = {
  oil_filter: ["motor oil cartridge", "engine oil element", "lubricant cartridge"],
  fuel_filter: ["diesel water separator", "diesel fuel element", "fuel cartridge"],
  air_filter: ["air intake element", "engine intake cartridge", "intake air cleaner"],
  lighting: ["front lamp assembly", "head lamp unit", "low beam head lamp"],
  battery: ["group 31 starting power", "starting batteries", "12 volt starting battery"],
  belt: ["accessory drive strap", "serpentine drive", "accessory belt"],
  brakes: ["front axle pads", "disc pad kit", "friction pads"],
  wipers: ["windshield blade", "windscreen rubber"],
  def: ["diesel emissions liquid", "SCR fluid jug"],
  dryer: ["desiccant element", "air system cartridge"],
  tire: ["steer axle rubber", "highway tread rubber"],
  alternator: ["160 amp generator", "engine driven generator", "charging generator"],
};

const stop = new Set(
  "about am an and any are at buy can check cost do does fit for from get have how i in is it me much my need of on one or order part please price quote replacement show stock the this to truck want what where will with you".split(
    " ",
  ),
);

function words(text: string) {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 1 && !stop.has(w)),
  );
}

// Binary term frequency + inverse document frequency over just the allowed listings.
// Two shared words are required. The driver chooses a suggestion before a lookup.
export function relatedParts(parts: Part[], message: string): string[] {
  const query = words(message);
  if (query.size < 2 || query.size > 10) return [];
  const phrases = parts.flatMap((p) =>
    [p.name, ...p.aliases, ...examples[p.category]].map((term) => ({ sku: p.sku, tokens: words(term) })),
  );
  const frequency = new Map<string, number>();
  for (const { tokens } of phrases) {
    for (const term of tokens) frequency.set(term, (frequency.get(term) ?? 0) + 1);
  }
  const weight = (w: string) => (1 + Math.log((1 + phrases.length) / (1 + (frequency.get(w) ?? 0)))) ** 2;
  const norm = (v: Set<string>) => Math.sqrt([...v].reduce((sum, w) => sum + weight(w), 0));
  const size = norm(query);
  const scores = new Map<string, number>();
  for (const { sku, tokens } of phrases) {
    const common = [...tokens].filter((w) => query.has(w));
    if (common.length < 2) continue;
    const score = common.reduce((sum, w) => sum + weight(w), 0) / (size * norm(tokens));
    if (score >= 0.62) scores.set(sku, Math.max(scores.get(sku) ?? 0, score));
  }
  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([sku]) => sku);
}
