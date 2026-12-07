// Merapi Cup — staged screenshot scenes behind ?shot=kickoff|action|goal|
// fulltime. Each one plays the real rules forward from a fresh world for
// a fixed number of steps, steered by a simple autopilot (chase the ball,
// shoot in range, pass when crowded), so the frame is what a real match
// looks like and the same seed always gives the same frame.
import { STEP, PITCH } from './config.js';
import { createWorld, startMatch, stepWorld, PHASE_FULLTIME, PHASE_GOAL } from './world.js';

function autopilotInput(world) {
  const ctrl = world.players[world.controlled];
  const b = world.ball;
  const dx = b.x - ctrl.x, dy = b.y - ctrl.y;
  const d = Math.hypot(dx, dy) || 1;
  const goalX = PITCH.right;
  const goalY = (PITCH.goalTop + PITCH.goalBottom) / 2;
  const goalDist = Math.hypot(goalX - b.x, goalY - b.y);
  const nearBall = d < 60;
  // Charge when the ball is at our feet and the goal is in range.
  const shootHeld = nearBall && goalDist < 320;
  return {
    mx: dx / d, my: dy / d,
    sprint: d > 200,
    shootHeld,
    shootReleased: false,
    passPressed: false,
    switchPressed: false,
    aimX: goalX, aimY: goalY + (world.rng() - 0.5) * 60,
  };
}

// Run the autopilot for `seconds`, releasing a charged shot when ready.
function playFor(world, seconds) {
  let chargeFrames = 0;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.phase === PHASE_FULLTIME) break;
    const input = autopilotInput(world);
    if (input.shootHeld) chargeFrames += 1;
    else if (chargeFrames > 0) {
      input.shootReleased = true;
      input.shootHeld = false;
      chargeFrames = 0;
    }
    // A charged shot needs a release edge: release after ~0.5s of charge.
    if (chargeFrames >= 30) {
      input.shootHeld = false;
      input.shootReleased = true;
      chargeFrames = 0;
    }
    stepWorld(world, input, STEP);
    if (world.phase === PHASE_GOAL) {
      // Let the goal banner play out, then kick off again.
      for (let j = 0; j < Math.round(2.8 / STEP); j += 1) stepWorld(world, { mx: 0, my: 0 }, STEP);
    }
  }
}

/**
 * Set `world` to the named scene and return the world ready to render.
 * Scenes: kickoff (just kicked off), action (mid-match), goal (the GOAL!
 * banner, frozen), fulltime (the result screen).
 */
export function stageShot(name, seed) {
  const world = createWorld(seed || 777, 1);
  startMatch(world);
  if (name === 'kickoff') {
    playFor(world, 1.2);
    return world;
  }
  if (name === 'action') {
    playFor(world, 38);
    return world;
  }
  if (name === 'goal') {
    // Step the real rules directly until someone scores, and freeze on
    // the GOAL! banner (playFor would consume the banner by kicking off).
    let chargeFrames = 0;
    for (let i = 0; i < Math.round(150 / STEP) && world.phase !== PHASE_GOAL; i += 1) {
      const input = autopilotInput(world);
      if (input.shootHeld) chargeFrames += 1;
      else if (chargeFrames > 0) { input.shootReleased = true; input.shootHeld = false; chargeFrames = 0; }
      if (chargeFrames >= 30) { input.shootHeld = false; input.shootReleased = true; chargeFrames = 0; }
      stepWorld(world, input, STEP);
    }
    if (world.phase !== PHASE_GOAL) {
      // Fallback: a real struck shot from 140px out, real goal detection.
      world.ball.x = PITCH.right - 150;
      world.ball.y = 360;
      world.ball.vx = 900;
      world.ball.vy = -30;
      for (let i = 0; i < 40 && world.phase !== PHASE_GOAL; i += 1) {
        stepWorld(world, { mx: 0, my: 0 }, STEP);
      }
    }
    return world;
  }
  // fulltime: play the whole match out.
  playFor(world, 130);
  if (world.phase !== PHASE_FULLTIME) {
    world.clock = 0.01;
    stepWorld(world, { mx: 0, my: 0 }, STEP);
  }
  return world;
}
