// The goalkeepers: narrowing the angle between ball and goal, diving at shots (once per shot,
// with a save chance that falls the farther and faster the ball goes), catching or parrying, and
// rolling or kicking the ball back into play.
import { PITCH, PLAYER } from './config.js';
import { ballSpeed } from './ball.js';
import { loftTo, passTo, laneOpenness } from './kicks.js';
import { setState, steerTo } from './player.js';
import { clamp, distance } from './vector-math.js';

/** Plans the keeper's step: rush a loose ball in the box, react to a shot, or hold the angle. */
export function planKeeper(world, keeper) {
  const ball = world.ball;
  const team = keeper.team;
  const goalX = team.dir > 0 ? 0 : PITCH.length;
  if (keeper.state !== 'run') return;
  if (ball.owner === keeper) {
    keeper.wishX = 0;
    keeper.wishY = 0;
    keeper.wishPace = 0;
    keeper.thinkTimer += world.dt;
    if (keeper.thinkTimer > 1.1) {
      keeper.thinkTimer = 0;
      distribute(world, keeper);
    }
    return;
  }
  keeper.thinkTimer = 0;

  // A shot coming: move across to where it will cross the line, and dive if it is out of reach.
  const towardGoal = (goalX - ball.x) * ball.vx > 0 && ballSpeed(ball) > 9 && !ball.owner;
  if (towardGoal) {
    const t = (goalX - ball.x) / ball.vx;
    if (t > 0 && t < 1.4) {
      const crossY = ball.y + ball.vy * t;
      if (Math.abs(crossY - PITCH.width / 2) < PITCH.goalWidth / 2 + 1.5) {
        steerTo(keeper, goalX + team.dir * 0.6, clamp(crossY, PITCH.width / 2 - 4, PITCH.width / 2 + 4), true);
        const reachY = crossY - keeper.y;
        if (keeper.lastShotSeen !== ball.shotId && t < 0.45 && Math.abs(reachY) > 0.9) {
          keeper.lastShotSeen = ball.shotId;
          setState(keeper, 'dive');
          keeper.diveDir = Math.sign(reachY);
          keeper.vx = 0;
          keeper.vy = keeper.diveDir * Math.min(7.5, Math.abs(reachY) / 0.42);
        }
        return;
      }
    }
  }

  const inBox = Math.abs(ball.x - goalX) < PITCH.boxDepth && Math.abs(ball.y - PITCH.width / 2) < PITCH.boxWidth / 2;
  if (!ball.owner && inBox && world.isNearestToBall(keeper)) {
    steerTo(keeper, ball.x, ball.y, true);
    return;
  }

  // Hold the angle: on the line from the goal centre toward the ball, a few metres off the line.
  const dx = ball.x - goalX;
  const dy = ball.y - PITCH.width / 2;
  const d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
  const off = clamp(d * 0.1, 0.8, 5.5);
  steerTo(keeper, goalX + (dx / d) * off, PITCH.width / 2 + clamp((dy / d) * off, -PITCH.goalWidth / 2 + 0.4, PITCH.goalWidth / 2 - 0.4), false, 0.8);
}

/**
 * Whether the keeper gets to a ball within reach this step. A ball he reaches is caught when it is
 * slow enough, otherwise parried wide. Returns true when he dealt with it.
 */
export function tryKeeperSave(world, keeper) {
  const ball = world.ball;
  if (ball.owner || keeper.kickCooldown > 0) return false;
  const team = keeper.team;
  const goalX = team.dir > 0 ? 0 : PITCH.length;
  const inBox = Math.abs(ball.x - goalX) < PITCH.boxDepth + 0.5 && Math.abs(ball.y - PITCH.width / 2) < PITCH.boxWidth / 2;
  if (!inBox) return false;
  const reach = PLAYER.keeperReach + (keeper.state === 'dive' ? 1.1 : 0);
  const d = distance(keeper.x, keeper.y, ball.x, ball.y);
  if (d > reach || ball.z > PITCH.goalHeight + 0.4) return false;
  const speed = ballSpeed(ball);
  const isShot = ball.lastTouch && ball.lastTouch.team !== team && speed > 11;
  if (isShot) {
    if (keeper.lastSaveRoll === ball.shotId) return false;
    keeper.lastSaveRoll = ball.shotId;
    const skill = world.keeperSkill(team);
    const stretch = clamp(d / reach, 0, 1);
    const chance = clamp(skill + 0.25 - stretch * 0.55 - (speed - 15) * 0.018 - (ball.z > 1.8 ? 0.12 : 0), 0.06, 0.95);
    if (world.rng.next() > chance) return false;
    world.teams[team.index].stats.saves += 1;
    if (speed < 21 && stretch < 0.6) {
      catchBall(world, keeper);
    } else {
      // Parry: either tipped round the post for a corner, or pushed back out wide into play.
      const wide = ball.y < keeper.y ? -1 : 1;
      if (world.rng.next() < 0.5) {
        ball.vx = -team.dir * (3 + world.rng.next() * 2);
        ball.vy = wide * (7 + world.rng.next() * 3);
        ball.vz = 2.5 + world.rng.next() * 2;
      } else {
        ball.vx = -ball.vx * 0.35 + team.dir * 3;
        ball.vy = wide * (6 + world.rng.next() * 5);
        ball.vz = 2 + world.rng.next() * 3;
      }
      ball.lastTouch = keeper;
      keeper.kickCooldown = 0.6;
      world.events.push({ type: 'save', team: team.index, kind: 'parry', keeper });
    }
    return true;
  }
  if (speed < 16) {
    catchBall(world, keeper);
    return true;
  }
  return false;
}

function catchBall(world, keeper) {
  const ball = world.ball;
  ball.owner = keeper;
  ball.lastTouch = keeper;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.z = 1.1;
  keeper.thinkTimer = 0;
  world.events.push({ type: 'save', team: keeper.team.index, kind: 'catch', keeper });
}

/** Back into play: a short throw to a free defender, or a long kick up the pitch. */
function distribute(world, keeper) {
  const team = keeper.team;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of team.players) {
    if (mate === keeper) continue;
    const d = distance(keeper.x, keeper.y, mate.x, mate.y);
    if (d > 40) continue;
    const open = laneOpenness(world, keeper.x, keeper.y, mate.x, mate.y, team);
    const score = open * 1.5 - d * 0.08 + (mate.role === 'DF' ? 1 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  world.ball.z = 0.3;
  if (best && bestScore > 5) passTo(world, keeper, best.x, best.y, 6, 'throw', 0.02);
  else {
    const target = team.players[9 + world.rng.int(2)];
    loftTo(world, keeper, target.x, target.y, 'punt', 0.07);
  }
}
