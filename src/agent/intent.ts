import { data } from "../mock/data";
import type { DemoFleet, Selection } from "../mock/schema";
import { matchParts } from "../mock/simulation";
import type { ProviderName } from "./contracts";
import { type ProviderConfig, suggestPart } from "./provider";
import { relatedParts } from "./suggestions";

const SERVICE =
  /\b(price|cost|coverage|covered|cover|covers|deductible|policy|share|fit|fits|in stock|available|availability|locations?|warehouse|pickup|stock|pay|it|that part|that one)\b/i;
const LOCATIONS = /\b(pickup|hubs?|stock|available|availability|location|locations|where|warehouses?)\b/i;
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
  const engineCode = (name: string) => name.split(" ").at(-1) ?? name;
  const unit = message.match(/(?:\b(?:unit|truck)\s*#?\s*|#)(\d{3,})\b/i)?.[1];
  const wrongTruck = data.directory.some((f) =>
    f.trucks.some(
      (t) =>
        (t.make !== active?.make && hasPhrase(q, t.make)) ||
        (t.model !== active?.model && hasPhrase(q, t.model)) ||
        (t.engine !== active?.engine && hasPhrase(q, engineCode(t.engine))) ||
        (t.vin_tail !== active?.vin_tail && hasPhrase(q, t.vin_tail)),
    ),
  );
  const year = q.match(/\b((?:19|20)\d{2})\s+(?:freightliner|cascadia|volvo|vnl|kenworth|t680)\b/)?.[1];
  if ((unit && unit !== context.unit_number) || wrongTruck || (year && Number(year) !== active?.year))
    return clarify("That’s a different truck. Select the truck name to switch units, then ask again.");
  const atHub = (h: DemoFleet["hubs"][number]) =>
    hasPhrase(q, h.name.split(",")[0]) || hasPhrase(q, h.hub_id);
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
    /\b(?:qty|quantity|order|want|need|buy) (?:[2-9]|\d{2,}|two|three|four|five|six|several|multiple)\b/.test(
      q,
    )
  )
    return clarify("I can quote one item at a time. Enter a part name or SKU for a single unit.");
  // Engine and VIN fragments from the active truck are context, not unknown part codes.
  const vehicleTokens = new Set(active ? [engineCode(active.engine), active.vin_tail, active.model] : []);
  const lookup = message.replace(/\b[a-z]{1,6}-?\d{2,}\b/gi, (word) =>
    vehicleTokens.has(word.toUpperCase()) ? " " : word,
  );
  const matches = matchParts(fleet.parts, lookup);
  const codes = lookup.toUpperCase().match(/\b[A-Z]{2,6}-?\d{2,}\b/g) ?? [];
  if (
    codes.some((code) => !fleet.parts.some((p) => p.sku.replaceAll("-", "") === code.replaceAll("-", "")))
  )
    return clarify(
      "I couldn’t match that SKU in this fleet’s catalog. Check the code or browse available parts.",
    );
  const hub = fleet.hubs.find((h) => h.hub_id !== context.hub_id && atHub(h)) ?? fleet.hubs.find(atHub);
  const airFilter = /\bair filters?\b/.test(q);
  if (/\baftermarket\b/.test(q) && !airFilter && !matches.length)
    return clarify(
      "I can compare the OEM and aftermarket air filters in this fleet’s catalog. Ask about air filters to see both.",
    );
  if (
    airFilter &&
    (/\b(compare|versus|vs|difference|options)\b/.test(q) ||
      (hasPhrase(q, "oem") && hasPhrase(q, "aftermarket")))
  ) {
    if (hub && hub.hub_id !== context.hub_id)
      return clarify("Select that pickup hub before comparing available filters.");
    return {
      kind: "compare",
      skus: fleet.parts.filter((p) => p.category === "air_filter" && p.sourcing).map((p) => p.sku),
    };
  }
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
      !/\b(it|that|this|those|these|the deductible|my deductible)\b/.test(q)) &&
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
      fleet.parts.slice(0, 3).map((p) => p.sku),
    );
  if (
    RULES.test(q) &&
    /^(policy|coverage|warranty|fleet policy|maintenance policy|what is my policy)$/.test(q)
  )
    return { kind: "list", filter: "policy" };
  const words = q.split(" ");
  const near = fleet.parts.filter((p) =>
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
  const related = relatedParts(fleet.parts, message);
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
    "I couldn’t match that to this fleet’s catalog. Try a part name or SKU, like “oil filter” or “BP-4707”.",
  );
}
