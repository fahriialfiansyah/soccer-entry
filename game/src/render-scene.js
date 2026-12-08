// Paints one frame of a scene in layer order: sky and stands, fans, boards, grass and lines,
// goals, shadows, the control ring, players and ball, particles, then the broadcast overlay.
import { drawBoards, drawFans, drawSky, drawStands } from './render-stadium.js';
import { drawFlags, drawGoal, drawGrass, drawMarkings } from './render-pitch.js';
import { drawActors, drawShadows } from './render-actors.js';
import { drawParticles } from './effects.js';
import { drawBanner, drawControlMarker, drawCrowdMeter, drawPlayerCard, drawPowerGauge, drawRadar, drawScoreboard, drawTicker } from './hud.js';

/** hud: 'full' for play, 'none' behind menus. */
export function drawScene(ctx, scene, hud = 'full') {
  const { world, cam, crowd, fx, control } = scene;
  drawSky(ctx, cam);
  drawStands(ctx, cam);
  drawFans(ctx, cam, crowd);
  drawBoards(ctx, cam);
  drawGrass(ctx, cam);
  drawMarkings(ctx, cam);
  const bulge = (side) => (fx.bulge && fx.bulge.side === side ? fx.bulge : null);
  drawGoal(ctx, cam, 0, bulge(0));
  drawGoal(ctx, cam, 1, bulge(1));
  drawFlags(ctx, cam, [world.teams.find((t) => t.dir > 0).club.trim, world.teams.find((t) => t.dir < 0).club.trim]);
  drawShadows(ctx, cam, world);
  if (hud === 'full') drawControlMarker(ctx, cam, world, control);
  drawActors(ctx, cam, world, fx.trail, crowd.time);
  drawParticles(ctx, cam, fx);
  if (hud !== 'full') return;
  if (control.team) drawPowerGauge(ctx, cam, world, control);
  drawScoreboard(ctx, cam, world);
  drawCrowdMeter(ctx, cam, crowd);
  drawTicker(ctx, cam, fx);
  drawPlayerCard(ctx, cam, world, control.team);
  drawRadar(ctx, cam, world);
  drawBanner(ctx, cam, world, fx);
}
