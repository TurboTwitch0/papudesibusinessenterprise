import { data } from "../mock/data";
import type { DemoFleet, Selection } from "../mock/schema";
import {
  candidates,
  codeTokens,
  compact,
  fitment,
  matchParts,
  partForCode,
  popularParts,
  referenceCodes,
} from "../mock/catalog";
import type { FleetTopic, ProviderName } from "./contracts";
import { type ProviderConfig, suggestPart } from "./provider";
import { hubPosition, locationText } from "./locations";
import { relatedParts } from "./suggestions";

const SERVICE =
  /\b(price|cost|coverage|covered|cover|covers|deductible|policy|share|fit|fits|in stock|available|availability|locations?|warehouse|pickup|stock|pay|it|that part|that one)\b/i;
const LOCATIONS =
  /\b(bins?|pickup|hubs?|stock|available|availability|location|locations|where|warehouses?)\b/i;
const RULES =
  /\b(policy|warranty|maintenance|coverage|covered|covers?|deductible|fleet pays|rule|section)\b/i;
const CONFIRM_ONLY =
  /^(yes|y|ok(ay)?|please|go ahead|confirm( purchase| order)?|place( the)? order|pay( now)?|proceed|buy( it)?|cancel|checkout|order( it)?)( please)?[.! ]*$/i;
const simplify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const hasPhrase = (s: string, word: string) => ` ${s} `.includes(` ${simplify(word)} `);

function distance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const last = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diag + Number(a[i - 1] !== b[j - 1]));
      diag = last;
    }
  }
  return row[b.length];
}

export type Intent =
  | { kind: "fleet"; topic: FleetTopic }
  | { kind: "part"; sku: string; locations: boolean; policy: boolean; otherHub?: string }
  | { kind: "compare"; skus: string[] }
  | { kind: "choices"; message: string; skus: string[]; provider?: ProviderName }
  | {
      kind: "list";
      filter: "all" | "fleet" | "stock" | "approval" | "policy" | "deductible" | "uncovered" | "covered";
      inStock?: boolean;
    };

