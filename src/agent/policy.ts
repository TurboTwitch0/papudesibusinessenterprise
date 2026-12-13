import "server-only";
import documents from "../../data/mock/policies/passages.json";
import type { DemoFleet, Part } from "../mock/schema";

// Restrict the document set before resolving any section or returning text.
export function check_company_policy(fleet: DemoFleet, part: Part, index = documents) {
  const policy = fleet.policy;
  if (
    policy.company_id !== fleet.company_id ||
    !fleet.parts.some((p) => p.sku === part.sku && p.category === part.category)
  )
    return null;
  const candidates = index.filter(
    (doc) =>
      doc.company_id === fleet.company_id &&
      doc.document_id === policy.document_id &&
      doc.version === policy.version,
  );
  if (candidates.length !== 1) return null;
  const rule = policy.rules.find((r) => r.category === part.category);
  if (!rule) return null;
  const hits = candidates[0].sections.filter(
    (s) => s.section === rule.section && s.category === part.category,
  );
  if (hits.length !== 1 || hits[0].excerpt !== rule.text.replace(/\s+/g, " ").trim()) return null;
  return {
    rule,
    citation: {
      company_id: fleet.company_id,
      document_id: policy.document_id,
      title: policy.title,
      version: policy.version,
      section: rule.section,
      format: candidates[0].format,
      excerpt: hits[0].excerpt,
    },
  };
}
