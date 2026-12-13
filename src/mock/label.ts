import type { Part } from "./schema";
import { partForCode, productCodes } from "./catalog";

// OCR can confuse I, L and O in numeric positions. Never treat a partial or obsolete code as a fit.
export function readPartLabel(text: string, parts: Part[]) {
  const source = text
    .toUpperCase()
    .replace(/[‐‑–—]/g, "-")
    .slice(0, 12000);
  const hits = new Set<Part>();
  const codes = new Set(parts.flatMap(productCodes));
  for (const code of codes) {
    const clean = code.replaceAll("-", "");
    const digits = [...clean].map((c) => (c === "0" ? "[0O]" : c === "1" ? "[1IL]" : c));
    const pattern = digits.join("[ \\t.:/-]?");
    if (!new RegExp(`(?<![A-Z0-9_-])${pattern}(?![A-Z0-9_-])`).test(source)) continue;
    const hit = partForCode(parts, code);
    if (hit) hits.add(hit);
  }
  return parts.filter((p) => hits.has(p));
}
