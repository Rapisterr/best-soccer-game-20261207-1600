// Merapi Cup — the match simulation: 5-a-side, physics ball, AI teams,
// goals, kickoffs, clock, stats. Pure logic, no DOM: the same step runs
// in the live game and in the staged screenshot scenes.
import { PITCH, BALL, PLAYER, MATCH_SECONDS, STEP, DIFFICULTY, mulberry32 } from './config.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';

const FORM_HOME = [
  { role: 'GK', x: 0.08, y: 0.5 },
  { role: 'DF', x: 0.3, y: 0.28 },
  { role: 'DF', x: 0.3, y: 0.72 },
  { role: 'FW', x: 0.55, y: 0.35 },
  { role: 'FW', x: 0.55, y: 0.65 },
];
const FORM_AWAY = [
  { role: 'GK', x: 0.92, y: 0.5 },
  { role: 'DF', x: 0.7, y: 0.28 },
  { role: 'DF', x: 0.7, y: 0.72 },
  { role: 'FW', x: 0.45, y: 0.35 },
  { role: 'FW', x: 0.45, y: 0.65 },
];

function formationSpot(team, i, ballX, ballY) {
  const f = team === 0 ? FORM_HOME[i] : FORM_AWAY[i];
  const px = PITCH.left + f.x * (PITCH.right - PITCH.left);
  const py = PITCH.top + f.y * (PITCH.bottom - PITCH.top);
  // Shape shifts toward the ball so the team stays compact around play.
  const sx = px + (ballX - (PITCH.left + PITCH.right) / 2) * 0.22;
  const sy = py + (ballY - (PITCH.top + PITCH.bottom) / 2) * 0.3;
  return { x: sx, y: sy };
}

export function createWorld(seed, difficultyIndex) {
  const rng = mulberry32(seed || 12345);
  const world = {
    rng,
    difficulty: DIFFICULTY[difficultyIndex || 1],
    difficultyIndex: difficultyIndex || 1,
    phase: PHASE_TITLE,
    clock: MATCH_SECONDS,
    score: [0, 0],
    players: [],
    ball: { x: 640, y: 360, vx: 0, vy: 0, z: 0, vz: 0 },
    controlled: 3,
    charge: 0,
    goalTimer: 0,
    goalScorer: -1,
    goalFlash: 0,
    kickoffTeam: 0,
    lastTouch: 0,
    events: [],
    stats: { shots: [0, 0], saves: [0, 0], poss: [0, 0], passes: [0, 0] },
    time: 0,
    crowdExcite: 0,
  };
  for (let team = 0; team < 2; team += 1) {
    for (let i = 0; i < 5; i += 1) {
      const spot = formationSpot(team, i, 640, 360);
      world.players.push({
        team, role: team === 0 ? FORM_HOME[i].role : FORM_AWAY[i].role,
        num: i + 1, x: spot.x, y: spot.y, vx: 0, vy: 0,
        homeX: spot.x, homeY: spot.y,
        stamina: PLAYER.staminaMax, kickCd: 0, aiCd: 0, shotCd: 0,
        hasBall: false, dive: 0,
      });
    }
  }
  return world;
}

export function resetKickoff(world, team) {
  world.kickoffTeam = team;
  for (const p of world.players) {
    const spot = formationSpot(p.team, p.num - 1, 640, 360);
    p.x = spot.x; p.y = spot.y; p.vx = 0; p.vy = 0;
    p.homeX = spot.x; p.homeY = spot.y; p.kickCd = 0; p.dive = 0;
  }
  // Kickoff team lines two forwards up beside the ball.
  const fw = world.players.filter((p) => p.team === team && p.role === 'FW');
  if (fw[0]) { fw[0].x = 640 - (team === 0 ? 26 : -26); fw[0].y = 344; }
  if (fw[1]) { fw[1].x = 640 + (team === 0 ? 26 : -26); fw[1].y = 376; }
  world.ball.x = 640; world.ball.y = 360;
  world.ball.vx = 0; world.ball.vy = 0; world.ball.z = 0; world.ball.vz = 0;
  world.controlled = team === 0 ? 3 : 3;
  world.charge = 0;
}

