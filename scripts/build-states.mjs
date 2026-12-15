import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { feature } from "topojson-client";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const atlasPath = join(root, "us-atlas-10m.json");

const CAPITALS = [
  ["Alabama", "Montgomery", 32.3777, -86.3006],
  ["Alaska", "Juneau", 58.3019, -134.4197],
  ["Arizona", "Phoenix", 33.4484, -112.074],
  ["Arkansas", "Little Rock", 34.7465, -92.2896],
  ["California", "Sacramento", 38.5816, -121.4944],
  ["Colorado", "Denver", 39.7392, -104.9903],
  ["Connecticut", "Hartford", 41.7637, -72.6851],
  ["Delaware", "Dover", 39.1582, -75.5244],
  ["Florida", "Tallahassee", 30.4383, -84.2807],
  ["Georgia", "Atlanta", 33.749, -84.388],
  ["Hawaii", "Honolulu", 21.3069, -157.8583],
  ["Idaho", "Boise", 43.615, -116.2023],
  ["Illinois", "Springfield", 39.7817, -89.6501],
  ["Indiana", "Indianapolis", 39.7684, -86.1581],
  ["Iowa", "Des Moines", 41.5868, -93.625],
  ["Kansas", "Topeka", 39.0473, -95.6752],
  ["Kentucky", "Frankfort", 38.2009, -84.8733],
  ["Louisiana", "Baton Rouge", 30.4515, -91.1871],
  ["Maine", "Augusta", 44.3106, -69.7795],
  ["Maryland", "Annapolis", 38.9784, -76.4922],
  ["Massachusetts", "Boston", 42.3601, -71.0589],
  ["Michigan", "Lansing", 42.7325, -84.5555],
  ["Minnesota", "St. Paul", 44.9537, -93.09],
  ["Mississippi", "Jackson", 32.2988, -90.1848],
  ["Missouri", "Jefferson City", 38.5767, -92.1735],
  ["Montana", "Helena", 46.5891, -112.0391],
  ["Nebraska", "Lincoln", 40.8136, -96.7026],
  ["Nevada", "Carson City", 39.1638, -119.7674],
  ["New Hampshire", "Concord", 43.2081, -71.5376],
  ["New Jersey", "Trenton", 40.2206, -74.7597],
  ["New Mexico", "Santa Fe", 35.687, -105.9378],
  ["New York", "Albany", 42.6526, -73.7562],
  ["North Carolina", "Raleigh", 35.7796, -78.6382],
  ["North Dakota", "Bismarck", 46.8083, -100.7837],
  ["Ohio", "Columbus", 39.9612, -82.9988],
  ["Oklahoma", "Oklahoma City", 35.4676, -97.5164],
  ["Oregon", "Salem", 44.9429, -123.0351],
  ["Pennsylvania", "Harrisburg", 40.2732, -76.8867],
  ["Rhode Island", "Providence", 41.824, -71.4128],
  ["South Carolina", "Columbia", 34.0007, -81.0348],
  ["South Dakota", "Pierre", 44.3683, -100.351],
  ["Tennessee", "Nashville", 36.1627, -86.7816],
  ["Texas", "Austin", 30.2672, -97.7431],
  ["Utah", "Salt Lake City", 40.7608, -111.891],
  ["Vermont", "Montpelier", 44.2601, -72.5754],
  ["Virginia", "Richmond", 37.5407, -77.436],
  ["Washington", "Olympia", 47.0379, -122.9007],
  ["West Virginia", "Charleston", 38.3498, -81.6326],
  ["Wisconsin", "Madison", 43.0731, -89.4012],
  ["Wyoming", "Cheyenne", 41.14, -104.8202],
];

function ringCentroid(ring) {
  const end =
    ring.length > 1 &&
    ring[0][0] === ring[ring.length - 1][0] &&
    ring[0][1] === ring[ring.length - 1][1]
      ? ring.length - 1
      : ring.length;
  let x = 0;
  let y = 0;
  for (let i = 0; i < end; i++) {
    x += ring[i][0];
    y += ring[i][1];
  }
  return [x / end, y / end];
}

function perpDistance(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const mag = Math.hypot(dx, dy) || 1;
  return Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / mag;
}

function rdp(points, tol) {
  if (points.length < 3) return points.slice();
  let max = 0;
  let idx = 0;
  const a = points[0];
  const b = points[points.length - 1];
  for (let i = 1; i < points.length - 1; i++) {
    const d = perpDistance(points[i], a, b);
    if (d > max) {
      max = d;
      idx = i;
    }
  }
  if (max > tol) {
    const left = rdp(points.slice(0, idx + 1), tol);
    const right = rdp(points.slice(idx), tol);
    return left.slice(0, -1).concat(right);
  }
  return [a, b];
}

function simplifyRing(ring, tol) {
  const open =
    ring.length > 1 &&
    ring[0][0] === ring[ring.length - 1][0] &&
    ring[0][1] === ring[ring.length - 1][1]
      ? ring.slice(0, -1)
      : ring.slice();
  if (open.length < 8) return [...open, open[0]];
  let far = 0;
  let farAt = 1;
  for (let i = 1; i < open.length; i++) {
    const d = Math.hypot(open[i][0] - open[0][0], open[i][1] - open[0][1]);
    if (d > far) {
      far = d;
      farAt = i;
    }
  }
  const left = rdp(open.slice(0, farAt + 1), tol);
  const right = rdp(open.slice(farAt).concat([open[0]]), tol);
  const simplified = left.slice(0, -1).concat(right.slice(0, -1));
  if (simplified.length < 4) return [...open, open[0]];
  return [...simplified, simplified[0]];
}

