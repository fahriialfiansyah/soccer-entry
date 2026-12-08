// Full-screen panels drawn over the stadium: the title screen with club, length and difficulty
// pickers, the pause screen with the controls, and the half-time / full-time report with the
// scorers and the match statistics. Each returns the clickable areas it drew.
import { CLUBS } from './clubs.js';
import { DIFFICULTY, MATCH } from './config.js';
import { hudUnit } from './hud.js';

export const CONTROLS = [
  ['WASD / Arrows', 'Run'],
  ['Shift', 'Sprint (uses stamina)'],
  ['Mouse', 'Aim passes and shots'],
  ['J / Left click', 'Pass (hold = harder) · Tackle'],
  ['K / Right click', 'Shoot (hold = rises) · Slide'],
  ['L / Space', 'Through ball · Lob (hold)'],
  ['E', 'Switch player'],
  ['Q (hold)', 'Teammate presses the ball'],
  ['1 / 2 / 3', 'Deep Block · Balanced · High Press'],
  ['P / Esc', 'Pause    M  Mute'],
];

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

/** A little shirt in a club's kit, for the pickers and reports. */
export function drawShirt(ctx, cx, cy, size, club) {
  const s = size;
  ctx.fillStyle = club.shirt;
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.3, cy - s * 0.5);
  ctx.lineTo(cx - s * 0.12, cy - s * 0.5);
  ctx.quadraticCurveTo(cx, cy - s * 0.38, cx + s * 0.12, cy - s * 0.5);
  ctx.lineTo(cx + s * 0.3, cy - s * 0.5);
  ctx.lineTo(cx + s * 0.55, cy - s * 0.22);
  ctx.lineTo(cx + s * 0.4, cy - s * 0.06);
  ctx.lineTo(cx + s * 0.3, cy - s * 0.16);
  ctx.lineTo(cx + s * 0.3, cy + s * 0.5);
  ctx.lineTo(cx - s * 0.3, cy + s * 0.5);
  ctx.lineTo(cx - s * 0.3, cy - s * 0.16);
  ctx.lineTo(cx - s * 0.4, cy - s * 0.06);
  ctx.lineTo(cx - s * 0.55, cy - s * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = club.trim;
  ctx.fillRect(cx - s * 0.3, cy - s * 0.05, s * 0.6, s * 0.12);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = Math.max(1, s * 0.03);
  ctx.stroke();
}

export function createMenuState() {
  return { row: 4, home: 0, away: 1, length: MATCH.halfDefault, difficulty: 1 };
}

/** The game's name, with its turf-and-lightning wordmark. */
export function drawLogo(ctx, x, y, u) {
  ctx.save();
  ctx.shadowColor = 'rgba(18,194,165,0.8)';
  ctx.shadowBlur = 30 * u;
  text(ctx, 'TURFSTORM', x, y, 84 * u, '#f4f7fb', 'left', 900);
  ctx.restore();
  ctx.fillStyle = '#ffe14d';
  ctx.beginPath();
  const bx = x + 470 * u;
  ctx.moveTo(bx, y - 44 * u);
  ctx.lineTo(bx - 24 * u, y + 4 * u);
  ctx.lineTo(bx - 6 * u, y + 2 * u);
  ctx.lineTo(bx - 18 * u, y + 40 * u);
  ctx.lineTo(bx + 18 * u, y - 10 * u);
  ctx.lineTo(bx - 1 * u, y - 8 * u);
  ctx.lineTo(bx + 12 * u, y - 44 * u);
  ctx.closePath();
  ctx.fill();
  text(ctx, 'FLOODLIT ELEVEN-A-SIDE FOOTBALL', x + 4 * u, y + 52 * u, 18 * u, '#12c2a5', 'left', 800);
}

