// Farreach Survey — boot, the one loop, and the survey rules.
//
// You fly the ISV Lantern out of Lantern Dock into the Far Reaches: scan planets and sites,
// gather salvage, mind the fuel and the hull, light the Far Beacon, and bring the survey
// home. The rules live here (stepGame, beginScan, tryDock); galaxy.js builds the sector,
// ship.js flies it, render.js draws it, log.js remembers it, shots.js stages the screenshot
// scenes by playing these same rules with an autopilot.
//
// ?seed=N fixes the sector. ?shot=start|play|end (with &seed=N) stages that scene instead of
// running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { DOCK_RANGE, SCAN_RANGE, SITE_KINDS, SURVEY_QUOTA, createGalaxy, nearestSite, surveyedCount } from './galaxy.js';
import { FUEL_MAX, HULL_MAX, SHIP_RADIUS, createShip, damageShip, shipSpeed, stepShip } from './ship.js';
import { createLog, entryLine, formatClock, latestEntries, recordDiscovery } from './log.js';
import { ACTION_CONFIRM, ACTION_DOCK, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_SCAN, createInput } from './input.js';
import { createRenderer } from './render.js';
import { discoveryChime, dockClunk, ensureAudio, hullThud, scanPing, toggleMute } from './audio.js';
import { stageShot } from './shots.js';
import { clamp, distance } from './rng.js';

/** Fixed simulation step; the loop catches up in whole steps. */
const STEP = 1 / 60;
/** The longest frame the loop catches up on; a longer stall is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** Seconds a scan sweep takes. */
const SCAN_SECONDS = 1.4;
/** Depot prices, in salvage: a full tank, and full hull patches. */
const PRICE_FUEL = 25;
const PRICE_HULL = 25;
/** Seconds adrift on an empty tank before the survey is lost. */
const STRANDED_SECONDS = 3;

/** Step events the caller may announce or sound. */
export const EVENT_DISCOVERY = 1;
export const EVENT_DAMAGE = 2;
export const EVENT_POD = 4;
export const EVENT_END = 8;

/** A fresh game in the sector built from `seed`, docked at Lantern Dock. */
export function createGame(seed) {
  const game = {
    galaxy: createGalaxy(seed),
    ship: createShip(),
    log: createLog(),
    time: 0,
    screen: 'title',
    scan: null,
    navTarget: null,
    message: 'Departure checks complete. The Far Reaches are charted; survey them.',
    strandedFor: 0,
    endReason: '',
    inNebula: false,
  };
  recordDiscovery(game.log, 0, 'Lantern Dock', 'Departure checks complete. Tanks full, chart loaded.');
  return game;
}

/** The survey's score: science and salvage gathered, sites surveyed, speed on a win. */
export function surveyScore(game) {
  const base = game.ship.science + game.ship.salvage + surveyedCount(game.galaxy) * 25;
  return game.screen === 'win' ? base + Math.max(0, Math.floor(900 - game.time)) : base;
}

/** The objective line the HUD shows, following the survey's progress. */
export function objectiveText(game) {
  const surveyed = surveyedCount(game.galaxy);
  const beacon = game.galaxy.sites.find((site) => site.kind === 'beacon');
  if (game.screen === 'win') return 'Survey complete. Report filed.';
  if (game.screen === 'lose') return 'Survey lost.';
  if (surveyed >= SURVEY_QUOTA && beacon.scanned) return 'Objective: return to Lantern Dock and dock (F).';
  if (surveyed >= SURVEY_QUOTA) return 'Objective: reach and scan the Far Beacon (north-east corner).';
  return 'Objective: scan ' + SURVEY_QUOTA + ' sites (' + surveyed + '/' + SURVEY_QUOTA + '), light the Far Beacon, come home.';
}

/** Start a scan sweep on the nearest unscanned site in range. Returns true when one starts. */
export function beginScan(game) {
  if (game.scan || game.screen !== 'play') return false;
  const near = nearestSite(game.galaxy, game.ship, SCAN_RANGE);
  if (!near || near.site.scanned || near.site.kind === 'home') return false;
  game.scan = { site: near.site, progress: 0 };
  game.message = 'Scanning ' + near.site.name + '…';
  scanPing();
  return true;
}

/** Finish a scan: science, salvage, and the log entry the survey is remembered by. */
function completeScan(game, site) {
  site.scanned = true;
  const kind = SITE_KINDS[site.kind];
  game.ship.science += kind.science;
  game.ship.salvage += kind.salvage;
  recordDiscovery(game.log, game.time, site.name, site.note + ' (+' + kind.science + ' science' + (kind.salvage ? ', +' + kind.salvage + ' salvage' : '') + ')');
  game.message = 'Surveyed ' + site.name + ': +' + kind.science + ' science' + (kind.salvage ? ', +' + kind.salvage + ' salvage.' : '.');
  discoveryChime();
}

