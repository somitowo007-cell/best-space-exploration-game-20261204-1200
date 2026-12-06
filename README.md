# Farreach Survey

[![make.fun bounty](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/somitowo007-cell/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/somitowo007-cell/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

A space exploration game for the browser, built for make.fun's
[best space exploration game](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
bounty. Fly the survey ship **ISV Lantern** out of Lantern Dock into the Far Reaches:
scan planets, giants, a comet, a derelict and a nebula; gather salvage pods; watch the
fuel and the hull; light the Far Beacon in the far corner of the chart; then bring the
survey home. Every find lands in the discovery log.

## Play

The game is static files under `game/` — no build step, no network. Serve the folder
with any static server, or use the bundled one (Node 22+):

```
node serve.ts
```

then open the printed address in a desktop browser.

**Controls:** W thrust · A/D turn · S retro brake · Shift boost · E scan · F dock ·
click the chart to drop a nav marker · mouse wheel zooms · P pause · R restart · M mute.
The HUD buttons do the same jobs with the mouse.

**The survey:** scan at least 8 of the 16 charted sites and the Far Beacon, then dock
at Lantern Dock to file the survey. Fuel is the route decision — thrust burns it, boost
burns it faster, and the two automated depots sell more for salvage. Asteroids dent the
hull; The Veil nebula drags at the ship and slows scans. Run the tanks dry away from a
dock, or break up on a rock, and the Lantern becomes one more derelict.

## Layout

- `game/index.html` — the page: chart canvas, HUD, minimap, discovery log, briefing panel.
- `game/src/main.js` — boot, the fixed-step loop, and the survey rules (scan, dock, win/lose).
- `game/src/galaxy.js` — the Far Reaches: 16 charted sites, starfield, asteroids, salvage pods.
- `game/src/ship.js` — the Lantern: thrust, drift, fuel and hull.
- `game/src/render.js` — all canvas drawing: planets, ship, scan ring, minimap.
- `game/src/input.js` — keyboard and mouse, one action queue for both.
- `game/src/log.js` — the discovery log.
- `game/src/audio.js` — WebAudio blips; no audio files.
- `game/src/rng.js` — seeded randomness, so `?seed=N` always builds the same sector.
- `game/src/shots.js` — the `?shot=start|play|end` screenshot scenes, flown by an autopilot
  through the real rules.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and
  writes `dossier.json` with `buildDossier` from `vendor/makefun-game.ts`.
- `vendor/makefun-game.ts` — make.fun's kit library, copied unchanged.
- `screenshots/` — 3 screenshots of the game, the first by name the cover.
- `shots.json` — the scenes those screenshots are taken from.

## Hand in

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

writes `out/dossier.json` exactly as the grader's run does.

MIT licensed — see `LICENSE`.
