// Cirrus Courier — the game itself: screens, the main loop, and the wiring
// between input, flight, missions, sound and the HUD. Open index.html and fly.

import { makeFlightState, resetFlight, stepFlight, EVENT_TAKEOFF, EVENT_TOUCHDOWN, EVENT_HARD_LANDING, EVENT_CRASH, EVENT_FUEL_EMPTY, EVENT_REFUEL } from './flight.js';
import { MissionManager, MISSION_COMPLETE, MISSION_FAILED } from './missions.js';
import { MISSIONS, KEYS } from './config.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { Hud } from './hud.js';
import { Renderer } from './render.js';
import { stageShot } from './shots.js';

const $ = (id) => document.getElementById(id);

export class Game {
  constructor() {
    this.canvas = $('game');
    this.renderer = new Renderer(this.canvas);
    this.hud = new Hud();
    this.input = new Input(this.canvas);
    this.sound = new SoundBank();
    this.mission = new MissionManager();
    this.flight = makeFlightState();
    this.screen = 'title';
    this.selectedMission = 0;
    this.time = 0;
    this.lastNow = 0;
    this.shotMode = false;
    this.buildTitle();
  }

  buildTitle() {
    const list = $('mission-list');
    MISSIONS.forEach((mission, index) => {
      const button = document.createElement('button');
      button.className = 'mission-card';
      button.dataset.index = index;
      button.innerHTML =
        `<span class="mission-name">${mission.name}</span>` +
        `<span class="mission-goal">${mission.goal}</span>` +
        `<span class="mission-meta">⏱ ${Math.floor(mission.timeLimit / 60)}:${String(mission.timeLimit % 60).padStart(2, '0')} &nbsp;·&nbsp; par ${mission.par}s</span>`;
      button.addEventListener('click', () => {
        this.sound.ensure();
        this.selectedMission = index;
        this.refreshMissionCards();
        this.startMission(mission.id);
      });
      list.appendChild(button);
    });
    this.refreshMissionCards();
    $('start-button').addEventListener('click', () => {
      this.sound.ensure();
      this.startMission(MISSIONS[this.selectedMission].id);
    });
    $('restart-button').addEventListener('click', () => {
      this.sound.ensure();
      this.startMission(this.mission.mission ? this.mission.mission.id : MISSIONS[this.selectedMission].id);
    });
    $('title-button').addEventListener('click', () => {
      this.showTitle();
    });
    $('mute-button').addEventListener('click', () => {
      this.sound.ensure();
      $('mute-button').textContent = this.sound.toggleMute() ? '🔇 Sound off' : '🔊 Sound on';
    });
  }

  refreshMissionCards() {
    document.querySelectorAll('.mission-card').forEach((card) => {
      card.classList.toggle('selected', Number(card.dataset.index) === this.selectedMission);
    });
  }

  showTitle() {
    this.screen = 'title';
    $('title-screen').classList.remove('hidden');
    $('end-screen').classList.add('hidden');
    $('pause-screen').classList.add('hidden');
    $('hud').classList.add('hidden');
    this.renderer.terrain.buildRings(null);
  }

  startMission(missionId) {
    resetFlight(this.flight);
    const mission = this.mission.start(missionId);
    this.renderer.terrain.buildRings(mission);
    this.screen = 'play';
    $('title-screen').classList.add('hidden');
    $('end-screen').classList.add('hidden');
    $('pause-screen').classList.add('hidden');
    $('hud').classList.remove('hidden');
    this.hud.update(this.flight, this.mission, this.mission.currentTarget(), 0);
  }

  showEnd(title, detail, kind) {
    this.screen = 'over';
    $('end-title').textContent = title;
    $('end-title').className = `end-title ${kind}`;
    $('end-detail').textContent = detail;
    $('end-score').textContent = `SCORE ${this.mission.score}`;
    $('end-screen').classList.remove('hidden');
  }

  handleFlightEvents(events) {
    for (const event of events) {
      if (event === EVENT_TAKEOFF) {
        this.sound.success();
        this.mission.message = 'AIRBORNE — fly the gold ring';
        this.mission.messageTime = 3;
      } else if (event === EVENT_TOUCHDOWN) {
        this.sound.touchdown();
        const soft = Math.abs(this.flight.verticalSpeed) < 3.5;
        const result = this.mission.onTouchdown(this.flight, soft);
        if (result === MISSION_COMPLETE) {
          this.sound.success();
          this.showEnd('MISSION COMPLETE', `${this.mission.landingQuality} — time bonus banked.`, 'good');
        }
      } else if (event === EVENT_HARD_LANDING) {
        this.sound.crash();
        this.mission.message = `ROUGH LANDING — hull ${Math.round(this.flight.hull)}%`;
        this.mission.messageTime = 3;
        if (this.flight.hull <= 0) this.crash();
      } else if (event === EVENT_CRASH) {
        this.crash();
      } else if (event === EVENT_FUEL_EMPTY) {
        this.mission.message = 'FUEL EMPTY — glide her down, land on the runway to refuel';
        this.mission.messageTime = 5;
      } else if (event === EVENT_REFUEL) {
        this.mission.message = 'TANK FULL — throttle up and go';
        this.mission.messageTime = 3;
      }
    }
  }

