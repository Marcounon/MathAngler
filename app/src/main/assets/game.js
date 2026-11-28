/* MathAngler — an underwater multiplication game. All art is drawn in code. */
(() => {
'use strict';

// ---------------------------------------------------------------- helpers
const TAU = Math.PI * 2;
const $ = id => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const ri = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = t => 1 - (1 - t) * (1 - t);
const shuffle = arr => { for (let i = arr.length - 1; i > 0; i--) { const j = ri(0, i); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
};

// ---------------------------------------------------------------- config
// difficulty = how long you get to answer before the creature gets away / attacks
const DIFFS = [
  { id: 'easy', name: 'Easy', time: 8, mult: 1 },
  { id: 'medium', name: 'Medium', time: 5, mult: 1.5 },
  { id: 'hard', name: 'Hard', time: 3.5, mult: 2 },
  { id: 'extra', name: 'Extra Hard', time: 2.5, mult: 3 }
];
// answer mode: tap one of four bubbles, or type the answer on a number pad (a bit more time, more points)
const MODES = [
  { id: 'choice', name: 'Multiple choice', note: 'tap a bubble', extra: 0, mult: 1 },
  { id: 'type', name: 'Type it', note: '+1s \u00b7 x1.5 pts', extra: 1, mult: 1.5 }
];
let diff = DIFFS[1], ansMode = MODES[0], TIME_LIMIT = diff.time;
const MAX_HEARTS = 5;
const START_HEARTS = 3;
const BOSS_EVERY = 10;
const WIN_AT = 20;               // correct answers needed to win a dive
const LEVELS = [
  { name: 'Tiny Fry', at: 0 },
  { name: 'Little Lurker', at: 4 },
  { name: 'Glow Hunter', at: 9 },
  { name: 'Deep Stalker', at: 16 },
  { name: 'Abyss Terror', at: 25 },
  { name: 'LEVIATHAN', at: 36 }
];
// water colours per depth zone (top, bottom) — it gets darker as you grow and dive
const ZONES = [
  [[38, 190, 222], [12, 86, 150]],
  [[24, 150, 200], [8, 60, 120]],
  [[14, 98, 160], [6, 36, 84]],
  [[10, 64, 124], [4, 22, 60]],
  [[8, 40, 92], [2, 11, 36]],
  [[6, 24, 62], [1, 5, 20]]
];
const FISH_PALETTES = [
  ['#ff9f1c', '#ffd166', '#fff'], ['#ff5d8f', '#ffc2d4', '#fff'], ['#3ddc97', '#c8ffe0', '#fff'],
  ['#4cc9f0', '#caf4ff', '#fff'], ['#f9f871', '#fff', '#ff9f1c'], ['#c77dff', '#f0d9ff', '#fff'],
  ['#ff6b35', '#fff', '#222']
];

// ---------------------------------------------------------------- canvas
const cv = $('scene');
const ctx = cv.getContext('2d');
let W = 0, H = 0, U = 1, DPR = 1, time = 0;
let weeds = [], rocks = [], bubbles = [], plankton = [], bgFish = [], particles = [], floaters = [];

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  U = Math.min(W, H) / 360;
  buildScenery();
}

function buildScenery() {
  weeds = []; rocks = []; plankton = []; bgFish = [];
  const n = Math.round(W / (38 * U));
  for (let i = 0; i < n; i++) {
    weeds.push({ x: rand(0, W), h: rand(40, 120) * U, w: rand(5, 10) * U, ph: rand(0, TAU), hue: ri(130, 175), blades: ri(2, 4) });
  }
  for (let i = 0; i < Math.round(W / (120 * U)) + 2; i++) {
    rocks.push({ x: rand(0, W), w: rand(50, 130) * U, h: rand(18, 50) * U, c: ri(0, 2) });
  }
  for (let i = 0; i < 60; i++) plankton.push({ x: rand(0, W), y: rand(0, H), r: rand(0.6, 2) * U, ph: rand(0, TAU), sp: rand(4, 14) * U });
  for (let i = 0; i < 7; i++) bgFish.push({ x: rand(0, W), y: rand(H * 0.15, H * 0.7), s: rand(5, 11) * U, v: rand(10, 28) * U * (Math.random() < 0.5 ? -1 : 1) });
  while (bubbles.length < 26) bubbles.push(newBubble(true));
}
function newBubble(anywhere) {
  return { x: rand(0, W), y: anywhere ? rand(0, H) : H + 10, r: rand(1.5, 6) * U, v: rand(18, 55) * U, ph: rand(0, TAU) };
}
const floorY = () => H * 0.8;

// ---------------------------------------------------------------- audio
let actx = null, soundOn = store.get('ma_sound', true);
function initAudio() {
  if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
  try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; }
}
function tone(freq, dur, type, vol, slideTo, delay) {
  if (!actx || !soundOn) return;
  const t0 = actx.currentTime + (delay || 0);
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(actx.destination);
  o.start(t0); o.stop(t0 + dur + 0.03);
}
function noise(dur, vol, delay) {
  if (!actx || !soundOn) return;
  const len = Math.floor(actx.sampleRate * dur), buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = actx.createBufferSource(), g = actx.createGain(), f = actx.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 1400;
  g.gain.value = vol || 0.25; s.buffer = buf;
  s.connect(f); f.connect(g); g.connect(actx.destination);
  s.start(actx.currentTime + (delay || 0));
}
const sfx = {
  chomp() { noise(0.12, 0.4); tone(240, 0.12, 'square', 0.16, 70); tone(520, 0.09, 'sine', 0.2, 880, 0.08); tone(880, 0.12, 'sine', 0.18, 1320, 0.16); },
  wrong() { tone(220, 0.3, 'sawtooth', 0.16, 90); },
  hurt() { noise(0.25, 0.5); tone(160, 0.35, 'sawtooth', 0.22, 50); },
  escape() { tone(700, 0.25, 'sine', 0.14, 240); },
  tick() { tone(1100, 0.05, 'square', 0.07); },
  level() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.16, 'triangle', 0.2, null, i * 0.09)); },
  boss() { tone(90, 0.6, 'sawtooth', 0.22, 60); tone(135, 0.6, 'sawtooth', 0.14, 80, 0.15); },
  win() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, 'square', 0.12, null, i * 0.1)); noise(0.4, 0.4); },
  over() { [440, 370, 311, 233].forEach((f, i) => tone(f, 0.3, 'triangle', 0.2, null, i * 0.22)); },
  tap() { tone(660, 0.05, 'sine', 0.12); }
};

// ---------------------------------------------------------------- state
let mode = 'menu';              // menu | play | paused | over
let tables = store.get('ma_tables', [2, 3, 4, 5]).filter(n => n >= 1 && n <= 12);
diff = DIFFS.find(d => d.id === store.get('ma_diff', 'medium')) || DIFFS[1];
ansMode = MODES.find(m => m.id === store.get('ma_mode', 'choice')) || MODES[0];
const applyTime = () => { TIME_LIMIT = diff.time + ansMode.extra; };
const ptsMult = () => diff.mult * ansMode.mult;
applyTime();
const dangerTime = () => Math.min(2, TIME_LIMIT * 0.4);
let best = store.get('ma_best', 0);
let g = null;                   // current game
let shake = 0, flash = 0, zoneF = 1.4;
const angler = { x: 0, y: 0, R: 30, ox: 0, mouth: 0.15, hurt: 0, pulse: 0 };

