// Cirrus Courier — the island world: terrain height, meshes, runway, trees,
// hangars, clouds, rings and beacons. The height function is the single source
// of truth: the mesh, the flight model and the autopilot all call heightAt().

import { WORLD, MISSIONS } from './config.js';

// Small deterministic hash so the island is identical on every load.
export function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

/** Ground height in metres at world (x, z). Sea level is 0; the runway flats are levelled. */
export function heightAt(x, z) {
  const r = Math.hypot(x, z);
  const island = 1 - smooth(Math.min(1, Math.max(0, (r - 620) / 320)));
  const hills =
    46 * Math.sin(x * 0.0042 + 1.7) * Math.cos(z * 0.0038 - 0.6) +
    26 * Math.sin(x * 0.011 + z * 0.008 + 2.3) +
    14 * Math.sin(x * 0.023 - z * 0.017 + 0.9) +
    8 * Math.sin(x * 0.05 + z * 0.043);
  let h = 6 + hills * island;
  // Carve the runway flats: a level apron around the strip.
  const rw = WORLD.runway;
  const dx = Math.abs(x - rw.x);
  const dz = Math.abs(z - rw.z);
  const apron = (1 - smooth(Math.min(1, Math.max(0, (dx - rw.width) / 90)))) *
    (1 - smooth(Math.min(1, Math.max(0, (dz - rw.length / 2) / 90))));
  h = h * (1 - apron) + rw.groundY * apron;
  // South beach: a low sandy shelf where the parcel drop zone sits.
  const beach = (1 - smooth(Math.min(1, Math.max(0, (Math.hypot(x - 120, z - 620) - 60) / 180)))) *
    (1 - smooth(Math.min(1, Math.max(0, (r - 700) / 200))));
  h = h * (1 - beach * 0.8) + 2.5 * beach * 0.8;
  return Math.max(h, -4);
}

function terrainColor(h, slope) {
  if (h < 2.5) return [0.86, 0.78, 0.55]; // sand
  if (slope > 0.55) return [0.42, 0.38, 0.33]; // rock
  if (h > 95) return [0.55, 0.62, 0.45]; // high scrub
  return [0.32, 0.58, 0.28]; // grass
}

export class Terrain {
  constructor(scene) {
    this.scene = scene;
    this.ringMeshes = [];
    this.beaconMesh = null;
    this.dropZoneMesh = null;
    this.clouds = [];
    this.buildGround();
    this.buildWater();
    this.buildRunway();
    this.buildTrees();
    this.buildHangars();
    this.buildClouds();
    this.buildSun();
  }

  buildGround() {
    const size = 2100;
    const segments = 150;
    const geo = new THREE.PlaneGeometry(size, size, segments, segments);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = heightAt(x, z);
      pos.setY(i, h);
      const hx = heightAt(x + 6, z) - heightAt(x - 6, z);
      const hz = heightAt(x, z + 6) - heightAt(x, z - 6);
      const slope = Math.hypot(hx, hz) / 12;
      const c = terrainColor(h, slope);
      const shade = 0.92 + 0.08 * hash2(x, z);
      colors[i * 3] = c[0] * shade;
      colors[i * 3 + 1] = c[1] * shade;
      colors[i * 3 + 2] = c[2] * shade;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.ground = new THREE.Mesh(geo, mat);
    this.scene.add(this.ground);
  }

  buildWater() {
    const geo = new THREE.PlaneGeometry(6000, 6000);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshLambertMaterial({ color: 0x1e6f9e, transparent: true, opacity: 0.92 });
    this.water = new THREE.Mesh(geo, mat);
    this.water.position.y = WORLD.seaLevel;
    this.scene.add(this.water);
  }

