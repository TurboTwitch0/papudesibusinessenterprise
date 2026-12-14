import "server-only";
import type { DemoOrder, DemoQuote } from "../mock/simulation";
import type { QuoteProof, Source } from "./contracts";

const encode = new TextEncoder();
const hex = (value: ArrayBuffer) =>
  Array.from(new Uint8Array(value), (x) => x.toString(16).padStart(2, "0")).join("");
declare const OT_DEMO_BUILD_SECRET: string;
let testKey: string | undefined;
function deploymentKey() {
  if (typeof OT_DEMO_BUILD_SECRET !== "undefined") return OT_DEMO_BUILD_SECRET;
  // The test runner imports the handler without a framework build.
  testKey ??= hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
  return testKey;
}
export const makeID = () => hex(crypto.getRandomValues(new Uint8Array(4)).buffer).toUpperCase();
export const QUOTE_TTL = 10 * 60 * 1000;

// The mock cookie binds a demo to a browser and works across stateless functions.
// It cannot establish a fleet identity or replace a durable server-side order ledger.
export async function sessionFor(req: Request, secret = "") {
  const existing = req.headers.get("cookie")?.match(/(?:^|;\s*)ot_demo=([a-f0-9]{64})(?:;|$)/)?.[1];
  const nonce = existing ?? hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
  const key = await crypto.subtle.importKey(
    "raw",
    encode.encode(`orbittrucks/demo/v2/${secret.trim() || deploymentKey()}/${nonce}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
  const sign = async (bytes: Uint8Array<ArrayBuffer>) => hex(await crypto.subtle.sign("HMAC", key, bytes));
  const verify = async (bytes: Uint8Array<ArrayBuffer>, signature?: string) => {
    if (!signature || !/^[0-9a-f]{64}$/.test(signature)) return false;
    const raw = Uint8Array.from(signature.match(/../g) ?? [], (part) => Number.parseInt(part, 16));
    return crypto.subtle.verify("HMAC", key, raw, bytes);
  };
  const orderData = (o: DemoOrder) =>
    encode.encode(
      JSON.stringify([
        "order",
        o.id,
        o.company_id,
        o.unit_number,
        o.hub_id,
        o.priority,
        o.sku,
        o.total_cents,
        o.currency,
        o.driver_cents,
        o.status,
        o.tag,
        o.created_at,
        o.updated_at,
        o.po,
        o.destination,
        o.pickup_code,
        o.rush_cents,
        o.core_cents,
        ...(o.received_at === undefined ? [] : [o.received_at]),
      ]),
    );
  const quoteData = (q: DemoQuote, citation: Source, id: string, expires: number) =>
    encode.encode(
      JSON.stringify([
        "quote",
        id,
        expires,
        q.company_id,
        q.unit_number,
        q.hub_id,
        q.priority,
        q.hub.express_minutes,
        q.truck.year,
        q.truck.make,
        q.truck.model,
        q.truck.engine,
        q.truck.vin_tail,
        q.truck.preapproval_cents,
        q.part.sku,
        q.part.price_cents,
        q.due,
        q.total,
        q.core,
        q.rush,
        q.approval,
        q.canReview,
        q.truck.vin,
        q.truck.brakes,
        q.truck.home_hub,
        q.priority ? q.truck.roadside_location : undefined,
        q.hub.address,
        q.hub.pickup_minutes,
        q.bin,
        q.stock.available,
        q.fits,
        q.canOrder,
        citation.document_id,
        citation.version,
        citation.section,
        citation.excerpt,
      ]),
    );
  const secure = new URL(req.url).protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
  return {
    cookie: existing
      ? null
      : `ot_demo=${nonce}; Path=/api/chat; Max-Age=31536000; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`,
    async seal(o: DemoOrder) {
      return { ...o, seal: await sign(orderData(o)) };
    },
    verifyOrder: (o: DemoOrder) => verify(orderData(o), o.seal),
    async issue(q: DemoQuote, citation: Source, id: string, now: number): Promise<QuoteProof> {
      const expires_at = now + QUOTE_TTL;
      return {
        id,
        sku: q.part.sku,
        expires_at,
        signature: await sign(quoteData(q, citation, id, expires_at)),
      };
    },
    verifyQuote: (q: DemoQuote, src: Source, proof: QuoteProof) =>
      verify(quoteData(q, src, proof.id, proof.expires_at), proof.signature),
  };
}
export type DemoSession = Awaited<ReturnType<typeof sessionFor>>;
