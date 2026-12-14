import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { geoAlbers, geoPath } from "d3-geo";
import { feature, merge, mesh } from "topojson-client";

// Compile the lower 48 once, without external tile servers or map keys.
const require = createRequire(import.meta.url);
const us = require("us-atlas/states-10m.json");
const file = (name) => new URL(`../data/mock/${name}.json`, import.meta.url);
const { hubs } = JSON.parse(readFileSync(file("parts"), "utf8"));
const shapes = us.objects.states.geometries.filter((s) => +s.id < 60 && ![2, 15].includes(+s.id));
const mainland = { type: "GeometryCollection", geometries: shapes };
const land = merge(us, shapes);
const borders = mesh(us, mainland, (a, b) => a !== b);
const project = geoAlbers().fitExtent(
  [
    [24, 20],
    [936, 555],
  ],
  land,
);
const path = geoPath(project).digits(1);
const points = Object.fromEntries(
  hubs.map((h) => {
    const [x, y] = project([h.longitude, h.latitude]);
    if (x < 0 || x > 960 || y < 0 || y > 576) throw new Error(`Hub out of bounds: ${h.hub_id}`);
    return [h.hub_id, [Math.round(x), Math.round(y)]];
  }),
);
const labels = Object.fromEntries(
  shapes.map((s) => [s.properties.name, path.centroid(feature(us, s)).map(Math.round)]),
);
const output = JSON.stringify({ land: path(land), borders: path(borders), points, labels });
writeFileSync(file("map"), `${output}\n`);
console.log(`Projected ${shapes.length} states and districts and ${hubs.length} hubs.`);

// Retain upstream license notices alongside redistributed geometry and distance helpers.
const packages = [
  ["us-atlas", "topojson/us-atlas"],
  ["topojson-client", "topojson/topojson-client"],
  ["d3-geo", "d3/d3-geo"],
  ["d3-array", "d3/d3-array"],
  ["internmap", "mbostock/internmap"],
  ["@turf/distance", "Turfjs/turf"],
  ["@turf/helpers", "Turfjs/turf"],
  ["@turf/invariant", "Turfjs/turf"],
  ["tslib", "microsoft/tslib"],
];
const notices = packages.map(([name, repository]) => {
  const base = new URL(`../node_modules/${name}/`, import.meta.url);
  const { version } = JSON.parse(readFileSync(new URL("package.json", base), "utf8"));
  const terms = readFileSync(new URL(name === "tslib" ? "LICENSE.txt" : "LICENSE", base), "utf8")
    .replace(/\r\n?/g, "\n")
    .trim();
  return `${name} ${version}\nhttps://github.com/${repository}\n\n${terms}`;
});
writeFileSync(
  new URL("../public/map-notices.txt", import.meta.url),
  `${["OrbitTrucks map credits", "State boundaries use the U.S. Census Bureau's 2017 cartographic boundary files via US Atlas. The map shows simulated hubs and illustrative highway legs. Confirm routing and truck restrictions with dispatch.", ...notices].join("\n\n")}\n`,
);
