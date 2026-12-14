import "server-only";
import type { DemoFleet, Selection } from "../mock/schema";
import { hubPosition, locationText } from "./locations";
import { fuelEstimate, milesLabel, planTrip } from "../mock/network";
import { truckDetails } from "../mock/selection";
import { type DemoOrder, type DemoQuote, money } from "../mock/simulation";
import type { AssistantAnswer, FleetTopic } from "./contracts";
import { city, dollars } from "../mock/worklist";

const manual =
  "https://www.dtnatechlit.com/portal-public/0000009834-dd-platform-gen-5-operator-manual/0000009834.xml/$/";
const oilSources = [
  { title: "Detroit oil capacity", url: `${manual}0000008912` },
  { title: "DD15 intervals · Table 2", url: `${manual}v4811032` },
];

function coverage(fleet: DemoFleet, q: DemoQuote) {
  if (q.approval) {
    const why = q.managerOnly
      ? `Unit #${q.unit_number} needs review for every order.`
      : q.overLimit
        ? `The fleet share exceeds the ${dollars(q.truck.preapproval_cents)} unit limit.`
        : `${fleet.name} requires approval for this replacement.`;
    return `${why} ${fleet.manager} reviews the request before a price is assigned to you.`;
  }
  if (q.due === null) return "I can’t confirm coverage for this part. Check with your fleet manager.";
  if (q.due === 0) return `${fleet.name} covers the full ${money(q.total)}. You pay $0.00.`;
  if (q.rule?.coverage.kind === "uncovered")
    return `${fleet.name} excludes this replacement. You can request an exception or pay ${money(q.due)} yourself.`;
  if (q.rule?.coverage.kind === "deductible")
    return `Your deductible is ${money(q.due)}. ${fleet.name} pays the remaining ${money(q.total - q.due)}.`;
  return `After fleet coverage, your share is ${money(q.due)}.`;
}

function stock(q: DemoQuote) {
  const name = city(q.hub);
  if (!q.stock.available)
    return `${name} has none available${q.stock.held ? ` with ${q.stock.held} on hold` : ""}. Check the other hubs below.`;
  return `${name} has ${q.stock.available} available in bin ${q.bin}.`;
}

