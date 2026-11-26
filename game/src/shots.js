// Cirrus Courier — screenshot scenes behind ?shot=cover|ring|landing|title.
// Each scene plays the real flight model forward from a fresh start, steered by
// a simple autopilot (bank toward the target, climb when low, throttle to cruise),
// so every screenshot is a frame of a real game, and the same seed always
// gives the same frame.

import { stepFlight, EVENT_CRASH } from './flight.js';
import { heightAt } from './terrain.js';
import { WORLD } from './config.js';
import { MISSION_COMPLETE } from './missions.js';

const STEP = 1 / 60;

/** Steer the plane toward `target` like a careful pilot. */
export function autopilot(state, target) {
  const rw = WORLD.runway;
  // A low target on the runway centreline means a landing approach. Never
  // fly straight at the strip from the side: the approach is three legs —
  // a high fix south of the field (above every hill on the way in), a low
  // fix over the water, then the glide down the centreline. The leg is read
  // off the plane's position, so the autopilot needs no memory.
  const isApproach =
    target.y <= 10 && Math.abs(target.x - rw.x) < 30 && Math.abs(target.z - rw.z) < 30;
  let aim = target;
  if (isApproach) {
    const pastHighFix = state.pos.z < 520 && Math.abs(state.pos.x - rw.x) < 120;
    const pastLowFix = state.pos.z < 300 && Math.abs(state.pos.x - rw.x) < 60;
    if (!pastHighFix) aim = { x: rw.x, y: 120, z: 600 };
    else if (!pastLowFix) aim = { x: rw.x, y: 25, z: 260 };
    // Past the low fix, aim at the far threshold, not the centre: the plane
    // then flies the whole strip lengthwise instead of orbiting its centre,
    // and has ten seconds over the runway to settle onto it.
    else aim = { x: rw.x, y: 8, z: -260 };
  }
  const dx = aim.x - state.pos.x;
  const dz = aim.z - state.pos.z;
  const distH = Math.hypot(dx, dz);
  const wantedHeading = Math.atan2(dx, -dz);
  let err = wantedHeading - state.heading;
  while (err > Math.PI) err -= Math.PI * 2;
  while (err < -Math.PI) err += Math.PI * 2;
  // Bank controller: aim for a bank proportional to the heading error, and
  // level the wings only in the last metres so the plane flies straight
  // through the target instead of orbiting it. The roll input is a rate that
  // drives the current bank toward the wanted bank, so it never oscillates.
  const levelFactor = Math.max(0.25, Math.min(1, distH / 60));
  const desiredBank = Math.max(-0.9, Math.min(0.9, err * 1.5)) * levelFactor;
  const roll = Math.max(-1, Math.min(1, (desiredBank - state.roll) * 2.5));

  // Pitch controller: the flight model reads input.pitch as a stick rate, so
  // aim for a wanted pitch angle and let the stick chase it, exactly like
  // the bank controller below. Commanding the angle itself as a rate dives
  // the plane straight through the floor.
  // The glidepath corridor follows the runway centreline: inside it the
  // terrain-clearance floor gives way to the runway itself, so the plane can
  // descend to the strip instead of bouncing off the floor forever.
  const inCorridor =
    Math.abs(state.pos.x - rw.x) < 60 && state.pos.z > -rw.length / 2 - 110 && state.pos.z < 420;
  const floor = isApproach && inCorridor ? rw.groundY + 2 : heightAt(state.pos.x, state.pos.z) + 18;
  let wantedPitch = 0;
  if (!state.airborne) {
    wantedPitch = state.speed > 30 ? 0.12 : 0;
  } else if (isApproach && inCorridor) {
    // Final approach down the centreline: get down briskly, then settle
    // into a gentle descent (about -3 m/s) and a soft touchdown.
    if (state.pos.y > 30) wantedPitch = -0.25;
    else if (state.pos.y > 12) wantedPitch = -0.075;
    else wantedPitch = -0.04;
  } else if (state.pos.y < floor) {
    // Terrain clearance always wins.
    wantedPitch = 0.45;
  } else if (distH < 220) {
    // Close in: aim at the target's altitude, not just its direction.
    wantedPitch = Math.max(-0.35, Math.min(0.35, (aim.y - state.pos.y) * 0.012));
  } else if (state.pos.y < aim.y - 12) {
    wantedPitch = 0.22;
  } else if (state.pos.y > aim.y + 25) {
    wantedPitch = -0.18;
  }
  const pitch = Math.max(-1, Math.min(1, (wantedPitch - state.pitch) * 2.5));
  // Slow down for the final approach: a tight turn radius is what lets the
  // plane line up on a 15-metre ring instead of sweeping past it.
  const cruise = distH < 250 ? 40 : 52;
  return {
    pitch,
    roll,
    throttleUp: state.speed < cruise && state.throttle < 0.85,
    throttleDown: state.speed > cruise + 4,
    brake: false,
    drop: false,
  };
}

/** Run the simulation forward for `seconds`, steering at the mission target. */
export function flyForward(flight, mission, seconds, targetFn) {
  const steps = Math.round(seconds / STEP);
  let crashed = false;
  let closest = Infinity;
  for (let i = 0; i < steps; i += 1) {
    const target = targetFn();
    if (!target) break;
    closest = Math.min(closest, Math.hypot(target.x - flight.pos.x, target.y - flight.pos.y, target.z - flight.pos.z));
    const input = autopilot(flight, target);
    const events = stepFlight(flight, input, STEP);
    mission.update(flight, input, STEP);
    if (events.includes(EVENT_CRASH)) {
      crashed = true;
      break;
    }
  }
  return { crashed, closest: Math.round(closest) };
}

/**
 * Set the game up for the named shot and return the screen to draw over it.
 * 'cover' and 'ring' fly the Ring Run; 'landing' is a final approach;
 * anything else is the title screen over the parked plane.
 */
export function stageShot(name, game) {
  if (name === 'landing') {
    game.startMission('landing');
    game.mission.beaconCleared = true;
    // Put her on final approach, south of the field, descending for the strip.
    game.flight.airborne = true;
    game.flight.pos = { x: -560, y: 55, z: 380 };
    game.flight.heading = 0;
    game.flight.pitch = -0.06;
    game.flight.roll = 0;
    game.flight.speed = 45;
    game.flight.throttle = 0.55;
    game.flight.fuel = 62;
    game.flight.hull = 100;
    flyForward(game.flight, game.mission, 7.5, () => ({ x: -560, y: 8, z: -40 }));
    return 'play';
  }
  if (name === 'ring') {
    game.startMission('rings');
    // Fly until the first ring is cleared, then chase the second one low.
    flyForward(game.flight, game.mission, 60, () => game.mission.currentTarget());
    return 'play';
  }
  if (name === 'cover') {
    game.startMission('rings');
    flyForward(game.flight, game.mission, 15, () => game.mission.currentTarget());
    return 'play';
  }
  game.startMission('rings');
  return 'title';
}
