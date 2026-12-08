// One match on screen: the world, its crowd, effects, camera and the human controls, advanced
// together so every match event reaches the fans, the effects and the sound in the same step.
import { createCamera, followCamera, snapCamera } from './camera.js';
import { createControl } from './human-control.js';
import { createCrowd, crowdReact, updateCrowd } from './crowd.js';
import { createEffects, effectsReact, updateEffects } from './effects.js';
import { createMatch } from './match.js';

/** options as for createMatch. */
export function createScene(options) {
  const world = createMatch(options);
  const humanTeam = options.humanTeam >= 0 ? world.teams[options.humanTeam] : null;
  const cam = createCamera();
  snapCamera(cam, 'play', world.ball.x, world.ball.y);
  return {
    world,
    crowd: createCrowd(world.teams[0].club, world.teams[1].club),
    fx: createEffects(),
    cam,
    control: createControl(humanTeam),
    view: 'play',
  };
}

/** Slow motion for the moment the ball hits the net. */
export function timeScale(scene) {
  const w = scene.world;
  return w.phase === 'goal' && w.phaseTime < 1.1 ? 0.35 : 1;
}

/** Steps the match by dt and hands each event to `onEvent` as well as to the crowd and effects. */
export function advanceScene(scene, dt, onEvent) {
  const { world, crowd, fx } = scene;
  world.step(dt);
  for (const e of world.events) {
    crowdReact(crowd, e);
    effectsReact(fx, world, e);
    if (onEvent) onEvent(e);
  }
  world.events.length = 0;
  updateEffects(fx, world, dt);
  updateCrowd(crowd, world, dt);
}

/** Moves the camera after the ball (or pulls back to the wide view). */
export function aimCamera(scene, dt) {
  const { world, cam, fx } = scene;
  const b = world.ball;
  cam.shake = Math.max(cam.shake, fx.shake * 0.6);
  followCamera(cam, scene.view, b.x + b.vx * 0.35, b.y + b.vy * 0.2, dt);
}