export async function identify(
  message: string,
  fleet: DemoFleet,
  context: Selection,
  provider: ProviderConfig,
  previous?: string,
): Promise<Intent> {
  const q = simplify(message);
  const clarify = (message: string, skus: string[] = []): Intent => ({ kind: "choices", message, skus });
  if (!q || CONFIRM_ONLY.test(q))
    return clarify(
      "I couldn’t match that to a part. To order, look up a part and use the confirmation button on its quote.",
    );
  if (/\b(fire|smoke|smoking|brakes failed|lost brakes|can t stop|cannot stop)\b/.test(q))
    return clarify(
      "If there’s an immediate danger, get emergency help. Use this demo only when safely parked. It cannot diagnose a truck.",
    );
  if (
    data.directory.some(
      (f) => f.company_id !== fleet.company_id && (hasPhrase(q, f.company_id) || hasPhrase(q, f.name)),
    )
  )
    return clarify(
      "That’s a different fleet. Select the truck name to change fleets before asking for a quote.",
    );
  const active = fleet.trucks.find((t) => t.unit_number === context.unit_number);
  if (!active) return clarify("Choose a truck first.");
  const engineCode = (name: string) => name.split(" ").at(-1) ?? name;
  const unit = message.match(/(?:\b(?:unit|truck)\s*#?\s*|#)(\d{3,5})\b/i)?.[1];
  const vin = message.match(/\b(?:vin\s*[:#-]?\s*)?([0-9A-HJ-NPR-Z]{17})\b/i)?.[1];
  if (vin && vin.toUpperCase() !== active.vin)
    return clarify("That VIN belongs to a different truck. Check the active unit before ordering.");
  const wrongTruck = data.directory.some((f) =>
    f.trucks.some(
      (t) =>
        (t.make !== active?.make && hasPhrase(q, t.make)) ||
        (t.model !== active?.model && hasPhrase(q, t.model)) ||
        (t.engine !== active?.engine && hasPhrase(q, engineCode(t.engine))) ||
        (t.vin_tail !== active?.vin_tail && hasPhrase(q, t.vin_tail)),
    ),
  );
  const year = q.match(
    /\b((?:19|20)\d{2})\s+(?:freightliner|cascadia|volvo|vnl|kenworth|t680|peterbilt|mack|international|western star|t880)\b/,
  )?.[1];
  if ((unit && unit !== context.unit_number) || wrongTruck || (year && Number(year) !== active?.year))
    return clarify("That’s a different truck. Select the truck name to switch units, then ask again.");
  const placeNames = locationText(message);
  const atHub = (h: DemoFleet["hubs"][number]) => hubPosition(placeNames, h) >= 0;
  if (
    data.directory.some((f) =>
      f.hubs.some((h) => atHub(h) && !fleet.hubs.some((a) => a.hub_id === h.hub_id)),
    )
  )
    return clarify("That pickup hub isn’t available to this fleet. Choose a hub in the truck selector.");
  if (/\b(crash|collision|accident|theft|stolen|flood|vandalism|reimbursement)\b/.test(q))
    return clarify(
      "This demo covers standard replacements only. Ask your fleet manager about this situation before ordering.",
    );
  if (
    !partForCode(fleet.parts, message.replace(/^quick order /i, "")) &&
    /\b(?:qty|quantity|order|want|need|buy) (?:[2-9]|\d{2,}|two|three|four|five|six|several|multiple)\b/.test(
      q,
    )
  )
    return clarify("I can quote one item at a time. Enter a part name or SKU for a single unit.");
  // A build code or VIN in the question describes the truck, not an alternative SKU.
  const hub = fleet.hubs.find((h) => h.hub_id !== context.hub_id && atHub(h)) ?? fleet.hubs.find(atHub);
  const prior = fleet.parts.find((p) => p.sku === previous);
  const elsewhere = hub && hub.hub_id !== context.hub_id;
  if (
    /\b(my orders?|order status|order history|track (?:my )?order|pickup code|my invoice|last order|where s my order|approval status|pending requests?)\b/.test(
      q,
    )
  )
    return { kind: "fleet", topic: "orders" };
  if (
    /\b(pre ?approval limit|pre ?approved (?:up to|amount|limit)|approval threshold|spending limit|fleet limit|my limit|who approves|who is (?:my|the) (?:fleet )?manager)\b/.test(
      q,
    )
  )
    return { kind: "fleet", topic: "limits" };
  if (/\b(pre ?trip|walk ?around|driver check|checklist|truck inspection)\b/.test(q))
    return { kind: "fleet", topic: "check" };
  if (
    /\b(garage|show (?:my |the )?(?:fleet|trucks|vehicles)|switch (?:trucks?|units?)|all (?:trucks|units))\b/.test(
      q,
    )
  )
    return { kind: "fleet", topic: "garage" };
  if (
    /\b(odometer|update (?:my )?mileage|service log|log (?:my )?(?:service|mileage)|maintenance log|service history|service target)\b/.test(
      q,
    )
  )
    return { kind: "fleet", topic: "service" };
  if (
    /\b(trip|route|fuel (?:costs?|estimate|budget)|plan (?:my |a )?drive|distance (?:from|to)|how (?:far|many miles (?:from|to|between)))\b/.test(
      q,
    )
  )
    return { kind: "fleet", topic: "trip" };
  if (
    /\b(hub map|open map|show (?:me )?(?:a |the )?map|map of hubs|all hubs|nearby hubs?|closest hub|nearest hub|find hubs?)\b/.test(
      q,
    )
  )
    return { kind: "fleet", topic: "map" };
  const vehicleTokens = new Set(
    [engineCode(active.engine), active.vin_tail, active.vin, active.model].map((t) => t.toUpperCase()),
  );
  let lookup = message.replace(/\b[a-z0-9]+(?:-[a-z0-9]+)*\b/gi, (word) =>
    vehicleTokens.has(word.toUpperCase()) ? " " : word,
  );
  const tokens = codeTokens(lookup);
  for (const part of fleet.parts) {
    const ref = part.reference;
    if (!ref) continue;
    const code = referenceCodes(part).find((c) => tokens.some((t) => compact(t) === compact(c)));
    if (code || (hasPhrase(q, ref.description) && ref.description.length > 20))
      return clarify(
        `${code ?? ref.code} · ${ref.note} Choose the listed part below to check fitment for unit #${active.unit_number}.`,
        [part.sku],
      );
  }
  const codes = tokens.filter((t) => !["ADB22X", "BX277", "BA237", "36SI", "93K222", "93K223"].includes(t));
  if (codes.some((c) => !partForCode(fleet.parts, c)))
    return clarify(
      "I couldn’t match that SKU in this fleet’s catalog. Check the code or browse available parts.",
    );
  lookup = lookup.replace(/\b(ADB22X|BX277|BA237)\b/gi, (word) =>
    word.toUpperCase() === "BA237" ? "aftermarket brake pads" : "brake pads",
  );
  if (
    !codes.length &&
    (/\b(oil capacity|oil change|change (?:the |my |this )?(?:engine )?oil|oil drain|oil service|how much oil|quarts?|oil intervals?|oil volume|oil fill)\b/.test(
      q,
    ) ||
      (/\b(intervals?|service schedule|service due|due for service|oil|capacity)\b/.test(q) &&
        (/\bdd15\b/.test(q) || prior?.category === "oil_filter") &&
        !/\b(air filter|brake|pump|pressure|coolant)\b/.test(q)))
  )
    lookup += " oil filter";
  if (
    !codes.length &&
    /\bpads?\b/.test(q) &&
    !/\b(brakes?|clutch|slip|floor|pedal|seat|rotor|axle|spring|cab|drum|wear)\b/.test(q)
  )
    lookup += " brake pads";
  const matches = matchParts(fleet.parts, lookup, active);
  if (
    !matches.length &&
    /\b(roadside|rush (?:fee|charge|cost)|courier (?:eta|cost|fee)|emergency delivery|fastest delivery|emergency courier)\b/.test(
      q,
    ) &&
    !(prior && /\b(it|this|that|these|those)\b/.test(q))
  ) {
    if (elsewhere) return clarify("Choose that hub in the truck selector to check its courier fees.");
    return { kind: "fleet", topic: "roadside" };
  }
  if (
    !matches.length &&
    /\b(which hub|hub address|hub details|where is (?:my|the) (?:pickup |distribution )?hub|dock instructions|pickup instructions|how do i pick up|opening hours|are you open|hours|where do i pick up|what hub|where s the counter)\b/.test(
      q,
    ) &&
    !/\b(else|other|another|stock|availability|parts)\b/.test(q)
  ) {
    if (elsewhere)
      return clarify("Choose that hub in the truck selector before checking its pickup details.");
    return { kind: "fleet", topic: "hub" };
  }
  if (
    !matches.length &&
    /\b(bin locations|show bins|which bins|inventory at|hub inventory|parts near me|local stock|what s available)\b/.test(
      q,
    ) &&
    !/\b(filters?|pads?|brakes?|lights?|battery|batteries)\b/.test(q)
  ) {
    if (elsewhere)
      return clarify("Select that pickup hub in the truck selector before listing parts there.");
    return { kind: "list", filter: "stock" };
  }
  if (
    !matches.length &&
    !codes.length &&
    /\bfilters?\b/.test(q) &&
    !/\b(oil|air|fuel|water|transmission|coolant|cabin|hydraulic|exhaust|power steering|separator|pollen|def|dpf|dryer|spin on)\b/.test(
      q,
    )
  ) {
    const brands = fleet.parts
      .filter((p) => hasPhrase(q, p.brand))
      .map((p) => p.brand)
      .filter((b) => !["Freightliner", "Detroit", "Volvo"].includes(b));
    const compatible = (["oil_filter", "air_filter", "fuel_filter"] as const).flatMap((category) =>
      candidates(fleet.parts, active, category).filter((p) => !brands.length || brands.includes(p.brand)),
    );
    const options = brands.length
      ? compatible
      : compatible.filter((p, i) => compatible.findIndex((a) => a.category === p.category) === i);
    if (options.length)
      return clarify(
        "Which filter do you need? Choose the listing to check its housing, fit and price.",
        options.map((p) => p.sku),
      );
  }
  const category = matches[0]?.category ?? prior?.category;
  const requestedComparison =
    /\b(compare|versus|vs|difference|options|cheaper|alternative)\b/.test(q) ||
    (hasPhrase(q, "oem") && hasPhrase(q, "aftermarket"));
  if (category && matches.every((p) => p.category === category)) {
    const eligible = candidates(fleet.parts, active, category);
    const pair = (["OEM", "Aftermarket"] as const).flatMap((source) =>
      eligible.filter((p) => p.sourcing === source).slice(0, 1),
    );
    if (requestedComparison) {
      if (hub && hub.hub_id !== context.hub_id)
        return clarify("Select that pickup hub before comparing available parts.");
      return { kind: "compare", skus: pair.map((p) => p.sku) };
    }
    const source = hasPhrase(q, "aftermarket") ? "Aftermarket" : hasPhrase(q, "oem") ? "OEM" : undefined;
    if (
      source &&
      codes.length &&
      matches[0]?.sourcing !== source &&
      !(source === "OEM" && compact(matches[0]?.oem ?? "") === compact(codes[0]))
    )
      return clarify(
        "That SKU and sourcing option differ. Which one would you like me to check?",
        pair.map((p) => p.sku),
      );
    if (source && !codes.length && !matches.length) {
      const alt = pair.find((p) => p.sourcing === source);
      if (alt) matches.push(alt);
    }
  }
  if (hasPhrase(q, "aftermarket") && !matches.length)
    return clarify(
      "Which part should I compare? Ask about oil filters, pads, air filters or headlamps for this unit.",
    );
  if (
    !matches.length &&
    /\b(check|show|list|what|which)\b/.test(q) &&
    /\b(pickup availability|hub availability|pickup options|hub stock|pickup stock)\b/.test(q) &&
    !/\b(it|that|this|for|these)\b/.test(q)
  ) {
    if (hub && hub.hub_id !== context.hub_id)
      return clarify("Select that pickup hub in the truck selector before listing parts there.");
    return { kind: "list", filter: "stock" };
  }
  if (matches.length > 1)
    return clarify(
      "I found a few matches. Which part should I check?",
      matches.map((p) => p.sku),
    );
  const sku = matches[0]?.sku;
  if (
    !sku &&
    (!previous ||
      /\b(parts|items|catalog|deductibles|all)\b/.test(q) ||
      !/\b(it|that|this|those|these|the deductible|my deductible|bin|how many|how soon)\b/.test(q)) &&
    /\b(show|list|which|what|all|find)\b/.test(q) &&
    /\b(parts|items|catalog|fully covered|100 percent|100 covered|fleet covers?|company covers?|requires? approval|in stock|free|covered by my fleet|deductibles?)\b/.test(
      q,
    )
  ) {
    if (hub && hub.hub_id !== context.hub_id)
      return clarify("Select that pickup hub in the truck selector before listing parts there.");
    const inStock = /\b(stock|available|availability|on hand)\b/.test(q);
    if (/\b(approval|review)\b/.test(q)) return { kind: "list", filter: "approval", inStock };
    if (/\b(excluded|uncovered|not covered|pay in full)\b/.test(q))
      return { kind: "list", filter: "uncovered", inStock };
    if (/\b(fully covered|100|free|zero|no cost|nothing|no deductible)\b/.test(q))
      return { kind: "list", filter: "fleet", inStock };
    if (/\bdeductibles?\b/.test(q)) return { kind: "list", filter: "deductible", inStock };
    if (/\bcover(?:s|ed)?\b/.test(q)) return { kind: "list", filter: "covered", inStock };
    return { kind: "list", filter: inStock ? "stock" : RULES.test(q) ? "policy" : "all" };
  }
  const follow =
    previous &&
    (hub ||
      /\b(bin|how long|warranty|core|rush fee|where is it|what s in the box|in the box|included|how many|where to pick|stock count|how soon|how fast|dispatch|delivery|courier)\b/.test(
        q,
      ) ||
      /^(why|how much|what s my share|what is my share|show locations|where else|what (is|s) (the|my) deductible|what do i pay|how many do you have|how many are left|what s my cost|will this work)$/.test(
        q,
      ) ||
      ((SERVICE.test(q) || RULES.test(q) || LOCATIONS.test(q)) &&
        /\b(it|its|this|that|these|those|they|there|one|why|how much|which hub)\b/.test(q))) &&
    !/\b(filter|pump|tire|tubing|sensor|valve|mirror|hose|starter|radiator|light|wheel|engine)\b/.test(q);
  const part = sku ?? (follow ? previous : null);
  if (part && fleet.parts.some((p) => p.sku === part)) {
    return {
      kind: "part",
      sku: part,
      locations: !!hub || LOCATIONS.test(q),
      policy: RULES.test(q) || hasPhrase(q, "why"),
      otherHub: hub && hub.hub_id !== context.hub_id ? hub.name : undefined,
    };
  }
  if (/^(hello|hi|help|hey|start|what can you do)\b/.test(q))
    return clarify(
      "Ask for a part name or SKU. I can check fit and prices, compare pickup locations, or list parts your fleet covers in full.",
      popularParts(fleet.parts, active)
        .slice(0, 3)
        .map((p) => p.sku),
    );
  if (
    RULES.test(q) &&
    /^(policy|coverage|warranty|fleet policy|maintenance policy|what is my policy)$/.test(q)
  )
    return { kind: "list", filter: "policy" };
  const words = q.split(" ");
  const localParts = fleet.parts.filter((p) => fitment(p, active) !== "incompatible");
  const near = localParts.filter((p) =>
    [p.name, ...p.aliases].some((x) => {
      const term = simplify(x);
      if (term.length < 5) return false;
      const count = term.split(" ").length;
      return words.some((_, i) => {
        const phrase = words.slice(i, i + count).join(" ");
        return (
          Math.abs(term.length - phrase.length) <= 2 && distance(phrase, term) <= (term.length > 8 ? 2 : 1)
        );
      });
    }),
  );
  if (near.length)
    return clarify(
      "Did you mean one of these parts?",
      near.map((p) => p.sku),
    );
  const related = relatedParts(localParts, message);
  if (related.length)
    return clarify("Is this the part you meant? Pick a match to check the catalog.", related);
  const suggested = await suggestPart(provider, message, fleet.parts);
  if (suggested.sku)
    return {
      kind: "choices",
      message: "Is this the part you meant? Select it to check the catalog.",
      skus: [suggested.sku],
      provider: suggested.provider,
    };
  return clarify(
    "I couldn’t match that to this fleet’s catalog. Try a part name or SKU, like “oil filter” or “K297277”.",
  );
}
