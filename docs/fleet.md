# Fleet and driver guide

[Garage](https://orbittrucks.vercel.app/#garage) · [Hub map](https://orbittrucks.vercel.app/#hubs) · [Trip planner](https://orbittrucks.vercel.app/#trip) · [Orders](https://orbittrucks.vercel.app/#orders)

This sample includes **18 units, 12 models, seven makes and 36 counters across 27 states**. The fleets share some cities and listings. Each has its own contracts, stock history, service logs and saved stops. Demo data stays in this browser profile. Use fictional details while parked.

## Three practical examples

### Find a battery outside Dallas

On Summit unit #4821, select `1231MF` on the hub map. Dallas has no available batteries in the starting inventory. Search for Denver or I-70. Check Denver’s five batteries, bin, pickup wait, courier fee and local time. Star the location, then open a fresh quote there. Previewing a location alone never switches the pickup point or commits an order.

![Stock comparison in night mode](network-night.png)

### Plan parts stops on a long haul

Ask `Plan a trip from Dallas to Chicago` on #4821. The sample plan covers 1,004 miles via Oklahoma City and St. Louis. At 7.4 MPG and $3.85 per gallon the fuel estimate is $522.35. Set 8 MPG and $4 per gallon to see $502. Select `P582506` to see stock along the way. St. Louis starts empty and Chicago has 16 in bin A-25-04. Reverse the route, save one plan per unit or export the current stop sheet to CSV.

![Planned route, stocks and fuel estimate](trip.png)

The interactive map supports hub selection, zoom, pan and arrow keys on focused markers. The adjacent list provides the same hub selection by city, state code or interstate. **Nearest** uses straight-line miles from the active hub. Route miles use a different calculation over [75 sample two-way legs](../data/mock/corridors.json). Fuel cost uses the full unrounded gallon estimate. Verify actual commercial routing, clearances, load restrictions, hours and conditions with dispatch. Travel times, traffic, closures, tolls and mandatory stops are outside the calculation.

### Turn a walkaround flag into a parts lookup

Filter **Garage** by duty, service window, city, engine, unit or VIN. Start a pre-trip check, flag a problem and add a short description. Closing the panel saves the draft. Complete the six groups and save to the unit’s log. A relevant flag can open a parts search for that truck. This local aid cannot file an official inspection or defect report, resolve a safety issue or determine whether a truck is safe to drive.

**Service log** accepts non-decreasing odometer readings. A service visit needs a description and the next target above the current reading. The garage highlights trucks due now, overdue or within 2,000 miles. These are fictional fleet targets. Follow the actual maintenance schedule for a real vehicle.

## Truck directory

Each unit number opens its own parts counter. The approval limit applies to eligible fleet costs. A rule specific to the part can still require review or exclude the purchase.

![Truck directory and filters](garage.png)

### Summit Freight

12 trucks · 35 counters · 40 parts

| Unit | Year and model | Engine | Body | Home counter | Approval limit |
| --- | --- | --- | --- | --- | --- |
| [#4821](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=DAL) | 2023 Freightliner Cascadia | Detroit DD15 | Dry van | Dallas, TX | $500 |
| [#3104](https://orbittrucks.vercel.app/?company_id=summit&unit_number=3104&hub_id=FTW) | 2021 Kenworth T680 | Cummins X15 | Dry van | Fort Worth, TX | $350 |
| [#5590](https://orbittrucks.vercel.app/?company_id=summit&unit_number=5590&hub_id=HOU) | 2024 Volvo VNL 860 | Volvo D13 | Refrigerated | Houston, TX | Manager |
| [#6174](https://orbittrucks.vercel.app/?company_id=summit&unit_number=6174&hub_id=MEM) | 2021 Volvo VNL 760 | Volvo D13 | Flatbed | Memphis, TN | $125 |
| [#7382](https://orbittrucks.vercel.app/?company_id=summit&unit_number=7382&hub_id=CHI) | 2023 Peterbilt 579 | Cummins X15 | Flatbed | Chicago, IL | $500 |
| [#2648](https://orbittrucks.vercel.app/?company_id=summit&unit_number=2648&hub_id=ATL) | 2022 International LT625 | Cummins X15 | Refrigerated | Atlanta, GA | $400 |
| [#9026](https://orbittrucks.vercel.app/?company_id=summit&unit_number=9026&hub_id=DEN) | 2024 Western Star 49X | Detroit DD15 | Dump truck | Denver, CO | $600 |
| [#8651](https://orbittrucks.vercel.app/?company_id=summit&unit_number=8651&hub_id=MSY) | 2020 Mack Anthem | Mack MP8 | Tanker | New Orleans, LA | $350 |
| [#4516](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4516&hub_id=SLC) | 2022 Peterbilt 389 | Cummins X15 | Heavy haul | Salt Lake City, UT | $750 |
| [#1273](https://orbittrucks.vercel.app/?company_id=summit&unit_number=1273&hub_id=EWR) | 2023 Freightliner M2 106 | Cummins B6.7 | Box truck | Newark, NJ | $225 |
| [#6125](https://orbittrucks.vercel.app/?company_id=summit&unit_number=6125&hub_id=OKC) | 2022 Kenworth T880 | PACCAR MX-13 | Concrete mixer | Oklahoma City, OK | $450 |
| [#5937](https://orbittrucks.vercel.app/?company_id=summit&unit_number=5937&hub_id=OAK) | 2023 Volvo VNR 300 | Volvo D13 | Container | Oakland, CA | $300 |

### Pioneer Transport

6 trucks · 20 counters · 19 parts

| Unit | Year and model | Engine | Body | Home counter | Approval limit |
| --- | --- | --- | --- | --- | --- |
| [#7920](https://orbittrucks.vercel.app/?company_id=pioneer&unit_number=7920&hub_id=PHX) | 2024 Freightliner Cascadia | Detroit DD13 | Dry van | Phoenix, AZ | $400 |
| [#3305](https://orbittrucks.vercel.app/?company_id=pioneer&unit_number=3305&hub_id=DAL) | 2022 Kenworth T680 | PACCAR MX-13 | Dry van | Dallas, TX | $250 |
| [#2483](https://orbittrucks.vercel.app/?company_id=pioneer&unit_number=2483&hub_id=SEA) | 2024 Peterbilt 579 | Cummins X15 | Flatbed | Seattle, WA | $450 |
| [#8702](https://orbittrucks.vercel.app/?company_id=pioneer&unit_number=8702&hub_id=ONT) | 2022 International LT625 | Cummins X15 | Refrigerated | Ontario, CA | $300 |
| [#6642](https://orbittrucks.vercel.app/?company_id=pioneer&unit_number=6642&hub_id=LAS) | 2024 Western Star 49X | Detroit DD15 | Dump truck | Las Vegas, NV | Manager |
| [#8051](https://orbittrucks.vercel.app/?company_id=pioneer&unit_number=8051&hub_id=ABQ) | 2023 Kenworth T880 | PACCAR MX-13 | Concrete mixer | Albuquerque, NM | $300 |

## City directory

Selecting a hub code opens it in an eligible fleet. The listed counters, addresses, stock and hours are simulated. The traffic and National Weather Service links open official external pages for the **state and city**. No automatic requests fetch live road data or report a driver's location.

| Hub | City | Access | Nearby roads | Traffic and weather |
| --- | --- | --- | --- | --- |
| [ABQ](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=ABQ#hubs) | Albuquerque, NM | Both | I-40 · I-25 | [NMRoads](https://nmroads.com/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=35.084&lon=-106.65) |
| [AMA](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=AMA#hubs) | Amarillo, TX | Both | I-40 · I-27 | [DriveTexas](https://drivetexas.org/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=35.222&lon=-101.831) |
| [ATL](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=ATL#hubs) | Atlanta, GA | Summit Freight | I-75 · I-85 | [Georgia 511](https://511ga.org/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=33.749&lon=-84.388) |
| [BWI](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=BWI#hubs) | Baltimore, MD | Summit Freight | I-95 · I-70 | [Maryland CHART](https://chart.maryland.gov/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=39.29&lon=-76.61) |
| [BOS](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=BOS#hubs) | Boston, MA | Summit Freight | I-90 · I-93 | [Mass511](https://mass511.com/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=42.36&lon=-71.058) |
| [CLT](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=CLT#hubs) | Charlotte, NC | Summit Freight | I-85 · I-77 | [DriveNC](https://drivenc.gov/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=35.227&lon=-80.843) |
| [CHI](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=CHI#hubs) | Chicago, IL | Both | I-55 · I-90 | [Getting Around Illinois](https://www.gettingaroundillinois.com/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=41.878&lon=-87.63) |
| [CMH](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=CMH#hubs) | Columbus, OH | Summit Freight | I-70 · I-71 | [OHGO](https://www.ohgo.com/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=39.961&lon=-82.999) |
| [DAL](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=DAL#hubs) | Dallas, TX | Both | I-35E · I-30 | [DriveTexas](https://drivetexas.org/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=32.7767&lon=-96.797) |
| [DEN](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=DEN#hubs) | Denver, CO | Both | I-70 · I-25 | [COtrip](https://www.cotrip.org/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=39.739&lon=-104.99) |
| [DET](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=DET#hubs) | Detroit, MI | Summit Freight | I-75 · I-94 | [Mi Drive](https://mdotjboss.state.mi.us/MiDrive/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=42.331&lon=-83.046) |
| [ELP](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=ELP#hubs) | El Paso, TX | Both | I-10 · US 54 | [DriveTexas](https://drivetexas.org/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=31.762&lon=-106.486) |
| [FTW](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=FTW#hubs) | Fort Worth, TX | Both | I-35W · I-20 | [DriveTexas](https://drivetexas.org/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=32.7555&lon=-97.331) |
| [HOU](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=HOU#hubs) | Houston, TX | Both | I-10 · I-45 | [DriveTexas](https://drivetexas.org/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=29.76&lon=-95.37) |
| [IND](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=IND#hubs) | Indianapolis, IN | Summit Freight | I-70 · I-65 | [INDOT TrafficWise](https://511in.org/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=39.769&lon=-86.158) |
| [JAX](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=JAX#hubs) | Jacksonville, FL | Summit Freight | I-10 · I-95 | [FL511](https://fl511.com/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=30.332&lon=-81.656) |
| [MCI](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=MCI#hubs) | Kansas City, MO | Both | I-70 · I-35 | [MoDOT traveler map](https://traveler.modot.org/map/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=39.099&lon=-94.578) |
| [LAS](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=LAS#hubs) | Las Vegas, NV | Both | I-15 · US 95 | [Nevada 511](https://www.nvroads.com/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=36.17&lon=-115.14) |
| [LIT](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=LIT#hubs) | Little Rock, AR | Summit Freight | I-40 · I-30 | [IDrive Arkansas](https://www.idrivearkansas.com/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=34.746&lon=-92.289) |
| [MEM](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=MEM#hubs) | Memphis, TN | Summit Freight | I-40 · I-55 | [TDOT SmartWay](https://smartway.tn.gov/traffic) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=35.15&lon=-90.05) |
| [MIA](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=MIA#hubs) | Miami, FL | Summit Freight | I-95 · FL 826 | [FL511](https://fl511.com/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=25.762&lon=-80.192) |
| [MSP](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=MSP#hubs) | Minneapolis, MN | Both | I-94 · I-35W | [Minnesota 511](https://511mn.org/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=44.978&lon=-93.265) |
| [BNA](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=BNA#hubs) | Nashville, TN | Summit Freight | I-40 · I-65 | [TDOT SmartWay](https://smartway.tn.gov/traffic) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=36.162&lon=-86.782) |
| [MSY](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=MSY#hubs) | New Orleans, LA | Summit Freight | I-10 · US 90 | [Louisiana 511](https://www.511la.org/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=29.951&lon=-90.072) |
| [EWR](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=EWR#hubs) | Newark, NJ | Summit Freight | I-95 · I-78 | [511NJ](https://www.511nj.org/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=40.736&lon=-74.172) |
| [OAK](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=OAK#hubs) | Oakland, CA | Both | I-880 · I-80 | [Caltrans QuickMap](https://quickmap.dot.ca.gov/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=37.805&lon=-122.27) |
| [OKC](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=OKC#hubs) | Oklahoma City, OK | Both | I-40 · I-35 | [Drive Oklahoma](https://oklahoma.gov/odot/travel/traffic/drive-oklahoma.html) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=35.468&lon=-97.516) |
| [OMA](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=OMA#hubs) | Omaha, NE | Both | I-80 · I-29 | [Nebraska 511](https://www.511.nebraska.gov/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=41.256&lon=-95.94) |
| [ONT](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=ONT#hubs) | Ontario, CA | Both | I-10 · I-15 | [Caltrans QuickMap](https://quickmap.dot.ca.gov/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=34.063&lon=-117.651) |
| [PHX](https://orbittrucks.vercel.app/?company_id=pioneer&unit_number=7920&hub_id=PHX#hubs) | Phoenix, AZ | Pioneer Transport | I-10 · I-17 | [AZ 511](https://www.az511.gov/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=33.448&lon=-112.074) |
| [PIT](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=PIT#hubs) | Pittsburgh, PA | Summit Freight | I-76 · I-79 | [511PA](https://www.511pa.com/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=40.441&lon=-79.996) |
| [PDX](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=PDX#hubs) | Portland, OR | Both | I-5 · I-84 | [ODOT TripCheck](https://www.tripcheck.com/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=45.52&lon=-122.67) |
| [SLC](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=SLC#hubs) | Salt Lake City, UT | Both | I-80 · I-15 | [UDOT Traffic](https://www.udottraffic.utah.gov/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=40.761&lon=-111.891) |
| [SAT](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=SAT#hubs) | San Antonio, TX | Both | I-10 · I-35 | [DriveTexas](https://drivetexas.org/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=29.425&lon=-98.494) |
| [SEA](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=SEA#hubs) | Seattle, WA | Both | I-5 · I-90 | [WSDOT travel map](https://wsdot.com/Travel/Real-time/Map/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=47.606&lon=-122.332) |
| [STL](https://orbittrucks.vercel.app/?company_id=summit&unit_number=4821&hub_id=STL#hubs) | St. Louis, MO | Summit Freight | I-70 · I-55 | [MoDOT traveler map](https://traveler.modot.org/map/) · [Forecast](https://forecast.weather.gov/MapClick.php?lat=38.627&lon=-90.199) |

## Records and exports

| Export | Contents |
| --- | --- |
| Service log | Last 40 entries for the truck, with UTC date, odometer, next service, flags and notes |
| Trip sheet | Stops, counter addresses, incoming highway legs, miles, instructions, selected SKU, bins, availability and fuel budget |
| Orders | Filtered history, including PO, amounts, UTC timestamps and receipt status. Excludes the pickup code and courier destination |

The [CSV formatter](../src/mock/reports.ts) quotes fields, escapes embedded quotes and neutralizes leading formula characters. Order totals include confirmed purchases. Drafts and pending reviews keep their quoted values separate. Reordering requests a new quote. Log entries, saved plans and favorites live in `orbittrucks:driver:v1:<company_id>` on that origin. They survive an order archive. **Reset this fleet** removes them.

## GitHub projects used by the map

| Source | Contribution |
| --- | --- |
| [US Atlas](https://github.com/topojson/us-atlas) | 2017 U.S. Census Bureau cartographic state boundaries |
| [TopoJSON Client](https://github.com/topojson/topojson-client) | Merges the mainland and extracts state borders |
| [D3 Geo](https://github.com/d3/d3-geo) | Projects state geometry and all hub markers using the same Albers projection |
| [Turf](https://github.com/Turfjs/turf) | Computes great-circle distance for nearby locations |

Pinned npm versions are in [package-lock.json](../package-lock.json). The [map compiler](../scripts/build-map.mjs) creates local SVG geometry and [license notices](../public/map-notices.txt). Run `npm run map` after changing hub coordinates. The browser requires no map key or remote tile server. [Network tests](../tests/network.test.ts) compare all 1,570 allowed origin and destination pairs with an independent shortest-path calculation and exercise all 594 truck and listing pairs. They also check pricing, stock, fit and approval limits for 38,160 pickup and courier scenarios.
