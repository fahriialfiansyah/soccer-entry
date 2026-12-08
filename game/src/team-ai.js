// The computer's football brain for every player the human is not steering: hold the shape,
// chase a loose ball, press the man on the ball (one or two players, by tactic), offer short
// options, and for the player on the ball weigh shooting, passing, a through ball and dribbling.
import { PITCH, PLAYER } from './config.js';
import { predictGround, predictLanding } from './ball.js';
import { formationSpot, xToDepth } from './formation.js';
import { planKeeper } from './goalkeeper.js';
import { clearBall, laneOpenness, leadPoint, loftTo, passTo, shoot } from './kicks.js';
import { steerTo } from './player.js';
import { clamp, distance, normalize } from './vector-math.js';

/** Where `player` can first meet the free ball, and when. */
export function interceptPoint(world, player) {
  const ball = world.ball;
  if (ball.z > 0.6) {
    const land = predictLanding(ball);
    return { x: land.x, y: land.y, t: land.t };
  }
  const reachSpeed = PLAYER.sprint * 0.9;
  for (let t = 0; t <= 2.6; t += 0.1) {
    const p = predictGround(ball, t);
    if (distance(player.x, player.y, p.x, p.y) / reachSpeed <= t + 0.15) return { x: p.x, y: p.y, t };
  }
  const p = predictGround(ball, 2.6);
  return { x: p.x, y: p.y, t: 2.6 };
}

/** Sets this step's movement wish for every AI-run player of `team`. */
export function planTeam(world, team) {
  const ball = world.ball;
  const owner = ball.owner;
  const attacking = owner !== null && owner.team === team;
  const defending = owner !== null && owner.team !== team;
  const tactic = team.tactic;
  const controlled = team.human ? team.controlled : null;

  // Loose ball: the quickest player to it goes; everyone else keeps shape.
  let chaser = null;
  if (!owner) {
    let bestT = Infinity;
    for (const p of team.players) {
      if (p.role === 'GK' || p.state !== 'run') continue;
      const ip = interceptPoint(world, p);
      const t = ip.t + distance(p.x, p.y, ip.x, ip.y) / PLAYER.sprint;
      if (t < bestT) {
        bestT = t;
        chaser = p;
        p.plan = ip;
      }
    }
  }

  // Out of possession: the nearest one or two close down the ball carrier.
  const pressers = [];
  if (defending) {
    const reach = tactic.pressReach;
    const ranked = team.players
      .filter((p) => p.role !== 'GK' && p.state === 'run')
      .sort((a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y));
    let wanted = tactic.pressers;
    if (team.human) wanted = team.pressCall ? 1 : 0;
    for (const p of ranked) {
      if (pressers.length >= wanted) break;
      if (p === controlled) continue;
      if (pressers.length > 0 && distance(p.x, p.y, ball.x, ball.y) > reach) break;
      pressers.push(p);
    }
  }

  for (const p of team.players) {
    if (p === controlled) continue;
    if (p.role === 'GK') {
      planKeeper(world, p);
      continue;
    }
    if (p.state !== 'run') continue;
    if (owner === p) {
      planCarrier(world, p);
      continue;
    }
    if (p === chaser && (!controlled || distance(controlled.x, controlled.y, ball.x, ball.y) > 3)) {
      steerTo(p, p.plan.x, p.plan.y, true);
      continue;
    }
    if (pressers.includes(p)) {
      pressCarrier(world, p, owner);
      continue;
    }
    const spot = formationSpot(team, p.slot, ball.x, ball.y, attacking, tactic, world.time);
    if (attacking) offerSupport(world, p, owner, spot);
    const far = distance(p.x, p.y, spot.x, spot.y);
    steerTo(p, spot.x, spot.y, far > 14, tactic.runBoost);
  }
}

/** Close down the carrier, goal-side, and tackle when close enough. */
function pressCarrier(world, p, carrier) {
  const team = p.team;
  const ownGoalX = team.dir > 0 ? 0 : PITCH.length;
  // Approach from slightly goal-side so the carrier cannot simply run past.
  const tx = carrier.x + Math.sign(ownGoalX - carrier.x) * 0.8 + carrier.vx * 0.25;
  const ty = carrier.y + carrier.vy * 0.25;
  steerTo(p, tx, ty, distance(p.x, p.y, carrier.x, carrier.y) > 3);
  if (distance(p.x, p.y, carrier.x, carrier.y) < PLAYER.tackleRange && p.tackleCooldown <= 0 && !team.human) {
    p.tackleCooldown = 0.7 + world.difficulty.think * 2.5;
    world.tryTackle(p, false);
  }
}