function newGame() {
  return {
    score: 0, correct: 0, hearts: START_HEARTS, combo: 0, bestCombo: 0, eaten: 0, growth: 0, level: 0, maxLevel: 0,
    asked: 0, encounters: 0, phase: 'ask', timeLeft: TIME_LIMIT, lastTick: 9,
    q: null, prey: null, res: null, retry: [], missed: {}, lastKey: ''
  };
}

// ---------------------------------------------------------------- questions
function nextFact() {
  if (g.retry.length && g.retry[0].due <= g.asked) return g.retry.shift().fact;
  let a, b, key, tries = 0;
  do {
    a = pick(tables); b = ri(1, 12);
    key = Math.min(a, b) + 'x' + Math.max(a, b);
  } while (key === g.lastKey && ++tries < 12);
  return Math.random() < 0.5 ? [a, b] : [b, a];
}
function makeChoices(a, b) {
  const c = a * b, set = new Set();
  const rev = Number(String(c).split('').reverse().join(''));
  const cand = shuffle([a * (b + 1), a * (b - 1), (a + 1) * b, (a - 1) * b, c + 1, c - 1, c + 2, c - 2, c + 10, c - 10, rev]);
  for (const v of cand) { if (v > 0 && v !== c && set.size < 3) set.add(v); }
  let k = 3;
  while (set.size < 3) { if (c + k !== c) set.add(c + k); k++; }
  return shuffle([c, ...set]);
}
function askQuestion() {
  const [a, b] = nextFact();
  g.lastKey = Math.min(a, b) + 'x' + Math.max(a, b);
  g.q = { a, b, ans: a * b, choices: makeChoices(a, b) };
  g.asked++;
  g.phase = 'ask'; g.timeLeft = TIME_LIMIT; g.lastTick = 9; g.res = null;
  const qEl = $('question');
  qEl.textContent = a + ' × ' + b + ' = ?';
  qEl.classList.remove('reveal', 'pop'); void qEl.offsetWidth; qEl.classList.add('pop');
  ansBtns.forEach((btn, i) => { btn.textContent = g.q.choices[i]; btn.className = 'ans'; });
  $('timer').classList.remove('danger');
  typed = ''; showTyped('');
}

// ---------------------------------------------------------------- creatures
function spawnPrey() {
  g.encounters++;
  const lvl = g.level;
  const boss = g.encounters % BOSS_EVERY === 0;
  let type, hostile = false, hp = 1, r = (13 + lvl * 1.6) * U;
  if (boss) {
    type = 'squid'; hostile = true; hp = 3 + Math.floor(g.encounters / (BOSS_EVERY * 3)); r = (34 + lvl * 2) * U;
    showBanner('BOSS! Giant Squid!'); sfx.boss();
  } else {
    const hostileChance = Math.min(0.55, 0.25 + lvl * 0.06);
    if (g.encounters > 2 && Math.random() < hostileChance) {
      hostile = true;
      type = pick(lvl >= 2 ? ['jelly', 'puffer', 'shark', 'shark'] : ['jelly', 'puffer']);
      if (type === 'shark') r *= 1.5;
    } else type = 'fish';
  }
  g.prey = {
    type, hostile, boss, hp, maxHp: hp, r, x: W + r * 3, y: midY(), yOff: rand(-22, 22) * U,
    dir: -1, age: 0, scale: 1, gone: false, flash: 0, pal: pick(FISH_PALETTES), ph: rand(0, TAU)
  };
  askQuestion();
}
const midY = () => (mode === 'menu') ? (W > H ? H * 0.6 : H * 0.3) : lerp(84, H - (($('answers').offsetHeight || $('keypad').offsetHeight || 80) + 12), 0.5);
const anglerHomeX = () => (mode === 'menu') ? (W > H ? W * 0.22 : W * 0.5) : W * 0.16 + angler.R * 0.5;
const targetR = () => U * (24 + 36 * (1 - Math.exp(-(g ? g.growth : 8) / 28)));
const mouthX = () => angler.x + angler.ox + angler.R * 1.05;

// ---------------------------------------------------------------- answering
function answer(i) {
  if (mode !== 'play' || g.phase !== 'ask') return;
  initAudio();
  if (g.q.choices[i] === g.q.ans) hit(i); else miss('wrong', i);
}
// ---- typed answers (number pad)
let typed = '';
function showTyped(cls) {
  const el = $('typed'); el.textContent = typed || '?'; el.className = cls + (typed ? '' : ' empty');
}
function pressKey(k) {
  if (mode !== 'play' || g.phase !== 'ask' || ansMode.id !== 'type') return;
  initAudio();
  if (k === 'back') { typed = typed.slice(0, -1); showTyped(''); return; }
  if (k === 'ok') { if (typed) submitTyped(); return; }
  if (typed.length >= 3) return;
  typed += k; sfx.tap(); showTyped('');
  // as soon as you've typed as many digits as the answer has, it's checked
  if (typed.length >= String(g.q.ans).length) submitTyped();
}
function submitTyped() {
  if (Number(typed) === g.q.ans) { showTyped('good'); hit(-1); }
  else { showTyped('bad'); miss('wrong', -1); }
}
function markButtons(chosen) {
  ansBtns.forEach((btn, i) => {
    if (g.q.choices[i] === g.q.ans) btn.classList.add('correct');
    else if (i === chosen) btn.classList.add('wrong');
    else btn.classList.add('dim');
  });
}
function hit(i) {
  const p = g.prey, frac = clamp(g.timeLeft / TIME_LIMIT, 0, 1);
  const mult = 1 + Math.min(g.combo, 10) * 0.1;
  let pts = Math.round((50 + 150 * frac) * mult * ptsMult());
  g.combo++; g.correct++; g.bestCombo = Math.max(g.bestCombo, g.combo);
  markButtons(i);
  const label = frac > 0.7 ? 'LIGHTNING!' : frac > 0.4 ? 'FAST!' : 'Yum!';
  const lunge = Math.max(0, p.x - p.r * 0.6 - mouthX());
  if (p.hp > 1) {
    p.hp--; g.phase = 'resolve'; g.res = { kind: 'bossHit', t: 0, dur: 0.8, lunge };
  } else if (p.boss) {
    p.hp = 0; pts += Math.round(500 * ptsMult()); g.phase = 'resolve'; g.res = { kind: 'bossDie', t: 0, dur: 1.3, lunge };
  } else {
    g.phase = 'resolve'; g.res = { kind: 'eat', t: 0, dur: 0.75, lunge };
  }
  g.res.pts = pts; g.res.label = label; g.res.grow = (1 + 2 * frac) * (p.boss && p.hp === 0 ? 2.5 : 1);
  g.score += pts;
  updateHud();
}
function miss(reason, i) {
  const p = g.prey, q = g.q;
  g.combo = 0;
  const key = Math.min(q.a, q.b) + ' × ' + Math.max(q.a, q.b) + ' = ' + q.ans;
  g.missed[key] = (g.missed[key] || 0) + 1;
  g.retry.push({ fact: [q.a, q.b], due: g.asked + 2 });
  markButtons(i);
  const qEl = $('question');
  qEl.textContent = q.a + ' × ' + q.b + ' = ' + q.ans; qEl.classList.add('reveal');
  $('timer').classList.remove('danger');
  g.phase = 'resolve';
  if (p.hostile) {
    g.res = { kind: 'attack', t: 0, dur: 1.7, fromX: p.x, fromY: p.y };
    if (reason === 'wrong') sfx.wrong();
  } else {
    g.res = { kind: 'escape', t: 0, dur: 1.6 };
    p.dir = 1; sfx.escape(); if (reason === 'wrong') sfx.wrong();
    addFloater(p.x, p.y - p.r * 1.6, reason === 'timeout' ? 'Too slow! It got away!' : 'Oops! It got away!', '#ffd0d0');
    changeGrowth(-1.5);
  }
  updateHud();
}
function changeGrowth(d) {
  g.growth = Math.max(0, g.growth + d);
  let lvl = 0;
  for (let i = 0; i < LEVELS.length; i++) if (g.growth >= LEVELS[i].at) lvl = i;
  if (lvl > g.level && lvl > g.maxLevel) {
    g.maxLevel = lvl;
    if (g.hearts < MAX_HEARTS) g.hearts++;
    showBanner('You grew into a ' + LEVELS[lvl].name + '!');
    sfx.level(); angler.pulse = 1;
    burst(angler.x, angler.y, 40, ['#f9f871', '#5cf2c0', '#fff'], 260);
  }
  g.level = lvl;
  if (d > 0) angler.pulse = Math.max(angler.pulse, 0.5);
}

