// Merapi Cup — keyboard + mouse input. Keys are tracked as a set; the
// game loop reads edges (pressed/released this frame) from the queue.
export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const released = new Set();
  let mouse = { x: null, y: null, down: false, clicked: false };

  function code(e) { return e.code; }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!keys.has(e.code)) pressed.add(e.code);
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    released.add(e.code);
  });
  window.addEventListener('blur', () => { keys.clear(); });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
  });
  canvas.addEventListener('mousedown', (e) => {
    mouse.down = true;
    mouse.clicked = true;
    const r = canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });

  return {
    // Movement vector in screen space (-1..1 each axis).
    move() {
      let x = 0, y = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
      return { x, y };
    },
    sprint() { return keys.has('ShiftLeft') || keys.has('ShiftRight'); },
    shootHeld() { return keys.has('Space') || keys.has('KeyJ') || mouse.down; },
    shootReleased() { return released.has('Space') || released.has('KeyJ'); },
    mouseClicked() { return mouse.clicked; },
    mousePos() { return mouse.x === null ? null : { x: mouse.x, y: mouse.y }; },
    pressed(codeName) { return pressed.has(codeName); },
    anyKey() { return pressed.size > 0; },
    endFrame() { pressed.clear(); released.clear(); mouse.clicked = false; },
  };
}
