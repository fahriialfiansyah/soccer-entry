// Short-lived visual effects that answer match events: turf kicked up by strikes and slides,
// confetti in the scoring club's colours, the ball's trail, the net bulging on a goal, the camera
// shake, and the ticker messages ("THROUGH BALL", "SAVE!") shown under the scoreboard.
import { project } from './camera.js';
import { ballSpeed } from './ball.js';
import { createRandom } from './random.js';

export function createEffects() {
  return { particles: [], trail: [], bulge: null, shake: 0, ticker: null, banner: null, rng: createRandom(77) };
}

function burst(fx, x, y, z, count, colors, speed, life) {
  for (let i = 0; i < count; i += 1) {
    const a = fx.rng.next() * Math.PI * 2;
    const v = speed * (0.4 + fx.rng.next() * 0.8);
    fx.particles.push({ x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 1 + fx.rng.next() * speed, life, max: life, color: colors[fx.rng.int(colors.length)], size: 0.07 + fx.rng.next() * 0.08 });
  }
}

function say(fx, text, color = '#ffffff') {
  fx.ticker = { text, color, life: 1.6 };
}

/** Turns one match event into effects. */
export function effectsReact(fx, world, event) {
  const ball = world.ball;
  switch (event.type) {
    case 'kick':
      burst(fx, ball.x, ball.y, 0.05, event.power > 20 ? 10 : 4, ['#3d7d3a', '#5a9e4b', '#6b4f2a'], 2 + event.power * 0.1, 0.6);
      if (event.kind === 'through') say(fx, 'THROUGH BALL', '#7ee8fa');
      else if (event.kind === 'cross') say(fx, 'CROSS', '#ffe28a');
      else if (event.kind === 'lob') say(fx, 'LOFTED PASS', '#ffe28a');
      break;
    case 'shot':
      say(fx, event.power > 0.85 ? 'THUNDERBOLT!' : 'SHOT!', '#ffd166');
      break;
    case 'slide':
      burst(fx, event.x, event.y, 0.05, 14, ['#3d7d3a', '#6b4f2a', '#86b86b'], 3, 0.8);
      break;
    case 'tackle':
      say(fx, event.slide ? 'SLIDING TACKLE' : 'TACKLE WON', '#9be564');
      break;
    case 'save':
      say(fx, event.kind === 'catch' ? 'SAFE HANDS' : 'GREAT SAVE!', '#ffffff');
      break;
    case 'post':
      say(fx, event.line === 'bar' ? 'OFF THE BAR!' : 'OFF THE POST!', '#ff8fa3');
      fx.shake = Math.max(fx.shake, 0.4);
      break;
    case 'miss':
      say(fx, 'JUST WIDE!', '#ff8fa3');
      break;
    case 'foul':
      say(fx, 'FOUL - FREE KICK', '#ffb703');
      break;
    case 'goal': {
      const club = world.teams[event.team].club;
      const spot = world.goalSpot;
      fx.bulge = { side: spot.side, y: spot.y, z: Math.max(0.3, spot.z), amount: 1.1, life: 1.4 };
      fx.shake = 1;
      burst(fx, ball.x, ball.y, 2.5, 140, [club.shirt, club.trim, '#ffffff'], 7, 3.2);
      fx.banner = { kind: 'goal', team: event.team, scorer: event.scorer, own: event.own, life: 4 };
      break;
    }
    case 'restart':
      if (event.kind === 'corner') say(fx, 'CORNER KICK', '#ffe28a');
      else if (event.kind === 'goalkick') say(fx, 'GOAL KICK', '#cfd8dc');
      else if (event.kind === 'throw') say(fx, 'THROW-IN', '#cfd8dc');
      else if (event.kind === 'free') say(fx, 'FREE KICK', '#ffb703');
      break;
    default:
      break;
  }
}

/** Ages every effect and records the ball's trail. */
export function updateEffects(fx, world, dt) {
  for (const p of fx.particles) {
    p.vz -= 9.8 * dt * (p.max > 2 ? 0.12 : 1);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z = Math.max(0, p.z + p.vz * dt);
    p.vx *= 1 - dt * 1.5;
    p.vy *= 1 - dt * 1.5;
    p.life -= dt;
  }
  fx.particles = fx.particles.filter((p) => p.life > 0);
  const ball = world.ball;
  if (ballSpeed(ball) > 11 && !ball.owner) {
    fx.trail.push({ x: ball.x, y: ball.y, z: ball.z });
    if (fx.trail.length > 9) fx.trail.shift();
  } else if (fx.trail.length) fx.trail.shift();
  if (fx.bulge) {
    fx.bulge.life -= dt;
    fx.bulge.amount = Math.max(0, fx.bulge.life / 1.4) * 1.1;
    if (fx.bulge.life <= 0) fx.bulge = null;
  }
  fx.shake = Math.max(0, fx.shake - dt * 1.2);
  if (fx.ticker && (fx.ticker.life -= dt) <= 0) fx.ticker = null;
  if (fx.banner && (fx.banner.life -= dt) <= 0) fx.banner = null;
}

/** Draws the particles in the world. */
export function drawParticles(ctx, cam, fx) {
  for (const p of fx.particles) {
    const s = project(cam, p.x, p.y, p.z);
    if (!s) continue;
    ctx.globalAlpha = Math.min(1, p.life / (p.max * 0.4));
    ctx.fillStyle = p.color;
    const r = Math.max(1, s.s * p.size * (p.max > 2 ? 2.2 : 1));
    ctx.fillRect(s.x - r / 2, s.y - r / 2, r, r * (p.max > 2 ? 0.6 : 1));
  }
  ctx.globalAlpha = 1;
}