function goalTargetX(team) {
  return team === 0 ? PITCH.right : PITCH.left;
}

function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { p.vx *= 0.8; p.vy *= 0.8; return; }
  const want = Math.min(speed, d * 6);
  p.vx += (dx / d) * PLAYER.accel * dt;
  p.vy += (dy / d) * PLAYER.accel * dt;
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > want) { p.vx = (p.vx / sp) * want; p.vy = (p.vy / sp) * want; }
}

function nearestToBall(world, team, outfieldOnly) {
  let best = null; let bd = Infinity;
  for (const p of world.players) {
    if (p.team !== team) continue;
    if (outfieldOnly && p.role === 'GK') continue;
    const d = dist(p.x, p.y, world.ball.x, world.ball.y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function kickBall(world, p, tx, ty, power, lift) {
  const b = world.ball;
  const dx = tx - b.x, dy = ty - b.y;
  const d = Math.hypot(dx, dy) || 1;
  const sp = Math.min(BALL.maxSpeed, power);
  b.vx = (dx / d) * sp;
  b.vy = (dy / d) * sp;
  b.z = 0; b.vz = lift ? 260 + power * 0.25 : 0;
  p.kickCd = 0.25;
  world.stats.shots[p.team] += power > 520 ? 1 : 0;
  world.events.push(power > 520 ? 'shot' : 'pass');
}

function passBall(world, p) {
  // Best teammate: furthest upfield, open lane, not the keeper.
  let best = null; let bs = -Infinity;
  for (const q of world.players) {
    if (q.team !== p.team || q === p || q.role === 'GK') continue;
    const fwd = p.team === 0 ? q.x - p.x : p.x - q.x;
    const open = Math.min(...world.players.filter((o) => o.team !== p.team)
      .map((o) => dist(o.x, o.y, q.x, q.y)));
    const score = fwd * 1.2 + open * 0.8 - dist(p.x, p.y, q.x, q.y) * 0.2;
    if (score > bs) { bs = score; best = q; }
  }
  if (!best) return false;
  kickBall(world, p, best.x, best.y, 430, false);
  world.stats.passes[p.team] += 1;
  return true;
}

function aiThink(world, p, dt) {
  const d = world.difficulty;
  const b = world.ball;
  const myGoalX = p.team === 0 ? PITCH.left : PITCH.right;
  const theirGoalX = goalTargetX(p.team);
  const goalY = (PITCH.goalTop + PITCH.goalBottom) / 2;
  const ballDist = dist(p.x, p.y, b.x, b.y);
  const speed = PLAYER.maxSpeed * d.aiSpeed * (p.role === 'GK' ? 1.25 : 1);
  p.aiCd -= dt;
  if (p.role === 'GK') {
    // Hold the line, track the ball, rush a close loose ball; when a fast
    // ball is heading for the goal, cut to its predicted crossing point.
    const gx = myGoalX + (p.team === 0 ? 26 : -26);
    const gy = Math.max(PITCH.goalTop + 10, Math.min(PITCH.goalBottom - 10, b.y));
    const closing = p.team === 0 ? b.vx < -160 : b.vx > 160;
    const ballGoalDist = Math.abs(b.x - myGoalX);
    if (closing && ballGoalDist < 340) {
      const t = ballGoalDist / Math.max(160, Math.abs(b.vx));
      const crossY = Math.max(PITCH.goalTop + 8, Math.min(PITCH.goalBottom - 8, b.y + b.vy * t));
      moveToward(p, gx, crossY, speed * 1.35, dt);
    } else if (ballDist < 220 && Math.abs(b.vx) < 300) moveToward(p, b.x, b.y, speed * 1.15, dt);
    else moveToward(p, gx, gy, speed, dt);
    return;
  }
  const chaser = nearestToBall(world, p.team, true);
  const weHaveIt = chaser === p && ballDist < 60;
  if (weHaveIt) {
    // Dribble upfield; shoot in range, pass when crowded.
    const goalDist = dist(b.x, b.y, theirGoalX, goalY);
    const nearestFoe = Math.min(...world.players.filter((o) => o.team !== p.team)
      .map((o) => dist(o.x, o.y, b.x, b.y)));
    if (goalDist < 300 && p.shotCd <= 0 && world.rng() < d.aiShot * d.aiReact) {
      const aimY = goalY + (world.rng() - 0.5) * (PITCH.goalBottom - PITCH.goalTop) * 0.7;
      kickBall(world, p, theirGoalX, aimY, 700 + world.rng() * 220, true);
      p.shotCd = 1.6;
      return;
    }
    if (nearestFoe < 46 && p.aiCd <= 0) {
      if (passBall(world, p)) { p.aiCd = 0.9; return; }
    }
    const laneY = b.y + (world.rng() - 0.5) * 8;
    moveToward(p, theirGoalX, laneY, speed, dt);
    return;
  }
  if (chaser === p) {
    // Press the ball.
    const lead = 0.12;
    moveToward(p, b.x + b.vx * lead, b.y + b.vy * lead, speed * 1.08, dt);
    return;
  }
  // Hold shape, shifted toward the ball.
  const spot = formationSpot(p.team, p.num - 1, b.x, b.y);
  moveToward(p, spot.x, spot.y, speed * 0.85, dt);
}

function resolveBallPlayer(world, p, dt) {
  const b = world.ball;
  const dx = b.x - p.x, dy = b.y - p.y;
  const d = Math.hypot(dx, dy);
  const min = PLAYER.radius + BALL.radius - 2;
  if (d >= min || d === 0) return;
  world.lastTouch = p.team;
  const nx = dx / d, ny = dy / d;
  // Push the ball out of the player and hand it the player's momentum.
  b.x = p.x + nx * min; b.y = p.y + ny * min;
  const along = b.vx * nx + b.vy * ny;
  const push = Math.max(0, (p.vx * nx + p.vy * ny) - along);
  b.vx += nx * push * 1.15 + nx * 60 * dt * 60 * 0.02;
  b.vy += ny * push * 1.15 + ny * 60 * dt * 60 * 0.02;
  const sp = Math.hypot(b.vx, b.vy);
  if (sp > BALL.maxSpeed) { b.vx = (b.vx / sp) * BALL.maxSpeed; b.vy = (b.vy / sp) * BALL.maxSpeed; }
  if (p.kickCd <= 0 && Math.abs(b.vx) + Math.abs(b.vy) < 240) {
    // Soft dribble touch: keep the ball glued ahead of the carrier.
    b.vx = p.vx * 1.05 + nx * 40;
    b.vy = p.vy * 1.05 + ny * 40;
    p.hasBall = true;
  }
}

function stepBall(world, dt) {
  const b = world.ball;
  b.x += b.vx * dt; b.y += b.vy * dt;
  const fr = Math.exp(-BALL.friction * dt);
  b.vx *= fr; b.vy *= fr;
  if (b.z > 0 || b.vz > 0) {
    b.z += b.vz * dt; b.vz -= 900 * dt;
    if (b.z <= 0) { b.z = 0; b.vz = 0; world.events.push('bounce'); }
  }
  const inMouth = b.y > PITCH.goalTop && b.y < PITCH.goalBottom;
  // Top / bottom boards: the ball always bounces (arcade boards, no throw-ins).
  if (b.y < PITCH.top + BALL.radius) { b.y = PITCH.top + BALL.radius; b.vy = Math.abs(b.vy) * 0.85; }
  if (b.y > PITCH.bottom - BALL.radius) { b.y = PITCH.bottom - BALL.radius; b.vy = -Math.abs(b.vy) * 0.85; }
  // Goal mouths: let the ball in; posts bounce it.
  const postR = BALL.radius + 4;
  for (const gy of [PITCH.goalTop, PITCH.goalBottom]) {
    for (const gx of [PITCH.left, PITCH.right]) {
      if (Math.hypot(b.x - gx, b.y - gy) < postR) {
        const dx = b.x - gx, dy = b.y - gy; const dd = Math.hypot(dx, dy) || 1;
        b.x = gx + (dx / dd) * postR; b.y = gy + (dy / dd) * postR;
        const dot = b.vx * (dx / dd) + b.vy * (dy / dd);
        if (dot < 0) { b.vx -= 2 * dot * (dx / dd); b.vy -= 2 * dot * (dy / dd); }
        world.events.push('bounce');
      }
    }
  }
  if (!inMouth) {
    if (b.x < PITCH.left + BALL.radius) { b.x = PITCH.left + BALL.radius; b.vx = Math.abs(b.vx) * 0.85; }
    if (b.x > PITCH.right - BALL.radius) { b.x = PITCH.right - BALL.radius; b.vx = -Math.abs(b.vx) * 0.85; }
  }
  // Goals: ball fully past the line inside the mouth.
  if (b.x < PITCH.left - PITCH.goalDepth + 6 && inMouth) return 1; // away scores
  if (b.x > PITCH.right + PITCH.goalDepth - 6 && inMouth) return 0; // home scores
  // Behind the goal but outside the mouth: bounce off the back net wall.
  if (b.x < PITCH.left - PITCH.goalDepth) { b.x = PITCH.left - PITCH.goalDepth; b.vx = Math.abs(b.vx) * 0.5; }
  if (b.x > PITCH.right + PITCH.goalDepth) { b.x = PITCH.right + PITCH.goalDepth; b.vx = -Math.abs(b.vx) * 0.5; }
  return -1;
}

export function startMatch(world) {
  resetKickoff(world, 0);
  world.score = [0, 0];
  world.clock = MATCH_SECONDS;
  world.stats = { shots: [0, 0], saves: [0, 0], poss: [0, 0], passes: [0, 0] };
  world.phase = PHASE_PLAY;
  world.time = 0;
  world.events.push('whistle');
}

export function stepWorld(world, input, dt) {
  world.events.length = 0;
  world.time += dt;
  if (world.phase === PHASE_GOAL) {
    world.goalTimer -= dt;
    world.goalFlash = Math.max(0, world.goalFlash - dt);
    world.crowdExcite = Math.max(0, world.crowdExcite - dt * 0.4);
    if (world.goalTimer <= 0) {
      resetKickoff(world, world.goalScorer === 0 ? 1 : 0);
      world.phase = PHASE_PLAY;
    }
    return;
  }
  if (world.phase !== PHASE_PLAY) return;

  // Clock.
  world.clock -= dt;
  world.stats.poss[world.lastTouch || 0] += dt;
  if (world.clock <= 0) {
    world.clock = 0;
    world.phase = PHASE_FULLTIME;
    world.events.push('whistle3');
    return;
  }

  const ctrl = world.players[world.controlled];
  const sprinting = input.sprint && ctrl.stamina > 1;
  if (sprinting) ctrl.stamina = Math.max(0, ctrl.stamina - PLAYER.staminaDrain * dt);
  else ctrl.stamina = Math.min(PLAYER.staminaMax, ctrl.stamina + PLAYER.staminaRegen * dt);
  const ctrlSpeed = PLAYER.maxSpeed * (sprinting ? PLAYER.sprintMult : 1);
  const mx = input.mx || 0, my = input.my || 0;
  if (mx || my) {
    const d = Math.hypot(mx, my) || 1;
    ctrl.vx += (mx / d) * PLAYER.accel * dt;
    ctrl.vy += (my / d) * PLAYER.accel * dt;
    const sp = Math.hypot(ctrl.vx, ctrl.vy);
    if (sp > ctrlSpeed) { ctrl.vx = (ctrl.vx / sp) * ctrlSpeed; ctrl.vy = (ctrl.vy / sp) * ctrlSpeed; }
  } else {
    ctrl.vx *= Math.exp(-6 * dt); ctrl.vy *= Math.exp(-6 * dt);
  }

  // Charge a shot while held; release fires toward the mouse or the goal.
  if (input.shootHeld) world.charge = Math.min(1, world.charge + dt / 0.7);
  if (input.shootReleased && world.charge > 0.05 && ctrl.shotCd <= 0) {
    const gx = goalTargetX(0);
    const gy = (PITCH.goalTop + PITCH.goalBottom) / 2 + (input.aimY !== undefined
      ? (input.aimY - (PITCH.goalTop + PITCH.goalBottom) / 2) * 0.4 : 0);
    const aimX = input.aimX !== undefined ? input.aimX : gx;
    const aimY = input.aimY !== undefined ? input.aimY : gy;
    const nearGoal = dist(world.ball.x, world.ball.y, gx, gy) < 420;
    if (dist(ctrl.x, ctrl.y, world.ball.x, world.ball.y) < 70) {
      kickBall(world, ctrl, nearGoal ? aimX : gx, nearGoal ? aimY : gy, 560 + world.charge * 380, world.charge > 0.5);
      ctrl.shotCd = 1.4;
      world.events.push('kick');
    }
    world.charge = 0;
  }
  if (input.passPressed) {
    if (dist(ctrl.x, ctrl.y, world.ball.x, world.ball.y) < 70 && passBall(world, ctrl)) {
      world.events.push('pass');
      // Control switches to the receiver.
      const recv = nearestToBall(world, 0, true);
      if (recv) world.controlled = world.players.indexOf(recv);
    }
  }
  if (input.switchPressed) {
    const candidates = world.players
      .map((p, i) => ({ p, i }))
      .filter(({ p }) => p.team === 0 && p.role !== 'GK');
    candidates.sort((a, b) => dist(a.p.x, a.p.y, world.ball.x, world.ball.y) - dist(b.p.x, b.p.y, world.ball.x, world.ball.y));
    const cur = candidates.findIndex(({ i }) => i === world.controlled);
    const next = candidates[(cur + 1) % candidates.length];
    if (next) world.controlled = next.i;
  }

  // AI for everyone except the controlled player.
  for (let i = 0; i < world.players.length; i += 1) {
    if (i === world.controlled) continue;
    const p = world.players[i];
    p.kickCd = Math.max(0, p.kickCd - dt);
    p.shotCd = Math.max(0, p.shotCd - dt);
    aiThink(world, p, dt);
  }
  ctrl.kickCd = Math.max(0, ctrl.kickCd - dt);
  ctrl.shotCd = Math.max(0, ctrl.shotCd - dt);

  // Integrate players, keep them on the pitch.
  for (const p of world.players) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.x = Math.max(PITCH.left - 30, Math.min(PITCH.right + 30, p.x));
    p.y = Math.max(PITCH.top + 6, Math.min(PITCH.bottom - 6, p.y));
    p.dive = Math.max(0, p.dive - dt);
  }
  // Keep players out of each other.
  for (let i = 0; i < world.players.length; i += 1) {
    for (let j = i + 1; j < world.players.length; j += 1) {
      const a = world.players[i], b = world.players[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2 - 4;
      if (d > 0 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }

  // Ball touches.
  for (const p of world.players) {
    p.hasBall = false;
    resolveBallPlayer(world, p, dt);
  }
  const scorer = stepBall(world, dt);
  if (scorer >= 0) {
    world.score[scorer] += 1;
    world.goalScorer = scorer;
    world.phase = PHASE_GOAL;
    world.goalTimer = 2.6;
    world.goalFlash = 2.6;
    world.crowdExcite = 1;
    world.events.push('goal');
    return;
  }
  // A keeper smothering a fast ball near the line counts as a save.
  for (const p of world.players) {
    if (p.role === 'GK' && dist(p.x, p.y, world.ball.x, world.ball.y) < 42 && Math.hypot(world.ball.vx, world.ball.vy) > 380) {
      world.ball.vx *= 0.25; world.ball.vy *= 0.25;
      world.stats.saves[p.team] += 1;
      world.events.push('save');
      p.dive = 0.5;
    }
  }
  // Auto-switch control to the home player nearest the ball when it changes hands.
  const nearest = nearestToBall(world, 0, true);
  if (nearest && world.players.indexOf(nearest) !== world.controlled) {
    const dNow = dist(world.players[world.controlled].x, world.players[world.controlled].y, world.ball.x, world.ball.y);
    const dNew = dist(nearest.x, nearest.y, world.ball.x, world.ball.y);
    if (dNew < 90 && dNew < dNow - 60) world.controlled = world.players.indexOf(nearest);
  }
  // Possession is tracked by last touch, accumulated with the clock above.
  if (world.phase !== PHASE_PLAY) return;
}

export { STEP };
