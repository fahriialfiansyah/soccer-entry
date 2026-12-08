// A 4-4-2 shape and where each player should stand for it. Positions are worked out in the
// attacking frame (depth 0 = own goal line, 105 = the goal attacked) and turned into pitch
// coordinates by the team's direction of play.
import { PITCH } from './config.js';
import { clamp, lerp } from './vector-math.js';

/** depth: 0 own goal .. 1 opponent goal; lane: 0 far touchline .. 1 near touchline. */
export const SHAPE = [
  { role: 'GK', depth: 0.03, lane: 0.5 },
  { role: 'DF', depth: 0.22, lane: 0.12 },
  { role: 'DF', depth: 0.2, lane: 0.38 },
  { role: 'DF', depth: 0.2, lane: 0.62 },
  { role: 'DF', depth: 0.22, lane: 0.88 },
  { role: 'MF', depth: 0.42, lane: 0.13 },
  { role: 'MF', depth: 0.38, lane: 0.4 },
  { role: 'MF', depth: 0.38, lane: 0.6 },
  { role: 'MF', depth: 0.42, lane: 0.87 },
  { role: 'FW', depth: 0.56, lane: 0.42 },
  { role: 'FW', depth: 0.57, lane: 0.6 },
];

/** Pitch x for a depth (metres from the team's own goal line). */
export function depthToX(team, depth) {
  return team.dir > 0 ? depth : PITCH.length - depth;
}

/** Metres from the team's own goal line to pitch x. */
export function xToDepth(team, x) {
  return team.dir > 0 ? x : PITCH.length - x;
}

/** Where a player lines up for a kickoff: inside the own half, the kicking side's forwards on the spot. */
export function kickoffSpot(team, slot, kicking) {
  const s = SHAPE[slot];
  let depth = Math.min(s.depth * 92, PITCH.length / 2 - 1.5);
  let y = s.lane * PITCH.width;
  if (s.role === 'FW') {
    if (kicking) {
      depth = slot === 9 ? PITCH.length / 2 - 0.6 : PITCH.length / 2 - 1.2;
      y = PITCH.width / 2 + (slot === 9 ? 0 : 6);
    } else {
      depth = PITCH.length / 2 - PITCH.circleRadius - 1;
    }
  }
  return { x: depthToX(team, depth), y };
}

/**
 * The formation target for one outfield player, given the ball and whether the team has it.
 * The block moves up and down with the ball, narrows toward it when defending and spreads wide
 * when attacking; the tactic shifts the back line.
 */
export function formationSpot(team, slot, ballX, ballY, attacking, tactic, time) {
  const s = SHAPE[slot];
  const ballDepth = xToDepth(team, ballX);
  const line = attacking
    ? clamp(ballDepth - 28 + tactic.lineShift * 0.5, 16, 58)
    : clamp(ballDepth - 19 + tactic.lineShift, 12, 46);
  const stretch = attacking ? 118 : 78;
  let depth = line + (s.depth - 0.21) * stretch;
  let lane = s.lane * PITCH.width;
  if (attacking) {
    lane = lerp(lane, PITCH.width / 2, -0.12);
    // Forwards and wide midfielders keep making runs at the line instead of standing still.
    if (s.role === 'FW' || (s.role === 'MF' && (s.lane < 0.2 || s.lane > 0.8))) {
      depth += 4 + Math.sin(time * 0.7 + slot * 1.9) * 5;
    }
  } else {
    lane = lerp(lane, ballY, 0.3);
  }
  depth = clamp(depth, 3, PITCH.length - 9);
  return { x: depthToX(team, depth), y: clamp(lane, 2.5, PITCH.width - 2.5) };
}
