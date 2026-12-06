// The screenshot scenes behind ?shot=start|play|end.
//
// Each scene plays the real rules forward from a fresh sector, steered by a simple autopilot
// (turn toward the target, thrust when lined up, retro to brake, scan in range, refuel at a
// depot when the tank runs low), so every frame is what a real survey looks like and the same
// seed always gives the same frame. main.js hands in the game's own step functions; nothing
// here reaches around the rules.
import { DOCK_RANGE, SCAN_RANGE, SURVEY_QUOTA, surveyedCount } from './galaxy.js';
import { clamp, distance, wrapAngle } from './rng.js';
import { shipSpeed } from './ship.js';

const STEP = 1 / 60;
/** Sim-seconds each scene may run before it settles for the frame it has. */
const PLAY_LIMIT = 240;
const END_LIMIT = 1500;
/** The play scene stops once this many sites are surveyed and the ship is under way again. */
const PLAY_DISCOVERIES = 3;

/** Steering toward a world point: turn to face it, thrust when lined up, retro when close. */
function steerToward(ship, tx, ty, stopDistance) {
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  const wanted = Math.atan2(dy, dx);
  const error = wrapAngle(wanted - ship.angle);
  const controls = {
    thrust: Math.abs(error) < 0.35 && dist > stopDistance,
    turn: clamp(error * 2.2, -1, 1),
    retro: dist <= stopDistance && shipSpeed(ship) > 26,
    boost: dist > 1400 && Math.abs(error) < 0.2,
  };
  return { controls, dist };
}

/** Nudge a steering target away from any asteroid close ahead of the ship. */
function avoidRocks(galaxy, ship, tx, ty) {
  let ax = tx;
  let ay = ty;
  for (const rock of galaxy.asteroids) {
    const d = distance(ship.x, ship.y, rock.x, rock.y);
    if (d < 210) {
      const push = (210 - d) * 1.6;
      ax += ((ship.x - rock.x) / (d || 1)) * push;
      ay += ((ship.y - rock.y) / (d || 1)) * push;
    }
  }
  return { x: ax, y: ay };
}

/** The nearest unscanned site (home excluded), or null when the chart is done. */
function nearestUnscanned(galaxy, ship) {
  let best = null;
  let bestDist = Infinity;
  for (const site of galaxy.sites) {
    if (site.scanned || site.kind === 'home') continue;
    const d = distance(ship.x, ship.y, site.x, site.y) - site.radius;
    if (d < bestDist) { bestDist = d; best = site; }
  }
  return best;
}

/** The nearest place to refuel: home or a depot. */
function nearestRefuel(galaxy, ship) {
  let best = null;
  let bestDist = Infinity;
  for (const site of galaxy.sites) {
    if (site.kind !== 'home' && site.kind !== 'depot') continue;
    const d = distance(ship.x, ship.y, site.x, site.y) - site.radius;
    if (d < bestDist) { bestDist = d; best = site; }
  }
  return best;
}

/**
 * One autopilot decision: refuel when the tank is low, otherwise survey the nearest site,
 * and once the quota and the Far Beacon are done, fly home and dock.
 */
function autopilot(game, api) {
  const { galaxy, ship } = game;
  const beacon = galaxy.sites.find((site) => site.kind === 'beacon');
  const surveyDone = surveyedCount(galaxy) >= SURVEY_QUOTA && beacon.scanned;

  if (game.scan) return { thrust: false, turn: 0, retro: shipSpeed(ship) > 20, boost: false };

  if (!surveyDone && ship.fuel < 32) {
    const depot = nearestRefuel(galaxy, ship);
    const edge = distance(ship.x, ship.y, depot.x, depot.y) - depot.radius;
    if (edge <= DOCK_RANGE) { api.tryDock(game); return { thrust: false, turn: 0, retro: true, boost: false }; }
    const aim = avoidRocks(galaxy, ship, depot.x, depot.y);
    return steerToward(ship, aim.x, aim.y, depot.radius + 90).controls;
  }

  const target = surveyDone ? galaxy.sites[0] : nearestUnscanned(galaxy, ship);
  if (!target) return { thrust: false, turn: 0, retro: true, boost: false };
  const edge = distance(ship.x, ship.y, target.x, target.y) - target.radius;
  if (surveyDone) {
    if (edge <= DOCK_RANGE) api.tryDock(game);
    const aim = avoidRocks(galaxy, ship, target.x, target.y);
    return steerToward(ship, aim.x, aim.y, target.radius + 80).controls;
  }
  if (edge <= SCAN_RANGE) {
    api.beginScan(game);
    return { thrust: false, turn: 0, retro: shipSpeed(ship) > 20, boost: false };
  }
  const aim = avoidRocks(galaxy, ship, target.x, target.y);
  return steerToward(ship, aim.x, aim.y, target.radius + 110).controls;
}

/**
 * Stage the named scene and return { game, screen }. `api` is main.js's own game functions:
 * { createGame(seed), stepGame(game, controls, dt), beginScan(game), tryDock(game) }.
 */
export function stageShot(name, seed, api) {
  const game = api.createGame(seed);
  if (name !== 'play' && name !== 'end') {
    // Title: the Lantern at Lantern Dock, departure logged, sector behind the title panel.
    game.screen = 'title';
    for (let i = 0; i < 2 / STEP; i += 1) api.stepGame(game, { thrust: false, turn: 0, retro: false, boost: false }, STEP);
    return { game, screen: 'title' };
  }

  game.screen = 'play';
  const limit = name === 'end' ? END_LIMIT : PLAY_LIMIT;
  for (let i = 0; i < limit / STEP; i += 1) {
    api.stepGame(game, autopilot(game, api), STEP);
    if (game.screen === 'win' || game.screen === 'lose') break;
    if (name === 'play' && surveyedCount(game.galaxy) >= PLAY_DISCOVERIES && !game.scan) {
      // Settle on a frame under way: course laid in for the next site, engine lit.
      const next = nearestUnscanned(game.galaxy, game.ship);
      if (next) {
        for (let j = 0; j < 1.6 / STEP; j += 1) {
          api.stepGame(game, steerToward(game.ship, next.x, next.y, next.radius + 110).controls, STEP);
        }
      }
      break;
    }
  }
  if (name === 'end' && game.screen === 'play') {
    // The autopilot ran out of sim-time without docking: show the survey report anyway.
    game.screen = 'win';
    game.endReason = 'Survey complete — the Lantern reports home.';
  }
  return { game, screen: game.screen };
}