// ---------------------------------------------------------------- update
function update(dt) {
  const p = g.prey;
  angler.x = anglerHomeX(); angler.y = midY();
  if (g.phase === 'ask') {
    g.timeLeft -= dt; p.age += dt;
    const prog = clamp(1 - g.timeLeft / TIME_LIMIT, 0, 1);
    const farX = W * 0.9 - p.r, nearX = angler.x + angler.R * 1.15 + p.r * 1.2;
    const tx = lerp(farX, nearX, prog), ty = midY() + p.yOff * (1 - prog) + Math.sin(p.age * 2.4 + p.ph) * 7 * U;
    p.x += (tx - p.x) * Math.min(1, dt * 7); p.y += (ty - p.y) * Math.min(1, dt * 7);
    p.dir = -1;
    angler.ox += (0 - angler.ox) * Math.min(1, dt * 8);
    angler.mouth += ((0.14 + prog * 0.22 + Math.sin(time * 3) * 0.05) - angler.mouth) * Math.min(1, dt * 10);
    if (g.timeLeft <= dangerTime()) {
      $('timer').classList.add('danger');
      const tk = Math.ceil(g.timeLeft / dangerTime() * 4);
      if (tk < g.lastTick) { g.lastTick = tk; sfx.tick(); }
    }
    if (g.timeLeft <= 0) miss('timeout', -1);
  } else {
    const r = g.res; r.t += dt;
    const once = name => { if (r[name]) return false; r[name] = true; return true; };
    if (r.kind === 'eat' || r.kind === 'bossHit' || r.kind === 'bossDie') {
      const bite = 0.26;
      if (r.t < bite) {
        const k = easeOut(r.t / bite);
        angler.ox = r.lunge * k; angler.mouth = 1;
        if (r.kind === 'eat') { p.scale = 1 - 0.45 * k; p.y += (angler.y - p.y) * k * 0.4; }
      } else {
        if (once('bit')) {
          angler.mouth = 0; sfx.chomp();
          const bx = mouthX(), by = angler.y;
          addFloater(bx, by - angler.R * 1.5, '+' + r.pts, '#f9f871', 1.3);
          addFloater(bx, by - angler.R * 1.5 - 24 * U, r.label, r.label === 'Yum!' ? '#fff' : '#5cf2c0');
          if (r.kind === 'eat') {
            p.gone = true; g.eaten++;
            burst(bx, by, 22, [p.pal[0], p.pal[1], '#fff'], 200); bubbleBurst(bx, by, 8);
          } else if (r.kind === 'bossHit') {
            p.flash = 0.35; shake = 0.25; burst(p.x - p.r, p.y, 20, ['#ff5d8f', '#fff', '#c1121f'], 240);
            addFloater(p.x, p.y - p.r * 1.5, 'CHOMP!', '#ff9f1c', 1.2);
          } else {
            p.gone = true; g.eaten++; shake = 0.5; flash = 0.5; sfx.win();
            burst(p.x, p.y, 80, ['#ff5d8f', '#f9f871', '#fff', '#c77dff', '#5cf2c0'], 420); bubbleBurst(p.x, p.y, 30);
            showBanner('Squid defeated! +' + Math.round(500 * ptsMult()));
            if (g.hearts < MAX_HEARTS) g.hearts++;
          }
          changeGrowth(r.grow); updateHud();
        }
        angler.ox += (0 - angler.ox) * Math.min(1, dt * 7);
        if (r.kind === 'bossHit') p.x += (W * 0.9 - p.r - p.x) * Math.min(1, dt * 5);
      }
    } else if (r.kind === 'escape') {
      angler.mouth = r.t < 0.18 ? 0.9 : 0.05;
      p.x += (160 + 900 * r.t) * U * dt; p.y -= 50 * U * dt;
    } else if (r.kind === 'attack') {
      const strike = 0.28;
      if (r.t < strike) {
        const k = (r.t / strike) * (r.t / strike);
        p.x = lerp(r.fromX, angler.x + angler.R * 0.7 + p.r * 0.5, k); p.y = lerp(r.fromY, angler.y, k);
      } else {
        if (once('struck')) {
          g.hearts--; angler.hurt = 0.8; shake = 0.45; flash = 0.35; sfx.hurt();
          burst(angler.x + angler.R * 0.5, angler.y, 26, ['#ff3b3b', '#ffb0b0', '#fff'], 260);
          addFloater(angler.x + angler.R, angler.y - angler.R * 1.6, 'OUCH!', '#ff6b6b', 1.3);
          updateHud();
        }
        if (p.boss) { p.x += (W * 0.9 - p.r - p.x) * Math.min(1, dt * 4); }
        else { p.x -= 520 * U * dt; p.y -= 40 * U * dt; }
      }
      angler.mouth = 0.1;
    }
    if (r.t >= r.dur) endResolve();
  }
}
function endResolve() {
  if (g.hearts <= 0) return gameOver(false);
  if (g.correct >= WIN_AT) return gameOver(true);
  const p = g.prey;
  if (p.boss && !p.gone && p.hp > 0) { p.scale = 1; askQuestion(); }
  else spawnPrey();
}

