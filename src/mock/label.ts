import type { Part } from "./schema";
import { partForCode, productCodes, referenceCodes } from "./catalog";

// OCR can confuse I, L and O in numeric positions. Never treat a partial or obsolete code as a fit.
export function inspectLabel(text: string, parts: Part[]) {
  const source = text
    .toUpperCase()
    .replace(/[‐‑–—]/g, "-")
    .slice(0, 12000);
  const hits = new Set<Part>();
  const references = new Set(parts.flatMap(referenceCodes));
  const needsCheck: string[] = [];
  const codes = new Set([...parts.flatMap(productCodes), ...references]);
  for (const code of codes) {
    const clean = code.replaceAll("-", "");
    const digits = [...clean].map((c) => (c === "0" ? "[0O]" : c === "1" ? "[1IL]" : c));
    const pattern = digits.join("[ \\t.:/-]?");
    if (!new RegExp(`(?<![A-Z0-9_-])${pattern}(?![A-Z0-9_-])`).test(source)) continue;
    if (references.has(code)) {
      needsCheck.push(code);
      continue;
    }
    const hit = partForCode(parts, code);
    if (hit) hits.add(hit);
  }
  return { matches: parts.filter((p) => hits.has(p)), references: needsCheck };
}

export function readPartLabel(text: string, parts: Part[]) {
  return inspectLabel(text, parts).matches;
}
