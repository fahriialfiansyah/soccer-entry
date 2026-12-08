// The playing surface and its markings, projected through the camera: mown stripes, touchlines
// and goal lines, halfway line and centre circle, both penalty areas with their arcs and spots,
// six-yard boxes, corner arcs, and the two goals with posts, crossbar and a net that bulges.
import { PITCH } from './config.js';
import { project } from './camera.js';

const L = PITCH.length;
const W = PITCH.width;

function path(ctx, cam, pts) {
  let started = false;
  for (const [x, y, z = 0] of pts) {
    const p = project(cam, x, y, z);
    if (!p) continue;
    if (started) ctx.lineTo(p.x, p.y);
    else {
      ctx.moveTo(p.x, p.y);
      started = true;
    }
  }
}

function quad(ctx, cam, x0, y0, x1, y1, fill) {
  ctx.beginPath();
  path(ctx, cam, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function arcPoints(cx, cy, r, a0, a1, n = 40) {
  const pts = [];
  for (let i = 0; i <= n; i += 1) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

/** Grass with mown stripes and a pool of floodlight in the middle. */
export function drawGrass(ctx, cam) {
  const bands = 18;
  for (let i = 0; i < bands; i += 1) {
    quad(ctx, cam, (L / bands) * i, -1.5, (L / bands) * (i + 1), W + 1.5, i % 2 === 0 ? '#2f8a45' : '#287b3c');
  }
  const c = project(cam, L / 2, W / 2, 0);
  if (c) {
    const r = c.s * 70;
    const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
    g.addColorStop(0, 'rgba(255,255,230,0.10)');
    g.addColorStop(1, 'rgba(0,0,20,0.18)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cam.width, cam.height);
  }
}

/** All the white lines. */
export function drawMarkings(ctx, cam) {
  const mid = project(cam, L / 2, W / 2, 0);
  ctx.strokeStyle = 'rgba(245,250,245,0.92)';
  ctx.lineWidth = Math.max(1.2, (mid ? mid.s : 10) * 0.13);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  path(ctx, cam, [[0, 0], [L, 0], [L, W], [0, W], [0, 0]]);
  path(ctx, cam, [[L / 2, 0], [L / 2, W]]);
  ctx.stroke();
  ctx.beginPath();
  path(ctx, cam, arcPoints(L / 2, W / 2, PITCH.circleRadius, 0, Math.PI * 2, 64));
  ctx.stroke();
  for (const side of [0, 1]) {
    const gx = side === 0 ? 0 : L;
    const s = side === 0 ? 1 : -1;
    ctx.beginPath();
    const by0 = W / 2 - PITCH.boxWidth / 2;
    const by1 = W / 2 + PITCH.boxWidth / 2;
    path(ctx, cam, [[gx, by0], [gx + s * PITCH.boxDepth, by0], [gx + s * PITCH.boxDepth, by1], [gx, by1]]);
    ctx.stroke();
    ctx.beginPath();
    const sy0 = W / 2 - PITCH.sixWidth / 2;
    const sy1 = W / 2 + PITCH.sixWidth / 2;
    path(ctx, cam, [[gx, sy0], [gx + s * PITCH.sixDepth, sy0], [gx + s * PITCH.sixDepth, sy1], [gx, sy1]]);
    ctx.stroke();
    // The arc at the top of the box: the part of a 9.15 m circle round the spot outside the area.
    const spotX = gx + s * PITCH.penaltySpot;
    const reach = Math.acos((PITCH.boxDepth - PITCH.penaltySpot) / PITCH.circleRadius);
    ctx.beginPath();
    if (side === 0) path(ctx, cam, arcPoints(spotX, W / 2, PITCH.circleRadius, -reach, reach, 24));
    else path(ctx, cam, arcPoints(spotX, W / 2, PITCH.circleRadius, Math.PI - reach, Math.PI + reach, 24));
    ctx.stroke();
    for (const cy of [0, W]) {
      ctx.beginPath();
      const a0 = side === 0 ? (cy === 0 ? 0 : -Math.PI / 2) : cy === 0 ? Math.PI / 2 : Math.PI;
      path(ctx, cam, arcPoints(gx, cy, PITCH.cornerRadius, a0, a0 + Math.PI / 2, 8));
      ctx.stroke();
    }
    dot(ctx, cam, spotX, W / 2);
  }
  dot(ctx, cam, L / 2, W / 2);
}

function dot(ctx, cam, x, y) {
  const p = project(cam, x, y, 0);
  if (!p) return;
  ctx.fillStyle = 'rgba(245,250,245,0.95)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, p.s * 0.22, p.s * 0.22 * cam.sin, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Corner flags, in the club colours of the side that defends that end. */
export function drawFlags(ctx, cam, colors) {
  for (const [x, y, c] of [[0, 0, colors[0]], [0, W, colors[0]], [L, 0, colors[1]], [L, W, colors[1]]]) {
    const b = project(cam, x, y, 0);
    const t = project(cam, x, y, 1.6);
    if (!b || !t) continue;
    ctx.strokeStyle = '#f2f2f2';
    ctx.lineWidth = Math.max(1, b.s * 0.06);
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(t.x, t.y);
    ctx.stroke();
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(t.x, t.y);
    ctx.lineTo(t.x + b.s * 0.55, t.y + b.s * 0.18);
    ctx.lineTo(t.x, t.y + b.s * 0.38);
    ctx.fill();
  }
}

/**
 * One goal. side 0 is at x = 0. `bulge` is { y, z, amount } when the net is stretched by a ball,
 * pushing the back of the net outward around that point.
 */
export function drawGoal(ctx, cam, side, bulge) {
  const gx = side === 0 ? 0 : L;
  const back = side === 0 ? -PITCH.goalDepth : L + PITCH.goalDepth;
  const y0 = W / 2 - PITCH.goalWidth / 2;
  const y1 = W / 2 + PITCH.goalWidth / 2;
  const h = PITCH.goalHeight;
  const out = side === 0 ? -1 : 1;
  const push = (y, z) => {
    if (!bulge || bulge.amount <= 0) return 0;
    const d2 = ((y - bulge.y) ** 2 + (z - bulge.z) ** 2) / 2.2;
    return out * bulge.amount * Math.exp(-d2);
  };
  const netTop = h * 0.82;
  // Net mesh: the back, both sides and the roof.
  ctx.strokeStyle = 'rgba(235,240,245,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let y = y0; y <= y1 + 0.01; y += 0.45) {
    path(ctx, cam, [[gx, y, h], [back + push(y, netTop), y, netTop], [back + push(y, netTop * 0.5), y, netTop * 0.5], [back + push(y, 0), y, 0]]);
  }
  for (let z = 0; z <= netTop + 0.01; z += 0.4) {
    const pts = [];
    for (let y = y0; y <= y1 + 0.01; y += 0.45) pts.push([back + push(y, z), y, z]);
    path(ctx, cam, pts);
  }
  for (const y of [y0, y1]) {
    for (let t = 0.2; t < 1; t += 0.2) path(ctx, cam, [[gx + (back - gx) * t, y, 0], [gx + (back - gx) * t, y, h - (h - netTop) * t]]);
  }
  ctx.stroke();
  // Frame
  const mid = project(cam, gx, W / 2, 0);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2, (mid ? mid.s : 10) * 0.14);
  ctx.lineCap = 'round';
  ctx.beginPath();
  path(ctx, cam, [[gx, y0, 0], [gx, y0, h], [gx, y1, h], [gx, y1, 0]]);
  ctx.stroke();
  ctx.lineWidth = Math.max(1, (mid ? mid.s : 10) * 0.05);
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  path(ctx, cam, [[gx, y0, h], [back, y0, netTop], [back, y0, 0]]);
  path(ctx, cam, [[gx, y1, h], [back, y1, netTop], [back, y1, 0]]);
  ctx.stroke();
  ctx.lineCap = 'butt';
}
