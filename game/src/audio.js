// Merapi Cup — WebAudio bleeps and crowd noise. No audio files, no
// network: every sound is synthesized. Safe to call before any user
// gesture; the context is created lazily and failures are swallowed.
let ctx = null;
let muted = false;

function ac() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch {
    ctx = null;
  }
  return ctx;
}

function tone(freq, dur, type, vol, slideTo) {
  const c = ac();
  if (!c || muted) return;
  try {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), c.currentTime + dur);
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + dur + 0.02);
  } catch { /* audio is decoration, never fatal */ }
}

function noiseBurst(dur, vol, lowpass) {
  const c = ac();
  if (!c || muted) return;
  try {
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lowpass || 1200;
    const g = c.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(c.destination);
    src.start();
  } catch { /* ignore */ }
}

export const sfx = {
  unlock() { ac(); },
  toggleMute() { muted = !muted; return muted; },
  isMuted() { return muted; },
  kick(power) { tone(140 + power * 60, 0.09, 'triangle', 0.25, 60); noiseBurst(0.05, 0.12, 900); },
  pass() { tone(520, 0.07, 'sine', 0.16, 700); },
  bounce() { tone(90, 0.06, 'sine', 0.12, 55); },
  click() { tone(660, 0.05, 'square', 0.08); },
  whistle(times) {
    for (let i = 0; i < (times || 1); i += 1) {
      setTimeout(() => tone(2350, 0.22, 'square', 0.12), i * 260);
    }
  },
  goal() {
    tone(523, 0.16, 'sine', 0.22);
    setTimeout(() => tone(659, 0.16, 'sine', 0.22), 140);
    setTimeout(() => tone(784, 0.3, 'sine', 0.24), 280);
    noiseBurst(1.4, 0.22, 2400);
  },
  save() { tone(880, 0.1, 'sine', 0.18, 440); noiseBurst(0.2, 0.1, 1800); },
};
