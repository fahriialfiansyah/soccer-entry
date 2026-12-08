// Plain number helpers for 2D vectors on the pitch plane and easing.

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const length = (x, y) => Math.sqrt(x * x + y * y);
export const distance = (ax, ay, bx, by) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));

/** Unit vector of (x, y), or (0, 0) when it has no length. */
export function normalize(x, y) {
  const l = Math.sqrt(x * x + y * y);
  return l > 1e-6 ? { x: x / l, y: y / l } : { x: 0, y: 0 };
}

/** Distance from point p to the segment a-b, and how far along it (0..1) the nearest point lies. */
export function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0;
  return { d: distance(px, py, ax + dx * t, ay + dy * t), t };
}

/** Smallest signed difference between two angles, in (-π, π]. */
export function angleDelta(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

/** Moves `value` toward `target` by at most `step`. */
export function approach(value, target, step) {
  return value < target ? Math.min(target, value + step) : Math.max(target, value - step);
}

export const easeOutCubic = (t) => 1 - (1 - t) ** 3;
