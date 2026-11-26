// Cirrus Courier — the HUD: big readable flight numbers, fuel and throttle bars,
// the mission objective, and a lit instrument strip (airspeed, altimeter,
// artificial horizon, compass) drawn on a small canvas so the gauges glow like
// real instruments. All DOM, updated from the flight state every frame.

import { compassHeading } from './flight.js';

const KNOTS_PER_MS = 1.94384;
const FEET_PER_M = 3.28084;

export class Hud {
  constructor() {
    this.alt = document.getElementById('hud-alt');
    this.spd = document.getElementById('hud-spd');
    this.hdg = document.getElementById('hud-hdg');
    this.fuel = document.getElementById('hud-fuel');
    this.fuelBar = document.getElementById('fuel-bar');
    this.throttleBar = document.getElementById('throttle-bar');
    this.score = document.getElementById('hud-score');
    this.timer = document.getElementById('hud-timer');
    this.objective = document.getElementById('hud-objective');
    this.message = document.getElementById('hud-message');
    this.hull = document.getElementById('hud-hull');
    this.hullBar = document.getElementById('hull-bar');
    this.targetArrow = document.getElementById('hud-target');
    this.panel = document.getElementById('instruments');
    this.panelCtx = this.panel.getContext('2d');
    this.lastMessage = '';
  }

  update(state, mission, target, time) {
    const altFt = Math.max(0, Math.round((state.pos.y - 4) * FEET_PER_M));
    const kts = Math.round(state.speed * KNOTS_PER_MS);
    const hdg = compassHeading(state.heading);
    this.alt.textContent = `${altFt.toLocaleString('en-US')} FT`;
    this.spd.textContent = `${kts} KT`;
    this.hdg.textContent = `${String(hdg).padStart(3, '0')}°`;
    this.fuel.textContent = `${Math.round(state.fuel)}%`;
    this.fuelBar.style.width = `${state.fuel}%`;
    this.fuelBar.style.background = state.fuel < 20 ? '#ff4d3d' : state.fuel < 40 ? '#ffc93c' : '#37d67a';
    this.throttleBar.style.width = `${Math.round(state.throttle * 100)}%`;
    this.hull.textContent = `${Math.round(state.hull)}%`;
    this.hullBar.style.width = `${state.hull}%`;
    this.hullBar.style.background = state.hull < 30 ? '#ff4d3d' : '#37d67a';
    this.score.textContent = `${mission.score}`;
    const t = Math.max(0, Math.ceil(mission.timeLeft));
    this.timer.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    this.timer.style.color = t < 30 ? '#ff6b5e' : '#fff';
    this.objective.textContent = mission.objectiveText();
    if (mission.messageTime > 0 && mission.message !== this.lastMessage) {
      this.message.textContent = mission.message;
      this.message.style.opacity = '1';
      this.lastMessage = mission.message;
    } else if (mission.messageTime <= 0) {
      this.message.style.opacity = '0';
      this.lastMessage = '';
    }
    // Target arrow: point the pilot at the next objective.
    if (target && mission.status === 'flying') {
      const dx = target.x - state.pos.x;
      const dz = target.z - state.pos.z;
      const bearing = Math.atan2(dx, -dz);
      let rel = bearing - state.heading;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      const dist = Math.round(Math.hypot(dx, dz));
      const arrow = Math.abs(rel) < 0.12 ? '▲' : rel > 0 ? '▶' : '◀';
      this.targetArrow.textContent = `${arrow} ${dist}m`;
      this.targetArrow.style.opacity = '1';
    } else {
      this.targetArrow.style.opacity = '0';
    }
    this.drawInstruments(state, time);
  }

