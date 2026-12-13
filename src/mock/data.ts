import "server-only";
import companies from "../../data/mock/companies.json";
import catalog from "../../data/mock/parts.json";
import pioneer from "../../data/mock/policies/pioneer.json";
import summit from "../../data/mock/policies/summit.json";
import { readFixtures } from "./fixtures";

// The allowlist is explicit. User input never supplies a file path.
export const data = readFixtures(catalog, companies, [summit, pioneer]);
