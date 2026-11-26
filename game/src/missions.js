// Cirrus Courier — missions: three sorties with different goals, each with its
// own objective text, progress and score. The flight model reports the flying;
// this file decides what counts.

import { MISSIONS, SCORE, WORLD } from './config.js';
import { heightAt } from './terrain.js';

export const MISSION_COMPLETE = 'mission-complete';
export const MISSION_FAILED = 'mission-failed';

function distance3(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export class MissionManager {
  constructor() {
    this.mission = null;
    this.index = 0;
    this.score = 0;
    this.timeLeft = 0;
    this.status = 'idle'; // idle | flying | complete | failed | crashed
    this.message = '';
    this.messageTime = 0;
    this.hasParcel = false;
    this.parcelDropped = null;
    this.ringsCleared = 0;
    this.beaconCleared = false;
    this.landingQuality = '';
    this.events = [];
  }

  start(missionId) {
    this.mission = MISSIONS.find((m) => m.id === missionId) || MISSIONS[0];
    this.index = 0;
    this.score = 0;
    this.timeLeft = this.mission.timeLimit;
    this.status = 'flying';
    this.message = this.mission.goal;
    this.messageTime = 6;
    this.hasParcel = false;
    this.parcelDropped = null;
    this.ringsCleared = 0;
    this.beaconCleared = false;
    this.landingQuality = '';
    this.events = [];
    return this.mission;
  }

  objectiveText() {
    if (!this.mission) return '';
    if (this.status === 'complete') return 'MISSION COMPLETE — press R to fly again';
    if (this.status === 'failed') return 'OUT OF TIME — press R to retry';
    if (this.status === 'crashed') return 'AIRCRAFT LOST — press R to retry';
    switch (this.mission.id) {
      case 'rings':
        return `RING ${this.ringsCleared + 1} OF ${this.mission.rings.length} — fly through the gold ring`;
      case 'landing':
        return this.beaconCleared
          ? 'BEACON ROUNDED — land gently on the runway'
          : 'ROUND THE GOLD BEACON at the far end of the island';
      case 'parcel':
        if (!this.hasParcel) return 'COLLECT THE PARCEL — fly through the gold ring at the airfield';
        return 'DROP THE PARCEL inside the red zone on South Beach — press SPACE';
      default:
        return '';
    }
  }

  /** Called every frame with the live flight state; returns fresh events. */
  update(state, input, dt) {
    const out = [];
    if (!this.mission || this.status !== 'flying') return out;
    this.timeLeft -= dt;
    if (this.messageTime > 0) this.messageTime -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.status = 'failed';
      out.push(MISSION_FAILED);
      return out;
    }

    const pos = state.pos;
    if (this.mission.id === 'rings') {
      const ring = this.mission.rings[this.index];
      if (ring && distance3(pos, ring) < this.mission.ringRadius) {
        this.ringsCleared += 1;
        this.score += SCORE.ring;
        this.index += 1;
        out.push('ring');
        if (this.index >= this.mission.rings.length) {
          this.finish(state);
          out.push(MISSION_COMPLETE);
        } else {
          this.message = `RING ${this.ringsCleared} CLEARED — +${SCORE.ring}`;
          this.messageTime = 3;
        }
      }
    }

    if (this.mission.id === 'landing') {
      if (!this.beaconCleared) {
        const b = this.mission.beacon;
        if (distance3(pos, b) < this.mission.beaconRadius) {
          this.beaconCleared = true;
          this.score += SCORE.beacon;
          out.push('beacon');
          this.message = `BEACON ROUNDED — +${SCORE.beacon}. Now land on the runway.`;
          this.messageTime = 4;
        }
      }
    }

    if (this.mission.id === 'parcel') {
      if (!this.hasParcel && !this.parcelDropped) {
        const p = this.mission.pickup;
        if (distance3(pos, p) < this.mission.pickupRadius) {
          this.hasParcel = true;
          this.score += SCORE.pickup;
          out.push('pickup');
          this.message = `PARCEL ON BOARD — +${SCORE.pickup}. Fly to South Beach.`;
          this.messageTime = 4;
        }
      }
      if (this.hasParcel && input.drop) {
        const dz = this.mission.dropZone;
        const d = Math.hypot(pos.x - dz.x, pos.z - dz.z);
        this.parcelDropped = { x: pos.x, z: pos.z, distance: d };
        this.hasParcel = false;
        if (d < this.mission.dropRadius * 0.45) {
          this.score += SCORE.dropBullseye;
          this.message = `BULLSEYE — +${SCORE.dropBullseye}`;
          out.push('drop-bullseye');
        } else if (d < this.mission.dropRadius) {
          this.score += SCORE.dropInside;
          this.message = `IN THE ZONE — +${SCORE.dropInside}`;
          out.push('drop-inside');
        } else {
          this.message = 'MISSED THE ZONE — the parcel is lost in the scrub';
          out.push('drop-miss');
        }
        this.messageTime = 4;
        this.finish(state);
        out.push(MISSION_COMPLETE);
      }
    }
    return out;
  }

  /** Called by the game when the flight model reports a touchdown. */
  onTouchdown(state, soft) {
    if (!this.mission || this.status !== 'flying') return null;
    if (this.mission.id === 'landing' && this.beaconCleared) {
      const bonus = soft ? SCORE.landingPerfect : SCORE.landingGood;
      this.score += bonus;
      this.landingQuality = soft ? 'PERFECT LANDING' : 'GOOD LANDING';
      this.finish(state);
      return MISSION_COMPLETE;
    }
    if (this.mission.id === 'rings' || this.mission.id === 'parcel') {
      // Touching down mid-sortie is allowed; the sortie continues.
      this.message = soft ? 'Smooth touchdown — throttle up and go again' : 'Rough landing — check the hull';
      this.messageTime = 3;
    }
    return null;
  }

  onCrash() {
    if (this.status === 'flying') this.status = 'crashed';
  }

  finish(state) {
    const timeBonus = Math.round(this.timeLeft) * SCORE.timeBonusPerSecond;
    this.score += timeBonus;
    this.status = 'complete';
    this.message = `MISSION COMPLETE — time bonus +${timeBonus}`;
    this.messageTime = 8;
  }

  /** Next ring/beacon/pickup the pilot should aim at, for the HUD arrow. */
  currentTarget() {
    if (!this.mission) return null;
    if (this.mission.id === 'rings') return this.mission.rings[this.index] || null;
    if (this.mission.id === 'landing') {
      if (!this.beaconCleared) return this.mission.beacon;
      return { x: WORLD.runway.x, y: WORLD.runway.groundY + 8, z: WORLD.runway.z };
    }
    if (this.mission.id === 'parcel') {
      if (!this.hasParcel && !this.parcelDropped) return this.mission.pickup;
      if (this.hasParcel) return { x: this.mission.dropZone.x, y: 40, z: this.mission.dropZone.z };
    }
    return null;
  }

  progress() {
    if (!this.mission) return 0;
    if (this.mission.id === 'rings') return this.ringsCleared / this.mission.rings.length;
    if (this.mission.id === 'landing') return this.beaconCleared ? 0.6 : 0.2;
    if (this.mission.id === 'parcel') {
      if (this.parcelDropped) return 1;
      return this.hasParcel ? 0.6 : 0.2;
    }
    return 0;
  }
}
