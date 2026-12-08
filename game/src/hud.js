// The broadcast overlay: scoreboard with clock and half, the event ticker, the controlled
// player's card with stamina, the tactic switch, the crowd noise meter, the radar of the whole
// pitch, the power gauge over a player winding up a kick, the ring under the controlled player and
// the GOAL banner.
import { PITCH, TACTICS } from './config.js';
import { project } from './camera.js';
import { crowdNoise } from './crowd.js';

export function hudUnit(cam) {
  return Math.min(cam.width / 1280, cam.height / 720);
}

function panel(ctx, x, y, w, h, r, fill) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, "Segoe UI", sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

/** Score, clubs and the match clock, top left. */
export function drawScoreboard(ctx, cam, world) {
  const u = hudUnit(cam);
  const x = 22 * u;
  const y = 18 * u;
  const h = 50 * u;
  const [home, away] = world.teams;
  panel(ctx, x, y, 476 * u, h, 10 * u, 'rgba(8,14,26,0.88)');
  // Club colour chips
  for (const [team, cx] of [[home, x + 10 * u], [away, x + 262 * u]]) {
    panel(ctx, cx, y + 9 * u, 14 * u, 32 * u, 3 * u, team.club.shirt);
    ctx.fillStyle = team.club.trim;
    ctx.fillRect(cx, y + 30 * u, 14 * u, 11 * u);
    text(ctx, team.club.code, cx + 22 * u, y + h / 2, 24 * u, '#f4f7fb');
  }
  panel(ctx, x + 108 * u, y + 7 * u, 122 * u, 36 * u, 6 * u, '#f4f7fb');
  text(ctx, `${home.score}`, x + 142 * u, y + h / 2 + 1 * u, 30 * u, '#0b1220', 'center', 900);
  text(ctx, '-', x + 169 * u, y + h / 2, 24 * u, '#0b1220', 'center', 900);
  text(ctx, `${away.score}`, x + 196 * u, y + h / 2 + 1 * u, 30 * u, '#0b1220', 'center', 900);
  panel(ctx, x + 368 * u, y + 7 * u, 100 * u, 36 * u, 6 * u, '#12c2a5');
  text(ctx, world.clockText(), x + 418 * u, y + h / 2 + 1 * u, 25 * u, '#04121a', 'center', 900);
  const half = world.phase === 'fulltime' ? 'FULL TIME' : world.phase === 'halftime' ? 'HALF TIME' : world.half === 1 ? '1ST HALF' : '2ND HALF';
  const extra = world.clock >= world.halfSeconds && world.phase !== 'fulltime' && world.phase !== 'halftime' ? ' · +STOPPAGE' : '';
  panel(ctx, x, y + h + 4 * u, 220 * u, 22 * u, 5 * u, 'rgba(8,14,26,0.78)');
  text(ctx, half + extra, x + 10 * u, y + h + 15 * u, 13 * u, '#9fe8da', 'left', 800);
}

/** The latest event, in a strip under the scoreboard. */
export function drawTicker(ctx, cam, fx) {
  if (!fx.ticker) return;
  const u = hudUnit(cam);
  const alpha = Math.min(1, fx.ticker.life * 2);
  ctx.globalAlpha = alpha;
  const x = cam.width / 2;
  const y = 40 * u;
  ctx.font = `900 ${26 * u}px system-ui, sans-serif`;
  const w = ctx.measureText(fx.ticker.text).width + 44 * u;
  panel(ctx, x - w / 2, y - 21 * u, w, 42 * u, 21 * u, 'rgba(8,14,26,0.82)');
  text(ctx, fx.ticker.text, x, y + 1 * u, 26 * u, fx.ticker.color, 'center', 900);
  ctx.globalAlpha = 1;
}