export function explainQuote(q: DemoQuote, fleet: DemoFleet, question: string) {
  const { part, hub, truck } = q;
  const references = part.source ? [{ title: "Parts reference", url: part.source }] : [];
  const ref = `${part.brand} ${part.sku}`;
  if (!q.fits)
    return {
      message:
        q.fit === "verify"
          ? `Hold off on ${ref} until the VIN is checked. ${part.fit_note} I can save a verification request for unit #${q.unit_number}.`
          : `${ref} doesn’t match unit #${q.unit_number}, a ${truck.year} ${truck.make} ${truck.model} with the ${truck.engine}. I’ve blocked ordering this part for that truck.`,
      references,
    };
  const info: string[] = [];
  const details = /\b(core|warranty|included|includes|box|comes with|seal|hardware)\b/i.test(question);
  const technical =
    /\b(oil change|change (?:the |my |this )?(?:engine )?oil|capacity|service|how much oil|how many quarts|drain|intervals?|quarts?|fill|how often|miles)\b/i.test(
      question,
    );
  const location =
    /\b(where|bin|dock|pickup|pick up|counter|address|stock|locations?|hubs?|when|how many|how soon|how fast)\b/i.test(
      question,
    );
  const isDD15 = part.category === "oil_filter" && truck.engine === "Detroit DD15" && truck.year >= 2021;
  if (details) {
    info.push(
      `The fleet catalog lists ${part.warranty_months ? `a ${part.warranty_months}-month parts warranty` : "no parts warranty for this consumable"} and ${q.core ? `a refundable ${money(q.core)} core deposit` : "no core charge"}. ${part.in_box}`,
    );
  } else if (isDD15 && technical) {
    if (/\b(next|due|overdue)\b/i.test(question))
      info.push(
        "I’d need the last service reading, current mileage, engine hours and duty cycle to determine when this truck is due.",
      );
    info.push(
      "Detroit lists 43.0 L (45 US qt) for a Gen 5 DD15 oil and filter change. Check the level against the dipstick and confirm the engine build.",
    );
    info.push(
      "With approved DFS 93K222 or 93K223 oil and ULSD, change the filter with the oil. Detroit lists 75,000 mi for efficient long haul, 60,000 mi for long haul, 45,000 mi or 1,000 h for short haul, and 35,000 mi or 750 h for severe service. Use whichever comes first. Check the duty cycle and maintenance monitor.",
    );
    references.unshift(...oilSources);
  } else if (part.category === "oil_filter" && technical) {
    info.push(
      `This unit runs a ${truck.engine}. I can check its filter, but I don’t have a verified oil capacity or service interval for this engine build. Check the operator’s manual by engine serial number.`,
    );
  } else if (!location) {
    switch (part.category) {
      case "brakes":
        info.push(
          `Unit #${q.unit_number} has ${truck.brakes} air discs on its build sheet. ${ref} covers one axle. Verify the caliper tag and duty rating before fitting the pads.`,
        );
        break;
      case "oil_filter":
        if (isDD15) {
          info.push(
            `Your DD15 uses a Gen 5 cartridge. ${ref} matches the fleet’s ${part.oem} housing reference. Detroit lists 43.0 L (45 US qt) for an oil and filter change.`,
          );
          references.unshift(oilSources[0]);
        } else
          info.push(
            `${ref} matches the ${truck.engine} listed for unit #${q.unit_number}. ${part.fit_note}`,
          );
        break;
      case "lighting":
        info.push(
          `I found the driver-side LED assembly for your ${truck.model}. Confirm the connector and lamp label before release.`,
        );
        break;
      case "air_filter":
        info.push(
          `${ref} matches the primary air filter on unit #${q.unit_number}. Check the housing number and perimeter seal before fitting it.`,
        );
        break;
      default:
        info.push(`${ref} matches the fleet build for unit #${q.unit_number}. ${part.fit_note}`);
    }
  }
  info.push(stock(q));
  if (q.stock.available) {
    if (q.priority)
      info.push(
        `Roadside courier is about ${hub.express_minutes} min after release. The ${money(q.rush)} rush fee is included below.`,
      );
    else if (/\b(courier|delivery|roadside|asap|urgent|rush|stranded|broken down|stuck)\b/i.test(question))
      info.push(
        "For a local emergency courier, switch on Roadside to check the rush fee and get a new quote. The current total is for pickup.",
      );
    else if (location)
      info.push(`Allow ${hub.pickup_minutes} min after release at ${hub.address}. ${hub.instructions}`);
    info.push(coverage(fleet, q));
  }
  return { message: info.join(" "), references };
}

export function compareParts(listings: DemoQuote[]) {
  const [oe, am] = listings;
  const difference = oe.part.price_cents - am.part.price_cents;
  const savings =
    difference > 0
      ? `The ${am.part.brand} alternative saves ${money(difference)} before coverage.`
      : difference < 0
        ? `The OEM part costs ${money(-difference)} less before coverage.`
        : "Both prices match before coverage.";
  const advice =
    oe.part.category === "brakes"
      ? "Match the ADB22X caliper ID and friction duty rating. The aftermarket BA237 is a linehaul option."
      : oe.part.category === "air_filter"
        ? "Check the housing and seal profile on either element."
        : oe.part.category === "lighting"
          ? "Check the driver-side connector and factory LED package."
          : "Check the engine serial number and filter housing.";
  const policy = oe.approval && am.approval ? " Both require manager approval." : "";
  return `For unit #${oe.unit_number}, ${oe.part.brand} ${oe.part.sku} is the OEM choice with a ${oe.part.warranty_months}-month catalog warranty. ${savings} ${advice}${policy}`;
}

