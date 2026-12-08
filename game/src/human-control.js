// Turns the keyboard and mouse into football for the human team: run and sprint the controlled
// player, aim with the mouse, wind up and release passes, through balls, lobs and shots, tackle
// and slide when defending, switch player, call a teammate to press, and change tactic.
import { PITCH } from './config.js';
import { screenToGround } from './camera.js';
import { leadPoint, loftTo, passTo, pickReceiver, shoot } from './kicks.js';
import { clamp, distance, normalize } from './vector-math.js';

const PASS = ['KeyJ', 'Mouse0'];
const SHOOT = ['KeyK', 'Mouse2'];
const THROUGH = ['KeyL', 'Space'];
const SWITCH = ['KeyE'];
/** Seconds of holding a button to reach full power. */
const WIND_UP = 0.85;

export function createControl(team) {
  return { team, charge: null, aim: { x: team ? team.dir : 1, y: 0 }, receiver: null };
}

function nearestTeammate(team, ball, exclude) {
  let best = null;
  let bestD = Infinity;
  for (const p of team.players) {
    if (p === exclude || p.role === 'GK') continue;
    const d = distance(p.x, p.y, ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return { player: best, d: bestD };
}

/** Reads this frame's input and applies it to the human team. */
export function updateControl(control, world, input, cam, dt) {
  const team = control.team;
  if (!team) return;
  for (let i = 0; i < 3; i += 1) if (input.wasPressed(`Digit${i + 1}`)) world.setTactic(team, i);
  team.pressCall = input.isDown('KeyQ');
  if (world.phase !== 'play' && world.phase !== 'restart') {
    control.charge = null;
    control.receiver = null;
    return;
  }
  const ball = world.ball;
  let p = team.controlled;

  // Who to control: the ball carrier is set by the match; otherwise switch on E, or when
  // another teammate is much closer to a ball we do not have.
  if (!p || (p.role === 'GK' && ball.owner !== p)) p = team.controlled = nearestTeammate(team, ball, null).player;
  if (input.wasPressed(...SWITCH) && ball.owner !== p) {
    p = team.controlled = nearestTeammate(team, ball, p).player;
    control.charge = null;
  } else if (!ball.owner || ball.owner.team !== team) {
    const mine = distance(p.x, p.y, ball.x, ball.y);
    const other = nearestTeammate(team, ball, p);
    if (mine > 16 && other.d < mine - 8) p = team.controlled = other.player;
  }

  const move = input.moveVector();
  const pinned = world.setPiece && world.setPiece.taker === p;
  if (p.state === 'run') {
    if (move && !pinned) {
      p.wishX = move.x;
      p.wishY = move.y;
      p.wishPace = 1;
      p.sprint = input.isDown('ShiftLeft', 'ShiftRight') && p.stamina > 0.04;
    } else {
      p.wishX = 0;
      p.wishY = 0;
      p.wishPace = 0;
      p.sprint = false;
    }
  }

  // Aim: the mouse while it is in use, else the run direction, else where he faces.
  let aim = null;
  if (input.mouseAiming()) {
    const g = screenToGround(cam, input.mouse.x, input.mouse.y);
    if (g) aim = normalize(g.x - p.x, g.y - p.y);
  }
  if (!aim && move) aim = move;
  if (!aim) aim = { x: Math.cos(p.facing), y: Math.sin(p.facing) };
  control.aim = aim;
  if (pinned) p.facing = Math.atan2(aim.y, aim.x);

  if (ball.owner === p && p.role !== 'GK') attack(control, world, input, p, aim, move, dt);
  else {
    control.receiver = null;
    control.charge = null;
    defend(world, input, p, aim);
  }
}

function attack(control, world, input, p, aim, move, dt) {
  control.receiver = pickReceiver(world, p, aim.x, aim.y);
  const setPieceWait = world.setPiece && world.setPiece.taker === p && world.phase === 'restart';
  for (const [keys, kind] of [[PASS, 'pass'], [SHOOT, 'shot'], [THROUGH, 'through']]) {
    if (input.wasPressed(...keys) && !control.charge) control.charge = { kind, keys, power: 0 };
  }
  const charge = control.charge;
  if (!charge) return;
  charge.power = Math.min(1, charge.power + dt / WIND_UP);
  if (input.isDown(...charge.keys) && charge.power < 1) return;
  if (setPieceWait) return;
  control.charge = null;
  const power = charge.power;
  const receiver = control.receiver;
  if (charge.kind === 'pass') {
    if (receiver) {
      const lead = leadPoint(receiver, 1 + power * 2.5);
      passTo(world, p, lead.x, lead.y, 5 + power * 6, 'pass', 0.02);
    } else {
      const d = 8 + power * 26;
      passTo(world, p, p.x + aim.x * d, p.y + aim.y * d, 4, 'pass', 0.02);
    }
  } else if (charge.kind === 'through') {
    const lofted = power > 0.45;
    if (receiver) {
      const lead = leadPoint(receiver, 5 + power * 6);
      if (lofted) loftTo(world, p, lead.x, lead.y, 'lob', 0.03);
      else passTo(world, p, lead.x, lead.y, 4, 'through', 0.025);
    } else {
      const d = 12 + power * 28;
      const tx = clamp(p.x + aim.x * d, 1, PITCH.length - 1);
      const ty = clamp(p.y + aim.y * d, 1, PITCH.width - 1);
      if (lofted) loftTo(world, p, tx, ty, 'lob', 0.03);
      else passTo(world, p, tx, ty, 3, 'through', 0.025);
    }
  } else {
    const goalX = p.team.dir > 0 ? PITCH.length : 0;
    // Where the aim line meets the goal line; without a mouse, the far post.
    let aimY;
    if (Math.abs(aim.x) > 0.1 && Math.sign(aim.x) === p.team.dir) aimY = p.y + (aim.y / aim.x) * (goalX - p.x);
    else aimY = PITCH.width / 2 + (p.y < PITCH.width / 2 ? 2.4 : -2.4);
    aimY = clamp(aimY, PITCH.width / 2 - 5, PITCH.width / 2 + 5);
    const curl = move ? clamp(move.y * -p.team.dir * 0.8, -0.8, 0.8) * (Math.abs(move.x) < 0.8 ? 1 : 0.4) : 0;
    shoot(world, p, aimY, Math.max(0.25, power), curl, 0.03);
  }
}

function defend(world, input, p, aim) {
  if (p.state !== 'run') return;
  if (input.wasPressed(...PASS) && p.tackleCooldown <= 0) {
    p.tackleCooldown = 0.45;
    world.tryTackle(p, false);
  } else if (input.wasPressed(...SHOOT) && p.tackleCooldown <= 0) {
    p.facing = Math.atan2(aim.y, aim.x);
    world.tryTackle(p, true);
  }
}
