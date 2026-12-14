import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import passages from "../data/mock/policies/passages.json";
import policy from "../data/mock/policies/summit.json";
import { compileDocuments, parseDocument } from "../scripts/index-policies.mjs";

const root = resolve("data/mock");
const file = readFileSync(resolve(root, "policies/documents/summit.md"), "utf8");

test("the portable compiler builds the same reviewed index from a Markdown policy and a PDF", async () => {
  const docs = await compileDocuments(root);
  assert.deepEqual(docs, passages);
  assert.equal(docs[0].sections.length, 11);
  assert.equal(docs[1].sections.length, 6);
  assert.equal(docs[1].format, "pdf");
  assert.equal(
    docs[1].sections[0].excerpt,
    "Drivers pay the first $12 for an oil filter. Pioneer covers the rest.",
  );
});

test("a mismatched policy identity, section, category or excerpt fails the build", () => {
  for (const invalid of [
    file.replace("summit /", "pioneer /"),
    file.replace(" / 1.1", " / 1.0"),
    file.replace("1.1 | oil_filter", "1.1 | brakes"),
    file.replace("100%", "50%"),
    file.slice(0, file.indexOf("## 3.2")),
    file + file.slice(file.indexOf("## 3.2")),
  ]) {
    assert.throws(() => parseDocument(invalid, policy), /mismatch|Review|Duplicate or missing/);
  }
  const normalized = parseDocument(file.replaceAll("\n", "\r\n"), policy);
  assert.deepEqual(normalized.sections, passages[0].sections);
});
