// Cirrus Courier — the flight model: an arcade flight model with throttle,
// drag, lift, stall, banked turns, takeoffs, landings and crashes. It knows
// nothing about rendering; it only moves a state and reports events.

import { PLANE, WORLD } from './config.js';
import { heightAt } from './terrain.js';

export const EVENT_TAKEOFF = 'takeoff';
export const EVENT_TOUCHDOWN = 'touchdown';
export const EVENT_HARD_LANDING = 'hard-landing';
export const EVENT_CRASH = 'crash';
export const EVENT_FUEL_EMPTY = 'fuel-empty';
export const EVENT_REFUEL = 'refuel';

const GEAR_HEIGHT = 1.6;

/** Forward unit vector from heading (0 = north, turning right grows it) and pitch. */
export function forwardVector(heading, pitch) {
  const cp = Math.cos(pitch);
  return {
    x: Math.sin(heading) * cp,
    y: Math.sin(pitch),
    z: -Math.cos(heading) * cp,
  };
}

export function compassHeading(heading) {
  const deg = ((heading * 180) / Math.PI) % 360;
  return Math.round((deg + 360) % 360);
}

export function makeFlightState() {
  return {
    pos: { x: WORLD.runway.x, y: WORLD.runway.groundY + GEAR_HEIGHT, z: WORLD.runway.z + WORLD.runway.length / 2 - 30 },
    heading: WORLD.startHeading,
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    fuel: PLANE.fuelCapacity,
    hull: PLANE.hullMax,
    airborne: false,
    verticalSpeed: 0,
    time: 0,
    distance: 0,
  };
}

export function resetFlight(state) {
  const fresh = makeFlightState();
  Object.assign(state, fresh);
  state.pos = { ...fresh.pos };
}

function onRunway(state) {
  const rw = WORLD.runway;
  return (
    Math.abs(state.pos.x - rw.x) < rw.width / 2 + 8 &&
    Math.abs(state.pos.z - rw.z) < rw.length / 2 + 8
  );
}

function speedFactor(speed) {
  return Math.min(1, Math.max(0.3, speed / 42));
}

/**
 * Advance the flight state by dt seconds. `input` is { pitch, roll, throttleUp,
 * throttleDown, brake } with pitch/roll in -1..1. Returns an array of events.
 */