/** Bottom left: who you control, their stamina, and the team tactic picked with keys 1-3. */
export function drawPlayerCard(ctx, cam, world, team) {
  if (!team) return;
  const u = hudUnit(cam);
  const p = team.controlled;
  const x = 22 * u;
  const y = cam.height - 112 * u;
  panel(ctx, x, y, 330 * u, 92 * u, 10 * u, 'rgba(8,14,26,0.86)');
  if (p) {
    panel(ctx, x + 10 * u, y + 10 * u, 46 * u, 46 * u, 8 * u, team.club.shirt);
    text(ctx, String(p.number), x + 33 * u, y + 34 * u, 26 * u, team.club.number, 'center', 900);
    text(ctx, `${p.first} ${p.name}`.toUpperCase(), x + 66 * u, y + 22 * u, 17 * u, '#f4f7fb');
    text(ctx, p.sprint ? 'SPRINTING' : 'STAMINA', x + 66 * u, y + 42 * u, 11 * u, p.sprint ? '#ffd166' : '#8aa0b8', 'left', 700);
    const barX = x + 140 * u;
    panel(ctx, barX, y + 36 * u, 178 * u, 12 * u, 6 * u, '#1e2a3d');
    const st = p.stamina;
    const color = st > 0.6 ? '#38d39f' : st > 0.35 ? '#ffd166' : '#ff5d73';
    panel(ctx, barX, y + 36 * u, Math.max(12 * u, 178 * u * st), 12 * u, 6 * u, color);
  }
  for (let i = 0; i < TACTICS.length; i += 1) {
    const on = team.tacticIndex === i;
    const tx = x + 10 * u + i * 106 * u;
    panel(ctx, tx, y + 62 * u, 100 * u, 22 * u, 5 * u, on ? '#12c2a5' : '#1e2a3d');
    text(ctx, `${i + 1} ${TACTICS[i].name.toUpperCase()}`, tx + 50 * u, y + 73 * u, 11 * u, on ? '#04121a' : '#a9b8cc', 'center', 800);
  }
}

/** Top right: the crowd's noise as a row of rising bars. */
export function drawCrowdMeter(ctx, cam, crowd) {
  const u = hudUnit(cam);
  const w = 200 * u;
  const x = cam.width - w - 22 * u;
  const y = 18 * u;
  panel(ctx, x, y, w, 50 * u, 10 * u, 'rgba(8,14,26,0.86)');
  text(ctx, 'CROWD', x + 12 * u, y + 25 * u, 13 * u, '#8aa0b8', 'left', 800);
  const level = crowdNoise(crowd);
  const bars = 12;
  for (let i = 0; i < bars; i += 1) {
    const on = i / bars < level;
    const bh = (8 + i * 2.2) * u;
    ctx.fillStyle = on ? (i > 8 ? '#ff5d73' : i > 5 ? '#ffd166' : '#38d39f') : '#1e2a3d';
    ctx.fillRect(x + 76 * u + i * 10 * u, y + 40 * u - bh, 7 * u, bh);
  }
}