// ambient scenery always animates (menu too)
function updateAmbient(dt) {
  time += dt;
  shake = Math.max(0, shake - dt); flash = Math.max(0, flash - dt);
  angler.hurt = Math.max(0, angler.hurt - dt); angler.pulse = Math.max(0, angler.pulse - dt * 1.6);
  angler.R += (targetR() - angler.R) * Math.min(1, dt * 4);
  const zt = mode === 'menu' ? 1.4 : (g ? Math.min(g.level + (g.growth - LEVELS[g.level].at) / 20, ZONES.length - 1) : 1);
  zoneF += (clamp(zt, 0, ZONES.length - 1) - zoneF) * Math.min(1, dt * 1.2);
  if (mode === 'menu') {
    angler.x = anglerHomeX() + Math.sin(time * 0.6) * 14 * U; angler.y = midY() + Math.sin(time * 0.9) * 8 * U;
    angler.ox = 0; angler.mouth = 0.2 + Math.sin(time * 2) * 0.08;
  }
  for (const b of bubbles) {
    b.y -= b.v * dt; b.x += Math.sin(time * 2 + b.ph) * 8 * U * dt;
    if (b.y < -10) Object.assign(b, newBubble(false));
  }
  for (const pl of plankton) { pl.x -= pl.sp * dt; if (pl.x < -5) { pl.x = W + 5; pl.y = rand(0, H); } }
  for (const f of bgFish) { f.x += f.v * dt; if (f.x < -40) f.x = W + 40; if (f.x > W + 40) f.x = -40; }
  for (let i = particles.length - 1; i >= 0; i--) {
    const q = particles[i]; q.life -= dt;
    if (q.life <= 0) { particles.splice(i, 1); continue; }
    q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.96; q.vy = q.vy * 0.96 + (q.bub ? -60 : 40) * U * dt;
  }
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i]; f.life -= dt; f.y -= 34 * U * dt;
    if (f.life <= 0) floaters.splice(i, 1);
  }
}
function burst(x, y, n, colors, speed) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), s = rand(0.2, 1) * speed * U;
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: rand(1.5, 4.5) * U, c: pick(colors), life: rand(0.4, 0.9), max: 0.9 });
  }
}
function bubbleBurst(x, y, n) {
  for (let i = 0; i < n; i++) particles.push({ x, y, vx: rand(-70, 70) * U, vy: rand(-110, -10) * U, r: rand(2, 6) * U, c: '#dff8ff', life: rand(0.6, 1.3), max: 1.3, bub: true });
}
function addFloater(x, y, text, color, size) {
  floaters.push({ x: clamp(x, 70 * U, W - 70 * U), y: Math.max(y, 96), text, color, life: 1.3, size: size || 1 });
}

// ---------------------------------------------------------------- drawing
const rgb = c => 'rgb(' + c.map(Math.round).join(',') + ')';
function zoneColor(idx) {
  const i = Math.floor(zoneF), f = zoneF - i, a = ZONES[i][idx], b = ZONES[Math.min(i + 1, ZONES.length - 1)][idx];
  return [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
}
function drawBackground() {
  const grd = ctx.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, rgb(zoneColor(0))); grd.addColorStop(1, rgb(zoneColor(1)));
  ctx.fillStyle = grd; ctx.fillRect(0, 0, W, H);
  const dark = zoneF / (ZONES.length - 1);

  // light rays from the surface, fading with depth
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const x = W * (0.08 + i * 0.18) + Math.sin(time * 0.3 + i) * 30 * U, w = (26 + (i % 3) * 16) * U;
    const lg = ctx.createLinearGradient(0, 0, 0, H * 0.85);
    lg.addColorStop(0, 'rgba(190,240,255,' + (0.16 * (1 - dark * 0.85)) + ')'); lg.addColorStop(1, 'rgba(190,240,255,0)');
    ctx.fillStyle = lg; ctx.beginPath();
    ctx.moveTo(x, 0); ctx.lineTo(x + w, 0); ctx.lineTo(x + w * 2.2 - 90 * U, H * 0.85); ctx.lineTo(x - 90 * U - w, H * 0.85); ctx.fill();
  }
  // glowing plankton, brighter in the deep
  for (const pl of plankton) {
    const a = (0.15 + 0.5 * dark) * (0.5 + 0.5 * Math.sin(time * 2 + pl.ph));
    ctx.fillStyle = 'rgba(160,255,240,' + a + ')';
    ctx.beginPath(); ctx.arc(pl.x, pl.y + Math.sin(time + pl.ph) * 4 * U, pl.r, 0, TAU); ctx.fill();
  }
  ctx.restore();

  // distant fish silhouettes
  ctx.fillStyle = 'rgba(0,20,50,0.28)';
  for (const f of bgFish) {
    const d = Math.sign(f.v);
    ctx.beginPath(); ctx.ellipse(f.x, f.y, f.s, f.s * 0.45, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(f.x - d * f.s * 0.8, f.y); ctx.lineTo(f.x - d * f.s * 1.6, f.y - f.s * 0.5); ctx.lineTo(f.x - d * f.s * 1.6, f.y + f.s * 0.5); ctx.fill();
  }

  // sea floor
  const fy = floorY();
  const rc = ['rgba(8,30,60,0.75)', 'rgba(14,44,78,0.7)', 'rgba(5,22,48,0.8)'];
  for (const r of rocks) {
    ctx.fillStyle = rc[r.c]; ctx.beginPath(); ctx.ellipse(r.x, fy + 6 * U, r.w / 2, r.h, 0, Math.PI, TAU); ctx.fill();
  }
  for (const w of weeds) {
    for (let b = 0; b < w.blades; b++) {
      const bx = w.x + (b - w.blades / 2) * w.w * 1.2, h = w.h * (0.6 + 0.4 * ((b * 7919 + 3) % 5) / 4);
      const sway = Math.sin(time * 1.1 + w.ph + b) * 14 * U;
      ctx.strokeStyle = 'hsla(' + w.hue + ',70%,' + (30 - dark * 14) + '%,0.9)'; ctx.lineWidth = w.w; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx, fy + 8 * U);
      ctx.bezierCurveTo(bx - sway, fy - h * 0.35, bx + sway * 1.3, fy - h * 0.7, bx + sway * 0.6, fy - h); ctx.stroke();
    }
  }
  const sg = ctx.createLinearGradient(0, fy, 0, H);
  const sc = zoneColor(1);
  sg.addColorStop(0, rgb([sc[0] + 70 * (1 - dark), sc[1] + 62 * (1 - dark) + 14, sc[2] + 18]));
  sg.addColorStop(1, rgb([sc[0] * 0.5, sc[1] * 0.5, sc[2] * 0.6]));
  ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, fy + 8 * U);
  for (let x = 0; x <= W; x += 40 * U) ctx.lineTo(x, fy + 8 * U + Math.sin(x * 0.012 + 1) * 5 * U);
  ctx.lineTo(W, fy + 8 * U); ctx.lineTo(W, H); ctx.fill();

  // bubbles
  for (const b of bubbles) drawBubble(b.x, b.y, b.r, 0.5);
}
function drawBubble(x, y, r, a) {
  ctx.strokeStyle = 'rgba(220,248,255,' + a + ')'; ctx.lineWidth = Math.max(1, r * 0.22);
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,' + a * 0.8 + ')';
  ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.22, 0, TAU); ctx.fill();
}
function glow(x, y, r, color, alpha) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, color.replace('A', alpha)); gr.addColorStop(1, color.replace('A', 0));
  ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
}