/** A midfielder near the ball moves into a gap so the carrier has a short pass on. */
function offerSupport(world, p, carrier, spot) {
  const d = distance(p.x, p.y, carrier.x, carrier.y);
  if (d > 22 || p.role === 'DF') return;
  const open = laneOpenness(world, carrier.x, carrier.y, spot.x, spot.y, p.team);
  if (open < 2.2) spot.y = clamp(spot.y + (spot.y > carrier.y ? 4 : -4), 3, PITCH.width - 3);
}

/** The player on the ball: decide every `think` seconds, and keep dribbling in between. */
function planCarrier(world, p) {
  const team = p.team;
  const setPiece = world.setPiece;
  if (setPiece && setPiece.taker === p) {
    p.wishX = 0;
    p.wishY = 0;
    p.wishPace = 0;
    if (setPiece.wait > 0) return;
    takeSetPiece(world, p, setPiece.kind);
    return;
  }
  p.thinkTimer -= world.dt;
  const pressure = nearestOpponent(world, p);
  if (p.thinkTimer <= 0 || (pressure < 1.6 && p.thinkTimer < world.difficulty.think * 0.5)) {
    p.thinkTimer = world.difficulty.think * (0.8 + world.rng.next() * 0.5);
    decide(world, p, pressure);
    if (world.ball.owner !== p) return;
  }
  const dir = dribbleDirection(world, p);
  p.wishX = dir.x;
  p.wishY = dir.y;
  p.wishPace = 1;
  p.sprint = pressure > 4 && p.stamina > 0.35 && xToDepth(team, p.x) > 35;
}

/** Metres of free grass straight ahead toward goal: the nearest opponent within 45 degrees of it (capped at 15). */
function forwardSpace(world, p) {
  let best = 15;
  const dir = p.team.dir;
  for (const o of world.teams[1 - p.team.index].players) {
    const ahead = (o.x - p.x) * dir;
    if (ahead <= 0 || Math.abs(o.y - p.y) > ahead) continue;
    best = Math.min(best, distance(p.x, p.y, o.x, o.y));
  }
  return best;
}

function nearestOpponent(world, p) {
  let best = Infinity;
  for (const o of world.teams[1 - p.team.index].players) best = Math.min(best, distance(p.x, p.y, o.x, o.y));
  return best;
}

/** Toward goal, bent away from the nearest defenders, inward when close to a touchline. */
function dribbleDirection(world, p) {
  const team = p.team;
  const goalX = team.dir > 0 ? PITCH.length : 0;
  const depth = xToDepth(team, p.x);
  const aimY = depth > 75 ? PITCH.width / 2 : clamp(p.y, 10, PITCH.width - 10);
  let dx = goalX - p.x;
  let dy = (aimY - p.y) * 1.4;
  const n0 = normalize(dx, dy);
  dx = n0.x;
  dy = n0.y;
  for (const o of world.teams[1 - team.index].players) {
    const ox = p.x - o.x;
    const oy = p.y - o.y;
    const d = Math.sqrt(ox * ox + oy * oy);
    if (d < 7 && d > 0.01) {
      const ahead = (o.x - p.x) * team.dir > -1;
      const push = ahead ? (7 - d) / 7 : 0.2 * (7 - d) / 7;
      dx += (ox / d) * push * 0.9;
      dy += (oy / d) * push * 1.3;
    }
  }
  if (p.y < 4) dy += 0.8;
  if (p.y > PITCH.width - 4) dy -= 0.8;
  return normalize(dx, dy);
}