export function fleetAnswer(
  fleet: DemoFleet,
  context: Selection,
  orders: DemoOrder[],
  topic: FleetTopic,
  question: string,
): AssistantAnswer {
  const { hub, truck } = truckDetails(fleet, context);
  const unit = `unit #${truck.unit_number}`;
  const manager = fleet.manager;
  const result: AssistantAnswer = {
    kind: "answer",
    provider: "local",
    topic,
    message: "",
    options: [],
    tools: [topic === "orders" ? "read_order_history" : "check_fleet_context"],
  };
  if (topic === "trip") {
    const text = locationText(question);
    const named = fleet.hubs
      .map((h) => ({ h, index: hubPosition(text, h) }))
      .filter((entry) => entry.index >= 0)
      .sort((a, b) => a.index - b.index);
    const from = named.length === 2 ? named[0].h : hub;
    const to = named.at(-1)?.h;
    const trip = to && named.length <= 2 ? planTrip(fleet.hubs, from.hub_id, to.hub_id) : null;
    const fuel = trip && fuelEstimate(trip.miles, truck.mpg, 3.85);
    if (to && trip && fuel) {
      result.trip = { from: from.hub_id, to: to.hub_id };
      result.message = `From ${city(from)} to ${city(to)}, the sample route covers ${milesLabel(trip.miles)} across ${trip.stops.length} hubs. At ${truck.mpg} MPG and $3.85/gal, allow about ${fuel.gallons} gallons or ${money(fuel.cents)}. Open the planner to adjust costs or check parts along the way. Confirm routing with dispatch.`;
    } else
      result.message = `Choose two different hubs in the trip planner for ${unit}. You can adjust diesel prices and MPG, check parts at each stop and save the route on this device.`;
  } else if (topic === "garage") {
    result.message = `${fleet.name} has ${fleet.trucks.length} units. You're working on the ${truck.year} ${truck.make} ${truck.model} (${unit}). Open the garage to switch trucks, review service targets or start a pre-trip log.`;
  } else if (topic === "map") {
    result.message = `Your selected parts counter is in ${hub.name} on ${hub.corridor}. The map compares compatible parts across ${fleet.hubs.length} hubs, with straight-line distances from ${city(hub)}. Choose a hub to update your order location.`;
  } else if (topic === "check") {
    result.message = `Use the walkaround when parked to record six checks for ${unit}. Flag anything the fleet needs to review and add a note. This local log cannot replace a required inspection or send a defect report.`;
  } else if (topic === "service") {
    result.message = `Open the service log for ${unit} to update its mileage, record service and set the next target. You can export the last 40 entries from History.`;
  } else if (topic === "limits") {
    result.message =
      truck.preapproval_cents === 0
        ? `${fleet.name} requires ${manager} to review every order for ${unit}. A review request doesn’t hold inventory or charge you.`
        : `${fleet.name} pre-approves up to ${dollars(truck.preapproval_cents)} of fleet costs per eligible item for ${unit}, including applicable rush and core charges. Part-specific exclusions, deductibles and approval rules still apply. ${manager} reviews requests.`;
  } else if (topic === "hub") {
    const hours = /\b(hours|open|closed)\b/i.test(question)
      ? " I don’t have confirmed counter hours. Check with the hub before traveling."
      : "";
    result.message = `Your selected hub for ${unit} is ${city(hub)} Distribution Hub at ${hub.address}, ${hub.name}. Allow ${hub.pickup_minutes} minutes after release. ${hub.instructions}${hours}`;
  } else if (topic === "roadside") {
    const state = context.priority
      ? "Roadside is on. Review the delivery point in Quick Order before confirming."
      : "Switch on Roadside for a courier quote. Your current selection is counter pickup.";
    result.message = `${city(hub)} Hub lists a ${money(hub.rush_cents)} rush fee and about ${hub.express_minutes} minutes to a local stop after release. ${state} Fleet review still applies. This simulation can’t dispatch help.`;
  } else {
    const id = question.match(/(?:#|\border\s+)([A-F0-9]{8})\b/i)?.[1]?.toUpperCase();
    const requests = /\b(approval|requests?|reviews?)\b/i.test(question);
    const pickup = /\bpickup code\b/i.test(question);
    const matches = orders.filter(
      (o) =>
        o.company_id === context.company_id &&
        o.unit_number === context.unit_number &&
        (!id || o.id === id) &&
        (id || ((!requests || o.status === "review") && (!pickup || (!!o.pickup_code && !o.received_at)))),
    );
    const recent = matches.sort(
      (a, b) => (b.received_at ?? b.updated_at) - (a.received_at ?? a.updated_at),
    )[0];
    if (recent) {
      result.orderId = recent.id;
      result.message = `${id ? "Here’s that record" : "Here’s the latest match"} for ${unit}. Open My orders to search the fleet’s history by PO, SKU or unit.`;
    } else {
      result.message = pickup
        ? `There’s no matching pickup code for ${unit}. Only approved counter orders have a six-digit code. Check My orders for pending payments and requests.`
        : `I couldn’t find a matching order or request for ${unit} in this browser. My orders includes saved items and the history for other ${fleet.name} units.`;
    }
  }
  return result;
}
