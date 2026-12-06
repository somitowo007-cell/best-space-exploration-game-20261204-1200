// The survey ship ISV Lantern: thrust, drift and the figures the HUD shows.
//
// The ship flies like a ship: thrust pushes along the nose, turning swings the nose, and
// nothing stops the drift except retro thrust. Fuel is the route decision — every burn costs
// it, boost costs it faster, and an empty tank means drifting on whatever momentum is left.
import { clamp } from './rng.js';
import { WORLD_SIZE } from './galaxy.js';

/** Tank size and hull plating, in the units the HUD prints. */
export const FUEL_MAX = 100;
export const HULL_MAX = 100;
/** Thrust acceleration in world units per second squared; boost multiplies it. */
export const THRUST = 260;
export const BOOST_MULTIPLIER = 1.9;
/** How fast the nose swings, radians per second. */
export const TURN_RATE = 2.6;
/** Fuel burned per second of main thrust, boost and retro thrust. */
export const FUEL_MAIN = 2.4;
export const FUEL_BOOST = 5.2;
export const FUEL_RETRO = 1.6;
/** The ship's collision radius. */
export const SHIP_RADIUS = 16;
/** The fastest the Lantern flies; past this the drive governor sheds the extra speed. */
export const MAX_SPEED = 560;

/** A fresh ship, docked at Lantern Dock with full tanks. */
export function createShip() {
  return {
    x: 2600, y: 2600, vx: 0, vy: 0, angle: -Math.PI / 2,
    fuel: FUEL_MAX, hull: HULL_MAX,
    science: 0, salvage: 30,
    thrusting: false, boosting: false, retro: false,
    invulnerable: 0, docked: true,
  };
}

/**
 * Advance the ship one step. `controls` is { thrust, turn, retro, boost } with turn in
 * [-1, 1]. Returns the fuel burned this step so the caller can report an empty tank.
 */
export function stepShip(ship, controls, dt) {
  ship.angle += controls.turn * TURN_RATE * dt;
  let burned = 0;
  ship.thrusting = false;
  ship.boosting = false;
  ship.retro = false;

  if (controls.thrust && ship.fuel > 0) {
    const boost = controls.boost && ship.fuel > 0;
    const accel = THRUST * (boost ? BOOST_MULTIPLIER : 1);
    ship.vx += Math.cos(ship.angle) * accel * dt;
    ship.vy += Math.sin(ship.angle) * accel * dt;
    burned += (boost ? FUEL_BOOST : FUEL_MAIN) * dt;
    ship.thrusting = true;
    ship.boosting = boost;
  }
  if (controls.retro && ship.fuel > 0) {
    // Retro thrust pushes against the velocity: a brake you can see, not a full stop button.
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 1) {
      const decel = Math.min(speed, THRUST * 0.85 * dt);
      ship.vx -= (ship.vx / speed) * decel;
      ship.vy -= (ship.vy / speed) * decel;
      burned += FUEL_RETRO * dt;
      ship.retro = true;
    }
  }

  ship.fuel = clamp(ship.fuel - burned, 0, FUEL_MAX);
  const speedNow = Math.hypot(ship.vx, ship.vy);
  if (speedNow > MAX_SPEED) {
    ship.vx *= MAX_SPEED / speedNow;
    ship.vy *= MAX_SPEED / speedNow;
  }
  ship.x = clamp(ship.x + ship.vx * dt, 60, WORLD_SIZE - 60);
  ship.y = clamp(ship.y + ship.vy * dt, 60, WORLD_SIZE - 60);
  if (ship.x <= 60 || ship.x >= WORLD_SIZE - 60) ship.vx = 0;
  if (ship.y <= 60 || ship.y >= WORLD_SIZE - 60) ship.vy = 0;
  ship.invulnerable = Math.max(0, ship.invulnerable - dt);
  return burned;
}

/** Current speed in world units per second. */
export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

/** Damage the hull (asteroid strikes); returns true when the ship is wrecked. */
export function damageShip(ship, amount) {
  if (ship.invulnerable > 0) return false;
  ship.hull = clamp(ship.hull - amount, 0, HULL_MAX);
  ship.invulnerable = 1.1;
  return ship.hull <= 0;
}
