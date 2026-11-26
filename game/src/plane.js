// Cirrus Courier — the aircraft: a little yellow courier prop-plane built from
// primitives, with a spinning propeller, navigation lights and landing gear.
// It is one object; the flight model moves it, this file only builds and poses it.

export class PlaneMesh {
  constructor(scene) {
    this.group = new THREE.Group();
    this.prop = null;
    this.navLeft = null;
    this.navRight = null;
    this.build();
    scene.add(this.group);
  }

  build() {
    const yellow = new THREE.MeshLambertMaterial({ color: 0xffc93c });
    const cream = new THREE.MeshLambertMaterial({ color: 0xfff6dd });
    const dark = new THREE.MeshLambertMaterial({ color: 0x2b2f36 });
    const glass = new THREE.MeshLambertMaterial({ color: 0x7fd4ff, emissive: 0x1a4a66 });
    const red = new THREE.MeshLambertMaterial({ color: 0xd8402f });

    // Fuselage: a tapered body, nose forward (-z is forward in model space).
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 5.6, 12), yellow);
    body.rotation.x = Math.PI / 2;
    this.group.add(body);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 10), yellow);
    nose.scale.set(1, 1, 1.4);
    nose.position.z = -2.8;
    this.group.add(nose);
    const tailCone = new THREE.Mesh(new THREE.ConeGeometry(1.0, 2.2, 12), yellow);
    tailCone.rotation.x = Math.PI / 2;
    tailCone.position.z = 3.8;
    this.group.add(tailCone);

    // Canopy: a glass bubble the pilot sits under.
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.72, 12, 10), glass);
    canopy.scale.set(1, 0.75, 1.7);
    canopy.position.set(0, 0.72, -0.9);
    this.group.add(canopy);

    // Main wing: low wing, slightly swept, with red tips.
    const wing = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.22, 1.9), cream);
    wing.position.set(0, -0.25, -0.4);
    this.group.add(wing);
    for (const side of [-1, 1]) {
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.26, 1.9), red);
      tip.position.set(side * 5.55, -0.25, -0.4);
      this.group.add(tip);
    }

    // Tail: horizontal stabiliser and a tall fin with the courier stripe.
    const stab = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 1.1), cream);
    stab.position.set(0, 0.15, 4.4);
    this.group.add(stab);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.9, 1.5), red);
    fin.position.set(0, 0.95, 4.5);
    this.group.add(fin);

    // Propeller: hub plus two blades, spun by update().
    this.prop = new THREE.Group();
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.5, 10), dark);
    hub.rotation.x = Math.PI / 2;
    this.prop.add(hub);
    for (const angle of [0, Math.PI]) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 3.4, 0.1), dark);
      blade.rotation.z = angle;
      blade.position.z = -0.15;
      this.prop.add(blade);
    }
    this.prop.position.z = -3.6;
    this.group.add(this.prop);

    // Spinner cone.
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.8, 10), red);
    spinner.rotation.x = -Math.PI / 2;
    spinner.position.z = -3.85;
    this.group.add(spinner);

    // Landing gear: two fixed wheels and a tail wheel.
    for (const side of [-1, 1]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.1, 6), dark);
      strut.position.set(side * 1.1, -1.0, -0.6);
      this.group.add(strut);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12), dark);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 1.1, -1.55, -0.6);
      this.group.add(wheel);
    }
    const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.18, 10), dark);
    tailWheel.rotation.z = Math.PI / 2;
    tailWheel.position.set(0, -0.85, 4.2);
    this.group.add(tailWheel);

    // Navigation lights: red left, green right, white tail.
    this.navLeft = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xff2222 }),
    );
    this.navLeft.position.set(-5.9, -0.2, -0.4);
    this.group.add(this.navLeft);
    this.navRight = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x22ff66 }),
    );
    this.navRight.position.set(5.9, -0.2, -0.4);
    this.group.add(this.navRight);
    const tailLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    tailLight.position.set(0, 0.2, 5.0);
    this.group.add(tailLight);
  }

  /** Pose the plane from the flight state and spin the propeller with speed. */
  update(state, dt, time) {
    this.group.position.set(state.pos.x, state.pos.y, state.pos.z);
    // Model faces -z; heading 0 is north (-z), roll banks around the forward axis.
    // rotateY(-heading) matches forwardVector: heading grows clockwise from north.
    // rotateX(+pitch) lifts the nose for a positive pitch.
    this.group.rotation.set(0, 0, 0);
    this.group.rotateY(-state.heading);
    this.group.rotateX(state.pitch);
    this.group.rotateZ(state.roll);
    const spin = 6 + state.throttle * 42 + state.speed * 0.35;
    this.prop.rotation.z -= spin * dt;
    // Blink the nav lights.
    const blink = Math.sin(time * 6) > 0;
    this.navLeft.visible = blink;
    this.navRight.visible = blink;
  }
}
