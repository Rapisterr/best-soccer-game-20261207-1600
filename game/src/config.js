// Merapi Cup — tuning numbers and colours in one place.
// The world is a fixed 1280x720 logical pitch; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const VIEW = { width: 1280, height: 720 };

export const PITCH = {
  left: 64, right: 1216, top: 92, bottom: 628,
  goalTop: 296, goalBottom: 424, goalDepth: 34,
};

export const MATCH_SECONDS = 120;
export const STEP = 1 / 60;

export const BALL = { radius: 9, friction: 0.4, maxSpeed: 980, kick: 420 };
export const PLAYER = {
  radius: 16, accel: 1500, maxSpeed: 300, sprintMult: 1.35,
  staminaMax: 100, staminaDrain: 26, staminaRegen: 15,
};

export const DIFFICULTY = [
  { name: 'AMATEUR', aiSpeed: 0.82, aiReact: 0.55, aiShot: 0.55, gk: 0.7 },
  { name: 'PRO', aiSpeed: 1.0, aiReact: 0.8, aiShot: 0.75, gk: 0.9 },
  { name: 'LEGEND', aiSpeed: 1.14, aiReact: 1.0, aiShot: 0.9, gk: 1.08 },
];

export const PALETTE = {
  night: '#0b1026', stand: '#141a33', stand2: '#10152b',
  grassA: '#2f9e4f', grassB: '#2a8f47', line: 'rgba(255,255,255,0.85)',
  home: '#e63946', homeDark: '#a91f2b', homeTrim: '#ffffff',
  away: '#2f6fed', awayDark: '#1d47a8', awayTrim: '#ffd23f',
  ball: '#f8f9fa', ballShade: '#c9ced6',
  hud: '#0d1330', hudEdge: '#2a3560', gold: '#ffd23f',
  text: '#f4f6fb', muted: '#aab3d0', banner: '#ffd23f',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

// Deterministic RNG (mulberry32) so staged screenshots replay exactly.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
