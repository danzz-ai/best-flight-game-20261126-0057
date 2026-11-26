// Cirrus Courier — tuning constants and mission definitions.
// One place for every number the flight model, the world and the missions share,
// so balancing the game never means hunting through the render code.

export const WORLD = {
  islandRadius: 920,
  seaLevel: 0,
  maxHill: 130,
  runway: {
    // A flat strip on the west flats, running north-south.
    x: -560,
    z: 0,
    length: 420,
    width: 34,
    heading: 0, // runway points north (-z)
    groundY: 4,
  },
  startHeading: 0,
};

export const PLANE = {
  maxThrottleAccel: 26,
  drag: 0.0075,
  climbCost: 7,
  stallSpeed: 24,
  takeoffSpeed: 30,
  maxSpeed: 95,
  pitchRate: 0.85,
  rollRate: 1.6,
  maxPitchUp: 0.55,
  maxPitchDown: -0.45,
  maxRoll: 1.05,
  turnAuthority: 0.9,
  fuelBurnPerSecond: 0.55,
  fuelCapacity: 100,
  hullMax: 100,
  cruiseAltitude: 90,
};

export const CAMERA = {
  chaseDistance: 24,
  chaseHeight: 6,
  chaseLerp: 0.12,
  cockpitOffset: { x: 0, y: 1.35, z: -1.1 },
};

export const MISSIONS = [
  {
    id: 'rings',
    name: 'Ring Run',
    short: 'RING RUN',
    goal: 'Fly through all 8 sky rings in order before the clock runs out.',
    timeLimit: 240,
    par: 150,
    rings: [
      { x: -380, y: 70, z: -260 },
      { x: -120, y: 95, z: -420 },
      { x: 180, y: 110, z: -380 },
      { x: 420, y: 85, z: -140 },
      { x: 430, y: 100, z: 180 },
      { x: 180, y: 75, z: 380 },
      { x: -140, y: 95, z: 360 },
      { x: -420, y: 60, z: 160 },
    ],
    ringRadius: 15,
  },
  {
    id: 'landing',
    name: 'Island Landing',
    short: 'ISLAND LANDING',
    goal: 'Take off, round the beacon at the far end of the island, then land gently back on the runway.',
    timeLimit: 300,
    par: 170,
    beacon: { x: 480, y: 120, z: 40 },
    beaconRadius: 30,
  },
  {
    id: 'parcel',
    name: 'Parcel Drop',
    short: 'PARCEL DROP',
    goal: 'Collect the parcel ring at the airfield, then drop it inside the red drop zone on South Beach. Press SPACE to release.',
    timeLimit: 300,
    par: 180,
    pickup: { x: -560, y: 55, z: -260 },
    pickupRadius: 16,
    dropZone: { x: 120, y: 12, z: 620 },
    dropRadius: 40,
  },
];

export const SCORE = {
  ring: 250,
  beacon: 300,
  pickup: 200,
  dropBullseye: 600,
  dropInside: 350,
  landingPerfect: 500,
  landingGood: 250,
  timeBonusPerSecond: 5,
  crashPenalty: 0,
};

export const KEYS = {
  pitchUp: ['ArrowUp', 'KeyW'],
  pitchDown: ['ArrowDown', 'KeyS'],
  rollLeft: ['ArrowLeft', 'KeyA'],
  rollRight: ['ArrowRight', 'KeyD'],
  throttleUp: ['ShiftLeft', 'ShiftRight', 'Equal'],
  throttleDown: ['ControlLeft', 'ControlRight', 'Minus'],
  brake: ['KeyB'],
  flaps: ['KeyF'],
  drop: ['Space'],
  camera: ['KeyC'],
  pause: ['KeyP', 'Escape'],
  restart: ['KeyR'],
  start: ['Enter'],
};
