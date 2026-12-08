// The crowd: about three thousand fans in three stands, each with a seat, a club and a shirt
// colour, and the mood they share. Goals make a club's end jump and wave, near misses bring the
// whole ground up with an "ooh", and the noise rises as the ball nears either box.
import { PITCH } from './config.js';
import { createRandom } from './random.js';
import { clamp } from './vector-math.js';

const SKIN = ['#f1c9a5', '#d9a679', '#b97f56', '#8d5a3b', '#5e3b26', '#f4d7bd'];

function seat(rng, fans, x, y, z, side, clubs) {
  const loyal = rng.next() < 0.82 ? side : rng.int(2);
  const palette = clubs[loyal].crowd;
  fans.push({
    x: x + rng.spread(0.25),
    y,
    z,
    side: loyal,
    shirt: rng.next() < 0.12 ? '#d8d8d8' : rng.pick(palette),
    skin: rng.pick(SKIN),
    phase: rng.next() * Math.PI * 2,
    rate: 7 + rng.next() * 5,
    empty: rng.next() < 0.04,
    scarf: rng.next() < 0.35,
  });
}

/** Builds the stands for a home and an away club: home fans behind the left goal, away behind the right. */
export function createCrowd(homeClub, awayClub) {
  const rng = createRandom(4242);
  const clubs = [homeClub, awayClub];
  const fans = [];
  // Main stand along the far touchline: 14 rows climbing away from the pitch.
  for (let row = 0; row < 14; row += 1) {
    const y = -5.5 - row * 1.25;
    const z = 0.9 + row * 0.85;
    for (let x = -9; x <= PITCH.length + 9; x += 0.85) seat(rng, fans, x, y, z, x < PITCH.length / 2 ? 0 : 1, clubs);
  }
  // End stands behind each goal.
  for (let row = 0; row < 11; row += 1) {
    const off = 6 + row * 1.25;
    const z = 0.9 + row * 0.85;
    for (let y = -3; y <= PITCH.width + 4; y += 0.9) {
      seat(rng, fans, -off, y, z, 0, clubs);
      seat(rng, fans, PITCH.length + off, y, z, 1, clubs);
    }
  }
  // Far seats first, so nearer heads are painted over them.
  fans.sort((a, b) => a.y - b.y);
  return { fans, rng, cheer: [0, 0], ooh: 0, hum: 0.2, time: 0, flashes: [] };
}

/** Lets the fans react to what just happened in the match. */
export function crowdReact(crowd, event) {
  if (event.type === 'goal') {
    crowd.cheer[event.team] = 1;
    crowd.hum = 1;
    for (let i = 0; i < 60; i += 1) crowd.flashes.push({ index: Math.floor(crowd.rng.next() * crowd.fans.length), life: crowd.rng.next() * 1.6 });
  } else if (event.type === 'miss' || event.type === 'post' || (event.type === 'save' && event.kind === 'parry')) {
    crowd.ooh = 1;
  } else if (event.type === 'shot') {
    crowd.hum = Math.min(1, crowd.hum + 0.35);
  } else if (event.type === 'tackle') {
    crowd.hum = Math.min(1, crowd.hum + 0.08);
  } else if (event.type === 'whistle' && (event.kind === 'full' || event.kind === 'half')) {
    crowd.cheer[0] = Math.max(crowd.cheer[0], 0.5);
    crowd.cheer[1] = Math.max(crowd.cheer[1], 0.5);
  }
}

/** Mood decays over time; the hum follows how close the ball is to a goal. */
export function updateCrowd(crowd, world, dt) {
  crowd.time += dt;
  const ball = world.ball;
  const toGoal = Math.min(ball.x, PITCH.length - ball.x);
  const danger = clamp(1 - toGoal / 30, 0, 1);
  crowd.hum += (0.2 + danger * 0.55 - crowd.hum) * Math.min(1, dt * 0.8);
  crowd.cheer[0] = Math.max(0, crowd.cheer[0] - dt * 0.16);
  crowd.cheer[1] = Math.max(0, crowd.cheer[1] - dt * 0.16);
  crowd.ooh = Math.max(0, crowd.ooh - dt * 0.7);
  crowd.flashes = crowd.flashes.filter((f) => (f.life -= dt) > -0.12);
}

/** How high a fan stands above the seat right now, in metres, and whether the arms are up. */
export function fanPose(crowd, fan) {
  const cheer = crowd.cheer[fan.side];
  const t = crowd.time;
  if (cheer > 0.05) {
    const jump = Math.abs(Math.sin(t * fan.rate + fan.phase)) * 0.55 * cheer;
    return { lift: 0.35 + jump, arms: true };
  }
  if (crowd.ooh > 0.1) return { lift: 0.35 * crowd.ooh, arms: crowd.ooh > 0.5 };
  return { lift: Math.sin(t * 1.3 + fan.phase) * 0.03 * crowd.hum, arms: false };
}

/** Overall noise level 0..1, for the meter and the sound. */
export function crowdNoise(crowd) {
  return clamp(Math.max(crowd.hum * 0.7, crowd.cheer[0], crowd.cheer[1], crowd.ooh * 0.8), 0, 1);
}
