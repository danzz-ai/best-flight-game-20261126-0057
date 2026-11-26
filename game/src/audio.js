// Cirrus Courier — all sound is synthesized with WebAudio: an engine hum whose
// pitch follows the throttle, a ring chime, a landing jingle and a crash thud.
// No audio files, no network. Audio starts only after a user gesture.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.muted = false;
  }

  /** Call from a click or keypress; safe to call repeatedly. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioContext();
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'sine';
      this.engineOsc2.frequency.value = 110;
      const gain2 = this.ctx.createGain();
      gain2.gain.value = 0.4;
      this.engineOsc.connect(this.engineGain);
      this.engineOsc2.connect(gain2);
      gain2.connect(this.engineGain);
      this.engineOsc.start();
      this.engineOsc2.start();
    } catch (error) {
      this.ctx = null;
    }
  }

  /** Engine hum follows throttle and airspeed; call every frame. */
  engine(throttle, speed, airborne) {
    if (!this.ctx || this.muted) return;
    const target = airborne || throttle > 0.02 ? 0.05 + throttle * 0.11 + speed * 0.0004 : 0;
    this.engineGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.15);
    const freq = 48 + throttle * 70 + speed * 0.35;
    this.engineOsc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.1);
    this.engineOsc2.frequency.setTargetAtTime(freq * 2, this.ctx.currentTime, 0.1);
  }

  tone(freq, start, duration, type, volume) {
    if (!this.ctx || this.muted) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, this.ctx.currentTime + start);
    gain.gain.linearRampToValueAtTime(volume || 0.18, this.ctx.currentTime + start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + start + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(this.ctx.currentTime + start);
    osc.stop(this.ctx.currentTime + start + duration + 0.05);
  }

  ring() {
    this.tone(880, 0, 0.35, 'sine', 0.22);
    this.tone(1318, 0.07, 0.4, 'sine', 0.18);
  }

  pickup() {
    this.tone(659, 0, 0.25, 'triangle', 0.2);
    this.tone(988, 0.08, 0.35, 'triangle', 0.2);
  }

  success() {
    this.tone(523, 0, 0.25, 'triangle', 0.2);
    this.tone(659, 0.12, 0.25, 'triangle', 0.2);
    this.tone(784, 0.24, 0.4, 'triangle', 0.22);
  }

  touchdown() {
    this.tone(392, 0, 0.2, 'sine', 0.16);
    this.tone(523, 0.1, 0.3, 'sine', 0.16);
  }

  crash() {
    if (!this.ctx || this.muted) return;
    const duration = 0.5;
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * duration, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.5;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400;
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start();
    this.tone(70, 0, 0.5, 'sine', 0.4);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.engineGain) this.engineGain.gain.value = 0;
    return this.muted;
  }
}
