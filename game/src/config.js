// Tuning for the whole game: pitch geometry in metres, the fixed simulation step, ball and player
// physics, match length, the three team tactics and the three difficulty levels.

/** The simulation advances in fixed steps of this many seconds. */
export const STEP = 1 / 60;

/** A full-size pitch: x runs goal line to goal line (0..105), y from the far touchline (0) to the near one (68). */
export const PITCH = {
  length: 105,
  width: 68,
  goalWidth: 7.32,
  goalHeight: 2.44,
  goalDepth: 2.2,
  boxDepth: 16.5,
  boxWidth: 40.32,
  sixDepth: 5.5,
  sixWidth: 18.32,
  penaltySpot: 11,
  circleRadius: 9.15,
  cornerRadius: 1,
};

export const BALL = {
  radius: 0.11,
  /** Drawn larger than life so it reads at speed on a broadcast camera. */
  drawRadius: 0.32,
  gravity: 9.81,
  bounce: 0.55,
  /** Rolling deceleration on grass, m/s². */
  rollFriction: 3.4,
  /** Fraction of air speed lost per second. */
  airDrag: 0.09,
  /** Sideways acceleration per unit of spin, m/s². */
  curl: 5.5,
  maxSpeed: 34,
};

export const PLAYER = {
  radius: 0.45,
  jog: 5.4,
  run: 7.0,
  sprint: 8.7,
  accel: 20,
  controlRange: 0.95,
  keeperReach: 1.55,
  tackleRange: 1.7,
  slideSpeed: 10.5,
  slideTime: 0.55,
  /** Stamina per second: sprinting drains it, jogging barely, standing still refills it. */
  sprintDrain: 0.07,
  runDrain: 0.012,
  regen: 0.035,
  /** Below this stamina a player's top speed and kick accuracy start to fall. */
  tiredAt: 0.45,
};

export const MATCH = {
  /** Real seconds per half for each length option; the clock shows 45 match minutes either way. */
  halfOptions: [90, 150, 240],
  halfDefault: 1,
  kickoffDelay: 1.4,
  restartDelay: 1.1,
  goalCelebration: 4.2,
  /** Stoppage allowed after the half's time is up while the ball is in a penalty area. */
  maxStoppage: 6,
};

/** Team tactics, picked with keys 1-3 during play: how high the back line sits and how many press the ball. */
export const TACTICS = [
  { key: 'deep', name: 'Deep Block', lineShift: -9, pressers: 1, pressReach: 9, runBoost: 0.92 },
  { key: 'balanced', name: 'Balanced', lineShift: 0, pressers: 1, pressReach: 16, runBoost: 1 },
  { key: 'press', name: 'High Press', lineShift: 8, pressers: 2, pressReach: 26, runBoost: 1.08 },
];

/** How sharp the computer team is: seconds between decisions, kick error and tackle success. */
export const DIFFICULTY = [
  { name: 'Amateur', think: 0.55, error: 0.07, tackle: 0.24, keeper: 0.5 },
  { name: 'Pro', think: 0.36, error: 0.045, tackle: 0.33, keeper: 0.68 },
  { name: 'Legend', think: 0.22, error: 0.025, tackle: 0.42, keeper: 0.76 },
];
