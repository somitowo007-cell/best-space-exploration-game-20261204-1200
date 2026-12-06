// The Far Reaches: the survey sector Farreach Survey flies in.
//
// A square of deep space, WORLD_SIZE across, with the home dock at its heart and sixteen
// sites worth reaching scattered through it — planets, a comet, a derelict, fuel depots, a
// nebula and the Far Beacon in the far corner. Positions come from a fixed table (the sector
// is charted; the ship's job is to survey it), while the starfield, the asteroid drift and
// the salvage pods are seeded, so ?seed=N always builds the same sector.
import { createRandom, intRange, range } from './rng.js';

/** The sector is this many world units square. */
export const WORLD_SIZE = 5200;
/** How many sites must be scanned before the home dock accepts a finished survey. */
export const SURVEY_QUOTA = 8;
/** How close the ship must be to scan a site, measured from the site's edge. */
export const SCAN_RANGE = 260;
/** How close the ship must be to dock, measured from the site's edge. */
export const DOCK_RANGE = 120;

/** The site kinds, with the survey value and hazard each carries. */
export const SITE_KINDS = {
  planet: { label: 'Planet', science: 40, salvage: 25 },
  giant: { label: 'Gas giant', science: 55, salvage: 20 },
  comet: { label: 'Comet', science: 35, salvage: 45 },
  derelict: { label: 'Derelict', science: 30, salvage: 80 },
  nebula: { label: 'Nebula', science: 65, salvage: 10 },
  depot: { label: 'Fuel depot', science: 15, salvage: 0 },
  beacon: { label: 'Far Beacon', science: 100, salvage: 60 },
  home: { label: 'Home dock', science: 0, salvage: 0 },
};

/**
 * The charted sites: name, kind, place, size and the line the discovery log records when the
 * site is scanned. The Far Beacon sits in the far north-east corner, the longest leg of the
 * survey; the two depots sit on the way to it, because fuel is the route decision.
 */
const SITE_TABLE = [
  { id: 'home', name: 'Lantern Dock', kind: 'home', x: 2600, y: 2600, radius: 90, color: '#ffd97a', note: 'Home port. Refuel and repair are free here.' },
  { id: 'vesper', name: 'Vesper', kind: 'planet', x: 1900, y: 2050, radius: 110, color: '#7ac7ff', note: 'Ocean world under permanent dusk. Tides move the continents.' },
  { id: 'cinder', name: 'Cinder', kind: 'planet', x: 3350, y: 2150, radius: 95, color: '#ff9a5c', note: 'Lava plains, glass rain. The crust sings at 40 Hz.' },
  { id: 'pale', name: 'Pale Sister', kind: 'planet', x: 2250, y: 3450, radius: 85, color: '#cfe8ff', note: 'Ice world. Something under the ice answers sonar.' },
  { id: 'verdant', name: 'Verdant', kind: 'planet', x: 3050, y: 3300, radius: 100, color: '#8fe388', note: 'Jungle world. The canopy is one organism, probably.' },
  { id: 'umbra', name: 'Umbra', kind: 'planet', x: 1400, y: 2900, radius: 80, color: '#b79aff', note: 'Tidally locked. The dark side is warmer than the light.' },
  { id: 'goliath', name: 'Goliath', kind: 'giant', x: 3900, y: 3100, radius: 190, color: '#ffb37a', note: 'Gas giant with a storm older than the survey office.' },
  { id: 'saffron', name: 'Saffron', kind: 'giant', x: 1750, y: 1350, radius: 165, color: '#ffe08a', note: 'Pale gold giant. Its rings are mostly water ice and dust.' },
  { id: 'comet', name: 'Halleck', kind: 'comet', x: 4300, y: 1750, radius: 55, color: '#aef2ff', note: 'Long-period comet. The tail carries amino acids.' },
  { id: 'derelict', name: 'MV Quietus', kind: 'derelict', x: 1100, y: 1650, radius: 60, color: '#d8d8d8', note: 'Freighter, cold since before the office existed. Cargo intact.' },
  { id: 'veil', name: 'The Veil', kind: 'nebula', x: 3550, y: 1050, radius: 230, color: '#ff8fd0', note: 'Emission nebula. Sensors lie here, politely.' },
  { id: 'anvil', name: 'Anvil', kind: 'planet', x: 4600, y: 3500, radius: 90, color: '#ff7a7a', note: 'Iron-rich desert world. Magnetic storms at noon.' },
  { id: 'lowtide', name: 'Lowtide', kind: 'planet', x: 900, y: 3900, radius: 95, color: '#7affd4', note: 'Shallow seas over black sand. Bioluminescent shoals.' },
  { id: 'depot-a', name: 'Depot Kestrel', kind: 'depot', x: 3200, y: 1600, radius: 65, color: '#9affa8', note: 'Automated depot. Fuel and patches, salvage only.' },
  { id: 'depot-b', name: 'Depot Wren', kind: 'depot', x: 1200, y: 2400, radius: 65, color: '#9affa8', note: 'Automated depot. Fuel and patches, salvage only.' },
  { id: 'beacon', name: 'Far Beacon', kind: 'beacon', x: 4750, y: 650, radius: 70, color: '#fff3a8', note: 'The survey beacon at the edge of the chart. It is still transmitting.' },
];

/** Build the sector for a seed: sites, stars, asteroids and salvage pods. */
export function createGalaxy(seed) {
  const random = createRandom(seed);
  const sites = SITE_TABLE.map((site) => ({ ...site, scanned: false, scanPulse: 0 }));

  const stars = [];
  for (let i = 0; i < 420; i += 1) {
    stars.push({ x: random() * WORLD_SIZE, y: random() * WORLD_SIZE, size: range(random, 0.6, 2.2), twinkle: random() * Math.PI * 2 });
  }

  const asteroids = [];
  for (let i = 0; i < 70; i += 1) {
    const x = range(random, 150, WORLD_SIZE - 150);
    const y = range(random, 150, WORLD_SIZE - 150);
    // Keep the home dock's doorstep and every site's scan approach clear of rocks.
    if (Math.hypot(x - 2600, y - 2600) < 420) continue;
    if (sites.some((site) => Math.hypot(x - site.x, y - site.y) < site.radius + 230)) continue;
    asteroids.push({
      x, y,
      vx: range(random, -14, 14), vy: range(random, -14, 14),
      radius: range(random, 14, 38),
      spin: range(random, -0.6, 0.6), angle: random() * Math.PI * 2,
      seed: intRange(random, 1, 9999),
    });
  }

  const pods = [];
  for (const site of sites) {
    if (site.kind === 'home') continue;
    const count = site.kind === 'derelict' ? 5 : 3;
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const dist = site.radius + range(random, 90, 260);
      pods.push({
        x: site.x + Math.cos(angle) * dist,
        y: site.y + Math.sin(angle) * dist,
        value: intRange(random, 8, 22),
        taken: false,
        bob: random() * Math.PI * 2,
      });
    }
  }

  return { sites, stars, asteroids, pods };
}

/** The nearest site whose edge is within reach of the ship, or null. */
export function nearestSite(galaxy, ship, reach) {
  let best = null;
  let bestDist = Infinity;
  for (const site of galaxy.sites) {
    const d = Math.hypot(site.x - ship.x, site.y - ship.y) - site.radius;
    if (d < bestDist) { bestDist = d; best = site; }
  }
  return bestDist <= reach ? { site: best, edgeDistance: bestDist } : null;
}

/** How many sites have been scanned so far (home never counts). */
export function surveyedCount(galaxy) {
  return galaxy.sites.filter((site) => site.scanned && site.kind !== 'home').length;
}
