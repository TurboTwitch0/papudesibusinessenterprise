import type { Part } from "./schema";

// Match a complete printed code against this fleet only. Never create a quote from OCR alone.
export function readPartLabel(text: string, parts: Part[]) {
  const source = text.toUpperCase().replace(/[‐‑–—]/g, "-");
  const hits = new Set<string>();
  for (const match of source.matchAll(/\b([A-Z]{2,6})[ \t]*[-.:/]?[ \t]*([0-9OIL]{2,7})\b/g)) {
    const suffix = match[2].replace(/O/g, "0").replace(/[LI]/g, "1");
    const code = `${match[1]}-${suffix}`;
    if (parts.some((p) => p.sku === code)) hits.add(code);
  }
  return parts.filter((p) => hits.has(p.sku));
}
