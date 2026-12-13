# OrbitTrucks

Try a truck parts quote, check a sample fleet policy, and simulate an order with a mobile-first driver assistant. The Next.js App Router project includes the sample data, fonts, and artwork. It needs **no account, API key, subscription, domain, or payment card**.

All in-app data is fictional. Use the demo while parked. Do not rely on the sample fitment, inventory, or policies for real maintenance decisions.

[Phone view](docs/mobile.png) · [Example quote](docs/quote.png) · [Desktop view](docs/desktop.png) · [Night mode](docs/night.png)

## Start locally

Use [Node.js 24 LTS](https://nodejs.org/) with npm. Node 22.13 is the configured minimum. If you use nvm, run `nvm use` inside the project after installing Node 24. The first install needs access to the npm registry.

Unzip the project. In a terminal in the directory that contains `papudesibusinessenterprise`, run these commands.

```sh
cd papudesibusinessenterprise
cp .env.example .env.local
npm ci
npm run dev
```

In Windows PowerShell, use `Copy-Item .env.example .env.local` for the copy step. Keep an existing `.env.local` if you already have one and set `USE_MOCK_DATA=true` in it.

Open [http://localhost:3000](http://localhost:3000). If that port is occupied, use the address printed by Next.js. Stop the server with Ctrl+C. For later sessions, run `npm run dev` from the project folder.

The [environment template](.env.example) enables local data. All provider credentials are blank. Missing `USE_MOCK_DATA` defaults to the demo. An explicit value other than `true` shows an off screen. No setting in this build can place a real order or charge a card.

## Try a quote in under a minute

The default selection is Summit Freight, unit **#4821**, a 2023 Freightliner Cascadia with Dallas pickup. Switch on **Night mode** in the header for a darker display. The app remembers this preference on your device.

1. Choose **Brake pads** or type `How much are brake pads?`. Check the $184.50 total, $149.50 fleet contribution, and $35.00 driver share. No order exists yet.
2. Select **Confirm order**. The simulated checkout holds one item. Close it to see a pending draft in **My orders**, or select **Simulate payment of $35.00** to complete it. Cancelling a draft releases the hold.
3. Start a **New chat** with the pencil button. Select **Oil filter**. Confirming the $0.00 driver share produces a fleet-covered order with no checkout.
4. Select the truck name and switch to **Pioneer Transport**. Look up `OF-1842` again. This fleet pays a different catalog price and applies a $12.00 deductible. Its history is separate.

The text box matches names, aliases, and SKUs from a small catalog. Try `filter` to get a choice. **Browse all parts** lets you search by name or SKU and filter for parts that fit and are available. Open **Other pickup locations** on a quote to switch hubs and get a fresh quote without submitting an order. Only the confirmation button can create a sample order. No AI model or live inventory service runs in Phase 1.

### Additional test cases

| Input at the default truck | Expected result |
| --- | --- |
| `OF-1842` | $42.95 total, $0.00 due, 18 initially available |
| `BP-4707` | $35.00 deductible, 6 initially available |
| `AF-2250` | Manager review required, no order button |
| `HL-9080` | Driver pays the full $249.95 |
| `SB-8200` | Fleet covers 80%, driver pays $12.88 |
| `BAT-31` | Dallas has none. Switch the pickup hub to Memphis to see five |
| `ALT-160` | Absent from Summit’s catalog. Available to Pioneer |
| `OF-1842` on Summit unit #6174 | Incompatible truck, no order button |

**Reset** by opening the **JD** profile and choosing **Reset local demo** → **Reset this fleet**. Orders and stock changes normally survive a refresh in this tab through `sessionStorage`. They are isolated by fleet, never shared with other drivers, and disappear when you close the tab. If browser storage is unavailable, the current page still works in memory. Changing context starts a new conversation. Chat text is never saved to disk by the app.

## Project map

```text
papudesibusinessenterprise/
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
│       ├── summit.json        Summit’s sample policy and rules
│       └── pioneer.json       Pioneer’s sample policy and rules
├── public/                    Local truck and parts imagery
├── src/
│   ├── app/                   App Router page, layout, styles and icon
│   ├── components/            Local walkthrough, catalog, dialogs and receipts
│   └── mock/
│       ├── schema.ts          Zod schemas and TypeScript types
│       ├── data.ts            Server-only imports of allowed JSON files
│       ├── fixtures.ts        Reference checks and fleet selection
│       ├── selection.ts       Validated truck and pickup context
│       ├── simulation.ts      Sample quotes, holds, orders and payment events
│       └── session.ts         Per-tab demo history and replay
├── tests/
│   ├── fixtures.test.ts       Data validation and company isolation
│   ├── simulation.test.ts     Cost, fitment and state transition checks
│   └── e2e/demo.spec.ts       Phone and desktop browser flows
├── playwright.config.ts       Local mock-on and mock-off test servers
└── docs/
    ├── architecture.md       Data model, scaffold commands and phase boundaries
    └── *.png                 Phone, quote and desktop previews
```

## Verify the project

| Command | What it runs |
| --- | --- |
| `npm run check` | Biome lint, Next.js route types, TypeScript, and the local unit tests |
| `npm run build` | Creates a production-optimized **local demo** build |
| `npm start` | Serves the most recent build on localhost |
| `npm run test:e2e` | Builds the app and runs the Playwright suite in headless Chromium |

Browser tests use the installed Chromium at `/usr/bin/chromium` when available. Otherwise run `npx playwright install chromium` once, or point `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` at a compatible browser. The suite starts and stops its own servers on ports 3100 and 3101. It tests mock mode on and off, prevents remote browser requests, and runs automated accessibility checks on key screens.

## Phase boundary

[Architecture and setup notes](docs/architecture.md) cover the data contracts, exact blank-project scaffold commands, and where the later platforms fit.

This version demonstrates the local ordering flow. It needs no external services. All data is fictional and isolated by browser tab. Never enter personal, payment, or real fleet information into the demo.