/**
 * Dock at the nearest station in range: home is free and ends a finished survey; a depot
 * sells fuel and patches for salvage, as much as the hold can pay for.
 */
export function tryDock(game) {
  if (game.screen !== 'play') return false;
  const near = nearestSite(game.galaxy, game.ship, DOCK_RANGE);
  if (!near || (near.site.kind !== 'home' && near.site.kind !== 'depot')) return false;
  const ship = game.ship;
  dockClunk();
  if (near.site.kind === 'home') {
    ship.fuel = FUEL_MAX;
    ship.hull = HULL_MAX;
    const beacon = game.galaxy.sites.find((site) => site.kind === 'beacon');
    if (surveyedCount(game.galaxy) >= SURVEY_QUOTA && beacon.scanned) {
      game.screen = 'win';
      game.endReason = 'The Lantern docks with the Far Reaches surveyed and the Beacon lit.';
      recordDiscovery(game.log, game.time, 'Lantern Dock', 'Survey filed. The chart is no longer blank.');
    } else {
      game.message = 'Docked at Lantern Dock: tanks and hull restored. The survey is not finished yet.';
    }
    return true;
  }
  // Depot: buy fuel first, then patches, each pro-rated to the salvage on hand.
  const fuelWanted = FUEL_MAX - ship.fuel;
  const fuelBought = Math.min(fuelWanted, (ship.salvage / PRICE_FUEL) * FUEL_MAX);
  const fuelCost = Math.ceil((fuelBought / FUEL_MAX) * PRICE_FUEL);
  ship.fuel += fuelBought;
  ship.salvage -= fuelCost;
  const hullWanted = HULL_MAX - ship.hull;
  const hullBought = Math.min(hullWanted, (ship.salvage / PRICE_HULL) * HULL_MAX);
  const hullCost = Math.ceil((hullBought / HULL_MAX) * PRICE_HULL);
  ship.hull += hullBought;
  ship.salvage -= hullCost;
  game.message = 'Docked at ' + near.site.name + ': +' + Math.round(fuelBought) + ' fuel, +' + Math.round(hullBought) + ' hull for ' + (fuelCost + hullCost) + ' salvage.';
  recordDiscovery(game.log, game.time, near.site.name, 'Took on fuel and patches for ' + (fuelCost + hullCost) + ' salvage.');
  return true;
}

/** Advance the whole game one fixed step; returns the EVENT_* bits that happened. */
export function stepGame(game, controls, dt) {
  let events = 0;
  if (game.screen !== 'play' && game.screen !== 'title') return events;
  game.time += dt;
  const { galaxy, ship } = game;

  if (game.screen === 'title') {
    // At the dock the ship idles: no thrust, no clock pressure, just the sector breathing.
    for (const rock of galaxy.asteroids) {
      rock.x += rock.vx * dt; rock.y += rock.vy * dt; rock.angle += rock.spin * dt;
    }
    return events;
  }

  stepShip(ship, controls, dt);

  // The Veil drags at the hull: inside the nebula the ship sheds speed and scans crawl.
  const nebula = galaxy.sites.find((site) => site.kind === 'nebula');
  const wasInNebula = game.inNebula;
  game.inNebula = distance(ship.x, ship.y, nebula.x, nebula.y) < nebula.radius;
  if (game.inNebula) {
    ship.vx *= 1 - 0.35 * dt;
    ship.vy *= 1 - 0.35 * dt;
    if (!wasInNebula) game.message = 'Inside The Veil: drag on the hull, sensors unreliable.';
  }

  for (const rock of galaxy.asteroids) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.angle += rock.spin * dt;
    if (rock.x < 80 || rock.x > 5120) rock.vx *= -1;
    if (rock.y < 80 || rock.y > 5120) rock.vy *= -1;
    const d = distance(ship.x, ship.y, rock.x, rock.y);
    if (d < SHIP_RADIUS + rock.radius) {
      const wrecked = damageShip(ship, 5 + shipSpeed(ship) * 0.03);
      // Bounce off the rock rather than passing through it.
      const nx = (ship.x - rock.x) / (d || 1);
      const ny = (ship.y - rock.y) / (d || 1);
      ship.vx = nx * Math.max(40, shipSpeed(ship) * 0.55);
      ship.vy = ny * Math.max(40, shipSpeed(ship) * 0.55);
      events |= EVENT_DAMAGE;
      game.message = 'Asteroid strike! Hull at ' + Math.round(ship.hull) + '.';
      if (wrecked) {
        game.screen = 'lose';
        game.endReason = 'The Lantern broke up on an asteroid. The chart stays blank.';
        events |= EVENT_END;
      }
    }
  }

  for (const pod of galaxy.pods) {
    if (pod.taken) continue;
    if (distance(ship.x, ship.y, pod.x, pod.y) < SHIP_RADIUS + 12) {
      pod.taken = true;
      ship.salvage += pod.value;
      events |= EVENT_POD;
      game.message = 'Salvage pod recovered: +' + pod.value + ' salvage.';
    }
  }

  if (game.scan) {
    const site = game.scan.site;
    const edge = distance(ship.x, ship.y, site.x, site.y) - site.radius;
    if (edge > SCAN_RANGE + 90) {
      game.message = 'Scan of ' + site.name + ' lost — out of range.';
      game.scan = null;
    } else {
      game.scan.progress += dt / (SCAN_SECONDS * (game.inNebula ? 1.8 : 1));
      if (game.scan.progress >= 1) {
        completeScan(game, site);
        game.scan = null;
        events |= EVENT_DISCOVERY;
      }
    }
  }

  // An empty tank is not death — momentum might still carry you home — but drifting dead
  // in open space, away from any dock, ends the survey.
  if (ship.fuel <= 0 && shipSpeed(ship) < 6 && game.screen === 'play') {
    const near = nearestSite(galaxy, ship, DOCK_RANGE);
    const canDock = near && (near.site.kind === 'home' || near.site.kind === 'depot');
    game.strandedFor = canDock ? 0 : game.strandedFor + dt;
    if (game.strandedFor >= STRANDED_SECONDS) {
      game.screen = 'lose';
      game.endReason = 'Tanks dry and adrift. The Lantern becomes one more derelict.';
      events |= EVENT_END;
    }
  } else {
    game.strandedFor = 0;
  }
  return events;
}

