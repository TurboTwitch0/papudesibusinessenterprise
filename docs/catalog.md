# Parts and service references

The app uses real commercial part identifiers and maintenance literature for a **fictional fleet build**. The examples below document the choices for Summit Freight’s 2023 Cascadia #4821. Manufacturer application tables rarely establish the as-built configuration of an individual truck. Confirm actual VIN, engine serial number, installed component and duty rating with the supplier or fleet technician.

## Default Cascadia

| Part | Catalog choice | Why this reference is shown |
| --- | --- | --- |
| Detroit Gen 5 DD15 oil filter | Donaldson `P582506`, OE `A4711800209` | The [Donaldson application chart](https://www.donaldson.com/content/dam/donaldson/engine-hydraulics-bulk/literature/north-america/engine-liquid/F111419-ENG/Engine-Liquid-Filters-for-Detroit-DD13-15-16-Engines.pdf) lists this cartridge for 2021 and later engines. `A4721800509` and the requested spin-on description bring up a caution for this build. |
| Bendix ADB22X pads | Bendix BX277 `K297277` | [Bendix PNU-269](https://www.bendixvrc.com/itemDisplay.asp?documentID=7538) records the change from `K070796` to `K129276`. The [Bendix copper-compliance update](https://www.bendix.com/media/en/2024/release-pdfs/bendix-provides-reminders-and-product-updates-as-epa%E2%80%99s-copper-free-brake-initiative-reaches-its-finish-line.pdf) identifies BX277 and BA237. The user must confirm the caliper and duty cycle. Both old numbers trigger a reference check. |
| Cascadia primary engine air filter | Freightliner `03-42776-010` or Donaldson `P628541` | The [supplier interchange](https://www.jtlparts.com/products/power-filter-03-42776-010) lists the Donaldson equivalent. [Baldwin’s application guide](https://www.baldwinfilters.com/content/dam/Parker-com/Literature/EMAM/EMAM_Baldwin_EnduraCube_Air_Filter_Application_Guide_Form-635.pdf) lists `CA5790` with a different Freightliner reference. The Baldwin candidate requires a housing and VIN check. |
| Driver-side Cascadia LED assembly | Freightliner `A66-01405-002` | The [DTNA P4 headlight guide](https://dtnapartscap.com/media/0e1ly0cs/p4-headlights-info-sheet-alliance_final.pdf) lists this left-side LED family. The supplied `A66-01407-002` remains an unverified reference. Match the label, harness and build options before substitution. |

The part detail panel includes the manufacturer or supplier link, OEM reference, included components, illustrative warranty, any core deposit, and other available sourcing options. Select the product name or image to open that panel. Former demo codes such as `OF-1842` and `BP-4707` are search aliases. When scanning detects a retired or unverified number, use **Check in chat** for the reference note. The driver must select a current SKU to request its own fitment check and quote. No replacement is selected automatically.

## DD15 service questions

Detroit’s [Gen 5 service fill table](https://www.dtnatechlit.com/portal-public/0000009834-dd-platform-gen-5-operator-manual/0000009834.xml/$/0000008912) lists 43.0 L (45 US qt) for a DD15 oil and filter change. The service fill differs from a dry-engine capacity. Confirm the engine configuration and check the actual level.

The [DD15 maintenance table](https://www.dtnatechlit.com/portal-public/0000009834-dd-platform-gen-5-operator-manual/0000009834.xml/$/v4811032) distinguishes operating cycles. For the applicable approved oil and fuel, the sample guidance uses 75,000 mi for efficient long haul, 60,000 mi for long haul, 45,000 mi or 1,000 hours for short haul, and 35,000 mi or 750 hours for severe service. Use the earlier applicable limit and follow the engine’s maintenance monitor and current manual. The counter restricts this guidance to the applicable DD15 build. It does not transfer these numbers to an X15 or D13.

## What the fleet simulator controls

- **Exact Fit** means the selected mock build satisfies the declared year, make, model, engine and brake criteria for that listing. **Verify VIN** and **Not compatible** both prevent an order. The application does not query a VIN decoder.
- Fleet contracts set prices in USD cents. The JSON fixtures specify initial stock, bins, pickup addresses, operating instructions, ETAs, photos, warranties and kit details. These are examples for testing the workflow. No supplier offers or warehouse stock are being represented as verified.
- The four popular Dallas parts have no core deposit. The Group 31 battery carries a sample refundable $25 core. Pioneer’s alternator carries $50. There is no refund processing.
- In the Dallas fixture, `P582506` starts at 18 in A-12-04, `K297277` at 6 in B-07-02, `03-42776-010` at 9, and `A66-01405-002` at 3. Confirmed orders reduce on-hand counts. A payment draft reserves one. A pending approval or exception leaves inventory available.
- The simulated delivery ETA starts at release and assumes a local destination. No positioning, route calculation or external dispatch service is used. The invoice and printable PO summary label the transaction as simulated.
