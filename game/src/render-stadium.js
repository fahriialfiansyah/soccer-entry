// Everything around the pitch: the night sky and floodlight glow, the concrete tiers of the three
// stands, the fans in them (with their jumps, raised arms and camera flashes), and the
// advertising boards along the far touchline and behind the goals.
import { PITCH } from './config.js';
import { project } from './camera.js';
import { fanPose } from './crowd.js';

const BOARDS = ['TURFSTORM', 'LUMEN TYRES', 'PIXEL OATS', 'NORTHWIND AIR', 'GOODBREW', 'KESTREL BANK', 'VOLTA RADIO', 'MOSSLINE'];
const BOARD_COLORS = [['#0d3b66', '#f4d35e'], ['#1b998b', '#ffffff'], ['#e2672b', '#ffffff'], ['#22223b', '#9ae6b4'], ['#6a0572', '#ffe066'], ['#14213d', '#fca311'], ['#d7263d', '#ffffff'], ['#2d6a4f', '#d8f3dc']];

function poly(ctx, cam, points, fill) {
  ctx.beginPath();
  let started = false;
  for (const [x, y, z] of points) {
    const p = project(cam, x, y, z);
    if (!p) continue;
    if (started) ctx.lineTo(p.x, p.y);
    else {
      ctx.moveTo(p.x, p.y);
      started = true;
    }
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Night sky, floodlight towers and their haze. */
export function drawSky(ctx, cam) {
  const g = ctx.createLinearGradient(0, 0, 0, cam.height);
  g.addColorStop(0, '#050913');
  g.addColorStop(0.45, '#0d1830');
  g.addColorStop(1, '#0b1322');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cam.width, cam.height);
  for (const [x, y] of [[-14, -34], [PITCH.length + 14, -34]]) {
    const base = project(cam, x, y, 0);
    const top = project(cam, x, y, 42);
    if (!base || !top) continue;
    ctx.strokeStyle = '#1f2a3d';
    ctx.lineWidth = Math.max(2, top.s * 0.9);
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(top.x, top.y);
    ctx.stroke();
    const glow = ctx.createRadialGradient(top.x, top.y, 0, top.x, top.y, top.s * 26);
    glow.addColorStop(0, 'rgba(255,250,225,0.95)');
    glow.addColorStop(0.08, 'rgba(255,245,210,0.55)');
    glow.addColorStop(0.4, 'rgba(160,190,255,0.10)');
    glow.addColorStop(1, 'rgba(120,150,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(top.x - top.s * 26, top.y - top.s * 26, top.s * 52, top.s * 52);
    ctx.fillStyle = '#fffbe8';
    for (let i = -2; i <= 2; i += 1) for (let j = 0; j < 2; j += 1) ctx.fillRect(top.x + i * top.s * 0.9 - top.s * 0.35, top.y + j * top.s * 0.9 - top.s * 0.9, top.s * 0.7, top.s * 0.7);
  }
}

/** The stand structures: tiers, back walls and roofs, drawn before the fans that sit in them. */
export function drawStands(ctx, cam) {
  const L = PITCH.length;
  const W = PITCH.width;
  // Main stand
  poly(ctx, cam, [[-10, -4.5, 0], [L + 10, -4.5, 0], [L + 10, -23.5, 12.5], [-10, -23.5, 12.5]], '#2a3243');
  poly(ctx, cam, [[-10, -23.5, 12.5], [L + 10, -23.5, 12.5], [L + 10, -24, 19], [-10, -24, 19]], '#161c28');
  poly(ctx, cam, [[-12, -27, 19], [L + 12, -27, 19], [L + 12, -12, 21], [-12, -12, 21]], '#0f141d');
  // End stands
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -5 : L + 5;
    const x1 = s < 0 ? -19.5 : L + 19.5;
    poly(ctx, cam, [[x0, -4.5, 0], [x0, W + 6, 0], [x1, W + 6, 9.8], [x1, -4.5, 9.8]], '#262d3c');
    poly(ctx, cam, [[x1, -4.5, 9.8], [x1, W + 6, 9.8], [x1, W + 6, 15], [x1, -4.5, 15]], '#141a25');
  }
  // Track and the grass beyond the lines
  poly(ctx, cam, [[-5, -4.5, 0], [L + 5, -4.5, 0], [L + 5, W + 7, 0], [-5, W + 7, 0]], '#1d5e34');
}

/** Every fan: a shirt, a head, maybe a scarf or raised arms; flashes pop on a goal. */
export function drawFans(ctx, cam, crowd) {
  const flashSet = new Set();
  for (const f of crowd.flashes) if (f.life > 0 && f.life < 0.12) flashSet.add(f.index);
  for (let i = 0; i < crowd.fans.length; i += 1) {
    const fan = crowd.fans[i];
    if (fan.empty) continue;
    const pose = fanPose(crowd, fan);
    const p = project(cam, fan.x, fan.y, fan.z + pose.lift);
    if (!p || p.x < -20 || p.x > cam.width + 20 || p.y < -20 || p.y > cam.height + 20) continue;
    const s = p.s;
    const w = s * 0.5;
    const h = s * 0.55;
    ctx.fillStyle = fan.shirt;
    ctx.fillRect(p.x - w / 2, p.y - h, w, h);
    if (pose.arms) {
      ctx.fillRect(p.x - w * 0.62, p.y - h * 1.9, w * 0.2, h);
      ctx.fillRect(p.x + w * 0.42, p.y - h * 1.9, w * 0.2, h);
      if (fan.scarf) {
        ctx.fillStyle = crowd.fans[i].side === 0 ? '#ffffff' : '#111111';
        ctx.fillRect(p.x - w * 0.9, p.y - h * 2.05, w * 1.8, h * 0.28);
      }
    }
    ctx.fillStyle = fan.skin;
    ctx.fillRect(p.x - w * 0.28, p.y - h * 1.5, w * 0.56, h * 0.5);
    if (flashSet.has(i)) {
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      ctx.arc(p.x, p.y - h, Math.min(6, s * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function board(ctx, cam, x0, y0, x1, y1, index) {
  const a0 = project(cam, x0, y0, 0);
  const a1 = project(cam, x1, y1, 0);
  const b1 = project(cam, x1, y1, 0.9);
  const b0 = project(cam, x0, y0, 0.9);
  if (!a0 || !a1 || !b0 || !b1) return;
  const [bg, fg] = BOARD_COLORS[index % BOARD_COLORS.length];
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(a0.x, a0.y);
  ctx.lineTo(a1.x, a1.y);
  ctx.lineTo(b1.x, b1.y);
  ctx.lineTo(b0.x, b0.y);
  ctx.closePath();
  ctx.fill();
  const cx = (a0.x + a1.x + b0.x + b1.x) / 4;
  const cy = (a0.y + a1.y + b0.y + b1.y) / 4;
  const h = Math.abs(a0.y - b0.y);
  const w = Math.abs(a1.x - a0.x);
  if (h < 4 || w < 10) return;
  ctx.fillStyle = fg;
  ctx.font = `800 ${Math.floor(h * 0.62)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(BOARDS[index % BOARDS.length], cx, cy + h * 0.04, w * 0.92);
}

/** Advertising boards: a row along the far touchline and one behind each goal. */
export function drawBoards(ctx, cam) {
  const L = PITCH.length;
  let index = 0;
  for (let x = -3; x < L + 3; x += 9) board(ctx, cam, x, -3, Math.min(x + 8.8, L + 3), -3, index++);
  for (const gx of [-3.6, L + 3.6]) {
    for (let y = -2; y < PITCH.width + 2; y += 9) board(ctx, cam, gx, y, gx, Math.min(y + 8.8, PITCH.width + 2), index++);
  }
}
