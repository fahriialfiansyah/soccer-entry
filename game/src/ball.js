// Ball flight: gravity and bounce, rolling friction, air drag, curl from spin, the posts and the
// crossbar, and the net that catches a goal. It reports when the ball crosses a line so the match
// can decide between a goal, a corner, a goal kick or a throw-in.
import { BALL, PITCH } from './config.js';
import { clamp } from './vector-math.js';

const POST_Y_LOW = PITCH.width / 2 - PITCH.goalWidth / 2;
const POST_Y_HIGH = PITCH.width / 2 + PITCH.goalWidth / 2;

export function createBall() {
  return { x: PITCH.length / 2, y: PITCH.width / 2, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, roll: 0, owner: null, lastTouch: null, shotId: 0, inNet: 0 };
}

export function placeBall(ball, x, y) {
  Object.assign(ball, { x, y, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, inNet: 0 });
}

export function ballSpeed(ball) {
  return Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
}

/** True when (y, z) at the goal line is inside the goal mouth. */
export function insideGoalMouth(y, z) {
  return y > POST_Y_LOW + BALL.radius && y < POST_Y_HIGH - BALL.radius && z < PITCH.goalHeight - BALL.radius;
}

/**
 * Advances a free ball by dt. Returns null, or a crossing: { line: 'goal', side: 0|1, y, z } when
 * it leaves over a goal line (side 0 is x = 0), { line: 'touch', x } over a touchline, or
 * { line: 'post' } / { line: 'bar' } when the frame turned it back.
 */
export function stepBall(ball, dt) {
  const prevX = ball.x;
  const airborne = ball.z > 0.02 || ball.vz > 0.5;
  if (airborne) {
    ball.vz -= BALL.gravity * dt;
    const drag = 1 - BALL.airDrag * dt;
    ball.vx *= drag;
    ball.vy *= drag;
    // Spin bends the flight sideways, across the direction of travel.
    const speed = ballSpeed(ball);
    if (speed > 1 && ball.spin !== 0) {
      ball.vx += (-ball.vy / speed) * ball.spin * BALL.curl * dt;
      ball.vy += (ball.vx / speed) * ball.spin * BALL.curl * dt;
    }
    ball.spin *= 1 - 0.6 * dt;
  } else {
    const speed = ballSpeed(ball);
    if (speed > 0) {
      const next = Math.max(0, speed - BALL.rollFriction * dt - speed * 0.25 * dt);
      ball.vx *= next / speed;
      ball.vy *= next / speed;
    }
    ball.spin = 0;
    ball.vz = 0;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z < 0) {
    ball.z = 0;
    if (ball.vz < -1.2) {
      ball.vz = -ball.vz * BALL.bounce;
      ball.vx *= 0.86;
      ball.vy *= 0.86;
    } else ball.vz = 0;
  }
  ball.roll += ballSpeed(ball) * dt / BALL.drawRadius;

  if (ball.inNet) return keepInNet(ball);

  // The goal frame: posts on the goal line and the crossbar above them.
  const crossed = (prevX >= 0 && ball.x < 0) || (prevX <= PITCH.length && ball.x > PITCH.length);
  if (crossed) {
    const side = ball.x < 0 ? 0 : 1;
    const lineX = side === 0 ? 0 : PITCH.length;
    const nearPost = Math.min(Math.abs(ball.y - POST_Y_LOW), Math.abs(ball.y - POST_Y_HIGH));
    const underBar = ball.z < PITCH.goalHeight + 0.12;
    if (underBar && nearPost < 0.2) {
      ball.x = lineX + (side === 0 ? 0.15 : -0.15);
      ball.vx = -ball.vx * 0.6;
      ball.vy += (ball.y < PITCH.width / 2 ? -1 : 1) * 2;
      return { line: 'post' };
    }
    if (ball.y > POST_Y_LOW && ball.y < POST_Y_HIGH && Math.abs(ball.z - PITCH.goalHeight) < 0.14) {
      ball.x = lineX + (side === 0 ? 0.15 : -0.15);
      ball.vx = -ball.vx * 0.5;
      ball.vz = -Math.abs(ball.vz) * 0.4 - 1;
      return { line: 'bar' };
    }
    if (insideGoalMouth(ball.y, ball.z)) {
      ball.inNet = side === 0 ? -1 : 1;
      return { line: 'goal', side, y: ball.y, z: ball.z, scored: true };
    }
    return { line: 'goal', side, y: ball.y, z: ball.z, scored: false };
  }
  if (ball.y < 0 || ball.y > PITCH.width) return { line: 'touch', x: clamp(ball.x, 0, PITCH.length) };
  return null;
}

/** Inside the net the ball loses its pace against the mesh and stays within the frame. */
function keepInNet(ball) {
  const back = ball.inNet < 0 ? -PITCH.goalDepth : PITCH.length + PITCH.goalDepth;
  if ((ball.inNet < 0 && ball.x < back) || (ball.inNet > 0 && ball.x > back)) {
    ball.x = back;
    ball.vx = -ball.vx * 0.15;
    ball.vy *= 0.4;
    ball.vz *= 0.3;
  }
  const front = ball.inNet < 0 ? -0.3 : PITCH.length + 0.3;
  if ((ball.inNet < 0 && ball.x > front) || (ball.inNet > 0 && ball.x < front)) {
    ball.x = front;
    ball.vx = -ball.vx * 0.2;
  }
  ball.y = clamp(ball.y, POST_Y_LOW + 0.2, POST_Y_HIGH - 0.2);
  if (ball.z > PITCH.goalHeight - 0.2) {
    ball.z = PITCH.goalHeight - 0.2;
    ball.vz = -Math.abs(ball.vz) * 0.3;
  }
  return null;
}

/** Where a free ball rolling along the ground will be in t seconds (ignoring bounces and spin). */
export function predictGround(ball, t) {
  const speed = ballSpeed(ball);
  if (speed < 0.05) return { x: ball.x, y: ball.y };
  const decel = BALL.rollFriction + speed * 0.18;
  const stopTime = speed / decel;
  const tt = Math.min(t, stopTime);
  const travelled = speed * tt - 0.5 * decel * tt * tt;
  return { x: ball.x + (ball.vx / speed) * travelled, y: ball.y + (ball.vy / speed) * travelled };
}

/** Where an airborne ball comes down, and in how many seconds. */
export function predictLanding(ball) {
  if (ball.z <= 0.02 && ball.vz <= 0) return { x: ball.x, y: ball.y, t: 0 };
  const g = BALL.gravity;
  const t = (ball.vz + Math.sqrt(ball.vz * ball.vz + 2 * g * ball.z)) / g;
  return { x: ball.x + ball.vx * t * 0.95, y: ball.y + ball.vy * t * 0.95, t };
}