/** Title screen: pick clubs, match length and difficulty, then kick off. */
export function drawTitle(ctx, cam, menu, time) {
  const u = hudUnit(cam);
  const areas = [];
  const g = ctx.createLinearGradient(0, 0, cam.width * 0.62, 0);
  g.addColorStop(0, 'rgba(5,9,19,0.95)');
  g.addColorStop(0.75, 'rgba(5,9,19,0.82)');
  g.addColorStop(1, 'rgba(5,9,19,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cam.width * 0.62, cam.height);
  const x = 48 * u;
  drawLogo(ctx, x, 86 * u, u);

  const rows = [
    ['HOME', CLUBS[menu.home].name, 'home'],
    ['AWAY', CLUBS[menu.away].name, 'away'],
    ['HALF LENGTH', `${MATCH.halfOptions[menu.length] / 60} min real time`, 'length'],
    ['DIFFICULTY', DIFFICULTY[menu.difficulty].name, 'difficulty'],
  ];
  let y = 190 * u;
  rows.forEach(([label, value, id], i) => {
    const on = menu.row === i;
    panel(ctx, x, y, 430 * u, 52 * u, 10 * u, on ? 'rgba(18,194,165,0.24)' : 'rgba(20,30,48,0.85)');
    if (on) {
      ctx.strokeStyle = '#12c2a5';
      ctx.lineWidth = 2 * u;
      ctx.stroke();
    }
    text(ctx, label, x + 16 * u, y + 26 * u, 13 * u, '#8aa0b8', 'left', 800);
    if (id === 'home' || id === 'away') drawShirt(ctx, x + 152 * u, y + 26 * u, 34 * u, CLUBS[id === 'home' ? menu.home : menu.away]);
    text(ctx, value, x + (id === 'home' || id === 'away' ? 180 : 140) * u, y + 26 * u, 19 * u, '#f4f7fb', 'left', 800);
    text(ctx, '◀', x + 382 * u, y + 26 * u, 15 * u, on ? '#ffe14d' : '#53627a', 'center');
    text(ctx, '▶', x + 410 * u, y + 26 * u, 15 * u, on ? '#ffe14d' : '#53627a', 'center');
    areas.push({ id: `${id}-prev`, x: x + 362 * u, y, w: 34 * u, h: 52 * u });
    areas.push({ id: `${id}-next`, x: x + 396 * u, y, w: 34 * u, h: 52 * u });
    areas.push({ id: `row-${i}`, x, y, w: 360 * u, h: 52 * u });
    y += 60 * u;
  });
  const pulse = 0.85 + Math.sin(time * 4) * 0.15;
  panel(ctx, x, y + 8 * u, 430 * u, 62 * u, 12 * u, `rgba(255,225,77,${menu.row === 4 ? pulse : 0.75})`);
  text(ctx, 'KICK OFF  ⏎', x + 215 * u, y + 40 * u, 28 * u, '#0b1220', 'center', 900);
  areas.push({ id: 'start', x, y: y + 8 * u, w: 430 * u, h: 62 * u });

  drawControlsCard(ctx, x + 452 * u, 190 * u, u);
  text(ctx, 'Arrows to choose · Enter to play · Click works too', x, cam.height - 26 * u, 13 * u, '#6f8299', 'left', 700);
  return areas;
}

function drawControlsCard(ctx, x, y, u) {
  panel(ctx, x, y, 300 * u, 378 * u, 12 * u, 'rgba(20,30,48,0.88)');
  text(ctx, 'CONTROLS', x + 16 * u, y + 24 * u, 14 * u, '#12c2a5', 'left', 900);
  CONTROLS.forEach(([key, what], i) => {
    const ry = y + 56 * u + i * 32 * u;
    text(ctx, key, x + 16 * u, ry, 12 * u, '#ffe14d', 'left', 800);
    text(ctx, what, x + 16 * u, ry + 14 * u, 11.5 * u, '#c9d4e3', 'left', 600);
  });
}

/** Pause: controls and how to resume. */
export function drawPause(ctx, cam) {
  const u = hudUnit(cam);
  ctx.fillStyle = 'rgba(5,9,19,0.72)';
  ctx.fillRect(0, 0, cam.width, cam.height);
  text(ctx, 'PAUSED', cam.width / 2, 120 * u, 56 * u, '#f4f7fb', 'center', 900);
  drawControlsCard(ctx, cam.width / 2 - 150 * u, 170 * u, u);
  text(ctx, 'P or Esc to play on · R to restart · T for the title screen', cam.width / 2, cam.height - 60 * u, 16 * u, '#9fe8da', 'center', 700);
  return [{ id: 'resume', x: 0, y: 0, w: cam.width, h: cam.height }];
}

const STAT_ROWS = [
  ['Possession', (s, o) => pct(s.possession, s.possession + o.possession), '%'],
  ['Shots', (s) => s.shots, ''],
  ['On target', (s) => s.onTarget, ''],
  ['Passes completed', (s) => s.passesDone, ''],
  ['Pass accuracy', (s) => pct(s.passesDone, s.passes), '%'],
  ['Tackles won', (s) => s.tackles, ''],
  ['Saves', (s) => s.saves, ''],
  ['Corners', (s) => s.corners, ''],
];

function pct(a, b) {
  return b > 0 ? Math.round((a / b) * 100) : 0;
}

/** Half-time or full-time report: score, scorers and side-by-side statistics. */
export function drawReport(ctx, cam, world, final) {
  const u = hudUnit(cam);
  ctx.fillStyle = 'rgba(5,9,19,0.8)';
  ctx.fillRect(0, 0, cam.width, cam.height);
  const cx = cam.width / 2;
  const w = 760 * u;
  const x = cx - w / 2;
  panel(ctx, x, 36 * u, w, cam.height - 72 * u, 16 * u, 'rgba(14,22,38,0.96)');
  text(ctx, final ? 'FULL TIME' : 'HALF TIME', cx, 74 * u, 30 * u, '#12c2a5', 'center', 900);
  const [home, away] = world.teams;
  drawShirt(ctx, cx - 300 * u, 140 * u, 70 * u, home.club);
  drawShirt(ctx, cx + 300 * u, 140 * u, 70 * u, away.club);
  text(ctx, home.club.name.toUpperCase(), cx - 250 * u, 122 * u, 17 * u, '#f4f7fb', 'left', 900);
  text(ctx, away.club.name.toUpperCase(), cx + 250 * u, 122 * u, 17 * u, '#f4f7fb', 'right', 900);
  panel(ctx, cx - 62 * u, 102 * u, 124 * u, 60 * u, 10 * u, '#f4f7fb');
  text(ctx, `${home.score} - ${away.score}`, cx, 133 * u, 40 * u, '#0b1220', 'center', 900);
  if (final) {
    const result = home.score === away.score ? 'A DRAW UNDER THE LIGHTS' : `${(home.score > away.score ? home : away).club.name.toUpperCase()} WIN`;
    text(ctx, result, cx, 186 * u, 16 * u, '#ffe14d', 'center', 900);
  }
  // Scorers under each club
  for (const [team, align, sx] of [[home, 'left', cx - 250 * u], [away, 'right', cx + 250 * u]]) {
    const goals = world.scorers.filter((g) => g.team === team.index);
    goals.slice(0, 4).forEach((g, i) => text(ctx, `${g.name} ${g.minute}'${g.own ? ' (og)' : ''}`, sx, 146 * u + i * 16 * u, 13 * u, '#c9d4e3', align, 700));
  }
  let y = 232 * u;
  for (const [label, get, unit] of STAT_ROWS) {
    const a = get(home.stats, away.stats);
    const b = get(away.stats, home.stats);
    const total = Math.max(1, a + b);
    text(ctx, `${a}${unit}`, x + 60 * u, y, 20 * u, '#f4f7fb', 'center', 900);
    text(ctx, `${b}${unit}`, x + w - 60 * u, y, 20 * u, '#f4f7fb', 'center', 900);
    text(ctx, label.toUpperCase(), cx, y - 12 * u, 12 * u, '#8aa0b8', 'center', 800);
    const barW = 520 * u;
    const bx = cx - barW / 2;
    panel(ctx, bx, y + 2 * u, barW, 10 * u, 5 * u, '#1e2a3d');
    ctx.fillStyle = home.club.shirt === '#e8f4f2' ? home.club.trim : home.club.shirt;
    ctx.fillRect(bx, y + 2 * u, barW * (a / total), 10 * u);
    ctx.fillStyle = away.club.shirt;
    ctx.fillRect(bx + barW * (a / total), y + 2 * u, barW * (b / total), 10 * u);
    y += 46 * u;
  }
  text(ctx, final ? 'Enter: rematch · T: title screen' : 'Enter: kick off the second half', cx, cam.height - 62 * u, 16 * u, '#9fe8da', 'center', 800);
  return [{ id: final ? 'rematch' : 'second-half', x: 0, y: 0, w: cam.width, h: cam.height }];
}