/** The contextual prompt under the chart: what E and F would do right now. */
function promptText(game) {
  if (game.screen === 'title') return 'Press Space or click Launch to begin the survey.';
  if (game.screen === 'paused') return 'Paused. Press P to fly again.';
  if (game.screen === 'win' || game.screen === 'lose') return 'Press R to fly the survey again.';
  if (game.scan) return 'Scanning ' + game.scan.site.name + '… hold position.';
  const near = nearestSite(game.galaxy, game.ship, SCAN_RANGE);
  if (near && !near.site.scanned && near.site.kind !== 'home') return 'In scan range of ' + near.site.name + ' — press E (or Scan) to survey it.';
  const dock = nearestSite(game.galaxy, game.ship, DOCK_RANGE);
  if (dock && (dock.site.kind === 'home' || dock.site.kind === 'depot')) return 'At ' + dock.site.name + ' — press F (or Dock) to refuel and repair.';
  if (game.ship.fuel < 18) return 'Fuel critical. Make for Lantern Dock or a depot (green on the minimap).';
  return game.message;
}

// ---------------------------------------------------------------------------
// Page wiring: HUD, screens and the loop. Guarded so the rules above stay
// importable without a DOM (the screenshot scenes run them headlessly here).
// ---------------------------------------------------------------------------