/** Bottom right: the whole pitch from above, every player, the ball and what the camera sees. */
export function drawRadar(ctx, cam, world) {
  const u = hudUnit(cam);
  const w = 236 * u;
  const h = (w * PITCH.width) / PITCH.length;
  const x = cam.width - w - 22 * u;
  const y = cam.height - h - 22 * u;
  panel(ctx, x - 8 * u, y - 8 * u, w + 16 * u, h + 16 * u, 10 * u, 'rgba(8,14,26,0.86)');
  ctx.fillStyle = '#1f6b37';
  ctx.fillRect(x, y, w, h);
  const sx = (v) => x + (v / PITCH.length) * w;
  const sy = (v) => y + (v / PITCH.width) * h;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  ctx.beginPath();
  ctx.moveTo(sx(PITCH.length / 2), y);
  ctx.lineTo(sx(PITCH.length / 2), y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(sx(PITCH.length / 2), sy(PITCH.width / 2), (PITCH.circleRadius / PITCH.length) * w, 0, Math.PI * 2);
  ctx.stroke();
  for (const gx of [0, PITCH.length]) {
    const bx = gx === 0 ? sx(0) : sx(PITCH.length - PITCH.boxDepth);
    ctx.strokeRect(bx, sy(PITCH.width / 2 - PITCH.boxWidth / 2), (PITCH.boxDepth / PITCH.length) * w, (PITCH.boxWidth / PITCH.width) * h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(gx === 0 ? x - 4 * u : x + w, sy(PITCH.width / 2 - PITCH.goalWidth / 2), 4 * u, (PITCH.goalWidth / PITCH.width) * h);
  }
  for (const team of world.teams) {
    for (const p of team.players) {
      ctx.fillStyle = p.role === 'GK' ? team.club.keeper : team.club.shirt;
      ctx.strokeStyle = team.club.trim;
      ctx.lineWidth = 1.2 * u;
      ctx.beginPath();
      ctx.arc(sx(p.x), sy(p.y), (team.controlled === p ? 5 : 3.6) * u, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  const b = world.ball;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(sx(b.x), sy(b.y), 3.4 * u, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#000';
  ctx.stroke();
}

/** A glowing ring under the player you control, a marker over his head, and the aim. */
export function drawControlMarker(ctx, cam, world, control) {
  const team = control.team;
  const p = team && team.controlled;
  if (!p) return;
  const foot = project(cam, p.x, p.y, 0);
  if (!foot) return;
  ctx.strokeStyle = '#ffe14d';
  ctx.lineWidth = Math.max(2, foot.s * 0.12);
  ctx.beginPath();
  ctx.ellipse(foot.x, foot.y, foot.s * 0.85, foot.s * 0.85 * cam.sin * 0.8, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (control.aim && world.ball.owner === p) {
    const tip = project(cam, p.x + control.aim.x * 3.2, p.y + control.aim.y * 3.2, 0);
    if (tip) {
      ctx.strokeStyle = 'rgba(255,225,77,0.85)';
      ctx.lineWidth = Math.max(2, foot.s * 0.1);
      ctx.beginPath();
      ctx.moveTo(foot.x, foot.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
    }
  }
  if (control.receiver) {
    const r = project(cam, control.receiver.x, control.receiver.y, 0);
    if (r) {
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = 'rgba(126,232,250,0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.s * 0.8, r.s * 0.8 * cam.sin * 0.8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

/** Above-head marker and the power gauge while a kick is being wound up. */
export function drawPowerGauge(ctx, cam, world, control) {
  const team = control.team;
  const p = team && team.controlled;
  if (!p) return;
  const head = project(cam, p.x, p.y, 2.75);
  if (!head) return;
  const u = hudUnit(cam);
  ctx.fillStyle = '#ffe14d';
  ctx.beginPath();
  ctx.moveTo(head.x - 7 * u, head.y - 10 * u);
  ctx.lineTo(head.x + 7 * u, head.y - 10 * u);
  ctx.lineTo(head.x, head.y);
  ctx.fill();
  const charge = control.charge;
  if (!charge) return;
  const w = 74 * u;
  const x = head.x - w / 2;
  const y = head.y - 30 * u;
  panel(ctx, x - 3 * u, y - 3 * u, w + 6 * u, 16 * u, 4 * u, 'rgba(8,14,26,0.9)');
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, '#38d39f');
  g.addColorStop(0.65, '#ffd166');
  g.addColorStop(1, '#ff5d73');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w * charge.power, 10 * u);
  text(ctx, charge.kind.toUpperCase(), head.x, y - 12 * u, 12 * u, '#ffffff', 'center', 900);
}

/** GOAL! across the middle with the scorer and minute. */
export function drawBanner(ctx, cam, world, fx) {
  const b = fx.banner;
  if (!b || b.kind !== 'goal') return;
  const u = hudUnit(cam);
  const club = world.teams[b.team].club;
  const t = 4 - b.life;
  const grow = Math.min(1, t * 3);
  const cy = cam.height * 0.27;
  ctx.globalAlpha = Math.min(1, b.life * 1.5);
  ctx.fillStyle = 'rgba(6,10,20,0.78)';
  ctx.fillRect(0, cy - 70 * u * grow, cam.width, 140 * u * grow);
  ctx.fillStyle = club.shirt;
  ctx.fillRect(0, cy - 70 * u * grow, cam.width, 6 * u);
  ctx.fillStyle = club.trim;
  ctx.fillRect(0, cy + 70 * u * grow - 6 * u, cam.width, 6 * u);
  if (grow >= 1) {
    ctx.save();
    ctx.shadowColor = club.shirt;
    ctx.shadowBlur = 24 * u;
    text(ctx, 'GOAL!', cam.width / 2, cy - 14 * u, 92 * u, '#ffffff', 'center', 900);
    ctx.restore();
    const last = world.scorers[world.scorers.length - 1];
    const who = last ? `${last.own ? 'OWN GOAL · ' : ''}#${last.number} ${last.name.toUpperCase()} ${last.minute}'  ·  ${club.name.toUpperCase()}` : club.name;
    text(ctx, who, cam.width / 2, cy + 46 * u, 22 * u, '#ffe28a', 'center', 800);
  }
  ctx.globalAlpha = 1;
}
