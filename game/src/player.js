// One footballer: where they are, how they move toward the spot they want, and the stamina that
// sprinting spends and standing still gives back. A tired player is slower and less precise.
import { PLAYER } from './config.js';
import { SHAPE } from './formation.js';
import { angleDelta, clamp, length } from './vector-math.js';

export function createPlayer(team, slot, info, x, y) {
  return {
    team,
    slot,
    role: SHAPE[slot].role,
    number: info.number,
    name: info.surname,
    first: info.first,
    x,
    y,
    vx: 0,
    vy: 0,
    facing: team.dir > 0 ? 0 : Math.PI,
    stamina: 1,
    /** The wanted direction and pace this step, set by the AI or the human controls. */
    wishX: 0,
    wishY: 0,
    wishPace: 0,
    sprint: false,
    /** 'run' | 'slide' | 'dive' | 'down' | 'celebrate' and how long it has lasted. */
    state: 'run',
    stateTime: 0,
    diveDir: 0,
    kickCooldown: 0,
    tackleCooldown: 0,
    thinkTimer: 0,
    stride: slot * 1.7 + team.index,
    plan: null,
    lastShotSeen: -1,
  };
}

/** Sets where the player wants to go: toward (tx, ty), slowing to arrive, sprinting if asked. */
export function steerTo(player, tx, ty, sprint, paceScale = 1) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = length(dx, dy);
  if (d < 0.25) {
    player.wishX = 0;
    player.wishY = 0;
    player.wishPace = 0;
    player.sprint = false;
    return;
  }
  player.wishX = dx / d;
  player.wishY = dy / d;
  player.wishPace = clamp(d / 3, 0.25, 1) * paceScale;
  player.sprint = sprint && d > 4;
}

/** Top speed right now: the pace asked for, sprinting, tiredness. */
export function topSpeed(player) {
  const base = player.sprint ? PLAYER.sprint : player.wishPace > 0.75 ? PLAYER.run : PLAYER.jog;
  const tired = player.stamina < PLAYER.tiredAt ? 0.72 + 0.28 * (player.stamina / PLAYER.tiredAt) : 1;
  return base * tired * Math.min(1, player.wishPace * 1.15);
}

/** Moves the player one step: accelerate toward the wish, turn to face, spend or recover stamina. */
export function movePlayer(player, dt, withBall) {
  player.stateTime += dt;
  player.kickCooldown = Math.max(0, player.kickCooldown - dt);
  player.tackleCooldown = Math.max(0, player.tackleCooldown - dt);

  if (player.state === 'slide') {
    const decay = 1 - 2.2 * dt;
    player.vx *= decay;
    player.vy *= decay;
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    if (player.stateTime > PLAYER.slideTime + 0.45) setState(player, 'run');
    return;
  }
  if (player.state === 'dive') {
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.vx *= 1 - 4 * dt;
    player.vy *= 1 - 4 * dt;
    if (player.stateTime > 1.1) setState(player, 'run');
    return;
  }
  if (player.state === 'down') {
    player.vx *= 1 - 6 * dt;
    player.vy *= 1 - 6 * dt;
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    if (player.stateTime > 0.7) setState(player, 'run');
    return;
  }

  const speed = topSpeed(player) * (withBall ? 0.9 : 1);
  const targetVx = player.wishX * speed;
  const targetVy = player.wishY * speed;
  const ax = targetVx - player.vx;
  const ay = targetVy - player.vy;
  const a = length(ax, ay);
  const maxA = PLAYER.accel * dt * (withBall ? 0.8 : 1);
  if (a > maxA) {
    player.vx += (ax / a) * maxA;
    player.vy += (ay / a) * maxA;
  } else {
    player.vx = targetVx;
    player.vy = targetVy;
  }
  player.x += player.vx * dt;
  player.y += player.vy * dt;

  const moving = length(player.vx, player.vy);
  if (moving > 0.4) {
    const wanted = Math.atan2(player.vy, player.vx);
    player.facing += angleDelta(player.facing, wanted) * Math.min(1, dt * 10);
  }
  player.stride += moving * dt * 1.35;

  if (player.sprint && moving > PLAYER.run * 0.9) player.stamina -= PLAYER.sprintDrain * dt;
  else if (moving > PLAYER.jog * 0.8) player.stamina -= PLAYER.runDrain * dt;
  else player.stamina += PLAYER.regen * dt * (moving < 1 ? 1.4 : 1);
  player.stamina = clamp(player.stamina, 0, 1);
}

export function setState(player, state) {
  player.state = state;
  player.stateTime = 0;
}

/** Turns the player toward a point without moving them. */
export function face(player, x, y) {
  player.facing = Math.atan2(y - player.y, x - player.x);
}

/** How much a player's kick strays: worse when tired or at full stretch. */
export function kickError(player, base) {
  const tired = player.stamina < PLAYER.tiredAt ? (PLAYER.tiredAt - player.stamina) * 0.12 : 0;
  return base + tired + (player.sprint ? 0.015 : 0);
}
