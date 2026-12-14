# Chat API and fleet policy sources

The client sends one action per request to [POST /api/chat](../src/app/api/chat/route.ts). The same [server handler](../src/agent/handler.ts) powers the Next.js app and the private Sites build. Only local sample orders and simulated payments are available.

## Run one quote

Start the app with `npm run dev` from the project root. Open a second terminal in that directory, then run this command. No order is created.

```sh
curl --fail-with-body http://localhost:3000/api/chat \
  --header 'Content-Type: application/json' \
  --data '{"action":"ask","context":{"company_id":"summit","unit_number":"4821","hub_id":"DAL"},"message":"What do I pay for brake pads?"}'
```

The expected SKU is `K297277`. The response contains `quote.part.price_cents` of 18450, `quote.stock.available` of 6, `quote.due` of 3500, and section 1.2 of `SF-MAINT-01`. All amounts use integer USD cents. The server returns a short-lived `proof` only for orderable quotes.

## Request and response contracts

Each request includes `context` with a fleet, unit and hub. The server resolves the truck’s model, year, engine, brake assembly, sample VIN and pre-approval limit. The optional `"priority":"roadside"` field inside `context` requests a simulated emergency courier and adds the hub rush fee. Omit it for counter pickup. Changing priority requires a new signed quote. Include the current fleet’s `orders` array on each request after creating a draft or order. Keep the same browser session. See [contracts.ts](../src/agent/contracts.ts) for the Zod schema and [api.ts](../src/components/api.ts) for the TypeScript client.

| Action | Additional input | Result |
| --- | --- | --- |
| `ask` | `message` with 1–240 characters and optional `previous_sku` | Choices, a list of priced matches, or a single quote with its applicable coverage citation and eligible proof |
| `confirm` | `accepted` set to `true`, `mode` set to `order` (default) and `quote` set to `proof` | A fleet-covered order or a pending draft and a local `paymentLink` for the exact driver share |
| `confirm` | `accepted` set to `true`, `mode` set to `approval` or `exception` and `quote` set to `reviewProof` | A signed `review` record. No stock hold or payment link |
| `mock_payment` | `event` with `type` set to `payment.completed`, `company_id`, `order_id`, `amount_cents` and `currency` set to `USD` | The matching pending order becomes confirmed and consumes one held unit |
| `cancel` | `order_id` of a draft or review | Release the hold on a pending payment or withdraw a request. Keep a cancelled record |
| `receive` | `accepted` set to `true`, `order_id`, and the six-digit `pickup_code` string for counter orders only | An updated signed order with `received_at` in epoch milliseconds. Repeating a valid receipt preserves the original time |

Confirmation accepts an optional `po` of up to 36 characters. A roadside `destination` may contain a sample GPS point or mile marker of 3–96 characters. The home hub defaults to the truck’s sample location. Another hub requires a new stop. Standard pickup rejects a destination. The server assigns a unique six-digit `pickup_code` on confirmation of counter orders, including after payment. Review, draft and courier records have no code.

Record handoff with the confirmed order’s original fleet, unit, hub and priority. A wrong pickup code or a code for a courier delivery is rejected. The order stays `confirmed` for accounting. The UI shows **Completed** once `received_at` is set. Receipt leaves stock and spend unchanged. **Order again** requires a fresh quote and a new explicit confirmation.

The `tools` field records the operations applied to the request. A selection requiring clarification has no order or payment actions. The browser replaces its per-fleet history with the returned `orders` after each mutation. For an example of the full exchange including cookie handling, see the [HTTP tests](../tests/agent.test.ts).

| Status | Meaning |
| --- | --- |
| 400 | Missing or unexpected fields, invalid context or missing explicit acceptance |
| 403 | Cross-site browser request |
| 404 | No matching listing or order in the selected demo fleet |
| 409 | A quote, history record or payment event conflicts with the current state |
| 413 | Body larger than 64 KiB |
| 415 | Expected `application/json` |
| 503 | Mock mode is disabled |

The request contents are limited to 100 sample orders and the selected fleet’s allowed listings. Responses use `Cache-Control: private, no-store`. The `ot_demo` cookie has a one-year maximum age, is HttpOnly, scoped to the chat path and marked Secure over HTTPS. A server-only per-build key signs quotes and order records together with the session nonce. Set `MOCK_SIGNING_SECRET` to a private random value only if sample sessions need to survive rebuilds. Never commit secrets.

A quote binds its identifier, expiry, selection, truck, SKU, displayed stock, amounts, fit and policy reference. The server computes a new quote and checks its signature at confirmation. A repeated successful confirmation or settlement against the same current history returns the existing order. Each history record is checked against its signature and the current fixtures. Users can still clear or replay a previous valid history. The history is a browser-local simulation with no shared reservation service or authenticated fleet membership. It must never be connected directly to real fulfillment.

## How questions are answered

