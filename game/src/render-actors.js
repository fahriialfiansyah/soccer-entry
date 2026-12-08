// The players and the ball, painted far to near: floodlight shadows, legs that stride with the
// run, kit colours with trim and a shirt number, goalkeepers in their own colour, slides, dives
// and celebrations; the ball with its spinning panels, a shadow that shrinks as it rises and a
// streak behind it at speed.
import { BALL } from './config.js';
import { project } from './camera.js';

/** Players are drawn a little larger than life so kits and numbers read on a wide camera. */
const FIGURE = 1.3;

function kitFor(p) {
  const club = p.team.club;
  if (p.role === 'GK') return { shirt: club.keeper, trim: '#1a1a1a', shorts: '#1a1a1a', socks: club.keeper, number: '#1a1a1a' };
  return club;
}

function shadow(ctx, cam, x, y, r, alpha) {
  const p = project(cam, x, y, 0);
  if (!p) return;
  ctx.fillStyle = `rgba(0,10,0,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, r * p.s, r * p.s * cam.sin * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Shadows first, under everyone: two faint ones cast by the towers and a dark one underfoot. */
export function drawShadows(ctx, cam, world) {
  for (const p of world.allPlayers()) {
    shadow(ctx, cam, p.x - 0.5, p.y - 0.35, 0.55 * FIGURE, 0.13);
    shadow(ctx, cam, p.x + 0.5, p.y - 0.35, 0.55 * FIGURE, 0.13);
    shadow(ctx, cam, p.x, p.y, 0.42 * FIGURE, 0.32);
  }
  const b = world.ball;
  const r = BALL.drawRadius * (1.1 - Math.min(0.6, b.z / 12));
  shadow(ctx, cam, b.x, b.y, r, 0.45 - Math.min(0.3, b.z / 20));
}

function limb(ctx, a, b, width, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

/** One player standing, running or celebrating. */
function drawUpright(ctx, cam, p, time) {
  const kit = kitFor(p);
  const foot = project(cam, p.x, p.y, 0);
  if (!foot) return;
  const s = foot.s * FIGURE;
  const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
  const swing = Math.min(1, speed / 7) * 0.32;
  const phase = p.stride * 2.4;
  const cx = foot.x;
  const hipY = foot.y - s * 0.92;
  const shoulderY = foot.y - s * 1.45;
  const headY = foot.y - s * 1.66;
  // Stride shown sideways on screen: forward/back along the facing direction's screen x part.
  const fx = Math.cos(p.facing);
  const lean = Math.sign(fx) * swing * s * 0.25;
  const legA = Math.sin(phase) * swing * s;
  const legB = -legA;
  const lift = (v) => Math.max(0, v) * 0.25;
  ctx.lineCap = 'round';
  for (const [off, back] of [[legB, true], [legA, false]]) {
    const knee = { x: cx + off * 0.55 * (fx === 0 ? 1 : Math.sign(fx)) + (back ? -s * 0.06 : s * 0.06), y: hipY + s * 0.42 - lift(off) * 0.5 };
    const ankle = { x: cx + off * Math.sign(fx || 1) + (back ? -s * 0.08 : s * 0.08), y: foot.y - s * 0.06 - lift(off) };
    limb(ctx, { x: cx + (back ? -s * 0.09 : s * 0.09), y: hipY }, knee, s * 0.16, kit.shorts === kit.shirt ? '#e9c7a8' : '#d9b08c');
    limb(ctx, knee, ankle, s * 0.14, kit.socks);
    limb(ctx, ankle, { x: ankle.x + Math.sign(fx || 1) * s * 0.09, y: ankle.y + s * 0.02 }, s * 0.12, '#111');
  }
  // Shorts
  ctx.fillStyle = kit.shorts;
  ctx.fillRect(cx - s * 0.22 + lean, hipY - s * 0.06, s * 0.44, s * 0.22);
  const celebrating = p.state === 'celebrate';
  // Arms swing against the legs, or go up in celebration.
  for (const side of [-1, 1]) {
    const shoulder = { x: cx + side * s * 0.25 + lean, y: shoulderY + s * 0.04 };
    const hand = celebrating
      ? { x: cx + side * s * 0.42, y: shoulderY - s * 0.5 }
      : { x: cx + side * s * 0.3 - Math.sin(phase) * swing * s * 0.6 * side, y: shoulderY + s * 0.45 };
    limb(ctx, shoulder, hand, s * 0.12, kit.shirt);
    ctx.fillStyle = '#d9b08c';
    ctx.beginPath();
    ctx.arc(hand.x, hand.y, s * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }
  // Shirt with trim panels down the sides
  ctx.fillStyle = kit.shirt;
  roundRect(ctx, cx - s * 0.27 + lean, shoulderY - s * 0.04, s * 0.54, hipY - shoulderY + s * 0.1, s * 0.08);
  ctx.fill();
  ctx.fillStyle = kit.trim;
  ctx.fillRect(cx - s * 0.27 + lean, shoulderY + s * 0.02, s * 0.07, hipY - shoulderY);
  ctx.fillRect(cx + s * 0.2 + lean, shoulderY + s * 0.02, s * 0.07, hipY - shoulderY);
  // Facing away from the camera shows the number; facing it shows a crest.
  const away = Math.sin(p.facing) < 0.2;
  if (away && s > 9) {
    ctx.fillStyle = kit.number;
    ctx.font = `800 ${Math.round(s * 0.34)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), cx + lean, (shoulderY + hipY) / 2 + s * 0.02);
  } else {
    ctx.fillStyle = kit.trim;
    ctx.fillRect(cx - s * 0.13 + lean, shoulderY + s * 0.1, s * 0.08, s * 0.09);
  }
  // Head and hair
  ctx.fillStyle = '#d9b08c';
  ctx.beginPath();
  ctx.arc(cx + lean * 1.2, headY, s * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.number % 3 === 0 ? '#2b1a10' : p.number % 3 === 1 ? '#5a3a1e' : '#151515';
  ctx.beginPath();
  ctx.arc(cx + lean * 1.2, headY - s * 0.03, s * 0.13, Math.PI, Math.PI * 2);
  ctx.fill();
}

