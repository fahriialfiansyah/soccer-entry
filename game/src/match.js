// The match itself: two teams of eleven and a ball, the phases a game goes through (kickoff, play,
// restart, goal, half-time, full time), the laws that turn a ball over the line into a goal, a
// corner, a goal kick or a throw-in, tackles and fouls, the clock and the statistics.
import { DIFFICULTY, MATCH, PITCH, PLAYER, TACTICS } from './config.js';
import { CLUBS, squadFor } from './clubs.js';
import { ballSpeed, createBall, placeBall, stepBall } from './ball.js';
import { kickoffSpot } from './formation.js';
import { tryKeeperSave } from './goalkeeper.js';
import { header } from './kicks.js';
import { createPlayer, face, movePlayer, setState } from './player.js';
import { createRandom } from './random.js';
import { planTeam } from './team-ai.js';
import { clamp, distance } from './vector-math.js';

function emptyStats() {
  return { possession: 0, shots: 0, onTarget: 0, passes: 0, passesDone: 0, tackles: 0, saves: 0, corners: 0, fouls: 0 };
}

function createTeam(index, clubIndex, dir, human) {
  const team = {
    index,
    clubIndex,
    club: CLUBS[clubIndex],
    dir,
    score: 0,
    human,
    tacticIndex: 1,
    tactic: TACTICS[1],
    controlled: null,
    pressCall: false,
    stats: emptyStats(),
    players: [],
  };
  const squad = squadFor(clubIndex);
  team.players = squad.map((info, slot) => {
    const spot = kickoffSpot(team, slot, false);
    return createPlayer(team, slot, info, spot.x, spot.y);
  });
  return team;
}

/**
 * A new match. options: home, away (club indexes), seed, halfSeconds, difficulty (index),
 * humanTeam (0, 1, or -1 for computer against computer).
 */