  buildRunway() {
    const rw = WORLD.runway;
    const group = new THREE.Group();
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(rw.width, rw.length),
      new THREE.MeshLambertMaterial({ color: 0x2e3138 }),
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.y = rw.groundY + 0.15;
    group.add(strip);
    // Centre dashes.
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xf5f2e8 });
    for (let z = -rw.length / 2 + 20; z < rw.length / 2 - 10; z += 40) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(2, 18), dashMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(0, rw.groundY + 0.3, z);
      group.add(dash);
    }
    // Threshold bars and the big "27" painted at the south end.
    const barMat = new THREE.MeshBasicMaterial({ color: 0xf5f2e8 });
    for (const side of [-1, 1]) {
      for (let k = -2; k <= 2; k += 1) {
        const bar = new THREE.Mesh(new THREE.PlaneGeometry(3, 14), barMat);
        bar.rotation.x = -Math.PI / 2;
        bar.position.set(side * 6 + k * 0 + (k * 3.4), rw.groundY + 0.3, rw.length / 2 - 14);
        group.add(bar);
      }
    }
    // Edge lights: small glowing posts along both sides.
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });
    for (let z = -rw.length / 2 + 10; z <= rw.length / 2 - 10; z += 30) {
      for (const side of [-1, 1]) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 6), lightMat);
        lamp.position.set(side * (rw.width / 2 + 2), rw.groundY + 1, z);
        group.add(lamp);
      }
    }
    // Windsocks at both ends.
    for (const end of [-1, 1]) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.25, 0.25, 9, 6),
        new THREE.MeshLambertMaterial({ color: 0xd8d8d8 }),
      );
      pole.position.set(rw.width / 2 + 8, rw.groundY + 4.5, end * (rw.length / 2 - 8));
      group.add(pole);
      const sock = new THREE.Mesh(
        new THREE.ConeGeometry(1.1, 5, 8),
        new THREE.MeshLambertMaterial({ color: 0xff7a2f }),
      );
      sock.rotation.z = -Math.PI / 2;
      sock.position.set(rw.width / 2 + 11, rw.groundY + 8.4, end * (rw.length / 2 - 8));
      group.add(sock);
    }
    group.position.set(rw.x, 0, rw.z);
    this.scene.add(group);
  }

  buildTrees() {
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2b });
    const leafMat = new THREE.MeshLambertMaterial({ color: 0x2e6b2a });
    const leafMat2 = new THREE.MeshLambertMaterial({ color: 0x3f7d33 });
    const trunkGeo = new THREE.CylinderGeometry(0.5, 0.8, 5, 5);
    const leafGeo = new THREE.ConeGeometry(3.4, 9, 7);
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, 160);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, 160);
    const leaves2 = new THREE.InstancedMesh(leafGeo, leafMat2, 80);
    const dummy = new THREE.Object3D();
    let placed = 0;
    let placed2 = 0;
    for (let i = 0; i < 900 && placed < 160; i += 1) {
      const x = (hash2(i, 11) - 0.5) * 1700;
      const z = (hash2(i, 77) - 0.5) * 1700;
      const h = heightAt(x, z);
      const r = Math.hypot(x, z);
      if (h < 3 || h > 100 || r > 820) continue;
      if (Math.abs(x - WORLD.runway.x) < 90 && Math.abs(z - WORLD.runway.z) < 280) continue;
      const s = 0.8 + hash2(i, 33) * 0.9;
      dummy.position.set(x, h + 2.2 * s, z);
      dummy.scale.setScalar(s);
      dummy.rotation.y = hash2(i, 55) * Math.PI * 2;
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);
      dummy.position.y = h + (5 + 4) * s;
      dummy.updateMatrix();
      leaves.setMatrixAt(placed, dummy.matrix);
      placed += 1;
      if (placed2 < 80 && hash2(i, 99) > 0.5) {
        dummy.position.y = h + (5 + 7.5) * s;
        dummy.scale.setScalar(s * 0.7);
        dummy.updateMatrix();
        leaves2.setMatrixAt(placed2, dummy.matrix);
        placed2 += 1;
      }
    }
    trunks.count = placed;
    leaves.count = placed;
    leaves2.count = placed2;
    this.scene.add(trunks, leaves, leaves2);
  }

  buildHangars() {
    const rw = WORLD.runway;
    const wall = new THREE.MeshLambertMaterial({ color: 0xe8e2d4 });
    const roof = new THREE.MeshLambertMaterial({ color: 0x4a6b8a });
    const door = new THREE.MeshLambertMaterial({ color: 0x2f6db3 });
    const spots = [
      { x: rw.x + 52, z: -120, w: 26, d: 20, h: 9 },
      { x: rw.x + 54, z: -84, w: 22, d: 16, h: 8 },
      { x: rw.x - 52, z: 96, w: 30, d: 18, h: 10 },
    ];
    for (const s of spots) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), wall);
      base.position.y = s.h / 2;
      g.add(base);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(s.w / 2, s.w / 2, s.d, 12, 1, false, 0, Math.PI), roof);
      top.rotation.z = Math.PI / 2;
      top.rotation.y = Math.PI / 2;
      top.position.y = s.h;
      top.scale.set(1, 1, 1);
      g.add(top);
      const dr = new THREE.Mesh(new THREE.PlaneGeometry(s.w * 0.6, s.h * 0.7), door);
      dr.position.set(0, s.h * 0.38, s.d / 2 + 0.1);
      g.add(dr);
      g.position.set(s.x, rw.groundY, s.z);
      this.scene.add(g);
    }
  }

  buildClouds() {
    // Unlit white: a Lambert cloud reads dark from underneath, a Basic one
    // always looks like a lit puff from the cockpit.
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 });
    for (let i = 0; i < 16; i += 1) {
      const g = new THREE.Group();
      const puffs = 3 + Math.floor(hash2(i, 5) * 3);
      for (let k = 0; k < puffs; k += 1) {
        const s = 14 + hash2(i, k * 7 + 1) * 22;
        const puff = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), mat);
        puff.scale.y = 0.42;
        puff.position.set((hash2(i, k) - 0.5) * 70, (hash2(k, i) - 0.5) * 6, (hash2(i + k, 3) - 0.5) * 30);
        g.add(puff);
      }
      g.position.set((hash2(i, 21) - 0.5) * 1800, 190 + hash2(i, 31) * 90, (hash2(i, 41) - 0.5) * 1800);
      this.scene.add(g);
      this.clouds.push(g);
    }
  }

  buildSun() {
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(38, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff2b0 }),
    );
    sun.position.set(-900, 420, -1400);
    this.scene.add(sun);
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(60, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.25 }),
    );
    glow.position.copy(sun.position);
    this.scene.add(glow);
  }

  /** Build the glowing rings for the active mission; call again when the mission changes. */
  buildRings(mission) {
    for (const m of this.ringMeshes) this.scene.remove(m);
    this.ringMeshes = [];
    if (this.beaconMesh) { this.scene.remove(this.beaconMesh); this.beaconMesh = null; }
    if (this.dropZoneMesh) { this.scene.remove(this.dropZoneMesh); this.dropZoneMesh = null; }
    if (!mission) return;
    if (mission.rings) {
      mission.rings.forEach((ring, index) => {
        const mesh = new THREE.Mesh(
          new THREE.TorusGeometry(mission.ringRadius, 1.6, 10, 40),
          new THREE.MeshBasicMaterial({ color: index === 0 ? 0xffc93c : 0x37c8ff, transparent: true, opacity: 0.95 }),
        );
        mesh.position.set(ring.x, ring.y, ring.z);
        // Face the gate down the course: the hole points at where the plane
        // comes from, so the ring reads as a circle on approach, not a bar.
        const prev = index === 0
          ? { x: WORLD.runway.x, y: 40, z: WORLD.runway.z + WORLD.runway.length / 2 }
          : mission.rings[index - 1];
        mesh.lookAt(ring.x + (ring.x - prev.x), ring.y + (ring.y - prev.y), ring.z + (ring.z - prev.z));
        mesh.userData.index = index;
        this.scene.add(mesh);
        this.ringMeshes.push(mesh);
      });
    }
    if (mission.beacon) {
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(mission.beaconRadius, 2.2, 10, 48),
        new THREE.MeshBasicMaterial({ color: 0xffc93c, transparent: true, opacity: 0.95 }),
      );
      mesh.position.set(mission.beacon.x, mission.beacon.y, mission.beacon.z);
      mesh.lookAt(WORLD.runway.x, mission.beacon.y, WORLD.runway.z);
      this.scene.add(mesh);
      this.beaconMesh = mesh;
    }
    if (mission.pickup) {
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(mission.pickupRadius, 1.6, 10, 40),
        new THREE.MeshBasicMaterial({ color: 0xffc93c, transparent: true, opacity: 0.95 }),
      );
      mesh.position.set(mission.pickup.x, mission.pickup.y, mission.pickup.z);
      mesh.lookAt(WORLD.runway.x, mission.pickup.y, WORLD.runway.z + 180);
      this.scene.add(mesh);
      this.ringMeshes.push(mesh);
    }
    if (mission.dropZone) {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(mission.dropRadius, mission.dropRadius, 1.2, 40),
        new THREE.MeshBasicMaterial({ color: 0xff4d3d, transparent: true, opacity: 0.55 }),
      );
      mesh.position.set(mission.dropZone.x, mission.dropZone.y + 0.5, mission.dropZone.z);
      this.scene.add(mesh);
      this.dropZoneMesh = mesh;
    }
  }

  /** Pulse the next ring so the pilot always knows where to fly. */
  highlightRing(index, time) {
    this.ringMeshes.forEach((mesh, i) => {
      const active = i === index;
      mesh.material.color.setHex(active ? 0xffc93c : 0x37c8ff);
      const s = active ? 1 + Math.sin(time * 4) * 0.05 : 1;
      mesh.scale.setScalar(s);
    });
    if (this.beaconMesh) {
      const s = 1 + Math.sin(time * 4) * 0.06;
      this.beaconMesh.scale.setScalar(s);
    }
  }

  update(dt, time) {
    for (const cloud of this.clouds) {
      cloud.position.x += dt * 2.2;
      if (cloud.position.x > 1000) cloud.position.x = -1000;
    }
    // The rings keep the orientation buildRings gave them (facing the course);
    // only the highlight pulse scales them, in highlightRing().
  }
}
