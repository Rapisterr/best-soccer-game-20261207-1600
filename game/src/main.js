// Merapi Cup — entry point: game loop, screens, sound wiring, screenshot
// mode (?shot=kickoff|action|goal|fulltime stages a frozen frame and sets
// window.__shotReady for the screenshot tool).
import { VIEW, STEP, PITCH } from './config.js';
import { createWorld, startMatch, stepWorld, PHASE_TITLE, PHASE_PLAY, PHASE_GOAL, PHASE_FULLTIME } from './world.js';
import { render } from './render.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';
import { sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '777');

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(canvas.clientWidth * dpr);
  canvas.height = Math.round(canvas.clientHeight * dpr);
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

let world;
let shotMode = false;
let last = performance.now();
let acc = 0;

if (shotName) {
  shotMode = true;
  world = stageShot(shotName, seed);
  render(ctx, canvas.width, canvas.height, world, { time: 1.2, charge: 0 });
  window.__shotReady = true;
} else {
  world = createWorld(20261207, 1);
  world.phase = PHASE_TITLE;
  requestAnimationFrame(frame);
}

function playEvents(events) {
  for (const e of events) {
    if (e === 'kick') sfx.kick(0.5);
    else if (e === 'pass') sfx.pass();
    else if (e === 'bounce') sfx.bounce();
    else if (e === 'goal') sfx.goal();
    else if (e === 'save') sfx.save();
    else if (e === 'whistle') sfx.whistle(1);
    else if (e === 'whistle3') sfx.whistle(3);
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const t = now / 1000;

  if (world.phase === PHASE_TITLE) {
    if (input.pressed('Digit1')) { world.difficultyIndex = 0; sfx.click(); }
    if (input.pressed('Digit2')) { world.difficultyIndex = 1; sfx.click(); }
    if (input.pressed('Digit3')) { world.difficultyIndex = 2; sfx.click(); }
    if (input.pressed('Enter') || input.pressed('Space') || input.mouseClicked()) {
      sfx.unlock();
      const diff = world.difficultyIndex;
      world = createWorld((Math.random() * 1e9) | 0, diff);
      startMatch(world);
      sfx.whistle(1);
    }
  } else if (world.phase === PHASE_PLAY || world.phase === PHASE_GOAL) {
    const mv = input.move();
    const mouse = input.mousePos();
    // Convert a mouse position to world coordinates for aimed shots.
    let aim;
    if (mouse) {
      const s = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
      const ox = (canvas.width - VIEW.width * s) / 2;
      const oy = (canvas.height - VIEW.height * s) / 2;
      aim = { x: (mouse.x - ox) / s, y: (mouse.y - oy) / s };
    }
    const gameInput = {
      mx: mv.x, my: mv.y,
      sprint: input.sprint(),
      shootHeld: input.shootHeld(),
      shootReleased: input.shootReleased() || input.mouseClicked(),
      passPressed: input.pressed('KeyX') || input.pressed('KeyK'),
      switchPressed: input.pressed('KeyQ') || input.pressed('Tab'),
      aimX: aim ? aim.x : undefined,
      aimY: aim ? aim.y : undefined,
    };
    if (input.pressed('KeyM')) sfx.toggleMute();
    acc += dt;
    while (acc >= STEP) {
      stepWorld(world, gameInput, STEP);
      gameInput.shootReleased = false;
      gameInput.passPressed = false;
      gameInput.switchPressed = false;
      acc -= STEP;
    }
    playEvents(world.events);
  } else if (world.phase === PHASE_FULLTIME) {
    if (input.pressed('Enter') || input.pressed('Space') || input.mouseClicked()) {
      const diff = world.difficultyIndex;
      world = createWorld((Math.random() * 1e9) | 0, diff);
      startMatch(world);
      sfx.whistle(1);
    }
  }
  input.endFrame();
  render(ctx, canvas.width, canvas.height, world, { time: t, charge: world.charge || 0 });
}
