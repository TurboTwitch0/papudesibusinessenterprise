import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { extractText } from "unpdf";

const json = (path) => JSON.parse(readFileSync(path, "utf8"));
const normalize = (s) => s.replace(/\s+/g, " ").trim();

/** Parse reviewed, sectioned Markdown or a text-layer PDF export. No runtime file uploads. */
export function parseDocument(source, policy) {
  const clean = source.replaceAll("\r", "").replaceAll("\f", "\n").replaceAll("\u00ad", "");
  const [head, ...body] = clean.split(
    /^[ \t]*(?:##[ \t]+)?(?=[A-Z0-9]+(?:\.\d+)*[ \t]*\|[ \t]*[a-z_]+[ \t]*$)/gm,
  );
  const expected = `${policy.title} ${policy.company_id} / ${policy.document_id} / ${policy.version}`;
  if (normalize(head.replace(/^#\s*/, "")) !== expected) {
    throw new Error(`Document identity mismatch for ${policy.company_id}`);
  }
  const sections = body.map((block) => {
    const [label, ...text] = block.trim().split("\n");
    const [section, category] = label.split("|").map((s) => s.trim());
    const excerpt = normalize(text.join(" "));
    const rule = policy.rules.find((r) => r.category === category && r.section === section);
    if (!rule || !excerpt || normalize(rule.text) !== excerpt) {
      throw new Error(`Review ${policy.document_id} section ${section} against the structured rule`);
    }
    return { section, category, excerpt };
  });
  if (
    sections.length !== policy.rules.length ||
    new Set(sections.map((s) => s.section)).size !== sections.length
  ) {
    throw new Error(`Duplicate or missing sections in ${policy.document_id}`);
  }
  return {
    company_id: policy.company_id,
    document_id: policy.document_id,
    version: policy.version,
    sections,
  };
}

export async function compileDocuments(root) {
  const companies = json(join(root, "companies.json"));
  const documents = [];
  for (const { company_id: id } of companies) {
    if (!/^[a-z][a-z0-9_-]*$/.test(id)) throw new Error("Invalid fleet ID");
    const policy = json(join(root, "policies", `${id}.json`));
    if (policy.company_id !== id) throw new Error("Fleet does not match policy file");
    const path = join(root, "policies", "documents", id);
    const [file, ...others] = [".md", ".pdf"].map((ext) => path + ext).filter(existsSync);
    if (!file || others.length) throw new Error(`Expected exactly one .md or .pdf document for ${id}`);
    if (statSync(file).size > 8_000_000) throw new Error(`Policy file too large for ${id}`);
    const format = file.endsWith(".md") ? "markdown" : "pdf";
    const source =
      format === "markdown"
        ? readFileSync(file, "utf8")
        : (await extractText(new Uint8Array(readFileSync(file)))).text.join("\n");
    if (source.length > 2_000_000 || !source.trim()) throw new Error(`Invalid text layer for ${id}`);
    documents.push({ ...parseDocument(source, policy), format });
  }
  return documents;
}

async function build() {
  const root = fileURLToPath(new URL("../data/mock/", import.meta.url));
  const documents = await compileDocuments(root);
  const out = join(root, "policies", "passages.json");
  const output = `${JSON.stringify(documents, null, 2)}\n`;
  if (!existsSync(out) || readFileSync(out, "utf8") !== output) writeFileSync(out, output);
  console.log(
    `Verified ${documents.reduce((sum, d) => sum + d.sections.length, 0)} sections for ${documents.length} fleets.`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  build().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
