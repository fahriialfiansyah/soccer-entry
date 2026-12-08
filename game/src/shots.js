// The screenshot scenes behind ?shot=title|play|goal|kickoff|end. Each one plays a real computer-vs-computer
// match forward from a fixed seed with the game's own rules and stops at a moment worth showing:
// a strike rising toward goal, the net bulging with the crowd up, or the full-time report.
import { PITCH, STEP } from './config.js';
import { createMenuState } from './menus.js';
import { advanceScene, createScene, timeScale } from './scene.js';
import { clamp } from './vector-math.js';

const LIMIT = 60 * 60 * 12;

function matchScene(seed, halfSeconds) {
  const scene = createScene({ home: 0, away: 1, seed, halfSeconds, difficulty: 2, humanTeam: -1 });
  scene.control.team = scene.world.teams[0];
  return scene;
}

/** Plays the scene until `test(event, world)` holds for an event; returns that event or null. */
function playUntil(scene, test) {
  const w = scene.world;
  let found = null;
  for (let i = 0; i < LIMIT && !found; i += 1) {
    if (w.phase === 'halftime') w.startSecondHalf();
    if (w.phase === 'fulltime') break;
    advanceScene(scene, STEP, (e) => {
      if (!found && test(e, w)) found = e;
    });
  }
  return found;
}

function playFor(scene, seconds) {
  for (let t = 0; t < seconds; t += STEP * timeScale(scene)) advanceScene(scene, STEP * timeScale(scene));
}

function focusOn(x, y) {
  return { focusX: clamp(x, 14, PITCH.length - 14), focusY: PITCH.width / 2 + (y - PITCH.width / 2) * 0.3 };
}

export function stageShot(name) {
  if (name === 'play') {
    const scene = matchScene(11, 150);
    const shot = playUntil(scene, (e, w) => {
      if (e.type !== 'shot' || e.team !== 0 || w.teams[0].score + w.teams[1].score < 1) return false;
      const goalX = w.teams[0].dir > 0 ? PITCH.length : 0;
      return Math.abs(goalX - w.ball.x) < 24 && e.power > 0.55;
    });
    if (shot) scene.world.teams[0].controlled = shot.player;
    playFor(scene, 0.22);
    const w = scene.world;
    const goalX = w.teams[0].dir > 0 ? PITCH.length : 0;
    scene.view = 'close';
    return { scene, overlay: null, ...focusOn(w.ball.x + (goalX - w.ball.x) * 0.45, w.ball.y) };
  }
  if (name === 'goal') {
    const scene = matchScene(5, 150);
    const goal = playUntil(scene, (e) => e.type === 'goal' && e.team === 0);
    if (goal && goal.scorer) scene.world.teams[0].controlled = goal.scorer;
    playFor(scene, 1.25);
    const side = scene.world.goalSpot ? scene.world.goalSpot.side : 1;
    scene.view = 'close';
    return { scene, overlay: null, ...focusOn(side === 0 ? 14 : PITCH.length - 14, PITCH.width / 2) };
  }
  if (name === 'kickoff') {
    const scene = matchScene(5, 150);
    playUntil(scene, (e) => e.type === 'whistle' && e.kind === 'half');
    scene.world.startSecondHalf();
    playFor(scene, 0.6);
    scene.fx.ticker = { text: 'SECOND HALF', color: '#7ee8fa', life: 2 };
    scene.world.teams[0].controlled = scene.world.teams[0].players[9];
    scene.view = 'wide';
    return { scene, overlay: null, focusX: PITCH.length / 2, focusY: PITCH.width / 2 };
  }
  if (name === 'end') {
    const scene = matchScene(2, 150);
    playUntil(scene, () => false);
    playFor(scene, 0.5);
    scene.view = 'wide';
    return { scene, overlay: 'report', focusX: PITCH.length / 2, focusY: PITCH.width / 2 };
  }
  const scene = createScene({ home: 0, away: 1, seed: 3, humanTeam: -1 });
  scene.view = 'wide';
  scene.crowd.hum = 0.5;
  playFor(scene, 0.5);
  return { scene, overlay: 'title', menu: createMenuState(), focusX: PITCH.length / 2, focusY: PITCH.width / 2 };
}
