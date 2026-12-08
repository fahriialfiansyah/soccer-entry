// Every way a player sends the ball on: ground pass, through ball into space, lofted ball, shot
// and header. Each one sets the ball's velocity, lift and spin from the target and the power,
// with an error that grows when the player is tired or sprinting. Also picks who a pass is for.
import { BALL, PITCH } from './config.js';
import { kickError } from './player.js';
import { clamp, distance, normalize, segmentDistance } from './vector-math.js';

/** Puts the ball on its way from `player` with the given velocity; records who touched it last. */
function release(world, player, vx, vy, vz, spin, kind) {
  const ball = world.ball;
  ball.owner = null;
  ball.lastTouch = player;
  ball.vx = vx;
  ball.vy = vy;
  ball.vz = vz;
  ball.z = Math.max(ball.z, 0.05);
  ball.spin = spin;
  player.kickCooldown = 0.32;
  const power = Math.sqrt(vx * vx + vy * vy + vz * vz);
  world.events.push({ type: 'kick', kind, power, x: ball.x, y: ball.y, team: player.team.index });
}

function wobble(world, player, base) {
  return world.rng.spread(kickError(player, base) * 2.4);
}

/** A ground pass that arrives at (tx, ty) still moving at about `arrive` m/s. */
export function passTo(world, player, tx, ty, arrive = 5.5, kind = 'pass', errorBase = 0.03) {
  const ball = world.ball;
  const d = distance(ball.x, ball.y, tx, ty);
  const speed = clamp(Math.sqrt(arrive * arrive + 2 * (BALL.rollFriction + 2.2) * d), 6, 27);
  const dir = Math.atan2(ty - ball.y, tx - ball.x) + wobble(world, player, errorBase);
  release(world, player, Math.cos(dir) * speed, Math.sin(dir) * speed, 0.4, 0, kind);
  world.lastPass = { team: player.team.index, from: player, time: world.time };
  player.team.stats.passes += 1;
}

/** A lofted ball that drops near (tx, ty): longer passes fly higher and hang longer. */
export function loftTo(world, player, tx, ty, kind = 'lob', errorBase = 0.035) {
  const ball = world.ball;
  const d = distance(ball.x, ball.y, tx, ty);
  const flight = clamp(d / 17, 0.75, 2.1);
  const vz = (BALL.gravity * flight) / 2;
  const horizontal = (d / flight) * 1.04;
  const dir = Math.atan2(ty - ball.y, tx - ball.x) + wobble(world, player, errorBase);
  release(world, player, Math.cos(dir) * horizontal, Math.sin(dir) * horizontal, vz, 0, kind);
  world.lastPass = { team: player.team.index, from: player, time: world.time };
  player.team.stats.passes += 1;
}

/**
 * A shot at the goal the player's team attacks, aimed at height `aimY` across the mouth.
 * Power (0..1) sets pace and rise: a full-power strike climbs and can clear the bar; `curl`
 * (-1..1) bends it.
 */
export function shoot(world, player, aimY, power, curl = 0, errorBase = 0.035) {
  const ball = world.ball;
  const team = player.team;
  const goalX = team.dir > 0 ? PITCH.length + 0.5 : -0.5;
  const speed = 15 + power * 17;
  const dir = Math.atan2(aimY - ball.y, goalX - ball.x) + wobble(world, player, errorBase * (0.7 + power * 0.6));
  const d = distance(ball.x, ball.y, goalX, aimY);
  const rise = 0.6 + power * power * 6.2 + (d > 22 ? 1.2 : 0);
  ball.shotId += 1;
  release(world, player, Math.cos(dir) * speed, Math.sin(dir) * speed, rise, curl * 0.9, 'shot');
  team.stats.shots += 1;
  const onTarget = Math.abs(aimY - PITCH.width / 2) < PITCH.goalWidth / 2 && power < 0.93;
  if (onTarget) team.stats.onTarget += 1;
  world.events.push({ type: 'shot', team: team.index, player, power });
}

/** A header: toward goal inside the box, otherwise away from danger. */
export function header(world, player) {
  const team = player.team;
  const goalX = team.dir > 0 ? PITCH.length : 0;
  const ball = world.ball;
  const nearGoal = Math.abs(goalX - ball.x) < PITCH.boxDepth + 2 && Math.abs(ball.y - PITCH.width / 2) < PITCH.boxWidth / 2;
  if (nearGoal) {
    const aim = PITCH.width / 2 + world.rng.spread(5);
    const dir = normalize(goalX - ball.x, aim - ball.y);
    ball.shotId += 1;
    release(world, player, dir.x * 15, dir.y * 15, -1.5, 0, 'header');
    team.stats.shots += 1;
    if (Math.abs(aim - PITCH.width / 2) < PITCH.goalWidth / 2) team.stats.onTarget += 1;
    world.events.push({ type: 'shot', team: team.index, player, power: 0.6 });
  } else {
    const dir = normalize(team.dir * 1, world.rng.spread(1.2));
    release(world, player, dir.x * 13, dir.y * 13, 4.5, 0, 'header');
  }
}

/** A long hopeful ball up the pitch, out of trouble. */
export function clearBall(world, player) {
  const team = player.team;
  const tx = clamp(player.x + team.dir * 38, 4, PITCH.length - 4);
  const ty = clamp(player.y + world.rng.spread(18), 6, PITCH.width - 6);
  loftTo(world, player, tx, ty, 'clear', 0.08);
}

/**
 * The teammate a pass in direction (ax, ay) is meant for: the best lined up and nearest, within
 * about 40 degrees. Returns null when nobody stands that way.
 */
export function pickReceiver(world, player, ax, ay) {
  const aim = normalize(ax, ay);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of player.team.players) {
    if (mate === player) continue;
    const dx = mate.x - player.x;
    const dy = mate.y - player.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 3 || d > 55) continue;
    const align = (dx * aim.x + dy * aim.y) / d;
    if (align < 0.76) continue;
    const score = align * 3 - d / 22;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Point ahead of a receiver, along the way he faces the attack, for a through ball. */
export function leadPoint(receiver, lead) {
  const dir = receiver.team.dir;
  const vx = receiver.vx * 0.6 + dir * 3;
  const vy = receiver.vy * 0.6;
  const n = normalize(vx, vy);
  return {
    x: clamp(receiver.x + n.x * lead, 1, PITCH.length - 1),
    y: clamp(receiver.y + n.y * lead, 1, PITCH.width - 1),
  };
}

/** How free a passing lane is: the closest opponent to the segment, in metres (capped at 10). */
export function laneOpenness(world, fromX, fromY, toX, toY, team) {
  let closest = 10;
  for (const opp of world.teams[1 - team.index].players) {
    const s = segmentDistance(opp.x, opp.y, fromX, fromY, toX, toY);
    if (s.t <= 0.02) continue;
    const allowance = s.d - s.t * 1.2;
    if (allowance < closest) closest = allowance;
  }
  return closest;
}
