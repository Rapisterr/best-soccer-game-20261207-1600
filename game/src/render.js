// Merapi Cup — canvas renderer. Draws the stadium, pitch, players, ball,
// scoreboard, clock and screens. The view is the 1280x720 logical pitch
// letterboxed into the window, with stands filling the rest.
import { PITCH, VIEW, PALETTE, FONT, mulberry32 } from './config.js';
import { PHASE_TITLE, PHASE_GOAL, PHASE_FULLTIME } from './world.js';

const crowdRng = mulberry32(20261207);
const CROWD = [];
for (let i = 0; i < 900; i += 1) {
  CROWD.push({
    x: crowdRng(), y: crowdRng(),
    c: ['#ffd23f', '#f4f6fb', '#e63946', '#2f6fed', '#7ee081', '#ff9f43'][Math.floor(crowdRng() * 6)],
    s: 2 + crowdRng() * 2.4, ph: crowdRng() * Math.PI * 2,
  });
}

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStands(ctx, w, h, time, excite) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#070a1c');
  g.addColorStop(0.55, PALETTE.night);
  g.addColorStop(1, '#0a0e24');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Floodlight glow.
  for (const lx of [w * 0.12, w * 0.5, w * 0.88]) {
    const rg = ctx.createRadialGradient(lx, 0, 10, lx, 0, 320);
    rg.addColorStop(0, 'rgba(255,244,200,0.20)');
    rg.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(lx - 320, 0, 640, 320);
  }
  // Crowd dots, jumping when excited.
  for (const c of CROWD) {
    const jump = excite > 0 ? Math.abs(Math.sin(time * 9 + c.ph)) * 7 * excite : 0;
    ctx.fillStyle = c.c;
    ctx.globalAlpha = 0.5 + 0.4 * Math.sin(c.ph);
    ctx.fillRect(c.x * w, c.y * h * 0.16 + 6 - jump, c.s, c.s);
  }
  ctx.globalAlpha = 1;
}

function drawPitch(ctx, ox, oy, s) {
  const X = (x) => ox + x * s;
  const Y = (y) => oy + y * s;
  const W = (v) => v * s;
  // Grass stripes.
  for (let i = 0; i < 10; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
    const x0 = PITCH.left + (i * (PITCH.right - PITCH.left)) / 10;
    ctx.fillRect(X(x0), Y(PITCH.top), W((PITCH.right - PITCH.left) / 10) + 1, W(PITCH.bottom - PITCH.top));
  }
  ctx.strokeStyle = PALETTE.line;
  ctx.lineWidth = Math.max(1.5, 3 * s);
  ctx.strokeRect(X(PITCH.left), Y(PITCH.top), W(PITCH.right - PITCH.left), W(PITCH.bottom - PITCH.top));
  // Halfway line + centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(X(640), Y(PITCH.top));
  ctx.lineTo(X(640), Y(PITCH.bottom));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(X(640), Y(360), W(86), 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.line;
  ctx.beginPath();
  ctx.arc(X(640), Y(360), W(5), 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and arcs.
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.left : PITCH.right;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(X(Math.min(gx, gx + dir * 150)), Y(206), W(150), W(308));
    ctx.strokeRect(X(Math.min(gx, gx + dir * 62)), Y(268), W(62), W(184));
    ctx.beginPath();
    ctx.arc(X(gx + dir * 108), Y(360), W(72), side === 0 ? -Math.PI / 3 : Math.PI * 0.66, side === 0 ? Math.PI / 3 : Math.PI * 1.34);
    ctx.stroke();
  }
  // Goals: white frames with net hatching.
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.left : PITCH.right;
    const out = side === 0 ? -PITCH.goalDepth : PITCH.goalDepth;
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(X(Math.min(gx, gx + out)), Y(PITCH.goalTop), W(Math.abs(out)), W(PITCH.goalBottom - PITCH.goalTop));
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, 4 * s);
    ctx.strokeRect(X(Math.min(gx, gx + out)), Y(PITCH.goalTop), W(Math.abs(out)), W(PITCH.goalBottom - PITCH.goalTop));
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let ny = PITCH.goalTop + 12; ny < PITCH.goalBottom; ny += 12) {
      ctx.beginPath();
      ctx.moveTo(X(Math.min(gx, gx + out)), Y(ny));
      ctx.lineTo(X(Math.max(gx, gx + out)), Y(ny));
      ctx.stroke();
    }
  }
}