function drawAngler() {
  const R = angler.R * (1 + angler.pulse * 0.18), t = time;
  ctx.save();
  ctx.translate(angler.x + angler.ox, angler.y + Math.sin(t * 1.7) * R * 0.05);
  if (angler.hurt > 0) { ctx.translate(rand(-3, 3) * U, rand(-3, 3) * U); if (Math.floor(t * 18) % 2) ctx.globalAlpha = 0.55; }

  // lure glow lights up the water
  const sway = Math.sin(t * 2.2) * R * 0.08, lx = R * 1.32 + sway, ly = -R * 1.08 + Math.cos(t * 2.2) * R * 0.05;
  glow(lx, ly, R * (2.3 + Math.sin(t * 4) * 0.15), 'rgba(255,240,150,A)', 0.42);

  // tail
  ctx.save(); ctx.translate(-R * 0.95, 0); ctx.rotate(Math.sin(t * 5) * 0.28);
  ctx.fillStyle = '#4a2a7a'; ctx.beginPath(); ctx.moveTo(R * 0.15, 0);
  ctx.quadraticCurveTo(-R * 0.4, -R * 0.75, -R * 0.85, -R * 0.62); ctx.quadraticCurveTo(-R * 0.5, 0, -R * 0.85, R * 0.62);
  ctx.quadraticCurveTo(-R * 0.4, R * 0.75, R * 0.15, 0); ctx.fill(); ctx.restore();

  // dorsal spikes
  ctx.fillStyle = '#5b3596';
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * (1.08 + i * 0.1), bx = Math.cos(a) * R * 1.05, by = Math.sin(a) * R * 0.9;
    ctx.beginPath(); ctx.moveTo(bx - R * 0.12, by + R * 0.1); ctx.lineTo(bx - R * 0.14, by - R * (0.32 - i * 0.02)); ctx.lineTo(bx + R * 0.14, by + R * 0.06); ctx.fill();
  }

  // mouth interior
  ctx.fillStyle = '#4a0b1c'; ctx.beginPath(); ctx.ellipse(0, 0, R * 1.04, R * 0.88, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e0486b'; ctx.beginPath(); ctx.ellipse(R * 0.42, R * 0.2, R * 0.38, R * 0.16, 0.2, 0, TAU); ctx.fill();

  // body with a wedge cut out for the jaws
  const m0 = 0.14, ha = 0.13 + 0.5 * angler.mouth, hx = -R * 0.05, hy = R * 0.12, sx = 1.1, sy = 0.94;
  const up = [Math.cos(m0 - ha) * R * sx, Math.sin(m0 - ha) * R * sy], lo = [Math.cos(m0 + ha) * R * sx, Math.sin(m0 + ha) * R * sy];
  const bg = ctx.createRadialGradient(R * 0.1, -R * 0.45, R * 0.1, 0, 0, R * 1.15);
  bg.addColorStop(0, '#a877e0'); bg.addColorStop(0.5, '#643a9e'); bg.addColorStop(1, '#2e1757');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(lo[0], lo[1]);
  ctx.ellipse(0, 0, R * sx, R * sy, 0, m0 + ha, m0 - ha + TAU); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(210,180,255,0.35)'; ctx.lineWidth = R * 0.04; ctx.stroke();

  // spots
  ctx.fillStyle = 'rgba(40,16,80,0.45)';
  [[-0.5, -0.3, 0.1], [-0.3, 0.35, 0.08], [-0.7, 0.15, 0.07], [-0.15, -0.6, 0.06]].forEach(s => { ctx.beginPath(); ctx.arc(s[0] * R, s[1] * R, s[2] * R, 0, TAU); ctx.fill(); });

  // teeth
  ctx.fillStyle = '#fffbe8';
  const teeth = (p1, sign) => {
    const dx = p1[0] - hx, dy = p1[1] - hy, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, nx = -uy * sign, ny = ux * sign;
    for (let i = 0; i < 5; i++) {
      const f = 0.3 + i * 0.16, cx = hx + dx * f, cy = hy + dy * f, tl = R * (0.13 + i * 0.035), tw = R * 0.07;
      ctx.beginPath(); ctx.moveTo(cx - ux * tw, cy - uy * tw); ctx.lineTo(cx + ux * tw, cy + uy * tw); ctx.lineTo(cx + nx * tl, cy + ny * tl); ctx.fill();
    }
  };
  teeth(up, 1); teeth(lo, -1);

  // fin
  ctx.save(); ctx.translate(-R * 0.25, R * 0.42); ctx.rotate(0.5 + Math.sin(t * 6) * 0.3);
  ctx.fillStyle = '#7a4fc0'; ctx.beginPath(); ctx.ellipse(-R * 0.2, 0, R * 0.3, R * 0.13, 0, 0, TAU); ctx.fill(); ctx.restore();

  // eye
  const ex = R * 0.3, ey = -R * 0.48;
  ctx.fillStyle = '#fdfdd0'; ctx.beginPath(); ctx.arc(ex, ey, R * 0.19, 0, TAU); ctx.fill();
  ctx.fillStyle = '#16072e'; ctx.beginPath(); ctx.arc(ex + R * 0.05, ey + R * 0.02, R * 0.1, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex + R * 0.01, ey - R * 0.05, R * 0.04, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#2e1757'; ctx.lineWidth = R * 0.07; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ex - R * 0.2, ey - R * 0.24); ctx.lineTo(ex + R * 0.22, ey - R * 0.12); ctx.stroke();

  // lure stalk + bulb
  ctx.strokeStyle = '#5b3596'; ctx.lineWidth = R * 0.07;
  ctx.beginPath(); ctx.moveTo(R * 0.05, -R * 0.88); ctx.quadraticCurveTo(R * 0.7, -R * 2.0, lx, ly); ctx.stroke();
  glow(lx, ly, R * 0.5, 'rgba(255,250,200,A)', 0.9);
  ctx.fillStyle = '#fffbd0'; ctx.beginPath(); ctx.arc(lx, ly, R * 0.14, 0, TAU); ctx.fill();
  ctx.restore();
}

// --- prey are drawn facing right at the origin, then flipped by their direction
function eyeDot(x, y, r, angry) {
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.fillStyle = angry ? '#c1121f' : '#111'; ctx.beginPath(); ctx.arc(x + r * 0.25, y + r * 0.1, r * 0.55, 0, TAU); ctx.fill();
  if (angry) { ctx.strokeStyle = '#300'; ctx.lineWidth = r * 0.45; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - r * 1.1, y - r * 1.3); ctx.lineTo(x + r * 1.1, y - r * 0.6); ctx.stroke(); }
}
function drawFish(r, p) {
  const wag = Math.sin(time * 9 + p.ph) * 0.35;
  ctx.save(); ctx.translate(-r * 0.95, 0); ctx.rotate(wag); ctx.fillStyle = p.pal[1];
  ctx.beginPath(); ctx.moveTo(r * 0.2, 0); ctx.lineTo(-r * 0.7, -r * 0.6); ctx.lineTo(-r * 0.45, 0); ctx.lineTo(-r * 0.7, r * 0.6); ctx.fill(); ctx.restore();
  ctx.fillStyle = p.pal[1]; ctx.beginPath(); ctx.moveTo(-r * 0.3, -r * 0.55); ctx.quadraticCurveTo(0, -r * 1.2, r * 0.4, -r * 0.5); ctx.fill();
  const bg = ctx.createLinearGradient(0, -r * 0.7, 0, r * 0.7);
  bg.addColorStop(0, p.pal[0]); bg.addColorStop(1, p.pal[1]);
  ctx.fillStyle = bg; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.15, r * 0.7, 0, 0, TAU); ctx.fill();
  ctx.save(); ctx.clip(); ctx.fillStyle = p.pal[2]; ctx.globalAlpha = 0.75;
  ctx.fillRect(-r * 0.45, -r, r * 0.22, r * 2); ctx.fillRect(r * 0.05, -r, r * 0.22, r * 2); ctx.restore();
  ctx.fillStyle = p.pal[0]; ctx.beginPath(); ctx.ellipse(-r * 0.05, r * 0.25, r * 0.28, r * 0.12, 0.6 + wag, 0, TAU); ctx.fill();
  eyeDot(r * 0.62, -r * 0.15, r * 0.2, false);
  ctx.strokeStyle = '#3338'; ctx.lineWidth = r * 0.06; ctx.beginPath(); ctx.arc(r * 0.95, r * 0.22, r * 0.12, Math.PI * 0.9, Math.PI * 1.6); ctx.stroke();
}
function drawJelly(r, p) {
  const pulse = 1 + Math.sin(time * 4 + p.ph) * 0.08;
  glow(0, 0, r * 2.4, 'rgba(255,90,200,A)', 0.35);
  ctx.strokeStyle = 'rgba(255,170,230,0.85)'; ctx.lineWidth = r * 0.12; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * r * 0.36; ctx.beginPath(); ctx.moveTo(x, r * 0.1);
    for (let s = 1; s <= 6; s++) ctx.lineTo(x + Math.sin(time * 5 + i + s * 0.9) * r * 0.16, r * 0.1 + s * r * 0.26);
    ctx.stroke();
  }
  const bg = ctx.createRadialGradient(-r * 0.2, -r * 0.5, r * 0.1, 0, 0, r * 1.1);
  bg.addColorStop(0, 'rgba(255,220,250,0.95)'); bg.addColorStop(1, 'rgba(214,60,190,0.85)');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.ellipse(0, r * 0.15, r * pulse, r * 0.95 / pulse, 0, Math.PI, TAU);
  ctx.quadraticCurveTo(0, r * 0.45, -r * pulse, r * 0.15); ctx.fill();
  eyeDot(-r * 0.3, -r * 0.2, r * 0.16, true); eyeDot(r * 0.3, -r * 0.2, r * 0.16, true);
}
function drawPuffer(r, p) {
  const puff = 1 + Math.sin(time * 5 + p.ph) * 0.05; r *= puff;
  ctx.fillStyle = '#c98a00';
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * TAU, c = Math.cos(a), s = Math.sin(a);
    ctx.beginPath(); ctx.moveTo(c * r * 0.85 - s * r * 0.13, s * r * 0.85 + c * r * 0.13); ctx.lineTo(c * r * 1.38, s * r * 1.38); ctx.lineTo(c * r * 0.85 + s * r * 0.13, s * r * 0.85 - c * r * 0.13); ctx.fill();
  }
  ctx.fillStyle = '#e0a100'; ctx.beginPath(); ctx.moveTo(-r * 0.8, 0); ctx.lineTo(-r * 1.5, -r * 0.4); ctx.lineTo(-r * 1.5, r * 0.4); ctx.fill();
  const bg = ctx.createRadialGradient(-r * 0.2, -r * 0.4, r * 0.1, 0, 0, r);
  bg.addColorStop(0, '#fff3a0'); bg.addColorStop(1, '#f2b705');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff8dc'; ctx.beginPath(); ctx.ellipse(0, r * 0.45, r * 0.7, r * 0.4, 0, 0, TAU); ctx.fill();
  eyeDot(r * 0.4, -r * 0.25, r * 0.2, true);
  ctx.fillStyle = '#7a2b00'; ctx.beginPath(); ctx.ellipse(r * 0.82, r * 0.2, r * 0.12, r * 0.16, 0, 0, TAU); ctx.fill();
}
function drawShark(r, p) {
  const wag = Math.sin(time * 8 + p.ph) * 0.3;
  ctx.save(); ctx.translate(-r * 1.5, 0); ctx.rotate(wag); ctx.fillStyle = '#5f7389';
  ctx.beginPath(); ctx.moveTo(r * 0.3, 0); ctx.lineTo(-r * 0.6, -r * 0.9); ctx.lineTo(-r * 0.25, 0); ctx.lineTo(-r * 0.5, r * 0.6); ctx.fill(); ctx.restore();
  ctx.fillStyle = '#5f7389'; ctx.beginPath(); ctx.moveTo(-r * 0.4, -r * 0.5); ctx.lineTo(-r * 0.2, -r * 1.3); ctx.lineTo(r * 0.45, -r * 0.45); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-r * 0.1, r * 0.4); ctx.lineTo(-r * 0.5, r * 1.0); ctx.lineTo(r * 0.4, r * 0.4); ctx.fill();
  const bg = ctx.createLinearGradient(0, -r * 0.6, 0, r * 0.6);
  bg.addColorStop(0, '#7f96ad'); bg.addColorStop(0.55, '#8ea5ba'); bg.addColorStop(0.6, '#f1f5f9'); bg.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(-r * 1.6, 0);
  ctx.quadraticCurveTo(-r * 0.4, -r * 0.85, r * 1.0, -r * 0.4); ctx.quadraticCurveTo(r * 1.8, -r * 0.1, r * 1.7, r * 0.05);
  ctx.quadraticCurveTo(r * 0.6, r * 0.8, -r * 1.6, 0); ctx.fill();
  ctx.fillStyle = '#5a0f1f'; ctx.beginPath(); ctx.moveTo(r * 0.75, r * 0.2); ctx.lineTo(r * 1.5, r * 0.12); ctx.lineTo(r * 0.9, r * 0.42); ctx.fill();
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 4; i++) { const x = r * (0.85 + i * 0.15); ctx.beginPath(); ctx.moveTo(x, r * 0.19); ctx.lineTo(x + r * 0.07, r * 0.33); ctx.lineTo(x + r * 0.14, r * 0.17); ctx.fill(); }
  eyeDot(r * 0.95, -r * 0.18, r * 0.13, true);
  ctx.strokeStyle = '#4a5c6e'; ctx.lineWidth = r * 0.05;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(r * (0.35 - i * 0.16), -r * 0.2); ctx.lineTo(r * (0.3 - i * 0.16), r * 0.15); ctx.stroke(); }
}
function drawSquid(r, p) {
  glow(0, 0, r * 2.2, 'rgba(255,60,90,A)', 0.3);
  // tentacles reach forward (toward the angler)
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const y0 = (i - 3) * r * 0.17, len = r * (1.5 + (i % 2) * 0.5);
    ctx.strokeStyle = i % 2 ? '#c1121f' : '#e63946'; ctx.lineWidth = r * 0.15;
    ctx.beginPath(); ctx.moveTo(r * 0.5, y0);
    for (let s = 1; s <= 8; s++) { const f = s / 8; ctx.lineTo(r * 0.5 + len * f, y0 + (i - 3) * r * 0.2 * f + Math.sin(time * 4 + i * 1.3 + s * 0.8) * r * 0.16 * f); }
    ctx.stroke();
  }
  // mantle
  const bg = ctx.createRadialGradient(-r * 0.5, -r * 0.3, r * 0.1, -r * 0.3, 0, r * 1.5);
  bg.addColorStop(0, '#ff8fa3'); bg.addColorStop(0.6, '#e63946'); bg.addColorStop(1, '#8d0b1c');
  ctx.fillStyle = '#c1121f'; ctx.beginPath(); ctx.moveTo(-r * 1.9, 0); ctx.lineTo(-r * 1.2, -r * 0.95); ctx.lineTo(-r * 0.9, 0); ctx.lineTo(-r * 1.2, r * 0.95); ctx.fill();
  ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(-r * 1.9, 0);
  ctx.quadraticCurveTo(-r * 0.8, -r * 0.95, r * 0.5, -r * 0.6); ctx.quadraticCurveTo(r * 0.95, 0, r * 0.5, r * 0.6);
  ctx.quadraticCurveTo(-r * 0.8, r * 0.95, -r * 1.9, 0); ctx.fill();
  ctx.fillStyle = 'rgba(255,200,210,0.4)';
  [[-0.9, -0.2, 0.1], [-0.5, 0.3, 0.08], [-1.2, 0.15, 0.07], [-0.3, -0.35, 0.06]].forEach(s => { ctx.beginPath(); ctx.arc(s[0] * r, s[1] * r, s[2] * r, 0, TAU); ctx.fill(); });
  eyeDot(r * 0.3, -r * 0.3, r * 0.2, true); eyeDot(r * 0.3, r * 0.3, r * 0.2, true);
}
const PREY_DRAW = { fish: drawFish, jelly: drawJelly, puffer: drawPuffer, shark: drawShark, squid: drawSquid };