export function stepFlight(state, input, dt) {
  const events = [];
  state.time += dt;

  // Throttle lever.
  if (state.fuel > 0) {
    if (input.throttleUp) state.throttle = Math.min(1, state.throttle + 0.65 * dt);
    if (input.throttleDown) state.throttle = Math.max(0, state.throttle - 0.8 * dt);
  } else if (state.throttle > 0) {
    state.throttle = 0;
    events.push(EVENT_FUEL_EMPTY);
  }

  const fwd = forwardVector(state.heading, state.pitch);
  const groundY = heightAt(state.pos.x, state.pos.z) + GEAR_HEIGHT;

  if (!state.airborne) {
    // Rolling on the ground: throttle builds speed, the rudder steers.
    const accel = state.throttle * PLANE.maxThrottleAccel - PLANE.drag * state.speed * state.speed - 1.2;
    state.speed = Math.max(0, state.speed + accel * dt);
    if (input.brake) state.speed = Math.max(0, state.speed - 22 * dt);
    state.heading += input.roll * 0.3 * dt * (state.speed > 3 ? 1 : 0);
    state.pitch = 0;
    state.roll *= Math.max(0, 1 - 4 * dt);
    state.pos.x += Math.sin(state.heading) * state.speed * dt;
    state.pos.z += -Math.cos(state.heading) * state.speed * dt;
    state.pos.y = groundY;
    state.verticalSpeed = 0;
    state.distance += state.speed * dt;

    // Rotate: enough speed and the stick back lifts her off.
    if (state.speed > PLANE.takeoffSpeed && input.pitch > 0.2) {
      state.airborne = true;
      state.pitch = 0.12;
      events.push(EVENT_TAKEOFF);
    }
    // Refuel while parked on the apron with the engine near idle.
    if (onRunway(state) && state.speed < 2 && state.throttle < 0.1 && state.fuel < PLANE.fuelCapacity) {
      state.fuel = Math.min(PLANE.fuelCapacity, state.fuel + 6 * dt);
      if (state.fuel >= PLANE.fuelCapacity) events.push(EVENT_REFUEL);
    }
    return events;
  }

  // --- Airborne ---
  const authority = speedFactor(state.speed);
  state.pitch += input.pitch * PLANE.pitchRate * authority * dt;
  state.pitch = Math.min(PLANE.maxPitchUp, Math.max(PLANE.maxPitchDown, state.pitch));
  if (input.pitch === 0) state.pitch *= Math.max(0, 1 - 0.25 * dt);

  state.roll += input.roll * PLANE.rollRate * authority * dt;
  state.roll = Math.min(PLANE.maxRoll, Math.max(-PLANE.maxRoll, state.roll));
  if (input.roll === 0) {
    const decay = 0.9 * dt;
    state.roll = Math.abs(state.roll) <= decay ? 0 : state.roll - Math.sign(state.roll) * decay;
  }

  // A banked turn: the nose follows the bank.
  state.heading += Math.sin(state.roll) * PLANE.turnAuthority * authority * dt;

  const accel =
    state.throttle * PLANE.maxThrottleAccel -
    PLANE.drag * state.speed * state.speed -
    PLANE.climbCost * Math.sin(state.pitch);
  state.speed = Math.min(PLANE.maxSpeed, Math.max(0, state.speed + accel * dt));

  // Stall: below flying speed the wing stops holding her up.
  let sink = 0;
  if (state.speed < PLANE.stallSpeed) {
    sink = (PLANE.stallSpeed - state.speed) * 0.55;
    state.pitch = Math.max(state.pitch - 0.3 * dt, PLANE.maxPitchDown);
  }

  const fwdNow = forwardVector(state.heading, state.pitch);
  state.verticalSpeed = state.speed * fwdNow.y - sink;
  state.pos.x += fwdNow.x * state.speed * dt;
  state.pos.z += fwdNow.z * state.speed * dt;
  state.pos.y += state.verticalSpeed * dt;
  state.distance += state.speed * dt;

  // Soft ceiling.
  if (state.pos.y > 420) {
    state.pos.y = 420;
    state.pitch = Math.min(state.pitch, 0);
  }

  // Fuel burn: the throttle drinks it.
  if (state.throttle > 0) {
    state.fuel = Math.max(0, state.fuel - PLANE.fuelBurnPerSecond * (0.25 + state.throttle) * dt);
  }

  // --- Ground contact ---
  const newGroundY = heightAt(state.pos.x, state.pos.z) + GEAR_HEIGHT;
  if (state.pos.y <= newGroundY) {
    state.pos.y = newGroundY;
    const vertical = Math.abs(state.verticalSpeed);
    const overWater = heightAt(state.pos.x, state.pos.z) < 0.5;
    if (overWater) {
      events.push(EVENT_CRASH);
      return events;
    }
    const gentle = vertical < 3.5 && state.speed < 58 && Math.abs(state.roll) < 0.4;
    const survivable = vertical < 7 && state.speed < 68 && Math.abs(state.roll) < 0.6;
    if (onRunway(state) && gentle) {
      state.airborne = false;
      state.pitch = 0;
      events.push(EVENT_TOUCHDOWN);
    } else if (survivable && !onRunway(state)) {
      // A rough field landing: she holds together, but it costs hull.
      const damage = Math.round(8 + vertical * 3 + Math.max(0, state.speed - 45) * 0.4);
      state.hull = Math.max(0, state.hull - damage);
      state.airborne = false;
      state.pitch = 0;
      state.speed *= 0.55;
      events.push(state.hull <= 0 ? EVENT_CRASH : EVENT_HARD_LANDING);
    } else if (survivable && onRunway(state)) {
      const damage = Math.round(6 + vertical * 2.5);
      state.hull = Math.max(0, state.hull - damage);
      state.airborne = false;
      state.pitch = 0;
      state.speed *= 0.6;
      events.push(state.hull <= 0 ? EVENT_CRASH : EVENT_HARD_LANDING);
    } else {
      events.push(EVENT_CRASH);
    }
  }
  return events;
}
