import { z } from "zod";
import type { DemoOrder, DemoQuote } from "../mock/simulation";

const unit = z.string().trim().min(1).max(36);
const company = z.string().regex(/^[a-z][a-z0-9_-]{0,47}$/);
const hub = z.string().regex(/^[A-Z]{3}$/);
const sku = z.string().regex(/^[A-Z0-9][A-Z0-9-]{1,39}$/);
const id = z.string().regex(/^[0-9A-F]{8}$/);
const cents = z.int().min(0).max(100_000_000);
const selection = z.strictObject({
  company_id: company,
  unit_number: unit,
  hub_id: hub,
  priority: z.literal("roadside").optional(),
});
const record = selection.extend({
  id,
  sku,
  total_cents: cents,
  driver_cents: cents,
  currency: z.literal("USD"),
  seal: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
  status: z.enum(["pending", "confirmed", "cancelled"]),
  tag: z.enum(["driver-share", "fleet-covered"]),
});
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
  base.extend({ action: z.literal("confirm"), accepted: z.literal(true), quote: proof }),
  base.extend({ action: z.literal("cancel"), order_id: id }),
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
export type AssistantAnswer = {
  kind: "answer";
  provider: ProviderName;
  message: string;
  options: string[];
  listings?: DemoQuote[];
  comparison?: boolean;
  quote?: DemoQuote;
  proof?: QuoteProof;
  citation?: Source;
  showLocations?: boolean;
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