export function createMatch(options) {
  const rng = createRandom(options.seed ?? 1);
  const world = {
    rng,
    time: 0,
    dt: 0,
    half: 1,
    clock: 0,
    stoppage: 0,
    halfSeconds: options.halfSeconds ?? MATCH.halfOptions[MATCH.halfDefault],
    difficulty: DIFFICULTY[options.difficulty ?? 1],
    phase: 'kickoff',
    phaseTime: 0,
    kickoffTeam: 0,
    firstKickoff: 0,
    setPiece: null,
    lastPass: null,
    events: [],
    scorers: [],
    ball: createBall(),
    teams: [],
  };
  world.teams = [
    createTeam(0, options.home ?? 0, 1, options.humanTeam === 0),
    createTeam(1, options.away ?? 1, -1, options.humanTeam === 1),
  ];

  world.minute = () => Math.min(45, Math.floor((world.clock / world.halfSeconds) * 45)) + (world.half - 1) * 45;
  world.clockText = () => {
    const total = (world.clock / world.halfSeconds) * 45 * 60;
    const capped = Math.min(total, 45 * 60) + (world.half - 1) * 45 * 60;
    const m = Math.floor(capped / 60);
    const s = Math.floor(capped % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };
  world.isNearestToBall = (p) => {
    const d = distance(p.x, p.y, world.ball.x, world.ball.y);
    return p.team.players.every((m) => m === p || distance(m.x, m.y, world.ball.x, world.ball.y) >= d);
  };
  world.keeperSkill = (team) => (team.human ? 0.66 : world.difficulty.keeper);
  world.tryTackle = (p, slide) => tryTackle(world, p, slide);
  world.step = (dt) => stepMatch(world, dt);
  world.startSecondHalf = () => startSecondHalf(world);
  world.setTactic = (team, index) => {
    team.tacticIndex = index;
    team.tactic = TACTICS[index];
  };
  world.allPlayers = () => world.teams[0].players.concat(world.teams[1].players);

  enterKickoff(world, 0);
  return world;
}

function setPhase(world, phase) {
  world.phase = phase;
  world.phaseTime = 0;
}

function enterKickoff(world, teamIndex) {
  world.kickoffTeam = teamIndex;
  for (const team of world.teams) {
    for (const p of team.players) {
      const spot = kickoffSpot(team, p.slot, team.index === teamIndex);
      Object.assign(p, { x: spot.x, y: spot.y, vx: 0, vy: 0, wishX: 0, wishY: 0, wishPace: 0, sprint: false });
      setState(p, 'run');
      face(p, PITCH.length / 2, PITCH.width / 2);
    }
  }
  placeBall(world.ball, PITCH.length / 2, PITCH.width / 2);
  world.ball.owner = null;
  world.setPiece = null;
  setPhase(world, 'kickoff');
}

function beginKickoffPlay(world) {
  const team = world.teams[world.kickoffTeam];
  const taker = team.players[9];
  world.ball.owner = taker;
  world.ball.lastTouch = taker;
  world.setPiece = { kind: 'kickoff', taker, wait: 0.6 };
  if (team.human) team.controlled = taker;
  setPhase(world, 'play');
  world.events.push({ type: 'whistle', kind: 'start' });
}

/** Stops play for a set piece taken by `teamIndex` from (x, y). */
function enterRestart(world, kind, teamIndex, x, y) {
  const team = world.teams[teamIndex];
  const ball = world.ball;
  placeBall(ball, x, y);
  let taker;
  if (kind === 'goalkick') taker = team.players[0];
  else {
    taker = team.players
      .filter((p) => p.role !== 'GK')
      .sort((a, b) => distance(a.x, a.y, x, y) - distance(b.x, b.y, x, y))[0];
  }
  // The taker stands behind the ball, facing into the pitch.
  const toX = kind === 'corner' ? PITCH.length / 2 + team.dir * 30 : PITCH.length / 2;
  const toY = PITCH.width / 2;
  const d = Math.max(0.01, distance(x, y, toX, toY));
  taker.x = x - ((toX - x) / d) * 0.6;
  taker.y = y - ((toY - y) / d) * 0.6;
  taker.vx = 0;
  taker.vy = 0;
  setState(taker, 'run');
  face(taker, toX, toY);
  ball.owner = taker;
  ball.lastTouch = taker;
  taker.thinkTimer = 0;
  world.setPiece = { kind, taker, wait: MATCH.restartDelay + 0.5 };
  if (team.human) team.controlled = kind === 'goalkick' ? team.players[2] : taker;
  if (kind === 'corner') team.stats.corners += 1;
  world.restartKind = kind;
  setPhase(world, 'restart');
  world.events.push({ type: 'whistle', kind: 'short' });
  world.events.push({ type: 'restart', kind, team: teamIndex });
}

function endHalf(world) {
  world.ball.owner = null;
  world.setPiece = null;
  if (world.half === 1) {
    setPhase(world, 'halftime');
    world.events.push({ type: 'whistle', kind: 'half' });
  } else {
    setPhase(world, 'fulltime');
    world.events.push({ type: 'whistle', kind: 'full' });
  }
}

function startSecondHalf(world) {
  world.half = 2;
  world.clock = 0;
  world.stoppage = 0;
  for (const team of world.teams) {
    team.dir = -team.dir;
    for (const p of team.players) p.stamina = Math.min(1, p.stamina + 0.35);
  }
  enterKickoff(world, 1 - world.firstKickoff);
}

/** One fixed step of the whole match. */
function stepMatch(world, dt) {
  world.dt = dt;
  world.time += dt;
  world.phaseTime += dt;
  const ball = world.ball;

  if (world.phase === 'halftime' || world.phase === 'fulltime') {
    for (const p of world.allPlayers()) {
      p.wishPace = 0;
      movePlayer(p, dt, false);
    }
    return;
  }
  if (world.phase === 'kickoff') {
    if (world.phaseTime > MATCH.kickoffDelay) beginKickoffPlay(world);
    return;
  }
  if (world.phase === 'goal') {
    celebrate(world, dt);
    if (world.phaseTime > MATCH.goalCelebration) {
      const conceded = world.lastGoalTeam === 0 ? 1 : 0;
      if (world.clock >= world.halfSeconds) endHalf(world);
      else enterKickoff(world, conceded);
    }
    return;
  }
  if (world.phase === 'restart' && world.phaseTime > MATCH.restartDelay) setPhase(world, 'play');

  if (world.setPiece) {
    world.setPiece.wait -= dt;
    if (ball.owner !== world.setPiece.taker) world.setPiece = null;
  }

  for (const team of world.teams) planTeam(world, team);
  for (const team of world.teams) {
    for (const p of team.players) {
      const pinned = world.setPiece && world.setPiece.taker === p;
      if (pinned) {
        p.vx = 0;
        p.vy = 0;
        p.wishPace = 0;
        p.stamina = Math.min(1, p.stamina + PLAYER.regen * dt);
        continue;
      }
      movePlayer(p, dt, ball.owner === p);
      p.x = clamp(p.x, -1.5, PITCH.length + 1.5);
      p.y = clamp(p.y, -1.5, PITCH.width + 1.5);
    }
  }
  separatePlayers(world);
  if (world.setPiece && world.setPiece.kind !== 'kickoff') keepDistance(world);

  if (ball.owner) carryBall(world, dt);
  else {
    const crossing = stepBall(ball, dt);
    if (crossing) handleCrossing(world, crossing);
    if (world.phase === 'play' || world.phase === 'restart') {
      for (const team of world.teams) if (tryKeeperSave(world, team.players[0])) break;
      if (!ball.owner) contestLooseBall(world);
    }
  }
  resolveSlides(world);

  if (ball.owner) ball.owner.team.stats.possession += dt;
  if (world.phase === 'play' || world.phase === 'restart') {
    world.clock += dt;
    if (world.clock >= world.halfSeconds) {
      world.stoppage += dt;
      const ownerBox = Math.abs(ball.x - PITCH.length / 2) > PITCH.length / 2 - PITCH.boxDepth - 2;
      if (!ownerBox || world.stoppage > MATCH.maxStoppage) endHalf(world);
    }
  }
}

/** The ball at the feet of its owner (or in the keeper's hands), moving with him. */
function carryBall(world, dt) {
  const ball = world.ball;
  const p = ball.owner;
  if (p.role === 'GK' && ball.z > 0.5) {
    ball.x = p.x + Math.cos(p.facing) * 0.35;
    ball.y = p.y + Math.sin(p.facing) * 0.35;
    ball.z = 1.1;
    ball.vx = p.vx;
    ball.vy = p.vy;
    return;
  }
  const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
  const ahead = 0.55 + speed * 0.07;
  const tx = p.x + Math.cos(p.facing) * ahead;
  const ty = p.y + Math.sin(p.facing) * ahead;
  const k = Math.min(1, dt * 16);
  ball.x += (tx - ball.x) * k;
  ball.y += (ty - ball.y) * k;
  ball.z = 0;
  ball.vx = p.vx;
  ball.vy = p.vy;
  ball.vz = 0;
  ball.roll += (speed * dt) / 0.3;
}

/** Who gets to a loose ball first: control it, head it, or have it bounce off them. */
function contestLooseBall(world) {
  const ball = world.ball;
  let best = null;
  let bestD = Infinity;
  for (const team of world.teams) {
    for (const p of team.players) {
      if (p.kickCooldown > 0 || p.role === 'GK' || p.state === 'down' || p.state === 'dive') continue;
      const d = distance(p.x, p.y, ball.x, ball.y);
      if (d > 1.2) continue;
      if (p.state === 'slide') continue;
      if (ball.z >= 1.0 && ball.z < 2.4 && d < 0.85) {
        header(world, p);
        p.kickCooldown = 0.45;
        return;
      }
      if (ball.z >= 1.0 || d > PLAYER.controlRange) continue;
      const rel = Math.sqrt((ball.vx - p.vx) ** 2 + (ball.vy - p.vy) ** 2);
      if (rel > 21) {
        // Too hot to control: it cannons off him.
        ball.vx = -ball.vx * 0.3 + world.rng.spread(4);
        ball.vy = -ball.vy * 0.3 + world.rng.spread(4);
        ball.vz = 1.5;
        ball.lastTouch = p;
        p.kickCooldown = 0.3;
        world.events.push({ type: 'deflect' });
        return;
      }
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
  }
  if (best) gainPossession(world, best);
}

function gainPossession(world, p) {
  const ball = world.ball;
  const team = p.team;
  if (world.lastPass && world.lastPass.team === team.index && world.time - world.lastPass.time < 7) {
    team.stats.passesDone += 1;
    world.events.push({ type: 'pass-complete', team: team.index });
  } else if (ball.lastTouch && ball.lastTouch.team !== team) {
    world.events.push({ type: 'interception', team: team.index });
  }
  world.lastPass = null;
  ball.owner = p;
  ball.lastTouch = p;
  ball.z = 0;
  ball.vz = 0;
  p.thinkTimer = world.difficulty.think * 1.1;
  if (team.human && p.role !== 'GK') team.controlled = p;
}

/** A standing tackle or the start of a slide; returns true when the standing tackle won the ball. */
function tryTackle(world, p, slide) {
  const ball = world.ball;
  if (slide) {
    if (p.state !== 'run') return false;
    setState(p, 'slide');
    p.slideDone = false;
    p.vx = Math.cos(p.facing) * PLAYER.slideSpeed;
    p.vy = Math.sin(p.facing) * PLAYER.slideSpeed;
    p.tackleCooldown = 1.3;
    world.events.push({ type: 'slide', x: p.x, y: p.y });
    return false;
  }
  const carrier = ball.owner;
  if (!carrier || carrier.team === p.team || carrier.role === 'GK') return false;
  if (distance(p.x, p.y, ball.x, ball.y) > PLAYER.tackleRange) return false;
  const fromFront = Math.cos(carrier.facing) * (p.x - carrier.x) + Math.sin(carrier.facing) * (p.y - carrier.y) > 0;
  let chance = p.team.human ? 0.55 : world.difficulty.tackle;
  if (carrier.sprint) chance += 0.12;
  if (carrier.stamina < PLAYER.tiredAt) chance += 0.1;
  if (!fromFront) chance -= 0.15;
  chance += (p.stamina - 0.5) * 0.2;
  if (world.rng.next() < chance) {
    ball.owner = null;
    ball.lastTouch = p;
    ball.vx = Math.cos(p.facing) * 3.5 + (p.x - carrier.x) * 0.5;
    ball.vy = Math.sin(p.facing) * 3.5 + (p.y - carrier.y) * 0.5;
    carrier.kickCooldown = 0.5;
    setState(carrier, 'down');
    p.team.stats.tackles += 1;
    world.events.push({ type: 'tackle', team: p.team.index, x: p.x, y: p.y });
    return true;
  }
  setState(p, 'down');
  p.vx *= 0.3;
  p.vy *= 0.3;
  return false;
}

/** A slide either reaches the ball first (a clean tackle) or the man first (a foul). */
function resolveSlides(world) {
  const ball = world.ball;
  for (const p of world.allPlayers()) {
    if (p.state !== 'slide' || p.slideDone || p.stateTime > PLAYER.slideTime) continue;
    const toBall = distance(p.x, p.y, ball.x, ball.y);
    const carrier = ball.owner;
    if (toBall < 1.15 && ball.z < 0.6 && (!carrier || carrier.team !== p.team) && !(carrier && carrier.role === 'GK')) {
      p.slideDone = true;
      if (carrier) {
        setState(carrier, 'down');
        carrier.kickCooldown = 0.6;
        p.team.stats.tackles += 1;
      }
      ball.owner = null;
      ball.lastTouch = p;
      ball.vx = p.vx * 0.75;
      ball.vy = p.vy * 0.75;
      ball.vz = 0.8;
      p.kickCooldown = 0.5;
      world.events.push({ type: 'tackle', team: p.team.index, x: p.x, y: p.y, slide: true });
      continue;
    }
    if (carrier && carrier.team !== p.team && carrier.role !== 'GK' && distance(p.x, p.y, carrier.x, carrier.y) < 0.95) {
      p.slideDone = true;
      setState(carrier, 'down');
      p.team.stats.fouls += 1;
      world.events.push({ type: 'foul', team: p.team.index });
      enterRestart(world, 'free', carrier.team.index, clamp(carrier.x, 1, PITCH.length - 1), clamp(carrier.y, 1, PITCH.width - 1));
    }
  }
}

/** Ball over a line: goal, post or bar, corner, goal kick or throw-in. */
function handleCrossing(world, crossing) {
  const ball = world.ball;
  if (crossing.line === 'post' || crossing.line === 'bar') {
    world.events.push({ type: 'post', line: crossing.line });
    return;
  }
  if (world.phase !== 'play' && world.phase !== 'restart') return;
  const last = ball.lastTouch;
  if (crossing.line === 'touch') {
    const team = last ? 1 - last.team.index : 0;
    world.events.push({ type: 'out' });
    enterRestart(world, 'throw', team, crossing.x, ball.y < 0 ? 0.3 : PITCH.width - 0.3);
    return;
  }
  // Goal line: side 0 (x = 0) is defended by the team playing toward +x.
  const defending = world.teams.find((t) => (crossing.side === 0 ? t.dir > 0 : t.dir < 0));
  const attacking = world.teams[1 - defending.index];
  if (crossing.scored) {
    attacking.score += 1;
    const own = last && last.team === defending;
    world.lastGoalTeam = attacking.index;
    world.lastScorer = last;
    world.scorers.push({ team: attacking.index, name: last ? last.name : '?', number: last ? last.number : 0, minute: Math.max(1, world.minute() + 1), own });
    world.goalSpot = { side: crossing.side, y: crossing.y, z: crossing.z };
    world.setPiece = null;
    setPhase(world, 'goal');
    world.events.push({ type: 'goal', team: attacking.index, scorer: last, own });
    return;
  }
  if (last && last.team === attacking && ballSpeed(ball) > 10 && Math.abs(crossing.y - PITCH.width / 2) < 9) {
    world.events.push({ type: 'miss', team: attacking.index });
  }
  const lineX = crossing.side === 0 ? 0 : PITCH.length;
  if (last && last.team === defending) {
    const cy = crossing.y < PITCH.width / 2 ? 0.4 : PITCH.width - 0.4;
    enterRestart(world, 'corner', attacking.index, lineX + (crossing.side === 0 ? 0.4 : -0.4), cy);
  } else {
    const gx = lineX + (crossing.side === 0 ? PITCH.sixDepth : -PITCH.sixDepth);
    enterRestart(world, 'goalkick', defending.index, gx, PITCH.width / 2 + (crossing.y < PITCH.width / 2 ? -4 : 4));
  }
}

/** After a goal the scorer wheels away toward the corner and his teammates chase him. */
function celebrate(world, dt) {
  const ball = world.ball;
  stepBall(ball, dt);
  const scorer = world.lastScorer;
  const team = world.teams[world.lastGoalTeam];
  for (const p of world.allPlayers()) {
    if (p.team === team && p.role !== 'GK' && scorer && scorer.team === team) {
      if (p === scorer) {
        const cx = scorer.x < PITCH.length / 2 ? 3 : PITCH.length - 3;
        p.wishX = Math.sign(cx - p.x) * 0.8;
        p.wishY = 0.6;
        p.wishPace = p.y > PITCH.width - 4 ? 0 : 1;
        p.sprint = true;
        if (p.state === 'run') setState(p, 'celebrate');
      } else if (distance(p.x, p.y, scorer.x, scorer.y) > 2.2) {
        const d = distance(p.x, p.y, scorer.x, scorer.y);
        p.wishX = (scorer.x - p.x) / d;
        p.wishY = (scorer.y - p.y) / d;
        p.wishPace = 1;
        p.sprint = d > 8;
      } else p.wishPace = 0;
    } else {
      p.wishPace = 0.3;
      p.wishX = 0;
      p.wishY = 0;
    }
    movePlayer(p, dt, false);
  }
}

function separatePlayers(world) {
  const all = world.allPlayers();
  for (let i = 0; i < all.length; i += 1) {
    for (let j = i + 1; j < all.length; j += 1) {
      const a = all[i];
      const b = all[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 0.0001 && d2 < 0.81) {
        const d = Math.sqrt(d2);
        const push = (0.9 - d) / 2;
        a.x -= (dx / d) * push;
        a.y -= (dy / d) * push;
        b.x += (dx / d) * push;
        b.y += (dy / d) * push;
      }
    }
  }
}

/** Opponents stand 9.15 m off the ball at free kicks and corners. */
function keepDistance(world) {
  const ball = world.ball;
  const taker = world.setPiece.taker;
  for (const p of world.teams[1 - taker.team.index].players) {
    const d = distance(p.x, p.y, ball.x, ball.y);
    if (d < PITCH.circleRadius && d > 0.01 && world.setPiece.kind !== 'throw') {
      p.x = ball.x + ((p.x - ball.x) / d) * PITCH.circleRadius;
      p.y = ball.y + ((p.y - ball.y) / d) * PITCH.circleRadius;
    }
  }
}