function drawPrey() {
  const p = g.prey; if (!p || p.gone) return;
  const r = p.r * p.scale;
  if (p.hostile && p.type !== 'jelly' && p.type !== 'squid') glow(p.x, p.y, r * 2.2, 'rgba(255,60,60,A)', 0.22 + Math.sin(time * 6) * 0.08);
  ctx.save(); ctx.translate(p.x, p.y);
  if (p.type !== 'jelly') ctx.scale(p.dir, 1);
  if (p.flash > 0) { p.flash -= 1 / 60; ctx.globalAlpha = 0.55 + 0.45 * Math.sin(time * 60); }
  PREY_DRAW[p.type](r, p);
  ctx.restore();

  if (g.phase === 'ask') {
    // little thought bubble so the question clearly belongs to this creature
    const txt = g.q.a + ' × ' + g.q.b, fs = 15 * U, by = p.y - r * (p.type === 'shark' ? 1.5 : 1.25) - fs * 1.1;
    ctx.font = '800 ' + fs + 'px ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif';
    const tw = ctx.measureText(txt).width + fs * 1.1;
    ctx.fillStyle = 'rgba(255,255,255,0.92)'; roundRect(p.x - tw / 2, by - fs * 0.85, tw, fs * 1.6, fs * 0.8); ctx.fill();
    ctx.beginPath(); ctx.arc(p.x - tw * 0.2, by + fs * 1.0, fs * 0.2, 0, TAU); ctx.fill();
    ctx.fillStyle = p.hostile ? '#b00020' : '#0a3a7a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, p.x, by);
  }
  if (p.boss) {
    const bw = p.r * 2.2, bx = p.x - bw / 2, by = p.y + p.r * 1.25;
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; roundRect(bx, by, bw, 8 * U, 4 * U); ctx.fill();
    ctx.fillStyle = '#ff4d6d'; roundRect(bx, by, bw * Math.max(0.001, p.hp / p.maxHp), 8 * U, 4 * U); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; roundRect(bx, by, bw, 8 * U, 4 * U); ctx.stroke();
  }
}
function roundRect(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function draw() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.save();
  if (shake > 0) ctx.translate(rand(-1, 1) * shake * 22 * U, rand(-1, 1) * shake * 22 * U);
  drawBackground();
  if (g && mode !== 'menu') drawPrey();
  drawAngler();
  for (const q of particles) {
    const a = clamp(q.life / q.max * 1.4, 0, 1);
    if (q.bub) drawBubble(q.x, q.y, q.r, a * 0.8);
    else { ctx.globalAlpha = a; ctx.fillStyle = q.c; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const f of floaters) {
    ctx.globalAlpha = clamp(f.life * 2, 0, 1);
    ctx.font = '800 ' + (19 * U * f.size) + 'px ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif';
    ctx.lineWidth = 4 * U; ctx.strokeStyle = 'rgba(0,16,40,0.85)'; ctx.lineJoin = 'round';
    ctx.strokeText(f.text, f.x, f.y); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  // danger vignette as the timer runs out
  if (mode === 'play' && g.phase === 'ask' && g.timeLeft < dangerTime()) {
    const a = (1 - g.timeLeft / dangerTime()) * (0.3 + 0.15 * Math.sin(time * 14));
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7);
    vg.addColorStop(0, 'rgba(255,0,0,0)'); vg.addColorStop(1, 'rgba(255,0,0,' + a + ')');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }
  if (flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + flash * 0.5 + ')'; ctx.fillRect(0, 0, W, H); }
}

// ---------------------------------------------------------------- UI
const ansBtns = Array.from(document.querySelectorAll('.ans'));
const HEART = '<svg viewBox="0 0 24 24"><path fill="#ff4d6d" stroke="#fff" stroke-width="1.5" d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3.1A4.6 4.6 0 0 1 20 10c0 5.8-8 11-8 11z"/></svg>';
let hudCache = '';
function updateHud() {
  const next = LEVELS[g.level + 1], cur = LEVELS[g.level];
  const pct = next ? clamp((g.growth - cur.at) / (next.at - cur.at), 0, 1) * 100 : 100;
  const key = [g.score, g.hearts, g.combo, g.correct, g.level, Math.round(pct)].join('|');
  if (key === hudCache) return; hudCache = key;
  $('score').textContent = g.score;
  $('combo').textContent = g.correct + '/' + WIN_AT + (g.combo >= 2 ? '  \u00b7  Streak x' + g.combo : '');
  $('levelName').textContent = cur.name;
  $('sizeFill').style.width = pct + '%';
  let h = '';
  for (let i = 0; i < Math.max(START_HEARTS, g.hearts); i++) h += i < g.hearts ? HEART : HEART.replace('<svg', '<svg class="lost"');
  $('hearts').innerHTML = h;
}
function showBanner(text) {
  const b = $('banner'); b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
}
function show(id, on) { $(id).classList.toggle('hidden', !on); }
function setMode(m) {
  mode = m;
  show('menu', m === 'menu'); show('pause', m === 'paused'); show('over', m === 'over');
  const playing = m === 'play' || m === 'paused';
  show('hud', playing); show('timer', playing);
  show('answers', playing && ansMode.id === 'choice'); show('keypad', playing && ansMode.id === 'type');
}
function startGame() {
  if (!tables.length) return;
  initAudio();
  g = newGame(); hudCache = ''; particles = []; floaters = [];
  angler.ox = 0; angler.hurt = 0;
  setMode('play'); updateHud(); spawnPrey();
  showBanner('Get ' + WIN_AT + ' right to win!');
}
function gameOver(won) {
  let bonus = 0;
  if (won) {
    bonus = Math.round(g.hearts * 100 * ptsMult()); g.score += bonus; sfx.win();
    burst(W / 2, H / 2, 90, ['#f9f871', '#5cf2c0', '#fff', '#ff5d8f', '#4cc9f0'], 460);
  } else sfx.over();
  const newBest = g.score > best;
  if (newBest) { best = g.score; store.set('ma_best', best); }
  $('overTitle').textContent = won ? (newBest ? 'YOU WIN! New best score!' : 'YOU WIN!') : (g.correct >= 10 ? 'So close! Try again!' : 'Nice try, little angler!');
  $('oScore').textContent = g.score; $('oBest').textContent = best; $('oEaten').textContent = g.correct + '/' + WIN_AT;
  $('oStreak').textContent = g.bestCombo; $('oSize').textContent = LEVELS[g.maxLevel].name;
  $('oDiff').textContent = diff.name + ' speed \u00b7 ' + TIME_LIMIT + 's per question \u00b7 ' + ansMode.name;
  $('oBonus').textContent = '+' + bonus; show('oBonusBox', won);
  const m = Object.keys(g.missed).sort((a, b) => g.missed[b] - g.missed[a]).slice(0, 6);
  $('practice').innerHTML = m.length ? 'Keep practicing: ' + m.map(k => '<i>' + k + '</i>').join('') : (won ? 'Perfect — no mistakes!' : '');
  // only a win can be recorded on the scoreboard
  show('nameRow', won); $('saveBtn').disabled = false; $('nameInput').disabled = false;
  $('nameInput').value = store.get('ma_name', '');
  renderBoard(-1);
  $('best').textContent = best;
  setMode('over');
}
function loadScores() {
  const s = store.get('ma_scores', []);
  return Array.isArray(s) ? s.filter(e => e && typeof e.score === 'number') : [];
}
function saveScore() {
  if (!g || $('saveBtn').disabled) return;
  const name = ($('nameInput').value || '').trim().slice(0, 12) || 'Angler';
  store.set('ma_name', name);
  const entry = { name, score: g.score, tables: tables.join(','), diff: diff.name + (ansMode.id === 'type' ? ', typed' : ''), when: Date.now() };
  const list = loadScores(); list.push(entry);
  list.sort((a, b) => b.score - a.score || a.when - b.when);
  const top = list.slice(0, 10); store.set('ma_scores', top);
  $('saveBtn').disabled = true; $('nameInput').disabled = true; $('nameInput').blur();
  sfx.level(); renderBoard(top.indexOf(entry));
}
function renderBoard(mark) {
  const list = loadScores(), box = $('board');
  box.innerHTML = '';
  if (!list.length) { box.textContent = 'No winning scores recorded yet.'; return; }
  box.appendChild(document.createTextNode('Top scores: '));
  list.slice(0, mark >= 5 ? 10 : 5).forEach((e, i) => {
    const el = document.createElement('i');
    el.textContent = (i + 1) + '. ' + e.name + '  ' + e.score + (e.diff ? '  (' + e.diff + ')' : '');
    if (i === mark) el.className = 'me';
    box.appendChild(el);
  });
}
function buildMenu() {
  const box = $('tables'); box.innerHTML = '';
  for (let n = 1; n <= 12; n++) {
    const b = document.createElement('button');
    b.className = 'tbl' + (tables.includes(n) ? ' on' : '');
    b.innerHTML = n + '<small>×</small>';
    b.onclick = () => {
      initAudio(); sfx.tap();
      if (tables.includes(n)) tables = tables.filter(x => x !== n); else tables.push(n);
      saveTables();
    };
    box.appendChild(b);
  }
  refreshMenu();
}
function buildDiffs() {
  const box = $('diffs');
  DIFFS.forEach(d => {
    const b = document.createElement('button');
    b.className = 'dif'; b.innerHTML = d.name + '<small>' + d.time + 's \u00b7 x' + d.mult + ' pts</small>';
    b.onclick = () => { initAudio(); sfx.tap(); diff = d; applyTime(); store.set('ma_diff', d.id); refreshMenu(); };
    box.appendChild(b);
  });
  MODES.forEach(m => {
    const b = document.createElement('button');
    b.className = 'dif'; b.innerHTML = m.name + '<small>' + m.note + '</small>';
    b.onclick = () => { initAudio(); sfx.tap(); ansMode = m; applyTime(); store.set('ma_mode', m.id); refreshMenu(); };
    $('modes').appendChild(b);
  });
}
function saveTables() { tables.sort((a, b) => a - b); store.set('ma_tables', tables); refreshMenu(); }
function refreshMenu() {
  Array.from($('tables').children).forEach((b, i) => b.classList.toggle('on', tables.includes(i + 1)));
  $('playBtn').disabled = !tables.length;
  $('playBtn').textContent = tables.length ? 'DIVE IN!' : 'Pick a table';
  $('best').textContent = best;
  $('soundBtn').textContent = 'Sound: ' + (soundOn ? 'On' : 'Off');
  Array.from($('diffs').children).forEach((b, i) => b.classList.toggle('on', DIFFS[i] === diff));
  Array.from($('modes').children).forEach((b, i) => b.classList.toggle('on', MODES[i] === ansMode));
}

ansBtns.forEach((btn, i) => btn.addEventListener('pointerdown', e => { e.preventDefault(); answer(i); }));
$('playBtn').onclick = startGame;
$('againBtn').onclick = startGame;
$('saveBtn').onclick = () => { initAudio(); saveScore(); };
$('nameInput').addEventListener('keydown', e => { if (e.key === 'Enter') saveScore(); });
$('menuBtn').onclick = () => { setMode('menu'); refreshMenu(); };
$('pauseBtn').onclick = () => { if (mode === 'play') setMode('paused'); };
$('resumeBtn').onclick = () => setMode('play');
$('quitBtn').onclick = () => { setMode('menu'); refreshMenu(); };
$('allBtn').onclick = () => { tables = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]; saveTables(); };
$('noneBtn').onclick = () => { tables = []; saveTables(); };
$('soundBtn').onclick = () => { soundOn = !soundOn; store.set('ma_sound', soundOn); initAudio(); sfx.tap(); refreshMenu(); };
document.querySelectorAll('#keypad button').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); pressKey(b.dataset.k); }));
window.addEventListener('keydown', e => {
  if (mode !== 'play') return;
  if (ansMode.id === 'type') {
    if (e.key >= '0' && e.key <= '9') pressKey(e.key);
    else if (e.key === 'Backspace') { e.preventDefault(); pressKey('back'); }
    else if (e.key === 'Enter') pressKey('ok');
  } else if (e.key >= '1' && e.key <= '4') answer(Number(e.key) - 1);
});
window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') setMode('paused'); });
document.addEventListener('contextmenu', e => e.preventDefault());

// Android back button (called from MainActivity). Returns true when handled here.
window.onAndroidBack = () => {
  if (mode === 'play') { setMode('paused'); return true; }
  if (mode === 'paused' || mode === 'over') { setMode('menu'); refreshMenu(); return true; }
  return false;
};

// ---------------------------------------------------------------- main loop
let last = 0;
function frame(ts) {
  const dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts;
  if (mode !== 'paused') {
    updateAmbient(dt);
    if (mode === 'play') {
      update(dt);
      if (mode === 'play') $('timerFill').style.cssText = timerStyle();
    }
  }
  draw();
  requestAnimationFrame(frame);
}
function timerStyle() {
  const f = g.phase === 'ask' ? clamp(g.timeLeft / TIME_LIMIT, 0, 1) : 0;
  const c = f > 0.5 ? '#5cf2c0' : f > 0.25 ? '#ffd166' : '#ff4d4d';
  return 'transform:scaleX(' + f + ');background:' + c;
}

resize(); buildDiffs(); buildMenu(); setMode('menu');
requestAnimationFrame(frame);

// test hook (harmless in production)
window.__ma = { get g() { return g; }, get mode() { return mode; }, get limit() { return TIME_LIMIT; } };
})();