  drawInstruments(state, time) {
    const ctx = this.panelCtx;
    const W = this.panel.width;
    const H = this.panel.height;
    ctx.clearRect(0, 0, W, H);
    // Dark panel with a warm glow.
    ctx.fillStyle = 'rgba(8, 14, 24, 0.88)';
    roundRect(ctx, 0, 0, W, H, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 201, 60, 0.55)';
    ctx.lineWidth = 2;
    roundRect(ctx, 1, 1, W - 2, H - 2, 14);
    ctx.stroke();

    const cy = H / 2;
    this.drawDial(ctx, 62, cy, 44, state.speed * KNOTS_PER_MS, 200, 'KT', '#7fd4ff');
    this.drawDial(ctx, 168, cy, 44, Math.max(0, (state.pos.y - 4) * FEET_PER_M), 3000, 'FT', '#ffc93c');
    this.drawHorizon(ctx, 274, cy, 44, state.pitch, state.roll);
    this.drawCompass(ctx, 380, cy, 44, state.heading);
    // Throttle lever glow on the right edge.
    const leverX = 452;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRect(ctx, leverX - 7, 18, 14, H - 36, 7);
    ctx.fill();
    const leverH = (H - 36) * state.throttle;
    ctx.fillStyle = '#37d67a';
    ctx.shadowColor = '#37d67a';
    ctx.shadowBlur = 10;
    roundRect(ctx, leverX - 7, H - 18 - leverH, 14, leverH, 7);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#cfe8ff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('THR', leverX, H - 4);
    // Fuel warning blink.
    if (state.fuel < 20 && Math.sin(time * 6) > 0) {
      ctx.fillStyle = '#ff4d3d';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText('LOW FUEL', 380, 22);
    }
  }

  drawDial(ctx, cx, cy, r, value, max, unit, color) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#0d1a26';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Tick marks.
    ctx.strokeStyle = 'rgba(207, 232, 255, 0.7)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 10; i += 1) {
      const a = -Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      const x1 = cx + Math.cos(a) * (r - 4);
      const y1 = cy + Math.sin(a) * (r - 4);
      const x2 = cx + Math.cos(a) * (r - 11);
      const y2 = cy + Math.sin(a) * (r - 11);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    const frac = Math.min(1, Math.max(0, value / max));
    const needle = -Math.PI * 0.75 + frac * Math.PI * 1.5;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.shadowColor = color;
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(needle) * (r - 12), cy + Math.sin(needle) * (r - 12));
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cfe8ff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(Math.round(value), cx, cy + r - 6);
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(207, 232, 255, 0.75)';
    ctx.fillText(unit, cx, cy - r + 13);
    ctx.restore();
  }

  drawHorizon(ctx, cx, cy, r, pitch, roll) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(roll);
    const pitchPx = Math.max(-r, Math.min(r, pitch * r * 1.4));
    ctx.fillStyle = '#3d8fd1';
    ctx.fillRect(-r, -r - pitchPx, r * 2, r + pitchPx);
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(-r, -pitchPx, r * 2, r + pitchPx);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r, -pitchPx);
    ctx.lineTo(r, -pitchPx);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffc93c';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#ffc93c';
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Fixed wings marker.
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy);
    ctx.lineTo(cx - 5, cy);
    ctx.moveTo(cx + 5, cy);
    ctx.lineTo(cx + 16, cy);
    ctx.stroke();
    ctx.fillStyle = '#cfe8ff';
    ctx.font = '10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ATT', cx, cy - r + 13);
    ctx.restore();
  }

  drawCompass(ctx, cx, cy, r, heading) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#0d1a26';
    ctx.fill();
    ctx.strokeStyle = '#7fd4ff';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#7fd4ff';
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.shadowBlur = 0;
    const deg = compassHeading(heading);
    const labels = [
      [0, 'N'],
      [90, 'E'],
      [180, 'S'],
      [270, 'W'],
    ];
    ctx.fillStyle = '#cfe8ff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const [angle, label] of labels) {
      const rel = ((angle - deg + 540) % 360) - 180;
      const a = (-Math.PI / 2 + (rel * Math.PI) / 180) * 1;
      const x = cx + Math.cos(a) * (r - 14);
      const y = cy + Math.sin(a) * (r - 14) + 4;
      ctx.fillText(label, x, y);
    }
    // Needle points to the heading at the top.
    ctx.fillStyle = '#ffc93c';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r + 6);
    ctx.lineTo(cx - 6, cy - r + 16);
    ctx.lineTo(cx + 6, cy - r + 16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(String(deg).padStart(3, '0'), cx, cy + 6);
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
