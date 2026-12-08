// Keyboard and mouse state for the frame: which keys are held, which were pressed or released
// since the last frame, where the mouse is, and whether it has been moved recently (so aiming
// follows the mouse only while the player is using it).

export function createInput(canvas) {
  const down = new Set();
  const pressed = new Set();
  const released = new Set();
  const mouse = { x: 0, y: 0, movedAt: -1e9, clicks: [] };

  window.addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (!down.has(e.code)) pressed.add(e.code);
    down.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    down.delete(e.code);
    released.add(e.code);
  });
  window.addEventListener('blur', () => down.clear());
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
    mouse.movedAt = performance.now();
  });
  canvas.addEventListener('mousedown', (e) => {
    const code = e.button === 2 ? 'Mouse2' : e.button === 1 ? 'Mouse1' : 'Mouse0';
    if (!down.has(code)) pressed.add(code);
    down.add(code);
    const r = canvas.getBoundingClientRect();
    mouse.clicks.push({ x: e.clientX - r.left, y: e.clientY - r.top });
    e.preventDefault();
  });
  window.addEventListener('mouseup', (e) => {
    const code = e.button === 2 ? 'Mouse2' : e.button === 1 ? 'Mouse1' : 'Mouse0';
    down.delete(code);
    released.add(code);
  });

  return {
    mouse,
    isDown: (...codes) => codes.some((c) => down.has(c)),
    wasPressed: (...codes) => codes.some((c) => pressed.has(c)),
    wasReleased: (...codes) => codes.some((c) => released.has(c)),
    /** True while the mouse has moved in the last two seconds. */
    mouseAiming: () => performance.now() - mouse.movedAt < 2000,
    /** The run direction from WASD or the arrows: screen up is away from the camera. */
    moveVector() {
      let x = 0;
      let y = 0;
      if (down.has('KeyA') || down.has('ArrowLeft')) x -= 1;
      if (down.has('KeyD') || down.has('ArrowRight')) x += 1;
      if (down.has('KeyW') || down.has('ArrowUp')) y -= 1;
      if (down.has('KeyS') || down.has('ArrowDown')) y += 1;
      const l = Math.hypot(x, y);
      return l > 0 ? { x: x / l, y: y / l } : null;
    },
    takeClicks() {
      const c = mouse.clicks;
      mouse.clicks = [];
      return c;
    },
    /** Call once a frame after reading: clears the pressed and released sets. */
    endFrame() {
      pressed.clear();
      released.clear();
    },
  };
}
