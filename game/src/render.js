// Cirrus Courier — the 3D view: renderer, sky, light, and the chase and
// cockpit cameras. The camera never fights the pilot: it trails smoothly
// behind the plane and only moves when the plane does.

import { CAMERA, WORLD } from './config.js';
import { forwardVector } from './flight.js';
import { Terrain } from './terrain.js';
import { PlaneMesh } from './plane.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8ec9ee);
    this.scene.fog = new THREE.Fog(0xa8d0ee, 700, 2600);

    const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x4a7a3a, 0.9);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff2cc, 1.6);
    sun.position.set(-600, 500, -800);
    this.scene.add(sun);

    this.terrain = new Terrain(this.scene);
    this.plane = new PlaneMesh(this.scene);

    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 6000);
    this.camera.position.set(-560, 30, 220);
    this.camera.lookAt(-560, 6, 0);
    this.cockpit = false;
    this.smoothPos = new THREE.Vector3(-560, 30, 220);

    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  toggleCamera() {
    this.cockpit = !this.cockpit;
    return this.cockpit;
  }

  /** One frame: pose the plane, move the camera, draw. */
  render(state, dt, time) {
    this.plane.update(state, dt, time);
    this.terrain.update(dt, time);

    const fwd = forwardVector(state.heading, state.pitch);
    if (this.cockpit) {
      const eye = new THREE.Vector3(
        state.pos.x + fwd.x * 1.6,
        state.pos.y + 1.35,
        state.pos.z + fwd.z * 1.6,
      );
      this.camera.position.copy(eye);
      this.camera.lookAt(
        state.pos.x + fwd.x * 60,
        state.pos.y + fwd.y * 60,
        state.pos.z + fwd.z * 60,
      );
      this.camera.rotation.z = state.roll * 0.6;
      this.smoothPos.copy(eye);
    } else {
      const back = new THREE.Vector3(
        state.pos.x - fwd.x * CAMERA.chaseDistance,
        state.pos.y - fwd.y * CAMERA.chaseDistance + CAMERA.chaseHeight,
        state.pos.z - fwd.z * CAMERA.chaseDistance,
      );
      // Keep the camera out of the hills.
      const ground = WORLD.seaLevel + 3;
      back.y = Math.max(back.y, ground + 2);
      this.smoothPos.lerp(back, CAMERA.chaseLerp);
      this.camera.position.copy(this.smoothPos);
      this.camera.lookAt(
        state.pos.x + fwd.x * 22,
        state.pos.y + fwd.y * 22 + 1,
        state.pos.z + fwd.z * 22,
      );
    }
    this.renderer.render(this.scene, this.camera);
  }
}
