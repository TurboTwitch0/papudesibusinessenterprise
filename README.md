# OrbitTrucks

**[Open OrbitTrucks](https://orbittrucks.vercel.app/)** · [Fleet guide](docs/fleet.md) · [Parts references](docs/catalog.md) · [Architecture](docs/architecture.md) · [Chat API and policy sources](docs/chat.md)

OrbitTrucks is a mobile-first fleet parts counter and driver workspace. Choose from **18 trucks** across two fleets, compare **41 parts** and find stock at **36 sample hubs** in 27 states. Plan a trip, record a walkaround or service visit and follow a simulated order through pickup or delivery. This Phase 2 release includes the fleet data, policy documents, map, scanner and imagery. It needs **no account, API key, subscription, domain or payment card**.

The assistant uses local catalog tools, document retrieval and reviewed service notes. The [reference guide](docs/catalog.md) distinguishes published information from sample data. Companies, trucks, VINs, policies, locations, availability, prices, coverage and service terms are illustrative. Use while parked. Verify the VIN, installed components and manufacturer guidance independently before any repair. There is no live ordering, dispatch, approval, GPS tracking or payment processing.

![OrbitTrucks with an active Cascadia and four fitment cards](docs/desktop.png)

[Mobile](docs/mobile.png) · [Part quote](docs/quote.png) · [Quick Order](docs/order.png) · [My orders](docs/history.png) · [Night mode](docs/night.png)

## Explore the fleet

| Workspace | Try this |
| --- | --- |
| [Garage](https://orbittrucks.vercel.app/#garage) | Search `579 chicago` to switch to Peterbilt #7382, or filter by **Vocational** to see the dump truck, heavy haul and mixer. Start a [walkaround](docs/walkaround.png) for a parked unit. |
| [Hub map](https://orbittrucks.vercel.app/#hubs) | Compare `1231MF` on #4821. Dallas starts empty. Select Denver to check its available batteries, bin, local time, COtrip and city forecast. Star the hub or request a fresh quote. |
| [Trip planner](https://orbittrucks.vercel.app/#trip) | Ask the assistant `Plan a trip from Dallas to Chicago`. Open the plan, select `P582506`, change MPG and diesel price, then save the route for the truck or export a stop sheet. |
| [My orders](https://orbittrucks.vercel.app/#orders) | Record a pickup, confirm a courier delivery, repeat an order with a new quote or export a filtered CSV of costs and driver payments. |

The [fleet guide](docs/fleet.md) lists the units, locations, sample road network, official road and weather links, and the open-source GitHub projects behind the map.

[Garage preview](docs/garage.png) · [Hub map](docs/hubs.png) · [Stock at night](docs/network-night.png) · [Trip example](docs/trip.png)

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

## Try a fleet order

The default is Summit Freight unit **#4821**, a 2023 Freightliner Cascadia with a Detroit DD15. Select the city in the truck banner or **Dallas Hub · Live** to see local sync status and pickup instructions. Live refers to simulated inventory changes across tabs in this browser.

1. Select **Quick Order** on the Donaldson oil filter. Check the VIN, part, bin and Dallas address. Enter a sample work order such as `WO-4821-17`. **Place order** confirms a fully covered $42.95 pickup with a six-digit code. Open the invoice from **My orders**. Choose **Record pickup**, enter the code, then **Confirm pickup**. The completed order stays printable.
2. Select **Ask Assistant** on the Bendix pads. The $184.50 quote shows a $35 deductible and $149.50 fleet share. **Order recommended part** opens review. **Continue to payment** holds one set. Simulate the exact $35 payment or cancel to release the hold. **Add to Order** saves an item for later review without a hold.
3. Switch on **Roadside**. The drawer changes to a courier estimate and an editable sample GPS or mile marker. Dallas adds $39. Fleet-covered parts include this fee in the fleet share. For an excluded lamp the driver would pay $288.95 in all. Courier orders show a destination and ETA instead of a pickup code. If you switch to another hub, enter a stop in that area. Use **Mark as delivered** in the invoice to record receipt.
4. On the primary air filter choose **Submit for Manager Approval**. The order history names Sarah Jenkins and shows the pending review. The headlight offers **Request Policy Exception** and **Pay Out-of-Pocket**. Requests reserve no stock and send no messages. You can withdraw them from the request summary.

### Change the active truck

Select the truck name to preview the engine, VIN suffix, hub address and policy. **Use this truck** loads the unit’s home hub unless you select a different one. A changed context clears chat. Saved items and history keep their original truck and hub.

| Summit unit | Powertrain and home hub | What changes |
| --- | --- | --- |
| #4821 · 2023 Freightliner Cascadia | Detroit DD15 · Dallas | $500 pre-approval limit. 18 P582506 filters initially |
| #3104 · 2021 Kenworth T680 | Cummins X15 · Fort Worth | $350 limit. 14 LF14000NN filters. The Cascadia lamp is incompatible |
| #5590 · 2024 Volvo VNL 860 | Volvo D13 · Houston | All orders require a manager. 20 Volvo 23658092 filters |
| #6174 · 2021 Volvo VNL 760 | Volvo D13 · Memphis | $125 limit. The last ADB22X set needs review. Check the air filter VIN before ordering |

Switch the company to **Pioneer Transport** to compare another contract and an independent inventory history. The same P582506 filter on Pioneer’s Cascadia has a $12 deductible.

### Ask the parts counter

- Try `How much oil does my DD15 take?`, `Which Bendix pads fit this truck?`, `What bin are they in?` or `What's in the box?`. The most recent quoted SKU supplies context for follow-ups. Select **New chat** to clear it.
- The four prompts adapt to the truck. For the default Cascadia they cover fit, local pickup, air filter comparison and lamp coverage. On #4821, `03-42776-010` costs $79 and `P628541` costs $54.50. Both require approval. Select a product image or name for warranty, kit contents, core charges and sourcing options.
- Ask `What is my pre-approval limit?` or `Where do I pick up?` for unit-specific details. `Show my orders` links to the latest order for that truck. `What's my pickup code?` retrieves its most recent approved counter pickup.
- Use **Browse all parts** or the grid button to filter by SKU, OEM number, name, fit and stock. The assistant asks for an explicit choice when a reference was retired or could be misleading. Incompatible and VIN-check items cannot proceed to payment.
- Use the camera icon with a printed SKU like `K297277`. Text recognition runs on this device. Confirm the match or choose a part manually if the label is unreadable. A thumbnail stays in the current chat. No image enters the API or browser storage. A damaged part photo can help the driver choose the item. The scanner cannot diagnose damage.
- Quotes expire after ten minutes. Refresh to get current terms. Neither typed consent nor a suggestion submits an order. The confirmation action in the order drawer is required.

### History, privacy and reset

The **My orders** badge counts saved items, VIN checks, requests, drafts and orders awaiting handoff in the active fleet. Received orders move to **Completed**. **Order again** opens a new quote for the original context. **Export orders** includes the filtered records and their quoted costs. Only approved orders contribute to spend. Search by PO, order ID, pickup code, unit, name or SKU, or filter by status. Prices use USD and order times use the hub’s time zone. **Night mode** saves the display preference.

Simulated records use fleet-specific `localStorage` on this browser and origin. Signed orders and holds survive refreshes and tab closure. When storage is blocked, a warning indicates that changes only last in the current page. The same-origin cookie and signing key are required to verify an active history. A checkout URL works only with its matching local record.

Open **JD → Archive current session** to keep a read-only history and start with fresh stock. Each fleet can hold 100 active records and the latest 500 archived records. Archiving also recovers from cleared cookies or a signing key rotation. **JD → Reset Demo Data → Reset this fleet** clears the selected fleet’s saved items, requests, orders, archives, hub favorites, trips and unit logs. Use only fictional POs and locations. Data is visible to anyone using that browser profile.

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
│   ├── corridors.json         Sample two-way highway legs
│   ├── road-resources.json    State traffic information links
│   ├── map.json               Projected state outlines and hub markers
│   └── policies/
│       ├── documents/         Summit Markdown and Pioneer text-layer PDF
│       ├── passages.json      Generated and checked policy excerpts
│       ├── summit.json        Summit’s sample policy and rules
│       └── pioneer.json       Pioneer’s sample policy and rules
├── public/                    Local truck and parts imagery
├── scripts/build-map.mjs      Compile map geometry and open-source credits
├── scripts/index-policies.mjs Parse and verify reviewed document sections
├── scripts/prepare-scanner.mjs Copy the local OCR runtime and English data from npm
├── src/
│   ├── app/                   App Router page, layout, styles and icon
│   │   └── api/chat/route.ts  POST endpoint for questions and sample order actions
│   ├── agent/
│   │   ├── contracts.ts       Strict request schemas and response types
│   │   ├── handler.ts         Request limits and server-side context checks
│   │   ├── expert.ts          Service guidance, sources and cost comparisons
│   │   ├── intent.ts          Intent, context conflicts and follow-ups
│   │   ├── suggestions.ts     Local text matching against allowed part descriptions
│   │   ├── locations.ts       Match named hubs and trip endpoints
│   │   ├── provider.ts        System prompt and optional model adapters
│   │   ├── policy.ts          Company-scoped section retrieval
│   │   ├── session.ts         Quote expiry and history signatures
│   │   └── orchestrator.ts    Quote, confirmation, cancellation and settlement
│   ├── components/            Garage, map, trip, unit logs, chat, catalog and receipts
│   └── mock/
│       ├── catalog.ts         OEM, fitment, code and sourcing resolution
│       ├── driver.ts          Driver notes, service targets, trips and favorites
│       ├── network.ts         Hub distances, shortest paths and fuel cost
│       ├── reports.ts         CSV quoting, order totals and trip sheets
│       ├── road-resources.ts  Official traffic and forecast links
│       ├── records.ts         PO, location and signed record schemas
│       ├── schema.ts          Zod schemas and TypeScript types
│       ├── data.ts            Server-only imports of allowed JSON files
│       ├── fixtures.ts        Reference checks and fleet selection
│       ├── selection.ts       Validated truck and pickup context
│       ├── worklist.ts        Fleet-scoped saved quotes and simulated review requests
│       ├── label.ts           Match printed codes to catalog SKUs
│       ├── simulation.ts      Sample quotes, holds, orders and payment events
│       └── session.ts         Local history and replay validation
├── tests/
│   ├── agent.test.ts          HTTP boundaries, provider stubs and order safeguards
│   ├── documents.test.ts      Policy compilation and conflicting source checks
│   ├── fixtures.test.ts       Data validation and company isolation
│   ├── simulation.test.ts     Cost, fitment and state transition checks
│   ├── network.test.ts        Routes, unit builds, logs and exports
│   └── e2e/                   Phone and desktop browser flows
├── playwright.config.ts       Local mock-on and mock-off test servers
└── docs/
    ├── architecture.md       Data model, scaffold commands and phase boundaries
    ├── catalog.md            Reference notes and sample commercial terms
    ├── chat.md               Endpoint examples, settings and policy file format
    ├── fleet.md              Unit directory, network, sources and driver tools
    └── *.png                 Phone, quote and desktop previews
```

## Verify the project

| Command | What it runs |
| --- | --- |
| `npm run map` | Rebuilds the local US map, hub coordinates and license notices after a location change |
| `npm run policies` | Validates Markdown and PDF text against structured coverage rules |
| `npm run scanner` | Copies pinned Tesseract assets into `public/scan` before development and builds |
| `npm run check` | Biome lint, Next.js route types, TypeScript, and the local unit tests |
| `npm run build` | Creates a production-optimized **local demo** build |
| `npm start` | Serves the most recent build on localhost |
| `npm run test:e2e` | Builds the app and runs the Playwright suite in headless Chromium |

Browser tests use the installed Chromium at `/usr/bin/chromium` when available. Otherwise run `npx playwright install chromium` once, or point `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` at a compatible browser. The suite starts and stops its own servers on ports 3100 and 3101. It tests mock mode on and off, prevents remote browser requests, and runs automated accessibility checks on key screens.

## Publishing

The GitHub project’s `main` branch deploys to [OrbitTrucks on Vercel](https://orbittrucks.vercel.app/). [vercel.json](vercel.json) installs the locked dependencies and runs the Next.js production build. The map and credits are committed. Regenerate them after changing hub coordinates. Keep private Sites packaging in its separate checkout. Each origin stores its own sample history.

## Phase boundary

[Architecture and setup notes](docs/architecture.md) cover the data contracts, exact blank-project scaffold commands, and where the later platforms fit.

Phase 1 and Phase 2 work without third-party APIs. Opening a weather, traffic, catalog or source link visits that provider. OpenAI, Gemini and Groq adapters are optional. Tests exercise their request and response handling with local doubles. Shopify and Square Sandbox connections are reserved for Phase 3. The only checkout here is a simulation. Never enter personal, payment, or real fleet information into the demo.