function inRing(pt, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > pt[1] !== yj > pt[1] &&
      pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function inPolygon(pt, polygon) {
  if (!inRing(pt, polygon[0])) return false;
  for (let h = 1; h < polygon.length; h++) {
    if (inRing(pt, polygon[h])) return false;
  }
  return true;
}

function closestOnSeg(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return [a[0] + t * dx, a[1] + t * dy];
}

function placeCapital(lon, lat, polygons) {
  const pt = [lon, lat];
  if (polygons.some((poly) => inPolygon(pt, poly))) return pt;
  let best = null;
  for (const poly of polygons) {
    const ring = poly[0];
    for (let i = 0; i < ring.length - 1; i++) {
      const q = closestOnSeg(pt, ring[i], ring[i + 1]);
      const d = Math.hypot(q[0] - pt[0], q[1] - pt[1]);
      if (!best || d < best.d) best = { d, q, poly };
    }
  }
  const c = ringCentroid(best.poly[0]);
  for (let step = 0.01; step <= 1; step += 0.01) {
    const p = [best.q[0] + (c[0] - best.q[0]) * step, best.q[1] + (c[1] - best.q[1]) * step];
    if (inPolygon(p, best.poly)) return p;
  }
  return c;
}

function polygonsFor(name, geometry) {
  let polys =
    geometry.type === "Polygon"
      ? [geometry.coordinates]
      : geometry.coordinates.map((poly) => poly);
  polys = structuredClone(polys);
  if (name === "Alaska") {
    polys = polys.map((poly) =>
      poly.map((ring) => ring.map(([lon, lat]) => [lon > 0 ? lon - 360 : lon, lat])),
    );
    polys = polys.filter((poly) => {
      const c = ringCentroid(poly[0]);
      return c[0] >= -170 && c[0] <= -129 && c[1] >= 51;
    });
  }
  return polys.filter((poly) => poly[0] && poly[0].length > 3);
}

function bboxOf(polygons) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const poly of polygons) {
    for (const [lon, lat] of poly[0]) {
      minX = Math.min(minX, lon);
      maxX = Math.max(maxX, lon);
      minY = Math.min(minY, lat);
      maxY = Math.max(maxY, lat);
    }
  }
  return { minX, maxX, minY, maxY };
}

function simplifyPolygons(polygons) {
  const box = bboxOf(polygons);
  const diagonal = Math.hypot(box.maxX - box.minX, box.maxY - box.minY) || 1;
  const tol = diagonal * 0.0016;
  return polygons.map((poly) => poly.map((ring) => simplifyRing(ring, tol)));
}

function projectOf(polygons) {
  const lats = [];
  for (const poly of polygons) {
    for (const [, lat] of poly[0]) lats.push(lat);
  }
  const midLat = lats.reduce((sum, lat) => sum + lat, 0) / lats.length;
  const cos = Math.cos((midLat * Math.PI) / 180);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const poly of polygons) {
    for (const ring of poly) {
      for (const [lon, lat] of ring) {
        const x = lon * cos;
        const y = -lat;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    }
  }
  const pad = 12;
  const inner = 100 - pad * 2;
  const width = maxX - minX || 1;
  const height = maxY - minY || 1;
  const scale = Math.min(inner / width, inner / height);
  const tx = pad + (inner - width * scale) / 2;
  const ty = pad + (inner - height * scale) / 2;
  return function project(lon, lat) {
    return [
      tx + (lon * cos - minX) * scale,
      ty + (-lat - minY) * scale,
    ];
  };
}

function toPath(polygons, project) {
  let d = "";
  for (const poly of polygons) {
    for (const ring of poly) {
      ring.forEach(([lon, lat], i) => {
        const [x, y] = project(lon, lat);
        d += `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
      });
      d += "Z";
    }
  }
  return d;
}

const topo = JSON.parse(readFileSync(atlasPath, "utf8"));
const collection = feature(topo, topo.objects.states);
const byName = new Map(collection.features.map((item) => [item.properties.name, item]));

const states = CAPITALS.map(([name, capital, lat, lon]) => {
  const item = byName.get(name);
  if (!item) throw new Error(`Missing shape for ${name}`);
  const polygons = simplifyPolygons(polygonsFor(name, item.geometry));
  if (!polygons.length) throw new Error(`No polygons for ${name}`);
  const placed = placeCapital(lon, lat, polygons);
  const moved = Math.hypot(placed[0] - lon, placed[1] - lat);
  if (moved > 0.02) {
    console.log(`${name}: star nudged ${moved.toFixed(3)}° toward the coast`);
  }
  const project = projectOf(polygons);
  const [x, y] = project(placed[0], placed[1]);
  return {
    name,
    capital,
    d: toPath(polygons, project),
    star: [Number(x.toFixed(2)), Number(y.toFixed(2))],
  };
});

if (states.length !== 50) throw new Error(`Expected 50 states, got ${states.length}`);

const outDir = join(root, "js");
mkdirSync(outDir, { recursive: true });
const body =
  "/* Generated by scripts/build-states.mjs from the U.S. Census cartographic boundary. */\n" +
  `const STATES = ${JSON.stringify(states)};\n`;
const outPath = join(outDir, "states.js");
writeFileSync(outPath, body);
console.log(`Wrote ${states.length} states to ${outPath} (${body.length} bytes)`);