/** A player low to the ground: sliding, diving or knocked down. */
function drawLow(ctx, cam, p) {
  const kit = kitFor(p);
  const diving = p.state === 'dive';
  const z = diving ? 0.75 * Math.max(0, Math.sin(Math.min(1, p.stateTime / 0.7) * Math.PI)) + 0.2 : 0.2;
  const dirX = diving ? 0 : Math.cos(p.facing);
  const dirY = diving ? p.diveDir : Math.sin(p.facing);
  const head = project(cam, p.x + dirX * 0.85 * FIGURE, p.y + dirY * 0.85 * FIGURE, z + 0.1);
  const feet = project(cam, p.x - dirX * 0.85 * FIGURE, p.y - dirY * 0.85 * FIGURE, z);
  const mid = project(cam, p.x, p.y, z + 0.1);
  if (!head || !feet || !mid) return;
  const s = mid.s * FIGURE;
  ctx.lineCap = 'round';
  limb(ctx, mid, feet, s * 0.3, kit.shorts);
  limb(ctx, { x: (mid.x + feet.x * 2) / 3, y: (mid.y + feet.y * 2) / 3 }, feet, s * 0.15, kit.socks);
  limb(ctx, mid, head, s * 0.46, kit.shirt);
  if (diving) {
    limb(ctx, head, { x: head.x + (head.x - mid.x) * 0.6, y: head.y - s * 0.15 }, s * 0.13, kit.shirt);
  }
  ctx.fillStyle = '#d9b08c';
  ctx.beginPath();
  ctx.arc(head.x, head.y - s * 0.05, s * 0.14, 0, Math.PI * 2);
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** The ball: a white sphere with dark panels turning as it rolls, and a streak at speed. */
function drawBall(ctx, cam, ball, trail) {
  if (trail.length > 1) {
    for (let i = 1; i < trail.length; i += 1) {
      const a = project(cam, trail[i - 1].x, trail[i - 1].y, trail[i - 1].z + BALL.drawRadius);
      const b = project(cam, trail[i].x, trail[i].y, trail[i].z + BALL.drawRadius);
      if (!a || !b) continue;
      ctx.strokeStyle = `rgba(255,255,240,${(i / trail.length) * 0.5})`;
      ctx.lineWidth = b.s * BALL.drawRadius * 1.6 * (i / trail.length);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  const p = project(cam, ball.x, ball.y, ball.z + BALL.drawRadius);
  if (!p) return;
  const r = Math.max(3, p.s * BALL.drawRadius);
  const g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.7, '#e9eef2');
  g.addColorStop(1, '#9aa5ad');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d2733';
  for (let i = 0; i < 3; i += 1) {
    const a = ball.roll + (i * Math.PI * 2) / 3;
    const ox = Math.cos(a) * r * 0.5;
    const oy = Math.sin(a * 0.7) * r * 0.45;
    if (Math.cos(a) * 0.5 + 0.5 < 0.15) continue;
    ctx.beginPath();
    ctx.arc(p.x + ox, p.y + oy, r * 0.26, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(10,15,20,0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.stroke();
}

/** Every player and the ball, sorted so nearer things cover farther ones. */
export function drawActors(ctx, cam, world, trail, time) {
  const items = world.allPlayers().map((p) => ({ y: p.y, p }));
  items.push({ y: world.ball.y + 0.01, ball: true });
  items.sort((a, b) => a.y - b.y);
  for (const item of items) {
    if (item.ball) drawBall(ctx, cam, world.ball, trail);
    else if (item.p.state === 'slide' || item.p.state === 'dive' || item.p.state === 'down') drawLow(ctx, cam, item.p);
    else drawUpright(ctx, cam, item.p, time);
  }
}
