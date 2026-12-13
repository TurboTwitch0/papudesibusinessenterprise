# OrbitTrucks

**[Open the demo](https://orbittrucks.vercel.app/)** · [How the assistant works](docs/architecture.md) · [Chat API and policy sources](docs/chat.md)

Try a truck parts quote, check a sample fleet policy, and simulate an order with a mobile-first driver assistant. The Next.js App Router project includes the sample data, fonts, and artwork. It needs **no account, API key, subscription, domain, or payment card**.

This Phase 2 release checks the selected fleet’s catalog and a reviewed policy before quoting. It runs locally with deterministic tools and text search. Remote AI is off by default. All in-app data is fictional. Use the demo while parked. Do not rely on sample fitment, inventory, or policies for real maintenance decisions.

[Phone view](docs/mobile.png) · [Example quote](docs/quote.png) · [Desktop view](docs/desktop.png) · [Night mode](docs/night.png)

## Start locally

Use [Node.js 24 LTS](https://nodejs.org/) with npm. Node 22.13 is the configured minimum. If you use nvm, run `nvm use` inside the project after installing Node 24. The first install needs access to the npm registry.

Unzip the project, or clone the [GitHub repository](https://github.com/TurboTwitch0/papudesibusinessenterprise) into a folder named `orbittrucks`. From the parent directory, run these commands.

```sh
cd orbittrucks
cp .env.example .env.local
npm ci
npm run dev
```

In Windows PowerShell, use `Copy-Item .env.example .env.local` for the copy step. Keep an existing `.env.local` if you already have one and set `USE_MOCK_DATA=true` in it.

Open [http://localhost:3000](http://localhost:3000). If that port is occupied, use the address printed by Next.js. Stop the server with Ctrl+C. For later sessions, run `npm run dev` from the project folder.

The [environment template](.env.example) enables local data. All provider credentials are blank. Missing `USE_MOCK_DATA` defaults to the demo. An explicit value other than `true` shows an off screen. No setting in this build can place a real order or charge a card.

## Try a quote in under a minute

The default selection is Summit Freight, unit **#4821**, a 2023 Freightliner Cascadia with a Detroit DD15 and Dallas pickup. Switch on **Night mode** in the header for a darker display. The app remembers this preference on your device.

1. On **Brake pads**, select **Quick Order** for a quote, or **Ask Assistant** to edit a question before sending. Check the $184.50 total, $149.50 fleet contribution, and $35.00 driver share. Ask `Is it covered?` to see the policy title and section.
2. Choose **Add to Order** to save the item without a hold. In **My orders**, choose **Review order** for a fresh quote. **Confirm order** starts simulated checkout and holds one item. Select **Simulate payment of $35.00** to complete it. Cancelling a draft releases the hold.
3. Start a **New chat** with the pencil button. Select **Oil filter**. Confirming the $0.00 driver share produces a fleet-covered order with no checkout.
4. Select the truck name and switch to **Pioneer Transport**. Look up `OF-1842` again. This fleet pays a different catalog price and applies a $12.00 deductible. Its history is separate.

### Explore the driver dashboard

- **Change trucks** by selecting the vehicle name. Choose Summit unit **#6174** to switch to a Volvo D13 and Memphis pickup. The oil filter no longer fits, the OEM air filter requires a VIN check, and the brake pads require manager approval because the fleet share exceeds $125. Select another hub to override the default.
- **Roadside** prioritizes eligible same-day pickup. Compare sample preparation times in the quote. The estimate excludes travel time. A different hub requires a new quote. The switch does not dispatch help, notify anyone or override fleet rules.
- **Starter questions** check the active unit’s brake pads, local stock, filter choices and headlight coverage. Try **Compare air filters** to compare two independently priced parts. The aftermarket option in Dallas costs $24.50 less before fleet coverage.
- **Browse all parts** or use the grid icon inside the input to filter the catalog by SKU, name, alias, fit and stock. On a phone, swipe the popular parts or use the arrows.
- **Scan a part** with the camera icon. Try a photo of a printed `BP-4707` label, confirm the suggested SKU, then send the editable question. Label recognition runs in your browser. A photo stays on that device. For a damaged part with no readable label, use the photo as a reference and select a part manually. The scanner cannot diagnose damage or verify a VIN.
- **My orders** counts saved items, simulated approval or VIN requests, pending drafts and confirmed orders in this fleet. Remove a saved item or withdraw a review request to clear it. Review requests stay in this tab and never contact a manager.

Try `Which parts are fully covered and in stock?`, or ask `What about Memphis?` after a Dallas quote. The assistant shows other pickup locations and waits for you to choose before switching. Try `front axle pads`, `oil filtter` or `filter` for suggestions.

Only the active quote’s confirmation button creates a sample order. A quote lasts ten minutes. **Refresh quote** checks the current price and stock again. Typed consent, a suggested part and a model response can never submit an order.

### Additional test cases

| Input at the default truck | Expected result |
| --- | --- |
| `OF-1842` | $42.95 total, $0.00 due, 18 initially available |
| `BP-4707` | $35.00 deductible, 6 initially available |
| `AF-2250` and `AM-2250` | $79.00 OEM and $54.50 aftermarket air filters. Both need manager review at Summit |
| `HL-9080` | Driver pays the full $249.95 |
| `SB-8200` | Fleet covers 80%, driver pays $12.88 |
| `BAT-31` | Dallas has none. Switch the pickup hub to Memphis to see five |
| `ALT-160` | Absent from Summit’s catalog. Available to Pioneer |
| `OF-1842` on Summit unit #6174 | Incompatible truck, no order button |

**Reset** by opening the **JD** profile and choosing **Reset local demo** → **Reset this fleet**. Orders and stock changes normally survive a refresh in this tab through `sessionStorage`. They are isolated by fleet and disappear when you close the tab. A same-origin session cookie binds signed quotes and history to the demo session. If cookies are cleared or the deployment has changed, reset the sample fleet to get fresh quotes. A checkout link reopens its pending order only in a tab with the matching history. Chat messages stay in memory while the conversation is open.

## Project map

```text
orbittrucks/
├── .env.example               Local mode and blank provider fields
├── .nvmrc                     Recommended Node version
├── package.json               Commands and dependencies
├── package-lock.json          Reproducible npm install
├── biome.json                 Next.js and React lint rules
├── next.config.ts             Next.js configuration
├── vercel.json                Next.js deployment settings and HTTP headers
├── data/mock/
│   ├── companies.json         Fleet IDs, trucks, hubs, allowed SKUs, negotiated prices
│   ├── parts.json             Part catalog, fitment, hub counts and USD prices
│   └── policies/
│       ├── documents/         Summit Markdown and Pioneer text-layer PDF
│       ├── passages.json      Generated and checked policy excerpts
│       ├── summit.json        Summit’s sample policy and rules
│       └── pioneer.json       Pioneer’s sample policy and rules
├── public/                    Local truck and parts imagery
├── scripts/index-policies.mjs Parse and verify reviewed document sections
├── scripts/prepare-scanner.mjs Copy the local OCR runtime and English data from npm
├── src/
│   ├── app/                   App Router page, layout, styles and icon
│   │   └── api/chat/route.ts  POST endpoint for questions and sample order actions
│   ├── agent/
│   │   ├── contracts.ts       Strict request schemas and response types
│   │   ├── handler.ts         Request limits and server-side context checks
│   │   ├── intent.ts          Intent, context conflicts and follow-ups
│   │   ├── suggestions.ts     Local text matching against allowed part descriptions
│   │   ├── provider.ts        System prompt and optional model adapters
│   │   ├── policy.ts          Company-scoped section retrieval
│   │   ├── session.ts         Quote expiry and history signatures
│   │   └── orchestrator.ts    Quote, confirmation, cancellation and settlement
│   ├── components/            Chat, catalog, dialogs, API client and receipts
│   └── mock/
│       ├── schema.ts          Zod schemas and TypeScript types
│       ├── data.ts            Server-only imports of allowed JSON files
│       ├── fixtures.ts        Reference checks and fleet selection
│       ├── selection.ts       Validated truck and pickup context
│       ├── worklist.ts        Fleet-scoped saved quotes and simulated review requests
│       ├── label.ts           Match printed codes to catalog SKUs
│       ├── simulation.ts      Sample quotes, holds, orders and payment events
│       └── session.ts         Per-tab demo history and replay
├── tests/
│   ├── agent.test.ts          HTTP boundaries, provider stubs and order safeguards
│   ├── documents.test.ts      Policy compilation and conflicting source checks
│   ├── fixtures.test.ts       Data validation and company isolation
│   ├── simulation.test.ts     Cost, fitment and state transition checks
│   └── e2e/demo.spec.ts       Phone and desktop browser flows
├── playwright.config.ts       Local mock-on and mock-off test servers
└── docs/
    ├── architecture.md       Data model, scaffold commands and phase boundaries
    ├── chat.md               Endpoint examples, settings and policy file format
    └── *.png                 Phone, quote and desktop previews
```

## Verify the project

| Command | What it runs |
| --- | --- |
| `npm run policies` | Validates Markdown and PDF text against structured coverage rules |
| `npm run scanner` | Copies pinned Tesseract assets into `public/scan` before development and builds |
| `npm run check` | Biome lint, Next.js route types, TypeScript, and the local unit tests |
| `npm run build` | Creates a production-optimized **local demo** build |
| `npm start` | Serves the most recent build on localhost |
| `npm run test:e2e` | Builds the app and runs the Playwright suite in headless Chromium |

Browser tests use the installed Chromium at `/usr/bin/chromium` when available. Otherwise run `npx playwright install chromium` once, or point `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` at a compatible browser. The suite starts and stops its own servers on ports 3100 and 3101. It tests mock mode on and off, prevents remote browser requests, and runs automated accessibility checks on key screens.

## Phase boundary

[Architecture and setup notes](docs/architecture.md) cover the data contracts, exact blank-project scaffold commands, and where the later platforms fit.

Phase 1 and Phase 2 run with no external services. OpenAI, Gemini and Groq adapters are optional. Tests exercise their request and response handling with local doubles. Shopify and Square Sandbox connections are reserved for Phase 3. The only checkout here is a simulation. Never enter personal, payment, or real fleet information into the demo.
