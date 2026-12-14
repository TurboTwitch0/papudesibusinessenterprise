# OrbitTrucks architecture through Phase 2

OrbitTrucks is a Next.js 16 App Router project with React, TypeScript, and Zod. See the [parts reference guide](catalog.md) for sources and assumptions. Fleet builds, inventory, policy decisions and payments use sample data. The [quick start](../README.md#start-locally) uses the completed project. No separate API process, database, vector store, or credentials are needed.

## How one request works

```text
Catalog JSON + indexed policy ──► POST /api/chat ──► selected fleet
                                                      │
                                       truck + hub + part name or SKU
                                                      │
                                     fit + available units + price
                                                      │
                                     fleet policy rule + driver share
                                                      │
                      no fit, no stock, no rule ◄── quote ──► manager or exception review
                               stop                   │             signed request, no hold
                                              explicit confirmation
                                               /                 \
                                        $0 due                  positive due
                                      fleet-covered              draft + hold
                                          │                     /            \
                                          │            mock payment          cancel
                                          │                 │                  │
                                    confirmed ◄─────────────┘            release hold
                                   deduct one unit
```

1. **Context.** The page reads `company_id`, `unit_number`, `hub_id` and optional `priority=roadside`. It defaults to the first fleet, its first unit and the unit’s home hub. Invalid, repeated or mismatched selections stop the walkthrough. The driver can override the pickup hub. Changing a unit or hub clears old quotes.
2. **Catalog.** The server validates the local JSON and sends only the selected fleet’s listings, prices, hub stock and policy, along with the fictional fleet directory for switching. The chat route matches names, aliases and SKUs. Unclear or approximate matches prompt a choice. Fitment checks make, model, inclusive year range and the engine and brake assembly where specified. A range marked `verify_vin` requires review and cannot be ordered.
3. **Coverage.** The part’s category selects a rule in the current company’s policy. The server retrieves the reviewed passage matching the company, document, version, category and section. Missing, ambiguous or changed language blocks confirmation. All prices and stock come from the catalog and the fleet’s catalog overrides.
4. **Quote.** The demo shows quantity one, price, stock at pickup, compatibility, policy, and amount due. An unresolved approval or missing rule has no numeric driver amount. Missing coverage, an incompatible truck, or unavailable stock prevents confirmation.
5. **Order.** Only the active quote’s confirmation button can create a sample order. The server rebuilds the quote, validates the signed ten-minute offer and checks the submitted history. Reusing an order ID with the current history returns its existing state. A driver payment is simulated in a local dialog. Approval and exception requests follow their own confirmation paths. They carry a PO and fulfillment context, reserve no inventory and can be withdrawn. No financial information is collected.

6. **Receipt.** After a driver acknowledges a handoff, the server signs a `received_at` timestamp on the confirmed order. A counter pickup requires the original six-digit code. A courier receipt requires explicit acceptance and no code. A replay keeps the timestamp and inventory unchanged. Reordering opens a new quote against current stock and policy.

The [chat reference](chat.md) covers the five request actions, local matching, model boundaries, signed demo state and policy compilation.

## Data contracts

| File | Key fields | What to edit |
| --- | --- | --- |
| [companies.json](../data/mock/companies.json) | `company_id`, `trucks[]`, `hub_ids[]`, `catalog[]` | Each truck includes `engine`, `brakes`, `vin`, `vin_tail`, `roadside_location`, `home_hub`, `body`, `duty`, `odometer`, `service_at`, `mpg` and `preapproval_cents`. Listings can override `price_cents` |
| [parts.json](../data/mock/parts.json) | `currency`, `hubs[]`, `parts[]` | Each part has a unique SKU, name, aliases, category, base price, fit ranges and stock by hub. Commercial data includes OEM, brand, sourcing, kit contents, warranty and core deposit. Each hub has coordinates, a time zone, an address, corridors, instructions, pickup time, courier ETA and rush fee |
| [corridors.json](../data/mock/corridors.json) | `from`, `to`, `via`, `miles` | A two-way link between sample hubs. All trip calculations restrict vertices and legs to the selected fleet |
| [road-resources.json](../data/mock/road-resources.json) and [map.json](../data/mock/map.json) | State traffic resources and compiled paths | Edit the state links and input coordinates. Rebuild projected markers and boundaries with `npm run map` |
| [summit.json](../data/mock/policies/summit.json) and [pioneer.json](../data/mock/policies/pioneer.json) | `company_id`, `document_id`, `title`, `version`, `rules[]` | One document per fleet, with a section, category, sample rule text, and structured coverage per rule |
| [Summit Markdown](../data/mock/policies/documents/summit.md) and [Pioneer PDF](../data/mock/policies/documents/pioneer.pdf) | Title, identifiers, labeled sections and reviewed policy text | Source passages for the matching structured rules |
| [schema.ts](../src/mock/schema.ts) | Runtime Zod schemas and inferred types | Required fields, identifiers, categories, ranges, nonnegative inventory, and allowed coverage shapes |
| [fixtures.ts](../src/mock/fixtures.ts) | Reference and uniqueness checks | Reject unknown hubs and SKUs, duplicate keys, invalid fleet selections, and missing policy files |
| [simulation.ts](../src/mock/simulation.ts) | `DemoQuote`, `DemoOrder`, `DemoPayment` | Local decisions, order states, exact amount checks, and stock changes |

### Price and coverage

Money uses integer USD cents. The total is one item at the fleet contract price, plus its refundable core deposit and any roadside fee. The sample fleet advances both fees for eligible items. An exclusion puts the full total on the driver unless they request a policy exception. No taxes, bulk quantities, actual GPS or real core refunds are calculated.

| Coverage kind | Driver share |
| --- | --- |
| `fleet` | Zero |
| `deductible` | The smaller of `price_cents` and `deductible_cents` |
| `percentage` | Round the driver’s remaining percentage to the nearest cent, with half cents rounded up |
| `uncovered` | Total including fees for self-pay. An exception request has no settled driver amount |
| `approval` | Unknown until review. The demo can record a local request |

After computing coverage, compare the fleet’s share with the unit’s pre-approval limit. A share at a positive limit is allowed. A zero limit means all purchases require a manager. A higher share requires manager review and leaves the amount due unknown. The driver never automatically absorbs the excess. An explicit approval rule always takes precedence.

For Summit’s `K297277`, the $199.00 catalog price becomes $184.50 under the contract. Policy section 1.2 sets a $35.00 deductible. The fleet share is $149.50. With six items initially on hand, confirming the quote creates one pending hold, leaving five available. The local `payment.completed` event must match fleet, order ID, currency, and $35.00 amount. Success leaves five on hand, zero held, and five available. A repeat event has no effect. Cancellation before payment restores all six.

### State and trust

The review list stores only the SKU, fleet, unit, hub, pickup priority and action type. Each saved item is unique per unit, location and SKU. Updating its pickup priority replaces that entry. Reopening it fetches a fresh quote. Confirmation replaces the entry with the signed order. The badge counts saved items, pending reviews, drafts and confirmed orders awaiting handoff. Completed, cancelled and archived records stay out of the badge.

[The scanner](../src/components/Scanner.tsx) reads photos locally with native barcode support where available and a Tesseract.js text reader loaded on demand. The scanner accepts JPEG, PNG or WebP files up to 12 MB, suggests only complete codes from the current catalog, and requires the driver to confirm a match or select a product before sending a SKU question. A small preview remains in memory with the conversation. It does not retain image bytes in storage or transmit a file. The first scan requests the local worker, WebAssembly engine and English language data from the same origin.

[The ledger](../src/components/useLedger.ts) stores orders, an optional read-only archive and the review list in distinct `localStorage` entries keyed by `company_id`. The `storage` event synchronizes tabs on one origin. The ledger locks the read, mutation and save using Web Locks where supported and checks the current records again before saving. This helps avoid stale writes in a single browser. A failed storage operation triggers an in-memory fallback. The UI shows a warning. The server never modifies the fixture files. It recomputes inventory from the original stock and the signed sample orders submitted with each question. The browser uses the same calculation for the catalog and other pickup locations. Two sample fleets that use the same hub have independent counts. History restore checks records against the current truck, hub, catalog, and policy.

[Driver tools](../src/components/useDriverBook.ts) store hub favorites by fleet and keep a separate odometer, service target, last 40 entries, walkaround draft and saved trip for each truck. Browser storage events refresh other tabs. The driver book is independent of signed order history. Its free-text notes stay on the device unless the user exports them. Fleet reset clears both stores. Archiving preserves driver notes.

[The map](../scripts/build-map.mjs) projects a Census basemap and sample hub coordinates once. [The planner](../src/mock/network.ts) uses Dijkstra’s algorithm over the allowed two-way corridor graph. Nearby hubs are sorted by great-circle distance from the active hub. Fuel estimates use total sample road miles divided by MPG, multiplied by diesel price and rounded to cents. No location permission or remote map service is needed. [The fleet guide](fleet.md) covers map credits, data limits and exports.

Anyone running the demo can select either fleet and edit browser storage. A client can discard or replay an older valid history. **Use fictional data only.** The selection menu and per-fleet filtering are for testing. Real purchases require authenticated fleet membership, inventory reservations shared across drivers, durable server-side records, transaction-level idempotency, and verified payment events.

### Change the fixtures

- To simulate low stock, edit the selected part’s `stock.DAL` in `parts.json` and reset the sample fleet. Each active hub needs a count and a bin code. Use zero for an empty location.
- To add a city, add the hub to the fixture and fleet lists, add bins and stock for every SKU and connect it to each relevant fleet network. Verify the state traffic resource. Run `npm run map` and check the generated diff.
- To test a negotiated price, edit `price_cents` on the matching fleet listing. Omit the override to use the base price.
- To change a deductible, update the structured `deductible_cents`, the rule text and its corresponding source passage. The calculation reads only the structured field. Review every numeric term against the source as part of this change.
- To add a company, give it a unique ID, trucks, valid hub and SKU references, and one matching policy document. Import that document explicitly in [data.ts](../src/mock/data.ts). No request can supply a filesystem path.
- After editing fixtures, run `npm run check`. Update the expected results if you intentionally change a test scenario. Restart the dev server if the fixture change has not been picked up.

## How the blank project was created

The supplied archive already includes the app. For reference, these commands reproduce the base Next.js scaffold and dependency choices in a **new empty directory**. They do not generate the custom source, sample JSON, tests, or artwork. Use the supplied lockfile with `npm ci` to reproduce the exact installed versions.

```sh
mkdir orbittrucks
cd orbittrucks
npx --yes create-next-app@16.5.1 . --ts --biome --app --src-dir --no-tailwind --no-react-compiler --use-npm --import-alias "@/*" --empty --no-agents-md --no-agent-feedback --yes
npm install --save-exact zod@4.6.7 lucide-react@1.91.0 @fontsource-variable/inter@5.3.2 @fontsource-variable/manrope@5.3.2 server-only@0.0.1 tesseract.js@7.0.0 @turf/distance@7.5.1
npm install --save-dev --save-exact sharp@0.35.6 esbuild@0.28.2 unpdf@3.1.0 @biomejs/biome@2.6.11 @types/node@22.20.8 tsx@4.23.16 @playwright/test@1.66.0 @axe-core/playwright@4.14.1 @tesseract.js-data/eng@1.0.0 d3-geo@3.1.2 topojson-client@3.1.0 us-atlas@3.0.1
```

Biome checks Next.js and React patterns. The local fonts are distributed by Fontsource under their respective Open Font Licenses. The truck and product illustrations are generated examples.

## Phase boundaries

| Phase | Status and scope |
| --- | --- |
| **1 · Setup and local mock** | Implemented. Local JSON, runtime schemas, a guided browser walkthrough, and tests |
| **2 · AI and tools** | Implemented. `/api/chat`, local retrieval, optional model adapters, fleet-scoped PDF and Markdown citations, and deterministic order tools |
| **3 · Free sandbox integrations** | Deferred. Shopify Admin GraphQL will own the catalog and orders. Square Sandbox will collect the driver share. A verified `/api/webhooks/square` handler will reconcile drafts |
| **4 · Driver portal** | The mock now includes a responsive dashboard, garage, service records, walkarounds, stock map, trip planner, scanner, pickup and courier comparison, approval requests, order receipts, CSV reports and printable invoices. Connecting the portal to live services is deferred |
| **5 · Production** | Deferred. Live payments, paid services, custom domains, and DNS are outside this handoff |

The [environment template](../.env.example) defaults to local matching and blank secrets. It includes optional model settings and reserved fields for later phases. No Shopify or Square request is possible in this build. The [Vercel settings](../vercel.json) install the pinned development tools needed by the policy compiler, build Next.js and set privacy headers. Keep the public demo limited to fictional examples.
