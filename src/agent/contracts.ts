import { z } from "zod";
import type { DemoOrder, DemoQuote } from "../mock/simulation";

import { cents, company, id, sku, selection, record, po, destination } from "../mock/records";
const base = z.strictObject({
  context: selection,
  orders: z.array(record).max(100).default([]),
});
const proof = z.strictObject({
  id,
  sku,
  expires_at: z.int().positive(),
  signature: z.string().regex(/^[0-9a-f]{64}$/),
});
export const requestSchema = z.discriminatedUnion("action", [
  base.extend({
    action: z.literal("ask"),
    message: z.string().trim().min(1).max(240),
    previous_sku: sku.optional(),
  }),
  base.extend({
    action: z.literal("confirm"),
    accepted: z.literal(true),
    quote: proof,
    mode: z.enum(["order", "approval", "exception"]).optional(),
    po: po.optional(),
    destination: destination.optional(),
  }),
  base.extend({ action: z.literal("cancel"), order_id: id }),
  base.extend({
    action: z.literal("receive"),
    accepted: z.literal(true),
    order_id: id,
    pickup_code: z
      .string()
      .regex(/^\d{6}$/)
      .optional(),
  }),
  base.extend({
    action: z.literal("mock_payment"),
    event: z.strictObject({
      type: z.literal("payment.completed"),
      company_id: company,
      order_id: id,
      amount_cents: cents,
      currency: z.literal("USD"),
    }),
  }),
]);

export type ChatInput = z.input<typeof requestSchema>;
export type RequestData = z.output<typeof requestSchema>;
export type QuoteProof = z.infer<typeof proof>;
export type Source = {
  company_id: string;
  document_id: string;
  title: string;
  version: string;
  section: string;
  format: string;
  excerpt: string;
};
export type ProviderName = "local" | "openai" | "gemini" | "groq";
export type DriverTopic = "map" | "garage" | "trip" | "check" | "service";
export type TripRequest = { from: string; to: string };
export type FleetTopic = DriverTopic | "orders" | "limits" | "hub" | "roadside";
export type AssistantAnswer = {
  kind: "answer";
  provider: ProviderName;
  message: string;
  options: string[];
  topic?: FleetTopic;
  orderId?: string;
  listings?: DemoQuote[];
  comparison?: boolean;
  quote?: DemoQuote;
  proof?: QuoteProof;
  reviewProof?: QuoteProof;
  references?: { title: string; url: string }[];
  citation?: Source;
  showLocations?: boolean;
  requestedHub?: string;
  trip?: TripRequest;
  requiresHubChange?: boolean;
  showPolicy?: boolean;
  tools: string[];
};
export type OrderResult = {
  kind: "order";
  orders: DemoOrder[];
  order: DemoOrder;
  paymentLink?: { url: string; amount_cents: number; currency: "USD" };
  tools: string[];
};
export type ChatResponse = AssistantAnswer | OrderResult;