function drawPlayer(ctx, ox, oy, s, p, isControlled, time) {
  const X = (x) => ox + x * s;
  const Y = (y) => oy + y * s;
  const home = p.team === 0;
  const col = home ? PALETTE.home : PALETTE.away;
  const dark = home ? PALETTE.homeDark : PALETTE.awayDark;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(X(p.x), Y(p.y + 14), 15 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled-player ring, pulsing.
  if (isControlled) {
    ctx.strokeStyle = `rgba(255,210,63,${0.65 + 0.35 * Math.sin(time * 6)})`;
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.arc(X(p.x), Y(p.y), 24 * s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.moveTo(X(p.x), Y(p.y - 34));
    ctx.lineTo(X(p.x - 7), Y(p.y - 46));
    ctx.lineTo(X(p.x + 7), Y(p.y - 46));
    ctx.closePath();
    ctx.fill();
  }
  // Body: kit circle with trim ring and number.
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.arc(X(p.x), Y(p.y), 17 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.arc(X(p.x), Y(p.y - 2), 15 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = home ? PALETTE.homeTrim : PALETTE.awayTrim;
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.arc(X(p.x), Y(p.y - 2), 15 * s, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.round(15 * s)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), X(p.x), Y(p.y - 1));
  if (p.role === 'GK') {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold ${Math.round(9 * s)}px ${FONT}`;
    ctx.fillText('GK', X(p.x), Y(p.y + 26));
  }
}

function drawBall(ctx, ox, oy, s, ball) {
  const X = (x) => ox + x * s;
  const Y = (y) => oy + y * s;
  const lift = ball.z * s * 0.55;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(X(ball.x), Y(ball.y + 8), 10 * s, 4 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.ball;
  ctx.beginPath();
  ctx.arc(X(ball.x), Y(ball.y) - lift, 10 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1.2 * s;
  ctx.beginPath();
  ctx.arc(X(ball.x), Y(ball.y) - lift, 10 * s, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(X(ball.x), Y(ball.y) - lift, 3.2 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(X(ball.x) - 6 * s, Y(ball.y) - lift - 4 * s, 1.8 * s, 0, Math.PI * 2);
  ctx.arc(X(ball.x) + 6 * s, Y(ball.y) - lift + 3 * s, 1.8 * s, 0, Math.PI * 2);
  ctx.fill();
}

function drawHUD(ctx, w, world, charge) {
  const cx = w / 2;
  ctx.fillStyle = PALETTE.hud;
  roundRect(ctx, cx - 250, 10, 500, 56, 12);
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold 22px ${FONT}`;
  ctx.fillStyle = PALETTE.home;
  ctx.fillText('MERAPI', cx - 168, 30);
  ctx.fillStyle = PALETTE.away;
  ctx.fillText('KOMODO', cx + 168, 30);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 30px ${FONT}`;
  ctx.fillText(`${world.score[0]}  –  ${world.score[1]}`, cx, 32);
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText(fmtClock(world.clock), cx, 56);
  ctx.font = `13px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('MERAPI CUP · 5-A-SIDE', cx - 168, 56);
  ctx.fillText('2:00 MATCH', cx + 168, 56);
  // Shot-charge meter above the controlled player is drawn in world space;
  // the stamina bar sits bottom-left.
  const ctrl = world.players[world.controlled];
  ctx.fillStyle = 'rgba(13,19,48,0.85)';
  roundRect(ctx, 14, w > 900 ? 10 : 10, 190, 40, 8);
  ctx.fill();
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `11px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('SPRINT STAMINA', 24, 24);
  ctx.fillStyle = '#1d2b52';
  roundRect(ctx, 24, 30, 170, 10, 5);
  ctx.fill();
  ctx.fillStyle = ctrl.stamina > 30 ? '#7ee081' : '#ff9f43';
  roundRect(ctx, 24, 30, 170 * (ctrl.stamina / 100), 10, 5);
  ctx.fill();
  if (charge > 0.05) {
    ctx.fillStyle = 'rgba(13,19,48,0.85)';
    roundRect(ctx, cx - 110, 74, 220, 16, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.banner;
    roundRect(ctx, cx - 106, 77, 212 * charge, 10, 5);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('SHOT POWER', cx, 70);
  }
}

function banner(ctx, w, h, big, small) {
  ctx.fillStyle = 'rgba(7,10,28,0.55)';
  ctx.fillRect(0, h * 0.3, w, h * 0.4);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.banner;
  ctx.font = `bold ${Math.round(h * 0.16)}px ${FONT}`;
  ctx.fillText(big, w / 2, h * 0.42);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `${Math.round(h * 0.05)}px ${FONT}`;
  ctx.fillText(small, w / 2, h * 0.58);
}

export function render(ctx, w, h, world, opts) {
  const { time, charge } = opts;
  const s = Math.min(w / VIEW.width, h / VIEW.height);
  const ox = (w - VIEW.width * s) / 2;
  const oy = (h - VIEW.height * s) / 2;
  drawStands(ctx, w, h, time, world.crowdExcite);
  drawPitch(ctx, ox, oy, s);
  // Ball under players when low, over when lifted — draw ball first, then players.
  drawBall(ctx, ox, oy, s, world.ball);
  for (let i = 0; i < world.players.length; i += 1) {
    drawPlayer(ctx, ox, oy, s, world.players[i], i === world.controlled && world.phase !== PHASE_TITLE, time);
  }
  if (world.phase !== PHASE_TITLE) drawHUD(ctx, w, world, charge || 0);
  if (world.phase === PHASE_GOAL) {
    const scorer = world.goalScorer === 0 ? 'MERAPI REDS' : 'KOMODO BLUES';
    banner(ctx, w, h, 'GOAL!', `${scorer} score — ${world.score[0]} : ${world.score[1]}`);
  }
  if (world.phase === PHASE_TITLE) drawTitle(ctx, w, h, world, time);
  if (world.phase === PHASE_FULLTIME) drawFullTime(ctx, w, h, world);
}

function drawTitle(ctx, w, h, world, time) {
  ctx.fillStyle = 'rgba(7,10,28,0.72)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const pulse = 0.75 + 0.25 * Math.sin(time * 3);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold ${Math.round(h * 0.11)}px ${FONT}`;
  ctx.fillText('MERAPI CUP', w / 2, h * 0.2);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `${Math.round(h * 0.045)}px ${FONT}`;
  ctx.fillText('5-a-side under the floodlights  ·  Merapi Reds vs Komodo Blues', w / 2, h * 0.32);
  ctx.font = `bold ${Math.round(h * 0.04)}px ${FONT}`;
  ctx.fillStyle = PALETTE.home;
  ctx.fillText('MERAPI', w / 2 - 150, h * 0.44);
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('vs', w / 2, h * 0.44);
  ctx.fillStyle = PALETTE.away;
  ctx.fillText('KOMODO', w / 2 + 150, h * 0.44);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `${Math.round(h * 0.038)}px ${FONT}`;
  ctx.fillText('WASD / arrows — move    ·    SPACE hold & release — shoot    ·    X — pass    ·    Q — switch player', w / 2, h * 0.56);
  ctx.fillText('SHIFT — sprint    ·    Mouse click — shoot toward the click    ·    M — mute', w / 2, h * 0.63);
  const names = ['1  AMATEUR', '2  PRO', '3  LEGEND'];
  names.forEach((n, i) => {
    const sel = world.difficultyIndex === i;
    ctx.fillStyle = sel ? PALETTE.gold : 'rgba(244,246,251,0.55)';
    ctx.font = `bold ${Math.round(h * 0.042)}px ${FONT}`;
    ctx.fillText((sel ? '▸ ' : '   ') + n, w / 2, h * (0.72 + i * 0.06));
  });
  ctx.fillStyle = `rgba(244,246,251,${pulse})`;
  ctx.font = `bold ${Math.round(h * 0.055)}px ${FONT}`;
  ctx.fillText('PRESS ENTER TO KICK OFF', w / 2, h * 0.92);
}

function drawFullTime(ctx, w, h, world) {
  const [hs, as] = world.score;
  const result = hs > as ? 'MERAPI REDS WIN!' : hs < as ? 'KOMODO BLUES WIN!' : 'IT\'S A DRAW!';
  const totalPoss = Math.max(1, world.stats.poss[0] + world.stats.poss[1]);
  const possH = Math.round((world.stats.poss[0] / totalPoss) * 100);
  banner(ctx, w, h, 'FULL TIME', result);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold ${Math.round(h * 0.055)}px ${FONT}`;
  ctx.fillText(`${world.score[0]}  –  ${world.score[1]}`, w / 2, h * 0.68);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `${Math.round(h * 0.04)}px ${FONT}`;
  ctx.fillText(`Shots  ${world.stats.shots[0]} – ${world.stats.shots[1]}    ·    Saves  ${world.stats.saves[0]} – ${world.stats.saves[1]}    ·    Possession  ${possH}% – ${100 - possH}%`, w / 2, h * 0.78);
  ctx.fillStyle = 'rgba(244,246,251,0.85)';
  ctx.font = `bold ${Math.round(h * 0.042)}px ${FONT}`;
  ctx.fillText('Press ENTER to play again', w / 2, h * 0.88);
}