  crash() {
    if (this.screen !== 'play') return;
    this.sound.crash();
    this.mission.onCrash();
    this.showEnd('AIRCRAFT LOST', 'She went down hard. The courier flies again — press R.', 'bad');
  }

  handleMissionEvents(events) {
    for (const event of events) {
      if (event === 'ring' || event === 'beacon' || event === 'pickup') this.sound.ring();
      if (event === 'drop-bullseye' || event === 'drop-inside') this.sound.pickup();
      if (event === MISSION_COMPLETE) {
        this.sound.success();
        this.showEnd('MISSION COMPLETE', this.mission.message, 'good');
      } else if (event === MISSION_FAILED) {
        this.showEnd('OUT OF TIME', 'The clock beat the courier. Press R to fly it again.', 'bad');
      }
    }
  }

  frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastNow) / 1000 || 0.016));
    this.lastNow = now;
    this.time += dt;

    if (this.screen === 'title') {
      if (this.input.wasPressedAny(KEYS.start)) {
        this.sound.ensure();
        this.startMission(MISSIONS[this.selectedMission].id);
      }
      if (this.input.wasPressed('Digit1')) { this.selectedMission = 0; this.refreshMissionCards(); }
      if (this.input.wasPressed('Digit2')) { this.selectedMission = 1; this.refreshMissionCards(); }
      if (this.input.wasPressed('Digit3')) { this.selectedMission = 2; this.refreshMissionCards(); }
    } else if (this.screen === 'play') {
      const input = this.input.flight();
      const flightEvents = stepFlight(this.flight, input, dt);
      const missionEvents = this.mission.update(this.flight, input, dt);
      this.handleFlightEvents(flightEvents);
      this.handleMissionEvents(missionEvents);
      if (this.input.wasPressedAny(KEYS.camera)) {
        const cockpit = this.renderer.toggleCamera();
        this.mission.message = cockpit ? 'COCKPIT VIEW' : 'CHASE VIEW';
        this.mission.messageTime = 2;
      }
      if (this.input.wasPressedAny(KEYS.pause)) {
        this.screen = 'paused';
        $('pause-screen').classList.remove('hidden');
      }
      this.sound.engine(this.flight.throttle, this.flight.speed, this.flight.airborne);
    } else if (this.screen === 'paused') {
      if (this.input.wasPressedAny(KEYS.pause) || this.input.wasPressedAny(KEYS.start)) {
        this.screen = 'play';
        $('pause-screen').classList.add('hidden');
      }
    } else if (this.screen === 'over') {
      if (this.input.wasPressedAny(KEYS.restart)) {
        this.startMission(this.mission.mission.id);
      }
    }

    if (this.input.wasPressed('KeyM')) {
      $('mute-button').textContent = this.sound.toggleMute() ? '🔇 Sound off' : '🔊 Sound on';
    }

    // Keep the world alive behind every screen; the HUD only shows while flying.
    this.renderer.terrain.highlightRing(this.mission.index, this.time);
    if (this.screen === 'play' || this.screen === 'over' || this.screen === 'paused') {
      this.hud.update(this.flight, this.mission, this.mission.currentTarget(), this.time);
    }
    this.renderer.render(this.flight, dt, this.time);
    this.input.endFrame();
    if (!this.shotMode) requestAnimationFrame((t) => this.frame(t));
  }

  run() {
    const params = new URLSearchParams(window.location.search);
    const shot = params.get('shot');
    if (shot) {
      // Screenshot mode: stage one frozen frame of a real game and stop.
      this.shotMode = true;
      const screen = stageShot(shot, this);
      if (screen === 'title') {
        this.showTitle();
      } else {
        $('title-screen').classList.add('hidden');
        $('hud').classList.remove('hidden');
      }
      this.time = 0;
      // Light up the next ring gold (the frame loop that normally does this
      // never runs in shot mode).
      this.renderer.terrain.highlightRing(this.mission.index, 0);
      this.hud.update(this.flight, this.mission, this.mission.currentTarget(), 0);
      // Render many frames so the chase camera's smoothing settles behind the
      // plane: a single frame would leave it at its spawn position.
      for (let i = 0; i < 90; i += 1) {
        this.renderer.render(this.flight, 0.016, i * 0.016);
      }
      this.hud.update(this.flight, this.mission, this.mission.currentTarget(), 0);
      window.__shotReady = true;
      document.body.dataset.shot = shot;
      return;
    }
    this.showTitle();
    this.lastNow = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }
}

const game = new Game();
game.run();
