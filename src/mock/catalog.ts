import type { Part, Truck } from "./schema";

export const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export const compact = (code: string) => normalize(code).replaceAll(" ", "");

export function fitment(part: Part, truck: Truck) {
  const match = part.fits.find(
    (fit) =>
      fit.make === truck.make &&
      fit.model === truck.model &&
      truck.year >= fit.from &&
      truck.year <= fit.to &&
      (!fit.engines || fit.engines.includes(truck.engine)) &&
      (!fit.brakes || fit.brakes === truck.brakes),
  );
  return !match ? "incompatible" : match.verify_vin ? "verify" : "exact";
}
export function fitsTruck(part: Part, truck: Truck) {
  return fitment(part, truck) === "exact";
}

export const referenceCodes = (part: Part) =>
  part.reference ? [part.reference.code, ...(part.reference.previous ?? [])] : [];

export const searchableNames = (part: Part) =>
  [
    part.sku,
    part.name,
    part.oem,
    part.brand,
    part.legacy_sku,
    ...referenceCodes(part),
    part.reference?.description,
    ...part.aliases,
  ].filter((n): n is string => !!n);

export function productCodes(part: Part) {
  return [
    part.sku,
    part.legacy_sku,
    part.oem,
    ...part.aliases.filter((a) => /^\S*\d{3,}\S*$/.test(a)),
  ].filter((n): n is string => !!n);
}
export const partForCode = (parts: Part[], code: string) => {
  const key = compact(code);
  return (
    parts.find((p) => compact(p.sku) === key) ??
    parts.find((p) => productCodes(p).some((c) => compact(c) === key))
  );
};

export function codeTokens(input: string) {
  // Full catalog identifiers take precedence over text matches. Never guess from a fragment.
  const tokens =
    input
      .toUpperCase()
      .replace(/[‐‑–—]/g, "-")
      .match(/[A-Z0-9]+(?:-[A-Z0-9]+)*/g) ?? [];
  return tokens.filter((t) =>
    /^(?:[A-Z]{1,6}-?\d{2,}[A-Z0-9-]*|\d{2}-\d{4,}-\d{2,}|\d{2}-\d{3}|\d{5,}[A-Z]*|\d{4,}[A-Z]{2}|ABP-?N60B-?\d{5}L)$/.test(
      t,
    ),
  );
}

export function candidates(parts: Part[], truck: Truck, category: Part["category"]) {
  const same = parts.filter((p) => p.category === category);
  return [
    ...same.filter((p) => fitsTruck(p, truck)),
    ...same.filter((p) => fitment(p, truck) === "verify"),
  ];
}

export function popularParts(parts: Part[], truck: Truck) {
  if (
    !["Cascadia", "VNL 760", "VNL 860"].includes(truck.model) &&
    !(truck.model === "T680" && truck.engine === "Cummins X15")
  ) {
    // Choose parts for the particular build, including a VIN check if an assembly varies.
    return (
      [
        "oil_filter",
        "brakes",
        "air_filter",
        "battery",
        "fuel_filter",
        "dryer",
        "lighting",
        "alternator",
      ] as const
    )
      .flatMap((key) => candidates(parts, truck, key).slice(0, 1))
      .slice(0, 4);
  }
  const main = parts.slice(0, 4);
  // Keep the standard lamp visible for a mismatch. The fit check offers a chassis-specific option.
  return main.map((p) => (p.category === "lighting" ? p : (candidates(parts, truck, p.category)[0] ?? p)));
}

export function matchParts(parts: Part[], input: string, truck?: Truck): Part[] {
  const query = normalize(input);
  if (!query) return [];
  const words = ` ${query} `;
  const codes = codeTokens(input);
  const coded = new Set<Part>();
  for (const code of codes) {
    const hit = partForCode(parts, code);
    if (!hit) return [];
    coded.add(hit);
  }
  if (coded.size) return [...coded];
  const aftermarket = words.includes(" aftermarket ");
  const oem = words.includes(" oem ");
  const named = parts.filter((p) =>
    [p.name, ...p.aliases].some((a) => words.includes(` ${normalize(a)} `)),
  );
  const byCategory = new Set(named.map((p) => p.category));
  const branded = parts.find(
    (p) =>
      words.includes(` ${normalize(p.brand)} `) &&
      !["Volvo", "Freightliner", "Detroit", "PACCAR", "Mack"].includes(p.brand),
  );
  const matches: Part[] = [];
  for (const category of byCategory) {
    const ranked = truck
      ? candidates(parts, truck, category)
      : parts.filter((p) => p.category === category);
    let pool = ranked.length ? ranked : parts.filter((p) => p.category === category);
    if (oem !== aftermarket) pool = pool.filter((p) => p.sourcing === (oem ? "OEM" : "Aftermarket"));
    if (branded) pool = pool.filter((p) => p.brand === branded.brand);
    const specific = pool.find((p) => words.includes(` ${normalize(p.name)} `));
    const main = specific ?? pool.find((p) => named.includes(p)) ?? pool[0];
    if (main) matches.push(main);
  }
  if (matches.length || named.length) return matches;
  if (/^(?:a |an |any |show |show me |which |what )?(?:filters?|filter options)$/.test(query)) {
    return parts.filter((p) => p.category.endsWith("_filter") && (!truck || fitsTruck(p, truck)));
  }
  return [];
}
