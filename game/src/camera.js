// The broadcast camera: a perspective projection from a gantry above the near touchline, tilted
// down at the pitch. It follows the ball, can pull back to a wide shot, shakes on big moments,
// and turns a mouse position on screen back into a point on the grass.
import { PITCH } from './config.js';
import { clamp, lerp } from './vector-math.js';

/** Wide shows the whole pitch; play follows the ball closer in. */
const VIEWS = {
  play: { dist: 118, elev: 0.52, scale: 18.5 },
  wide: { dist: 160, elev: 0.6, scale: 9.6 },
  close: { dist: 105, elev: 0.47, scale: 24 },
};

export function createCamera() {
  return { tx: PITCH.length / 2, ty: PITCH.width / 2, dist: VIEWS.wide.dist, elev: VIEWS.wide.elev, scale: VIEWS.wide.scale, width: 1280, height: 720, shake: 0, shakeX: 0, shakeY: 0, cos: 1, sin: 0, px: 0, py: 0, pz: 0, focal: 1000 };
}

/** Sets the derived camera position for the current target, distance and tilt. */
export function updateCameraFrame(cam) {
  const unit = Math.min(cam.width / 1280, cam.height / 720);
  cam.cos = Math.cos(cam.elev);
  cam.sin = Math.sin(cam.elev);
  cam.px = cam.tx;
  cam.py = cam.ty + cam.dist * cam.cos;
  cam.pz = cam.dist * cam.sin;
  cam.focal = cam.scale * cam.dist * unit;
}

/** Jumps straight to a named view centred on (x, y). */
export function snapCamera(cam, view, x = PITCH.length / 2, y = PITCH.width / 2) {
  const v = VIEWS[view];
  Object.assign(cam, { dist: v.dist, elev: v.elev, scale: v.scale, tx: x, ty: y });
  updateCameraFrame(cam);
}

/** Eases toward the named view, keeping the ball (fx, fy) in shot with a little lead. */
export function followCamera(cam, view, fx, fy, dt) {
  const v = VIEWS[view];
  const k = Math.min(1, dt * 2.2);
  const halfSpan = (cam.width / Math.max(1, cam.focal / cam.dist)) * 0.5;
  const minX = Math.min(PITCH.length / 2, halfSpan - 8);
  const maxX = Math.max(PITCH.length / 2, PITCH.length - halfSpan + 8);
  const wantX = view === 'wide' ? PITCH.length / 2 : clamp(fx, minX, maxX);
  const wantY = view === 'wide' ? PITCH.width / 2 : lerp(PITCH.width / 2, fy, 0.3);
  cam.tx += (wantX - cam.tx) * k;
  cam.ty += (wantY - cam.ty) * k;
  cam.dist += (v.dist - cam.dist) * k;
  cam.elev += (v.elev - cam.elev) * k;
  cam.scale += (v.scale - cam.scale) * k;
  cam.shake = Math.max(0, cam.shake - dt * 1.6);
  cam.shakeX = Math.sin(performanceTime() * 61) * cam.shake * 9;
  cam.shakeY = Math.cos(performanceTime() * 47) * cam.shake * 7;
  updateCameraFrame(cam);
}

function performanceTime() {
  return typeof performance !== 'undefined' ? performance.now() / 1000 : 0;
}

/** Screen position of the world point (x, y, z), with s = pixels per metre there; null behind the camera. */
export function project(cam, x, y, z) {
  const dx = x - cam.px;
  const dy = cam.py - y;
  const dz = z - cam.pz;
  const depth = dy * cam.cos - dz * cam.sin;
  if (depth < 1) return null;
  const up = dy * cam.sin + dz * cam.cos;
  const f = cam.focal / depth;
  return { x: cam.width / 2 + dx * f + cam.shakeX, y: cam.height / 2 - up * f + cam.shakeY, s: f, depth };
}

/** The point on the grass under screen position (sx, sy), or null above the horizon. */
export function screenToGround(cam, sx, sy) {
  const a = (sx - cam.width / 2) / cam.focal;
  const b = -(sy - cam.height / 2) / cam.focal;
  const dirZ = b * cam.cos - cam.sin;
  if (dirZ >= -1e-4) return null;
  const t = -cam.pz / dirZ;
  return { x: cam.px + t * a, y: cam.py - t * (b * cam.sin + cam.cos) };
}