function boot() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
  const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

  const canvas = document.getElementById('chart');
  const minimap = document.getElementById('minimap');
  const renderer = createRenderer(canvas, minimap);
  const el = (id) => document.getElementById(id);
  const hud = {
    fuelBar: el('fuel-bar'), fuelNum: el('fuel-num'),
    hullBar: el('hull-bar'), hullNum: el('hull-num'),
    science: el('science-num'), salvage: el('salvage-num'),
    surveyed: el('survey-num'), clock: el('clock'),
    objective: el('objective'), prompt: el('prompt'),
    logList: el('log-list'), status: el('status'),
    banner: el('banner'), bannerTitle: el('banner-title'),
    bannerText: el('banner-text'), bannerLog: el('banner-log'),
    bannerScore: el('banner-score'),
  };

  let game = createGame(seed);

  function updateHud() {
    const ship = game.ship;
    hud.fuelBar.style.width = clamp(ship.fuel, 0, FUEL_MAX) + '%';
    hud.fuelBar.style.background = ship.fuel < 18 ? '#ff7a7a' : '#7ac7ff';
    hud.fuelNum.textContent = Math.round(ship.fuel) + ' / ' + FUEL_MAX;
    hud.hullBar.style.width = clamp(ship.hull, 0, HULL_MAX) + '%';
    hud.hullBar.style.background = ship.hull < 30 ? '#ff7a7a' : '#9affc4';
    hud.hullNum.textContent = Math.round(ship.hull) + ' / ' + HULL_MAX;
    hud.science.textContent = String(ship.science);
    hud.salvage.textContent = String(ship.salvage);
    hud.surveyed.textContent = surveyedCount(game.galaxy) + ' / ' + game.galaxy.sites.length + ' sites';
    hud.clock.textContent = formatClock(game.time);
    hud.objective.textContent = objectiveText(game);
    hud.prompt.textContent = promptText(game);
    hud.logList.innerHTML = latestEntries(game.log, 7)
      .map((entry) => '<li><span class="log-time">' + formatClock(entry.time) + '</span> <strong>' + entry.title + '</strong> — ' + entry.text + '</li>')
      .join('');
    if (game.screen === 'title') {
      hud.banner.hidden = false;
      hud.bannerTitle.textContent = 'FARREACH SURVEY';
      hud.bannerText.textContent = 'Fly the ISV Lantern into the Far Reaches. Scan planets and sites, gather salvage, light the Far Beacon in the far corner — then bring the survey home before the tanks run dry.';
      hud.bannerScore.textContent = 'Controls: W thrust · A/D turn · S retro · Shift boost · E scan · F dock · click chart for a nav marker · wheel zooms · P pause · M mute';
      hud.bannerLog.innerHTML = '';
    } else if (game.screen === 'win' || game.screen === 'lose') {
      hud.banner.hidden = false;
      hud.bannerTitle.textContent = game.screen === 'win' ? 'SURVEY FILED' : 'SURVEY LOST';
      hud.bannerText.textContent = game.endReason;
      hud.bannerScore.textContent = 'Score ' + surveyScore(game) + ' · Science ' + game.ship.science + ' · Salvage ' + game.ship.salvage + ' · Sites ' + surveyedCount(game.galaxy) + ' · ' + formatClock(game.time);
      hud.bannerLog.innerHTML = game.log.entries.map((entry) => '<li>' + entryLine(entry) + '</li>').join('');
    } else {
      hud.banner.hidden = true;
    }
  }

  function drawFrame() {
    renderer.draw({
      galaxy: game.galaxy, ship: game.ship, time: game.time,
      scan: game.scan, navTarget: game.navTarget,
    });
    updateHud();
  }

  if (shot) {
    const staged = stageShot(shot, seed, { createGame, stepGame, beginScan, tryDock });
    game = staged.game;
    let painted = 0;
    const paint = () => {
      drawFrame();
      painted += 1;
      if (painted < 2) requestAnimationFrame(paint);
      else window.__shotReady = true;
    };
    requestAnimationFrame(paint);
    return;
  }

  const input = createInput(canvas);
  el('btn-scan').addEventListener('click', () => { ensureAudio(); input.queue(ACTION_SCAN); });
  el('btn-dock').addEventListener('click', () => { ensureAudio(); input.queue(ACTION_DOCK); });
  el('btn-pause').addEventListener('click', () => input.queue(ACTION_PAUSE));
  el('btn-restart').addEventListener('click', () => input.queue(ACTION_RESTART));
  el('btn-launch').addEventListener('click', () => { ensureAudio(); input.queue(ACTION_CONFIRM); });

  function announce(message) {
    hud.status.textContent = message;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) announce(toggleMute() ? 'Sound off.' : 'Sound on.');
    if (actions & ACTION_RESTART && game.screen !== 'title') {
      game = createGame(Math.floor(Math.random() * 4294967296));
      game.screen = 'play';
      announce('New survey. Tanks full.');
      return;
    }
    if (actions & ACTION_CONFIRM && game.screen === 'title') {
      ensureAudio();
      game.screen = 'play';
      announce('Survey under way. Scan sites, watch the fuel.');
      return;
    }
    if (actions & ACTION_PAUSE && game.screen === 'play') { game.screen = 'paused'; announce('Paused.'); return; }
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && game.screen === 'paused') { game.screen = 'play'; announce('Flying.'); return; }
    if (game.screen !== 'play') return;
    if (actions & ACTION_SCAN) beginScan(game);
    if (actions & ACTION_DOCK) tryDock(game);
  }

  let accumulator = 0;
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    const marker = input.takeNavMarker();
    if (marker && game.screen === 'play') game.navTarget = renderer.screenToWorld(game.ship, marker.x, marker.y);
    const zoomSteps = input.takeZoom();
    if (zoomSteps !== 0) renderer.zoomBy(zoomSteps);
    if (game.screen === 'play' || game.screen === 'title') {
      const controls = game.screen === 'play'
        ? input.controls()
        : { thrust: false, turn: 0, retro: false, boost: false };
      while (accumulator >= STEP) {
        const events = stepGame(game, controls, STEP);
        if (events & EVENT_DAMAGE) hullThud();
        if (events & EVENT_DISCOVERY) announce(game.message);
        if (events & EVENT_END) announce(game.endReason + ' Score ' + surveyScore(game) + '.');
        accumulator -= STEP;
        if (game.screen !== 'play' && game.screen !== 'title') { accumulator = 0; break; }
      }
    } else {
      accumulator = 0;
    }
    drawFrame();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.screen === 'play') { game.screen = 'paused'; announce('Paused.'); }
  });

  announce('Farreach Survey. Press Space or click Launch to begin.');
  requestAnimationFrame(frame);
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') boot();