/** Weighs a shot, every pass and a through ball against carrying on, and does the best one. */
function decide(world, p, pressure) {
  const team = p.team;
  const goalX = team.dir > 0 ? PITCH.length : 0;
  const goalDist = distance(p.x, p.y, goalX, PITCH.width / 2);
  const depth = xToDepth(team, p.x);
  const error = world.difficulty.error;

  // Shot: closer, more central and with a clearer lane is better.
  if (goalDist < 32) {
    const angle = Math.abs(p.y - PITCH.width / 2) / Math.max(1, Math.abs(goalX - p.x));
    const lane = laneOpenness(world, p.x, p.y, goalX, PITCH.width / 2, team);
    const shotScore = (32 - goalDist) - angle * 5 + Math.min(lane, 3) * 1.5 + (goalDist < 16 ? 6 : 0);
    if (shotScore > 5 + world.rng.next() * 5) {
      const keeper = world.teams[1 - team.index].players[0];
      const side = keeper.y > PITCH.width / 2 ? -1 : 1;
      const aimY = PITCH.width / 2 + side * (1.6 + world.rng.next() * 1.9);
      const power = clamp(0.45 + goalDist / 45 + world.rng.spread(0.15), 0.35, 0.95);
      shoot(world, p, aimY, power, side * 0.5 * world.rng.next(), error);
      return;
    }
  }

  // Cross: from wide in the final third, a lofted ball toward a teammate attacking the box.
  if (depth > 76 && Math.abs(p.y - PITCH.width / 2) > 13 && pressure < 6) {
    const targets = team.players.filter((m) => m !== p && xToDepth(team, m.x) > 86 && Math.abs(m.y - PITCH.width / 2) < 11);
    if (targets.length && world.rng.next() < 0.75) {
      const m = targets[world.rng.int(targets.length)];
      loftTo(world, p, m.x + team.dir * 1.5, m.y, 'cross', error);
      return;
    }
  }

  // Passes, short and through
  let best = null;
  let bestScore = -Infinity;
  for (const mate of team.players) {
    if (mate === p || mate.role === 'GK') continue;
    const d = distance(p.x, p.y, mate.x, mate.y);
    if (d < 5 || d > 42) continue;
    const progress = (xToDepth(team, mate.x) - depth) * 0.6;
    const lane = laneOpenness(world, p.x, p.y, mate.x, mate.y, team);
    const space = Math.min(nearestOpponent(world, mate), 9);
    let score = progress + space * 0.6 + Math.min(lane, 4) * 1.2 - (lane < 1.3 ? 12 : 0) - (d > 30 ? 3 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = { mate, through: false, lofted: lane < 1.3 && d > 18 };
    }
    // A run in behind: a ball into the space ahead of a forward.
    if (mate.role !== 'DF' && xToDepth(team, mate.x) > depth) {
      const lead = leadPoint(mate, 7);
      const throughLane = laneOpenness(world, p.x, p.y, lead.x, lead.y, team);
      const throughScore = (xToDepth(team, lead.x) - depth) * 0.42 + Math.min(throughLane, 4) * 1.3 - (throughLane < 1.2 ? 12 : 0) + (xToDepth(team, lead.x) > 75 ? 5 : 0);
      if (throughScore > bestScore) {
        bestScore = throughScore;
        best = { mate, through: true, lead };
      }
    }
  }
  const dribbleScore = forwardSpace(world, p) * 0.9 - 2 + (pressure > 3 ? 2 : 0);
  if (depth < 25 && pressure < 2.2 && (!best || bestScore < 3)) {
    clearBall(world, p);
    return;
  }
  if (best && bestScore + world.rng.spread(2.5) > dribbleScore) {
    if (best.through) passTo(world, p, best.lead.x, best.lead.y, 4, 'through', error);
    else if (best.lofted) loftTo(world, p, best.mate.x + team.dir * 2, best.mate.y, 'lob', error);
    else {
      const lead = leadPoint(best.mate, 1.5);
      passTo(world, p, lead.x, lead.y, 7, 'pass', error);
    }
  }
}

/** Corners are crossed into the box, free kicks near goal are shot, the rest are passed short. */
function takeSetPiece(world, p, kind) {
  const team = p.team;
  const goalX = team.dir > 0 ? PITCH.length : 0;
  const error = world.difficulty.error;
  if (kind === 'corner') {
    const tx = goalX - team.dir * (7 + world.rng.next() * 6);
    const ty = PITCH.width / 2 + world.rng.spread(8);
    loftTo(world, p, tx, ty, 'cross', error);
    return;
  }
  if (kind === 'free' && distance(p.x, p.y, goalX, PITCH.width / 2) < 28) {
    const side = world.rng.next() < 0.5 ? -1 : 1;
    shoot(world, p, PITCH.width / 2 + side * 2.6, 0.62, -side * 0.8, error);
    return;
  }
  decide(world, p, 9);
  if (world.ball.owner === p) {
    const mate = team.players.filter((m) => m !== p && m.role !== 'GK').sort((a, b) => distance(p.x, p.y, a.x, a.y) - distance(p.x, p.y, b.x, b.y))[0];
    passTo(world, p, mate.x, mate.y, 5, 'pass', error);
  }
}
