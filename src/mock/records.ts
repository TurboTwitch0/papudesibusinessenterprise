import { z } from "zod";
export const company = z.string().regex(/^[a-z][a-z0-9_-]{0,47}$/);
export const sku = z.string().regex(/^[A-Z0-9][A-Z0-9-]{1,39}$/);
export const id = z.string().regex(/^[0-9A-F]{8}$/);
export const cents = z.int().min(0).max(103_000_000);
export const selection = z.strictObject({
  company_id: company,
  unit_number: z.string().trim().min(1).max(36),
  hub_id: z.string().regex(/^[A-Z]{3}$/),
  priority: z.literal("roadside").optional(),
});
export const po = z
  .string()
  .trim()
  .min(1)
  .max(36)
  .regex(/^[a-zA-Z0-9#._/ -]+$/);
export const destination = z
  .string()
  .trim()
  .min(3)
  .max(96)
  .regex(/^[a-zA-Z0-9.,# /'·&()–-]+$/);
const stamp = z.int().positive().max(8640000000000000);
export const record = selection.extend({
  id,
  sku,
  total_cents: cents,
  driver_cents: cents.nullable(),
  core_cents: cents,
  rush_cents: cents,
  currency: z.literal("USD"),
  seal: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
  status: z.enum(["pending", "confirmed", "cancelled", "review"]),
  tag: z.enum(["driver-share", "fleet-covered", "approval", "exception"]),
  po: po.optional(),
  destination: destination.optional(),
  pickup_code: z
    .string()
    .regex(/^\d{6}$/)
    .optional(),
  created_at: stamp,
  updated_at: stamp,
  received_at: stamp.optional(),
});
