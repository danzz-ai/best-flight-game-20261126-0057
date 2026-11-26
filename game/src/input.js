// Cirrus Courier — keyboard and mouse input. Keys are read as a held set so the
// flight model sees smooth analogue-style input; the mouse steers by position.

import { KEYS } from './config.js';

function matches(list, code) {
  return list.includes(code);
}

export class Input {
  constructor(canvas) {
    this.held = new Set();
    this.pressed = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseActive = false;
    this.mouseSteer = false;
    this.canvas = canvas;
    this.attach();
  }

  attach() {
    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      this.held.add(event.code);
      this.pressed.add(event.code);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
        event.preventDefault();
      }
    });
    window.addEventListener('keyup', (event) => {
      this.held.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.held.clear();
    });
    this.canvas.addEventListener('mousemove', (event) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseX = (event.clientX - rect.left) / rect.width - 0.5;
      this.mouseY = (event.clientY - rect.top) / rect.height - 0.5;
      this.mouseActive = true;
    });
    this.canvas.addEventListener('mousedown', () => {
      this.mouseSteer = true;
    });
    window.addEventListener('mouseup', () => {
      this.mouseSteer = false;
    });
  }

  /** True only on the frame the key went down. */
  wasPressed(code) {
    return this.pressed.has(code);
  }

  wasPressedAny(list) {
    return list.some((code) => this.pressed.has(code));
  }

  endFrame() {
    this.pressed.clear();
  }

  /** Flight controls for this frame: pitch/roll in -1..1, throttle keys, brake, drop. */
  flight() {
    let pitch = 0;
    let roll = 0;
    if (this.held.has(KEYS.pitchUp[0]) || this.held.has(KEYS.pitchUp[1])) pitch += 1;
    if (this.held.has(KEYS.pitchDown[0]) || this.held.has(KEYS.pitchDown[1])) pitch -= 1;
    if (this.held.has(KEYS.rollLeft[0]) || this.held.has(KEYS.rollLeft[1])) roll -= 1;
    if (this.held.has(KEYS.rollRight[0]) || this.held.has(KEYS.rollRight[1])) roll += 1;
    // Hold the mouse button and steer with the pointer: gentle, proportional input.
    if (this.mouseSteer && this.mouseActive) {
      pitch += Math.max(-1, Math.min(1, -this.mouseY * 2.4));
      roll += Math.max(-1, Math.min(1, this.mouseX * 2.4));
    }
    return {
      pitch: Math.max(-1, Math.min(1, pitch)),
      roll: Math.max(-1, Math.min(1, roll)),
      throttleUp: KEYS.throttleUp.some((code) => this.held.has(code)),
      throttleDown: KEYS.throttleDown.some((code) => this.held.has(code)),
      brake: this.held.has(KEYS.brake[0]),
      drop: this.wasPressed(KEYS.drop[0]),
    };
  }
}