- `Check Dallas hub pickup availability` lists compatible stock at the selected Dallas hub. Roadside mode lists orderable parts first. Pickup uses `pickup_minutes`. Courier estimates use `express_minutes` after release. The driver selects the pickup hub.
- `Compare OEM vs. aftermarket air filters` returns `comparison: true` and two `listings`. Each listing has its own SKU, price, stock, fit and driver share. Selecting one gets the detailed quote. Saving an item from a list never authorizes confirmation.
- `quote.fit` is `exact`, `verify` or `incompatible`. Only exact matches reach coverage calculation. When the policy requires manager review or the calculated fleet share exceeds the unit’s cap, `approval` is true and `due` is null. A zero limit requires approval on every order. Eligible review-only quotes carry `reviewProof`. Exclusions with self-pay and exception options carry both proofs. A different hub named in a question requires the driver to switch locations before taking action.
- **Add to Order** and **Request VIN check** update only the browser’s [review list](../src/mock/worklist.ts). These actions do not submit orders, reserve parts or send messages. The camera reader uses the driver-confirmed SKU in the question. Its thumbnail remains in the open conversation. This endpoint does not accept image uploads.
- Exact names, aliases and SKU codes resolve locally. Ambiguous matches, misspellings and similar descriptions produce buttons. The [local search](../src/agent/suggestions.ts) uses term frequency and inverse document frequency with cosine similarity over the current fleet’s allowed descriptions. A suggestion needs two overlapping terms and a minimum score of 0.62.
- Follow-ups use the last quoted SKU. Ask `Is it covered?` to see the source title and format, `Which bin and how many?` for stock or `What about Memphis?` to compare pickup locations from the default selection.
- Fleet questions can return a `topic` of `hub`, `limits`, `roadside` or `orders`. Ask `What is my pre-approval limit?`, `Which hub am I at?` or `What’s my pickup code?`. An order lookup can link to an `orderId` from the current unit’s verified records. The client displays the receipt and reads its current status. These questions never generate approval or purchase proofs.
- Driver commands return `garage`, `map`, `trip`, `check` or `service` topics. Try `Show my trucks`, `Open hub map`, `Start a pre-trip check` or `Open service log`. `Plan a trip from Dallas to Chicago` returns a sample distance, default fuel estimate and a `trip` object with `from` and `to` hub IDs. The client can open that plan without changing the pickup context. The planner keeps custom inputs and notes local.
- [check_part_catalog](../src/mock/simulation.ts) is the only source for price, fit and stock. [check_company_policy](../src/agent/policy.ts) searches the matching company and document version for a verified passage. The structured rule controls the calculation. No language model sets costs, availability, eligibility, order state or payment amounts.
- A $0 share creates a confirmed `fleet-covered` order. A positive share creates a `driver-share` draft. Its same-origin checkout URL opens only with the local history and matching cookie in that browser. The event used to complete the simulation has no connection to Square. Approval requirements, missing terms, incompatibility and stockouts prevent checkout.
- The [parts expert](../src/agent/expert.ts) builds counter replies with catalog stock, bin, cost, warranty and coverage. Gen 5 DD15 oil questions link to Detroit’s manual. The client reveals words progressively and provides immediate screen-reader text. The server still returns one JSON response per request. See the [reference guide](catalog.md).

## Review policy material

The compiler runs automatically before development, builds, and unit tests. Run `npm run policies` to regenerate [passages.json](../data/mock/policies/passages.json) immediately. Each company needs one reviewed structured JSON policy and exactly one matching text-layer PDF or Markdown document under [documents](../data/mock/policies/documents/). The base filename matches `company_id`.

A source begins with the exact title, company, document ID and version. Each section uses a section number or letter plus number, a pipe and a category. This is an excerpt from the Summit example.

```markdown
# Summit Freight maintenance policy

summit / SF-MAINT-01 / 1.1

## 1.1 | oil_filter

Summit covers 100% of a replacement oil filter for routine service.
```

PDF headings can omit the Markdown markers. The build extracts selectable text locally with `unpdf`. It rejects missing or duplicate sources, empty text layers, inconsistent document identities, missing sections and excerpts that differ from the reviewed rule. Line breaks and repeated whitespace are normalized. Scans need transcription and review first. The compiler checks consistency of the quoted text. A human reviewer must check that the structured percentages, deductibles and conditions accurately reflect that text. No user-uploaded file or arbitrary server path is accepted at runtime.

## Optional model adapters

Keep `ENABLE_REMOTE_AI=false` and `AI_PROVIDER=mock` to use the free, self-contained flow. Tests use simulated responses. The public demo has no external inference enabled.

For a separate development experiment, the [provider wrapper](../src/agent/provider.ts) requires all of the following settings before it can make a network request.

| Setting | Supported value |
| --- | --- |
| `ENABLE_REMOTE_AI` | Explicit `true` |
| `AI_PROVIDER` | `gemini`, `groq` or `openai` |
| `AI_MODEL` | A model available on the chosen account that supports JSON responses |
| Matching server credential | `GEMINI_API_KEY`, `GROQ_API_KEY` or `OPENAI_API_KEY` |

An enabled provider can receive an unmatched message verbatim, along with allowed SKUs, names and aliases. It receives no extra order, truck, price, stock, policy or payment fields. Never include confidential data in messages. The only accepted output is a suggestion for one allowed SKU. An unexpected response, unlisted SKU, error or timeout falls back to local clarification. Providers may bill for usage. Leave remote inference disabled for zero-cost testing.
