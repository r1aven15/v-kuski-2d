/* В КУСКИ! — слэш-аркада. Чистый JS + Canvas 2D, без библиотек и сборки. */
(() => {
  'use strict';

  /* ================= КОНСТАНТЫ ================= */
  const W = 720, H = 1280;
  const SAVE_KEY = 'v_kuski_2d_v1';
  const GRAV = 1900;
  const MAX_SPEED = 1800;
  const DRAG_MAX = 240;
  const HERO_R = 22;
  const HIT_BASE = 82;
  const COL_H = 16;            // толщина площадки для столкновений (визуально 30)
  const HOME = { x: 150, y: 1130 };          // ноги героя на стартовой площадке
  const COIN_TARGET = { x: 652, y: 62 };      // куда летят монеты (пилюля в HUD)
  const TAU = Math.PI * 2;
  const SHARE_TEXT = 'Играю в «В КУСКИ!» — запусти героя и разруби ниндзя.';
  // Экономика: награда за уровень и бонус за серию убийств одним броском
  const REWARD_BASE = 80, REWARD_PER_LEVEL = 20, COMBO_BONUS = 4;
  const levelReward = (earned, level, mult) => Math.round((earned + REWARD_BASE + level * REWARD_PER_LEVEL) * (mult || 1));
  const comboBonus = (combo) => (combo >= 2 ? (combo - 1) * COMBO_BONUS : 0);

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const sign = (v) => (v < 0 ? -1 : 1);
  const mulberry = (a) => () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  /* ================= ДАННЫЕ ================= */
  const THEMES = [
    { // 0 — город, голубой день
      sky: ['#eef3ff', '#c6d3ff', '#93a8f0'], sun: '#fff7dc',
      far: '#bcc9f7', mid: '#a7b6f0', near: '#93a4e8', sil: '#c9d6fd', cloud: '#ffffff', floor: '#ff8a2a',
    },
    { // 1 — закат, крем и розовый
      sky: ['#fff9ec', '#ffe9cf', '#ffd6bd'], sun: '#ffd27a',
      far: '#ffe3c9', mid: '#ffd0b3', near: '#ffbe9f', sil: '#f0e4d6', cloud: '#fff6ea', floor: '#ff5fa2',
    },
    { // 2 — мятный день
      sky: ['#eafcf5', '#cff2e6', '#b2e6d6'], sun: '#f6fff0',
      far: '#c8efe3', mid: '#b3e5d6', near: '#9ddbc9', sil: '#d3f3e9', cloud: '#ffffff', floor: '#7a4fd6',
    },
    { // 3 — ночной город
      sky: ['#262d68', '#3a4590', '#5b69bd'], sun: '#ffe9a8',
      far: '#3d4792', mid: '#343d84', near: '#2b3370', sil: '#4853a4', cloud: '#93a0e6', floor: '#2f6fe0',
    },
  ];

  const HEROES = [
    {
      id: 'ninja', name: 'Ниндзя', desc: 'Основа отряда. Ровный герой без бонусов.', price: 0, bonus: {},
      suit: '#34405e', trim: '#4d5c88', head: '#232a40', hair: '#1c2233', mask: '#232a40', blade: '#e4ebf7', boot: '#1a1d28',
    },
    {
      id: 'ronin', name: 'Ронин', desc: '+15% монет за каждый уровень.', price: 200, bonus: { coins: 1.15 },
      suit: '#2b2f3c', trim: '#ff8a2a', head: '#ff8a2a', hair: '#23262e', mask: '#ff8a2a', blade: '#eef2f8', boot: '#1a1d28',
    },
    {
      id: 'master', name: 'Мастер клинка', desc: 'Клинок длиннее — проще попасть.', price: 500, bonus: { blade: 12 },
      suit: '#f5c518', trim: '#2f6fd6', head: '#f2c9a0', hair: '#2b2f3a', mask: null, blade: '#c9d4e6', boot: '#2f6fd6',
    },
    {
      id: 'neko', name: 'Некомаска', desc: '+1 герой на каждый уровень.', price: 900, bonus: { shots: 1 },
      suit: '#5a5f73', trim: '#e9ecf5', head: '#f7f8fc', hair: '#2b2f3a', mask: '#f7f8fc', blade: '#e6ebf5', boot: '#34384a',
    },
    {
      id: 'steel', name: 'Стальной', desc: '+1 герой и +10% монет.', price: 1400, bonus: { shots: 1, coins: 1.1 },
      suit: '#e23b3b', trim: '#f5c518', head: '#e23b3b', hair: '#b32424', mask: '#f5c518', blade: '#ffe27a', boot: '#8e1f1f',
    },
    {
      id: 'blade', name: 'Красный клинок', desc: 'Клинок длиннее и +15% монет.', price: 1900, bonus: { blade: 8, coins: 1.15 },
      suit: '#c92a2a', trim: '#1d1f28', head: '#c92a2a', hair: '#1d1f28', mask: '#1d1f28', blade: '#eef2f8', boot: '#1d1f28',
    },
  ];
  const heroById = (id) => HEROES.find((h) => h.id === id) || HEROES[0];

  const FOES = [
    { suit: '#262a33', trim: '#e23b3b', head: '#262a33', hair: '#1b1e26', mask: '#262a33', blade: '#cfd6e4', boot: '#14161c', weapon: 'katana' },
    { suit: '#5a6270', trim: '#1f2330', head: '#7b8496', hair: '#3c4352', mask: '#2a2f3b', blade: '#dfe6f2', boot: '#20242e', weapon: 'katana' },
    { suit: '#d93b3b', trim: '#23262e', head: '#d93b3b', hair: '#23262e', mask: '#23262e', blade: '#cfd6e4', boot: '#1a1d28', weapon: 'staff' },
    { suit: '#e07a2a', trim: '#23262e', head: '#e07a2a', hair: '#23262e', mask: '#23262e', blade: '#cfd6e4', boot: '#1a1d28', weapon: 'katana' },
  ];
  const BOSS_PAL = { suit: '#6d7486', trim: '#2a2f3c', head: '#8a93a8', hair: '#4a5162', mask: '#2a2f3c', blade: '#cfd6e4', boot: '#20242e', weapon: 'staff' };

  // Уровни: t — тема, s — число героев, p — площадки [x, y, w, вид], f — враги [площадка, сдвиг, 'b' — босс]
  const LEVELS = [
    { t: 0, s: 4, p: [[330, 652, 152, 0], [511, 884, 179, 1]], f: [[0, -28], [0, 28], [1, -1]] },
    { t: 0, s: 4, p: [[331, 652, 156, 0], [515, 950, 175, 1]], f: [[0, -28], [0, 28], [1, -28], [1, 28]] },
    { t: 1, s: 4, p: [[340, 591, 148, 1], [517, 969, 168, 2]], f: [[0, -28], [0, 28], [1, -28], [1, 28]] },
    { t: 2, s: 5, p: [[331, 651, 147, 2], [506, 874, 193, 0]], f: [[0, -44], [0, 0], [0, 44], [1, -28], [1, 28]] },
    { t: 3, s: 5, p: [[334, 642, 157, 0], [521, 927, 170, 1]], f: [[0, -44], [0, 0], [0, 44], [1, -44], [1, 0], [1, 44]] },
    { t: 0, s: 4, p: [[331, 624, 149, 0], [508, 953, 185, 1]], f: [[0, -42, 'b'], [0, 0], [0, 42], [1, -2]] },
    { t: 1, s: 5, p: [[333, 639, 150, 1], [516, 876, 177, 2]], f: [[0, -44], [0, 0], [0, 44], [1, -28], [1, 28]] },
    { t: 2, s: 4, p: [[347, 639, 160, 2], [535, 901, 156, 0]], f: [[0, -28], [0, 28], [1, -28], [1, 28]] },
    { t: 3, s: 5, p: [[331, 636, 163, 0], [530, 930, 162, 1]], f: [[0, -44], [0, 0], [0, 44], [1, -44], [1, 0], [1, 44]] },
    { t: 0, s: 5, p: [[342, 649, 146, 0], [516, 958, 173, 1]], f: [[0, -44], [0, 0], [0, 44], [1, -44], [1, 0], [1, 44]] },
    { t: 1, s: 5, p: [[331, 652, 146, 1], [507, 946, 167, 2]], f: [[0, -44], [0, 0], [0, 44], [1, -44], [1, 0], [1, 44]] },
    { t: 2, s: 5, p: [[337, 650, 151, 2], [516, 888, 160, 0]], f: [[0, -42, 'b'], [0, 0], [0, 42], [1, -28], [1, 28]] },
    { t: 3, s: 5, p: [[330, 639, 167, 0], [525, 920, 157, 1]], f: [[0, -44], [0, 0], [0, 44], [1, -44], [1, 0], [1, 44]] },
    { t: 0, s: 6, p: [[330, 648, 148, 0], [506, 952, 193, 1]], f: [[0, -44], [0, 0], [0, 44], [1, -64], [1, -22], [1, 22], [1, 64]] },
    { t: 1, s: 6, p: [[331, 620, 147, 1], [506, 978, 188, 2]], f: [[0, -44], [0, 0], [0, 44], [1, -64], [1, -22], [1, 22], [1, 64]] },
    { t: 2, s: 5, p: [[340, 639, 152, 2], [521, 890, 172, 0]], f: [[0, -44], [0, 0], [0, 44], [1, -44], [1, 0], [1, 44]] },
    { t: 3, s: 6, p: [[330, 589, 146, 0], [506, 899, 191, 1]], f: [[0, -44], [0, 0], [0, 44], [1, -64], [1, -22], [1, 22], [1, 64]] },
    { t: 0, s: 6, p: [[330, 622, 148, 0], [506, 863, 191, 1]], f: [[0, -42, 'b'], [0, 0], [0, 42], [1, -64], [1, -22], [1, 22], [1, 64]] },
  ];
  const BOSS_LEVELS = new Set([5, 11, 17]);

  /* ================= СОХРАНЕНИЕ ================= */
  const SAVE_KEY_ = SAVE_KEY;
  function freshSave() {
    return { coins: 0, unlocked: ['ninja'], hero: 'ninja', stars: {}, unlockedLevel: 0, current: 0, sound: true, music: true, tutorial: false };
  }
  let S = freshSave();
  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY_);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return;
      const base = freshSave();
      S = Object.assign(base, d);
      S.unlocked = Array.isArray(d.unlocked) ? d.unlocked.filter((id) => HEROES.some((h) => h.id === id)) : ['ninja'];
      if (!S.unlocked.includes('ninja')) S.unlocked.unshift('ninja');
      if (!S.unlocked.includes(S.hero)) S.hero = 'ninja';
      S.stars = S.stars && typeof S.stars === 'object' ? S.stars : {};
      S.coins = Math.max(0, Number(S.coins) || 0);
      S.unlockedLevel = clamp(Number(S.unlockedLevel) || 0, 0, LEVELS.length - 1);
      S.current = clamp(Number(S.current) || 0, 0, LEVELS.length - 1);
      S.sound = S.sound !== false;
      S.music = S.music !== false;
      S.tutorial = !!S.tutorial;
    } catch (e) { S = freshSave(); }
  }
  function save() {
    try { localStorage.setItem(SAVE_KEY_, JSON.stringify(S)); } catch (e) { /* приватный режим */ }
  }

  /* ================= ЗВУК ================= */
  let AC = null;
  function ac() {
    if (!AC) {
      try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; }
    }
    if (AC && AC.state === 'suspended') { AC.resume().catch(() => {}); }
    return AC;
  }
  function tone(freq, dur, type, vol, delay, slideTo) {
    const c = ac(); if (!c) return;
    const t0 = c.currentTime + (delay || 0);
    const o = c.createOscillator(); const g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.1, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.04);
  }
  function noise(dur, vol, delay, filtType, freq, q) {
    const c = ac(); if (!c) return;
    const t0 = c.currentTime + (delay || 0);
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = filtType || 'bandpass'; f.frequency.value = freq || 1200; f.Q.value = q || 1;
    const g = c.createGain();
    g.gain.setValueAtTime(vol || 0.2, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(c.destination);
    src.start(t0); src.stop(t0 + dur + 0.02);
  }
  const sfx = {
    launch(power) { if (!S.sound) return; noise(.24, .22, 0, 'bandpass', 800 + power * 1400, 1.1); tone(260 + power * 180, .28, 'sawtooth', .07, 0, 760 + power * 520); },
    bounce() { if (!S.sound) return; tone(170, .08, 'triangle', .09); },
    slice(n) { if (!S.sound) return; noise(.13, .3, 0, 'highpass', 1600 + n * 180, .8); tone(1350 + n * 110, .1, 'triangle', .08, 0, 760); tone(190, .17, 'square', .08, .01, 70); },
    armor() { if (!S.sound) return; noise(.15, .28, 0, 'bandpass', 2600, 2.2); tone(250, .22, 'square', .1, 0, 120); },
    coin() { if (!S.sound) return; tone(1320, .07, 'triangle', .06); tone(1760, .11, 'triangle', .06, .06); },
    win() { if (!S.sound) return; [523, 659, 784, 1046, 1318].forEach((f, i) => { tone(f, .24, 'triangle', .11, i * .09); tone(f / 2, .24, 'sine', .07, i * .09); }); },
    fail() { if (!S.sound) return; [392, 330, 262, 196].forEach((f, i) => tone(f, .3, 'sawtooth', .06, i * .13, f * .8)); },
    buy() { if (!S.sound) return; [660, 880, 1320].forEach((f, i) => tone(f, .16, 'triangle', .09, i * .07)); },
    tap() { if (!S.sound) return; tone(620, .05, 'triangle', .05); },
    ad() { if (!S.sound) return; tone(440, .35, 'sine', .06, 0, 900); },
  };

  /* Музыка: короткий синтезированный луп, без файлов */
  const MUSIC = { timer: 0, step: 0, next: 0 };
  const MEL = [
    69, null, 72, null, 76, null, 74, 72, 69, null, 67, null, 69, null, null, null,
    72, null, 76, null, 79, null, 76, 74, 72, null, 69, null, 67, null, 69, null,
  ];
  const BASS = [
    45, null, null, 45, 48, null, null, 45, 43, null, null, 43, 45, null, null, 45,
    41, null, null, 41, 45, null, null, 45, 43, null, null, 43, 48, null, 50, null,
  ];
  const KICK = [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0];
  const HAT = [0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 1, 1];
  const m2f = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function musicNote(c, midi, t, dur, type, vol) {
    if (midi == null) return;
    const o = c.createOscillator(); const g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(m2f(midi), t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + dur + 0.03);
  }
  function musicKick(c, t) {
    const o = c.createOscillator(); const g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.24, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.2);
  }
  function musicHat(c, t) {
    const len = Math.floor(c.sampleRate * 0.05);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 6500;
    const g = c.createGain(); g.gain.value = 0.045;
    src.connect(f); f.connect(g); g.connect(c.destination); src.start(t);
  }
  function musicTick() {
    const c = AC;
    if (!c || c.state !== 'running' || !S.music) return;
    const stepDur = 60 / 116 / 2;
    while (MUSIC.next < c.currentTime + 0.28) {
      const s = MUSIC.step % 32; const t = MUSIC.next;
      musicNote(c, MEL[s], t, 0.3, 'triangle', 0.065);
      musicNote(c, BASS[s], t, 0.34, 'sine', 0.12);
      if (KICK[s]) musicKick(c, t);
      if (HAT[s]) musicHat(c, t);
      MUSIC.next += stepDur; MUSIC.step++;
    }
  }
  function musicStart() {
    if (!S.music) return;
    const c = ac(); if (!c) return;
    if (MUSIC.timer) return;
    MUSIC.next = c.currentTime + 0.08; MUSIC.step = 0;
    MUSIC.timer = setInterval(musicTick, 60);
  }
  function musicStop() { if (MUSIC.timer) { clearInterval(MUSIC.timer); MUSIC.timer = 0; } }

  /* ================= СОСТОЯНИЕ ИГРЫ ================= */
  const G = {
    screen: 'menu', level: 0, theme: 0, bg: null,
    phase: 'idle',          // idle | aim | fly
    time: 0, shake: 0, hitstop: 0,
    platforms: [], enemies: [], pieces: [], coins: [], sparks: [], rings: [], popups: [], timers: [],
    hero: null, shotsLeft: 3, maxShots: 3, earned: 0, combo: 0, comboT: 0,
    aim: null, won: false, adTimer: 0, adDone: 0, lastHud: -1,
  };

  /* ================= DOM ================= */
  const $ = (id) => document.getElementById(id);
  const cv = $('game');
  const ctx = cv.getContext('2d');
  let toastTimer = 0;

  /* ================= МЕЛОЧИ РИСОВАНИЯ ================= */
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  /* ================= ФОН ================= */
  function cloud(c, cx, cy, r, alpha) {
    c.save(); c.globalAlpha = alpha; c.fillStyle = '#fff';
    c.beginPath();
    c.arc(cx - r * .7, cy + r * .12, r * .62, 0, TAU);
    c.arc(cx, cy - r * .12, r * .86, 0, TAU);
    c.arc(cx + r * .78, cy + r * .1, r * .64, 0, TAU);
    c.rect(cx - r * 1.15, cy + r * .12, r * 2.1, r * .62);
    c.fill(); c.restore();
  }
  function skyline(c, R, color, baseY, minH, maxH, minW, maxW) {
    c.fillStyle = color;
    let x = -30;
    while (x < W + 30) {
      const w = minW + R() * (maxW - minW);
      const h = minH + R() * (maxH - minH);
      const top = baseY - h;
      rr(c, x, top, w, h + 420, 10); c.fill();
      if (R() > .55) { rr(c, x + w * .25, top - 18, w * .5, 26, 8); c.fill(); }
      // окна
      c.save(); c.globalAlpha = .16; c.fillStyle = '#ffffff';
      const cols = Math.max(1, Math.floor(w / 26));
      const rows = Math.max(2, Math.floor(h / 34));
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        if (((i * 7 + j * 13 + Math.floor(x)) % 5) === 0) continue;
        c.fillRect(x + 12 + i * 26, top + 20 + j * 34, 11, 17);
      }
      c.restore();
      x += w + 4 + R() * 26;
    }
  }
  function tower(c, color, cx, baseY, k) {
    c.save(); c.fillStyle = color; c.globalAlpha = .9;
    // нижний ярус
    rr(c, cx - 60 * k, baseY - 190 * k, 120 * k, 480, 6); c.fill();
    // средний ярус
    rr(c, cx - 42 * k, baseY - 300 * k, 84 * k, 130 * k, 4); c.fill();
    // шатёр
    c.beginPath();
    c.moveTo(cx - 52 * k, baseY - 300 * k);
    c.quadraticCurveTo(cx - 20 * k, baseY - 370 * k, cx, baseY - 430 * k);
    c.quadraticCurveTo(cx + 20 * k, baseY - 370 * k, cx + 52 * k, baseY - 300 * k);
    c.closePath(); c.fill();
    // шпиль и звезда
    c.fillRect(cx - 3 * k, baseY - 470 * k, 6 * k, 44 * k);
    c.beginPath(); c.arc(cx, baseY - 476 * k, 9 * k, 0, TAU); c.fill();
    // окна-арки
    c.globalAlpha = .22; c.fillStyle = '#ffffff';
    for (let i = -1; i <= 1; i++) {
      rr(c, cx - 12 * k + i * 34 * k, baseY - 150 * k, 20 * k, 46 * k, 9 * k); c.fill();
    }
    c.restore();
  }
  function paintFloor(c, T) {
    // цветная полоса с зигзагом и диагональными полосами, как в аркадах
    c.save();
    c.beginPath();
    c.moveTo(0, 1180);
    for (let px = 0; px <= W + 48; px += 48) c.lineTo(px, 1170 + ((px / 48) % 2 ? 9 : -9));
    c.lineTo(W, H); c.lineTo(0, H); c.closePath();
    c.fillStyle = T.floor; c.fill();
    c.clip();
    c.globalAlpha = .12; c.fillStyle = '#000';
    for (let i = -2; i < 16; i++) {
      c.beginPath();
      c.moveTo(i * 72, 1150); c.lineTo(i * 72 + 36, 1150); c.lineTo(i * 72 + 36 - 140, H + 20); c.lineTo(i * 72 - 140, H + 20);
      c.closePath(); c.fill();
    }
    const g = c.createLinearGradient(0, 1150, 0, H);
    g.addColorStop(0, 'rgba(255,255,255,.2)'); g.addColorStop(.35, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.28)');
    c.globalAlpha = 1; c.fillStyle = g; c.fillRect(0, 1140, W, H - 1140);
    c.restore();
  }
  function paintBg(levelIdx, themeIdx) {
    const T = THEMES[themeIdx];
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    const R = mulberry(1000 + levelIdx * 7919);
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, T.sky[0]); g.addColorStop(.5, T.sky[1]); g.addColorStop(1, T.sky[2]);
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // солнце или луна
    x.globalAlpha = .85; x.fillStyle = T.sun;
    x.beginPath(); x.arc(110 + R() * 500, 240 + R() * 150, 94, 0, TAU); x.fill();
    x.globalAlpha = 1;
    // облака
    for (let i = 0; i < 4; i++) cloud(x, R() * W, 120 + R() * 230, 60 + R() * 60, .28 + R() * .22);
    // город
    skyline(x, mulberry(50 + levelIdx * 31), T.far, 730, 90, 190, 74, 130);
    tower(x, T.sil, 320 + R() * 140, 690, .82 + R() * .12);
    skyline(x, mulberry(90 + levelIdx * 37), T.mid, 830, 120, 230, 60, 120);
    skyline(x, mulberry(130 + levelIdx * 41), T.near, 1000, 150, 280, 70, 150);
    paintFloor(x, T);
    return c;
  }

  /* ================= ПЕРСОНАЖИ ================= */
  function drawBlade(c, x0, y0, x1, y1, color, w) {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(x0 + nx * w, y0 + ny * w);
    c.lineTo(x1, y1);
    c.lineTo(x0 - nx * w, y0 - ny * w);
    c.lineTo(x0 - nx * w * .5 - dx * .05, y0 - ny * w * .5 - dy * .05);
    c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = Math.max(1.4, w * .34);
    c.beginPath(); c.moveTo(x0 + nx * w * .3, y0 + ny * w * .3); c.lineTo(x1 - dx * .12, y1 - dy * .12); c.stroke();
  }
  function drawArmBlade(c, p, sx, sy, hx, hy, tipX, tipY, bw) {
    c.strokeStyle = p.trim; c.lineWidth = 12; c.lineCap = 'round';
    c.beginPath(); c.moveTo(sx, sy); c.lineTo(hx, hy); c.stroke();
    c.fillStyle = p.boot || '#1a1d28';
    c.beginPath(); c.arc(hx, hy, 7, 0, TAU); c.fill();
    drawBlade(c, hx, hy, tipX, tipY, p.blade, bw);
  }
  // Рисует персонажа: начало координат — ступни, смотрит вправо. Рост ~116.
  function drawChar(c, o) {
    const p = o.pal;
    const boss = !!o.armor;
    c.lineCap = 'round'; c.lineJoin = 'round';
    // ноги
    c.strokeStyle = p.suit; c.lineWidth = 13;
    c.beginPath(); c.moveTo(-7, -34); c.lineTo(-11, -9); c.stroke();
    c.beginPath(); c.moveTo(7, -34); c.lineTo(11, -9); c.stroke();
    // ступни
    c.fillStyle = p.boot || '#1a1d28';
    rr(c, -22, -12, 18, 12, 6); c.fill();
    rr(c, 4, -12, 18, 12, 6); c.fill();
    // задняя рука с клинком
    if (o.dual) drawArmBlade(c, p, -13, -66, -36, -44, -60, -68, 6);
    // торс
    c.fillStyle = p.suit;
    rr(c, -21, -80, 42, 52, 15); c.fill();
    // пояс и отделка
    c.fillStyle = p.trim;
    rr(c, -21, -46, 42, 11, 5); c.fill();
    // голова
    if (boss) {
      // шлем босса
      c.fillStyle = '#9aa3b8';
      c.beginPath(); c.arc(0, -97, 22, 0, TAU); c.fill();
      c.fillStyle = '#c3cbdd';
      c.beginPath(); c.arc(0, -100, 20, Math.PI * 1.05, Math.PI * 1.95); c.fill();
      // рога
      c.fillStyle = '#e8edf7';
      c.beginPath(); c.moveTo(-16, -110); c.quadraticCurveTo(-34, -122, -30, -140); c.quadraticCurveTo(-22, -124, -8, -116); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(16, -110); c.quadraticCurveTo(34, -122, 30, -140); c.quadraticCurveTo(22, -124, 8, -116); c.closePath(); c.fill();
      // визор
      c.fillStyle = '#252a38';
      rr(c, -19, -102, 38, 12, 5); c.fill();
      c.fillStyle = '#ff4b3e';
      c.shadowColor = '#ff4b3e'; c.shadowBlur = 12;
      c.beginPath(); c.ellipse(-8, -96, 5.5, 2.6, -0.15, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(8, -96, 5.5, 2.6, 0.15, 0, TAU); c.fill();
      c.shadowBlur = 0; c.shadowColor = 'transparent';
    } else {
      if (p.hair) { c.fillStyle = p.hair; c.beginPath(); c.arc(0, -100, 20.5, 0, TAU); c.fill(); }
      c.fillStyle = p.head;
      c.beginPath(); c.arc(0, -94, 17.5, 0, TAU); c.fill();
      if (p.mask) {
        c.fillStyle = p.mask;
        rr(c, -18, -101, 36, 15, 7); c.fill();
      }
      // глаза
      c.fillStyle = '#ffffff';
      c.beginPath(); c.ellipse(-7.5, -96, 5, 5.8, 0, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(7.5, -96, 5, 5.8, 0, 0, TAU); c.fill();
      c.fillStyle = '#161925';
      c.beginPath(); c.arc(-6, -95.6, 2.5, 0, TAU); c.fill();
      c.beginPath(); c.arc(9, -95.6, 2.5, 0, TAU); c.fill();
      // брови
      c.strokeStyle = '#161925'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(-14, -107); c.lineTo(-4, -103.5); c.stroke();
      c.beginPath(); c.moveTo(14, -107); c.lineTo(4, -103.5); c.stroke();
    }
    // передняя рука с оружием
    if (o.weapon === 'staff') {
      c.strokeStyle = p.trim; c.lineWidth = 12;
      c.beginPath(); c.moveTo(10, -66); c.lineTo(26, -48); c.stroke();
      c.fillStyle = '#b98a52';
      rr(c, 22, -112, 9, 86, 4); c.fill();
      c.fillStyle = p.blade;
      rr(c, 20, -118, 13, 10, 4); c.fill();
    } else if (o.weapon === 'rocket') {
      // боевой рукав-излучатель (как у тяжёлого врага)
      c.strokeStyle = p.trim; c.lineWidth = 12;
      c.beginPath(); c.moveTo(10, -66); c.lineTo(24, -50); c.stroke();
      c.fillStyle = '#2a2f3c';
      rr(c, 16, -62, 42, 18, 6); c.fill();
      c.fillStyle = '#ff8a2a';
      rr(c, 52, -59, 9, 12, 3); c.fill();
    } else {
      drawArmBlade(c, p, 11, -66, 28, -47, 62, -64, 6);
    }
  }

  function faceSVG(h) {
    return '<svg viewBox="0 0 40 40" aria-hidden="true">' +
      '<circle cx="20" cy="20" r="19" fill="' + h.suit + '"/>' +
      '<circle cx="20" cy="18" r="12.5" fill="' + (h.hair || h.head) + '"/>' +
      '<circle cx="20" cy="21.5" r="11" fill="' + h.head + '"/>' +
      (h.mask ? '<rect x="8" y="17.5" width="24" height="7.5" rx="3.6" fill="' + h.mask + '"/>' : '') +
      '<ellipse cx="15.5" cy="21.5" rx="3.2" ry="3.9" fill="#fff"/><ellipse cx="24.5" cy="21.5" rx="3.2" ry="3.9" fill="#fff"/>' +
      '<circle cx="16.7" cy="21.8" r="1.6" fill="#161925"/><circle cx="25.7" cy="21.8" r="1.6" fill="#161925"/>' +
      '<path d="M11 15.6 L18 17.6 M29 15.6 L22 17.6" stroke="#161925" stroke-width="2" stroke-linecap="round" opacity=".85"/>' +
      '</svg>';
  }
  function charSVG(h) {
    return '<svg viewBox="0 0 120 140" aria-hidden="true">' +
      '<ellipse cx="60" cy="132" rx="38" ry="8" fill="rgba(30,40,90,.18)"/>' +
      '<path d="M48 104 L42 126 M72 104 L78 126" stroke="' + h.suit + '" stroke-width="14" stroke-linecap="round"/>' +
      '<rect x="30" y="120" width="20" height="12" rx="6" fill="' + (h.boot || '#1a1d28') + '"/><rect x="70" y="120" width="20" height="12" rx="6" fill="' + (h.boot || '#1a1d28') + '"/>' +
      '<path d="M34 84 L2 44 L18 52 L42 76 Z" fill="' + h.blade + '"/>' +
      '<path d="M86 84 L118 44 L102 52 L78 76 Z" fill="' + h.blade + '"/>' +
      '<rect x="37" y="58" width="46" height="54" rx="16" fill="' + h.suit + '"/>' +
      '<rect x="37" y="94" width="46" height="12" rx="6" fill="' + h.trim + '"/>' +
      '<circle cx="60" cy="36" r="22" fill="' + (h.hair || h.head) + '"/>' +
      '<circle cx="60" cy="43" r="18.5" fill="' + h.head + '"/>' +
      (h.mask ? '<rect x="41" y="37" width="38" height="15" rx="7.5" fill="' + h.mask + '"/>' : '') +
      '<ellipse cx="50" cy="43" rx="5.4" ry="6.4" fill="#fff"/><ellipse cx="70" cy="43" rx="5.4" ry="6.4" fill="#fff"/>' +
      '<circle cx="51.8" cy="43.6" r="2.7" fill="#161925"/><circle cx="71.8" cy="43.6" r="2.7" fill="#161925"/>' +
      '<path d="M43 31 L55 35 M77 31 L65 35" stroke="#161925" stroke-width="3.4" stroke-linecap="round" opacity=".85"/>' +
      '</svg>';
  }

  /* ================= ПЛОЩАДКИ ================= */
  const PLAT_KINDS = [
    { top: '#c3cefb', a: '#8e9ce2', b: '#6a78c8' }, // 0 — камень
    { top: '#aab1c6', a: '#e0584a', b: '#c74338', band: '#8b90a6' }, // 1 — красная с серой кромкой
    { top: '#e6b07d', a: '#c07a45', b: '#96582c' }, // 2 — дерево
    { top: '#98a6c9', a: '#5a6584', b: '#3c4664' }, // 3 — тёмный сланец (стартовая)
  ];
  function drawPlatform(c, p) {
    const k = PLAT_KINDS[p.kind || 0];
    const x = p.x, y = p.y, w = p.w, h = 30;
    // тень
    c.fillStyle = 'rgba(30,40,90,.16)';
    c.beginPath(); c.ellipse(x + w / 2, y + h + 16, w * .42, 8, 0, 0, TAU); c.fill();
    // подпорки
    if (!p.home) {
      c.strokeStyle = 'rgba(40,50,100,.32)'; c.lineWidth = 9; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x + 22, y + h - 2); c.lineTo(x + 42, y + h + 24); c.stroke();
      c.beginPath(); c.moveTo(x + w - 22, y + h - 2); c.lineTo(x + w - 42, y + h + 24); c.stroke();
    }
    // тело
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, k.a); g.addColorStop(1, k.b);
    c.fillStyle = g;
    rr(c, x, y, w, h, 10); c.fill();
    if (k.band) {
      c.fillStyle = k.band;
      rr(c, x, y, w, 12, 10); c.fill();
      c.fillRect(x, y + 7, w, 6);
    }
    // кромка
    c.fillStyle = k.top;
    rr(c, x + 9, y + 3, w - 18, 5.5, 3); c.fill();
    // низ темнее
    c.fillStyle = 'rgba(0,0,0,.16)';
    rr(c, x + 8, y + h - 9, w - 16, 6, 3); c.fill();
  }

  /* ================= ЗАГРУЗКА УРОВНЯ ================= */
  function loadLevel(idx) {
    idx = clamp(idx, 0, LEVELS.length - 1);
    const L = LEVELS[idx];
    const hero = heroById(S.hero);
    G.level = idx;
    G.theme = L.t;
    G.bg = paintBg(idx, L.t);
    G.platforms = [{ x: 60, y: HOME.y, w: 180, kind: 3, home: true }];
    L.p.forEach((a) => G.platforms.push({ x: a[0], y: a[1], w: a[2], h: 30, kind: a[3] || 0 }));
    G.maxShots = L.s + (hero.bonus.shots || 0);
    G.shotsLeft = G.maxShots;
    G.enemies = L.f.map((a, i) => {
      const plat = G.platforms[1 + a[0]];
      const ox = clamp(a[1] || 0, -plat.w / 2 + 26, plat.w / 2 - 26);
      const bx = plat.x + plat.w / 2 + ox;
      const boss = a[2] === 'b';
      const look = boss ? BOSS_PAL : FOES[(idx + i) % FOES.length];
      const walkMax = Math.max(0, Math.min(26, plat.w / 2 - 24 - Math.abs(ox)));
      return {
        bx, x: bx, y: plat.y, ph: rnd(0, TAU), wspd: rnd(1.1, 1.7), walk: walkMax * rnd(.5, 1),
        look, pal: look, weapon: boss ? 'rocket' : look.weapon, boss, armor: boss ? 1 : 0,
        flying: false, vx: 0, vy: 0, alive: true, tilt: 0, inv: 0,
      };
    });
    G.pieces = []; G.coins = []; G.sparks = []; G.rings = []; G.popups = []; G.timers = [];
    G.earned = 0; G.combo = 0; G.comboT = 0; G.shake = 0; G.hitstop = 0;
    G.aim = null; G.won = false; G.phase = 'idle';
    G.hero = { x: HOME.x, y: HOME.y - 54, vx: 0, vy: 0, spin: 0, spinV: 0, restT: 0, trail: [], present: true };
    $('hint').hidden = !!(S.tutorial || idx > 0);
    updateHud();
  }

  function schedule(t, fn) { G.timers.push({ t, fn }); }
  const aliveCount = () => G.enemies.reduce((n, e) => n + (e.alive ? 1 : 0), 0);

  /* ================= ЗАПУСК И ПОЛЁТ ================= */
  function spawnHomeHero() {
    G.hero.x = HOME.x; G.hero.y = HOME.y - 54; G.hero.vx = 0; G.hero.vy = 0;
    G.hero.spin = 0; G.hero.spinV = 0; G.hero.restT = 0; G.hero.trail = []; G.hero.present = true; G.hero.flyT = 0;
    G.phase = 'idle'; G.combo = 0;
  }
  function launch(vx, vy) {
    if (G.phase !== 'idle' || !G.hero || !G.hero.present) return false;
    const len = Math.hypot(vx, vy);
    if (len > MAX_SPEED) { vx = vx / len * MAX_SPEED; vy = vy / len * MAX_SPEED; }
    G.phase = 'fly';
    G.shotsLeft = Math.max(0, G.shotsLeft - 1);
    G.hero.vx = vx; G.hero.vy = vy;
    G.hero.spin = 0; G.hero.spinV = (vx >= 0 ? 1 : -1) * 16;
    G.hero.restT = 0; G.hero.flyT = 0; G.hero.trail = [{ x: G.hero.x, y: G.hero.y }];
    G.combo = 0; G.comboT = 0;
    S.tutorial = true; save();
    $('hint').hidden = true;
    updateShots();
    const pw = Math.min(1, Math.hypot(vx, vy) / MAX_SPEED);
    sfx.launch(pw);
    G.rings.push({ x: G.hero.x, y: G.hero.y, age: 0, life: .35, r0: 18, r1: 92, color: '255,255,255' });
    G.shake = Math.max(G.shake, 4);
    return true;
  }
  function endFlight() {
    if (G.phase !== 'fly') return;
    G.phase = 'idle';
    if (G.hero) G.hero.present = false;
    if (aliveCount() === 0) return; // победа уже запланирована
    if (G.shotsLeft > 0) schedule(0.42, spawnHomeHero);
    else schedule(0.55, finishFail);
  }

  const PL_H = 30;
  function collidePlatform(H, p) {
    const cx = clamp(H.x, p.x, p.x + p.w);
    const cy = clamp(H.y, p.y, p.y + COL_H);
    let dx = H.x - cx, dy = H.y - cy;
    let d = Math.hypot(dx, dy);
    if (d >= HERO_R) return;
    let nx, ny;
    if (d < 0.0001) {
      // центр внутри — выталкиваем вверх
      nx = 0; ny = -1; d = 0.001;
    } else { nx = dx / d; ny = dy / d; }
    const push = HERO_R - d;
    H.x += nx * push; H.y += ny * push;
    const vn = H.vx * nx + H.vy * ny;
    if (vn < 0) {
      const rest = 0.52;
      const tx = -ny, ty = nx;
      let vt = H.vx * tx + H.vy * ty;
      const vnOut = -vn * rest;
      vt *= 0.86;
      H.vx = nx * vnOut + tx * vt;
      H.vy = ny * vnOut + ty * vt;
      if (vn < -320) { sfx.bounce(); G.shake = Math.max(G.shake, 2); }
    }
  }

  function stepHero(h) {
    const B = G.hero;
    B.vy += GRAV * h;
    B.x += B.vx * h; B.y += B.vy * h;
    B.spin += B.spinV * h;
    B.flyT = (B.flyT || 0) + h;
    // след
    B.trail.push({ x: B.x, y: B.y });
    if (B.trail.length > 22) B.trail.shift();
    // границы мира
    if (B.x < HERO_R) { B.x = HERO_R; if (B.vx < 0) { B.vx = -B.vx * 0.55; sfx.bounce(); } }
    if (B.x > W - HERO_R) { B.x = W - HERO_R; if (B.vx > 0) { B.vx = -B.vx * 0.55; sfx.bounce(); } }
    if (B.y < -700) { B.y = -700; if (B.vy < 0) B.vy = 0; }
    if (B.y > H + 90 || B.flyT > 9) { endFlight(); return; }
    // площадки
    for (let i = 0; i < G.platforms.length; i++) collidePlatform(B, G.platforms[i]);
    // враги
    for (let i = 0; i < G.enemies.length; i++) {
      const e = G.enemies[i];
      if (e.alive) trySlice(B, e);
    }
    if (G.phase !== 'fly') return;
    // остановка
    if (Math.hypot(B.vx, B.vy) < 150) {
      B.restT += h;
      if (B.restT > 0.55) endFlight();
    } else B.restT = 0;
  }

  function trySlice(H, e) {
    const hero = heroById(S.hero);
    const ecx = e.x, ecy = e.y - 60;
    const dx = H.x - ecx, dy = H.y - ecy;
    const hitR = HIT_BASE + (hero.bonus.blade || 0) + (e.boss ? 10 : 0);
    if (dx * dx + dy * dy > hitR * hitR) return;
    const speed = Math.hypot(H.vx, H.vy);
    if (speed < 260) return;
    if (e.inv > 0) return;
    if (e.armor > 0) {
      // сбиваем шлем
      e.armor = 0;
      e.inv = 0.6;
      e.flying = true;
      e.vx = sign(H.vx || 1) * 540;
      e.vy = -320;
      const dir = sign(H.vx || 1);
      G.pieces.push({ x: ecx, y: ecy - 46, vx: dir * 320 + rnd(-80, 80), vy: -520, a: 0, va: rnd(-9, 9), pal: { suit: '#9aa3b8', trim: '#c3cbdd', head: '#9aa3b8', hair: '#c3cbdd', mask: null, blade: '#e8edf7', boot: '#252a38' }, node: 'helmet', half: 0, age: 0, life: 2.4, scale: 1 });
      sfx.armor();
      sparks(ecx, ecy, 14, '#ffe27a');
      G.shake = Math.max(G.shake, 9);
      popup(ecx, ecy - 78, 'ШЛЕМ СНЯТ!', '#ffcf3f', 40);
      H.vx *= 0.9; H.vy *= 0.9;
      return;
    }
    killEnemy(e, H);
  }

  function killEnemy(e, H) {
    if (!e.alive) return;
    e.alive = false;
    const ecx = e.x, ecy = e.y - 60;
    const dir = H ? sign(H.vx || 1) : 1;
    // две половинки
    const cut = rnd(-0.5, 0.5);
    const base = e.pal;
    for (let half = 0; half < 2; half++) {
      G.pieces.push({
        x: ecx, y: ecy, vx: dir * rnd(120, 320) + rnd(-60, 60) + (half ? 0 : rnd(-40, 40)),
        vy: (half ? -1 : 1) * rnd(180, 380) - 180,
        a: cut + (half ? Math.PI : 0) * (Math.random() < .5 ? 0 : 1), va: rnd(-9, 9) * (half ? -1 : 1),
        pal: base, weapon: e.weapon, half, age: 0, life: 2.6, scale: e.boss ? 1.14 : 1,
      });
    }
    // монеты
    const drop = e.boss ? 14 : 5;
    G.earned += drop;
    for (let i = 0; i < drop; i++) {
      G.coins.push({ x: ecx + rnd(-16, 16), y: ecy + rnd(-16, 16), vx: rnd(-320, 320), vy: rnd(-620, -260), age: 0, delay: rnd(0, .12), gone: false });
    }
    // эффекты
    sparks(ecx, ecy, 18, '#ffffff');
    G.rings.push({ x: ecx, y: ecy, age: 0, life: .42, r0: 20, r1: 140 + (e.boss ? 40 : 0), color: '255,255,255' });
    G.shake = Math.max(G.shake, e.boss ? 15 : 10);
    G.hitstop = Math.max(G.hitstop, e.boss ? .085 : .05);
    G.combo++; G.comboT = 1.4;
    sfx.slice(G.combo);
    const bonus = comboBonus(G.combo);
    if (bonus > 0) {
      G.earned += bonus;
      for (let i = 0; i < bonus; i++) G.coins.push({ x: ecx + rnd(-16, 16), y: ecy + rnd(-16, 16), vx: rnd(-260, 260), vy: rnd(-560, -240), age: 0, delay: rnd(.05, .2) });
      popup(ecx, ecy - 92, '×' + G.combo + '! +' + bonus, '#ff8a2a', 58);
    }
    if (H) { H.vx *= 0.96; H.vy *= 0.96; }
    if (aliveCount() === 0 && !G.won) {
      schedule(0.95, finishWin);
    }
  }

  function sparks(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU), s = rnd(180, 720);
      G.sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120, age: 0, life: rnd(.25, .55), color, size: rnd(3, 7) });
    }
  }
  function popup(x, y, text, color, size) {
    G.popups.push({ x, y, text, color, size: size || 44, age: 0, life: .95 });
  }

  /* ================= ФИЗИКА КУСОЧКОВ, МОНЕТ, ЭФФЕКТОВ ================= */
  function stepPieces(dt) {
    for (let i = G.pieces.length - 1; i >= 0; i--) {
      const p = G.pieces[i];
      p.age += dt;
      if (p.age > p.life || p.y > H + 160) { G.pieces.splice(i, 1); continue; }
      p.vy += GRAV * 0.85 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt;
      // пол внизу
      if (p.y > 1210) { p.y = 1210; p.vy = -p.vy * 0.35; p.vx *= 0.7; p.va *= 0.6; }
    }
  }
  function stepCoins(dt) {
    for (let i = G.coins.length - 1; i >= 0; i--) {
      const c = G.coins[i];
      c.age += dt;
      if (c.age < c.delay) continue;
      const t = c.age - c.delay;
      if (t < 0.28) {
        c.vy += GRAV * 0.8 * dt; c.x += c.vx * dt; c.y += c.vy * dt;
      } else {
        // магнит к счётчику
        const dx = COIN_TARGET.x - c.x, dy = COIN_TARGET.y - c.y;
        const d = Math.hypot(dx, dy) || 1;
        const sp = Math.min(2400, 500 + (t - 0.28) * 3400);
        c.x += dx / d * sp * dt; c.y += dy / d * sp * dt;
        if (d < 44) { sfx.coin(); G.coins.splice(i, 1); }
      }
    }
  }
  function stepFx(dt) {
    for (let i = G.sparks.length - 1; i >= 0; i--) {
      const s = G.sparks[i]; s.age += dt;
      if (s.age > s.life) { G.sparks.splice(i, 1); continue; }
      s.vy += GRAV * 0.6 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.985;
    }
    for (let i = G.rings.length - 1; i >= 0; i--) {
      const r = G.rings[i]; r.age += dt; if (r.age > r.life) G.rings.splice(i, 1);
    }
    for (let i = G.popups.length - 1; i >= 0; i--) {
      const p = G.popups[i]; p.age += dt; if (p.age > p.life) G.popups.splice(i, 1);
    }
  }
  function stepBosses(dt) {
    for (const e of G.enemies) {
      if (!e.alive) continue;
      if (e.inv > 0) e.inv = Math.max(0, e.inv - dt);
      if (e.flying) {
        e.vy += GRAV * 0.9 * dt;
        e.x += e.vx * dt; e.y += e.vy * dt;
        e.tilt = clamp(e.vx / 900, -.5, .5);
        if (e.x < 40) { e.x = 40; e.vx = -e.vx * 0.4; }
        if (e.x > W - 40) { e.x = W - 40; e.vx = -e.vx * 0.4; }
        if (e.y > H + 90) { e.alive = false; knockByFall(e); continue; }
        // приземление на площадку
        if (e.vy > 0) {
          for (const p of G.platforms) {
            if (e.x > p.x + 10 && e.x < p.x + p.w - 10 && e.y >= p.y && e.y <= p.y + 26) {
              e.y = p.y; e.vx = 0; e.vy = 0; e.flying = false; e.tilt = 0;
            }
          }
        }
      } else {
        e.x = e.bx + Math.sin((G.time + e.ph) * e.wspd) * e.walk;
      }
    }
  }
  function knockByFall(e) {
    // босс сам упал с платформы — засчитываем
    const ecx = e.x, ecy = Math.min(H - 40, e.y - 60);
    const drop = 14;
    G.earned += drop;
    for (let i = 0; i < drop; i++) G.coins.push({ x: ecx + rnd(-16, 16), y: ecy, vx: rnd(-300, 300), vy: rnd(-640, -280), age: 0, delay: rnd(0, .12) });
    sparks(ecx, ecy, 16, '#ffe27a');
    G.shake = Math.max(G.shake, 12);
    popup(ecx, ecy - 60, 'ПАДЕНИЕ!', '#ffcf3f', 40);
    if (aliveCount() === 0 && !G.won) schedule(0.95, finishWin);
  }

  /* ================= ОБНОВЛЕНИЕ ================= */
  function update(dt) {
    G.time += dt;
    G.shake = Math.max(0, G.shake - dt * 42);
    for (let i = G.timers.length - 1; i >= 0; i--) {
      const t = G.timers[i];
      t.t -= dt;
      if (t.t <= 0) { G.timers.splice(i, 1); t.fn(); }
    }
    if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) G.combo = 0; }
    stepBosses(dt);
    if (G.phase === 'fly') {
      const steps = clamp(Math.ceil(dt / (1 / 120)), 1, 8);
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        if (G.phase !== 'fly') break;
        stepHero(h);
      }
    }
    stepPieces(dt);
    stepCoins(dt);
    stepFx(dt);
    // HUD-монеты
    const shown = shownCoins();
    if (shown !== G.lastHud) { G.lastHud = shown; $('hudCoins').textContent = shown; }
  }

  /* ================= ИСХОДЫ ================= */
  function finishWin() {
    if (G.won || G.screen !== 'game') return;
    G.won = true;
    G.phase = 'idle';
    const hero = heroById(S.hero);
    const stars = G.shotsLeft >= 2 ? 3 : G.shotsLeft >= 1 ? 2 : 1;
    const old = S.stars[G.level] || 0;
    const full = levelReward(G.earned, G.level, hero.bonus.coins || 1);
    const gain = stars > old ? full : Math.max(1, Math.round(full * 0.35));
    S.coins += gain;
    if (stars > old) S.stars[G.level] = stars;
    if (G.level + 1 > S.unlockedLevel) S.unlockedLevel = Math.min(LEVELS.length - 1, G.level + 1);
    S.current = Math.min(LEVELS.length - 1, Math.max(S.current, G.level + 1));
    save();
    // заполняем окно победы
    $('winKicker').textContent = 'Уровень ' + (G.level + 1);
    $('winCoins').textContent = '+' + gain;
    const st = $('winStars').children;
    for (let i = 0; i < 3; i++) st[i].classList.remove('on');
    $('winNote').textContent = stars > old ? 'Новый рекорд звёзд! Дальше — уровень ' + Math.min(LEVELS.length, G.level + 2) + '.'
      : 'Звёзды не выросли, поэтому монет меньше. Попробуй пройти чище!';
    $('btnNext').textContent = G.level + 1 >= LEVELS.length ? 'Финальный экран' : 'Дальше';
    setScreen('win');
    setTimeout(() => { for (let i = 0; i < stars; i++) setTimeout(() => st[i].classList.add('on'), i * 160); }, 120);
    sfx.win();
  }
  function finishFail() {
    if (G.won || G.screen !== 'game' || aliveCount() === 0) return;
    $('failKicker').textContent = 'Уровень ' + (G.level + 1);
    $('failNote').textContent = aliveCount() === 1 ? 'Остался один враг. Попробуй другой угол или отскок от стены.'
      : 'Осталось врагов: ' + aliveCount() + '. Попробуй другой угол или отскок от стены.';
    setScreen('fail');
    sfx.fail();
  }
  function finishAd() {
    G.shotsLeft += 1;
    updateShots();
    spawnHomeHero();
    setScreen('game');
    showToast('+1 герой. Вперёд!');
  }

  /* ================= ОТРИСОВКА ================= */
  function drawEnemy(c, e) {
    const x = e.x, y = e.y;
    if (!e.flying) {
      c.fillStyle = 'rgba(30,40,90,.2)';
      c.beginPath(); c.ellipse(x, y + 4, 28, 7, 0, 0, TAU); c.fill();
    }
    c.save();
    c.translate(x, y);
    if (e.flying) c.rotate(e.tilt);
    c.scale(-1, 1);
    const s = e.boss ? 1.14 : 1;
    c.scale(s, s);
    const bob = e.flying ? 0 : Math.sin((G.time + e.ph) * 2.2) * 1.6;
    c.translate(0, bob);
    drawChar(c, { pal: e.pal, weapon: e.weapon, armor: e.armor > 0 });
    c.restore();
  }
  function drawPieces(c) {
    for (const p of G.pieces) {
      const fade = clamp((p.life - p.age) / 0.5, 0, 1);
      c.save();
      c.globalAlpha = fade;
      c.translate(p.x, p.y);
      c.rotate(p.a);
      c.beginPath();
      if (p.half === 0) c.rect(-120, -160, 240, 160); else c.rect(-120, 0, 240, 160);
      c.clip();
      if (p.node === 'helmet') {
        c.scale(-1, 1);
        c.translate(0, 100);
        drawChar(c, { pal: p.pal, weapon: 'katana', armor: true });
      } else {
        c.scale(-1, 1);
        c.translate(0, 50);
        c.scale(p.scale, p.scale);
        drawChar(c, { pal: p.pal, weapon: p.weapon, dual: false });
      }
      c.restore();
    }
  }
  function drawHero(c) {
    const H = G.hero;
    if (!H) return;
    const hero = heroById(S.hero);
    const pal = { suit: hero.suit, trim: hero.trim, head: hero.head, hair: hero.hair, mask: hero.mask, blade: hero.blade, boot: hero.boot };
    if (H.present && G.phase !== 'fly') {
      // герой дома, ждёт броска
      const bob = Math.sin(G.time * 2.4) * 3;
      c.fillStyle = 'rgba(20,26,58,.28)';
      c.beginPath(); c.ellipse(HOME.x, HOME.y + 4, 42 - bob, 9, 0, 0, TAU); c.fill();
      c.save();
      c.translate(HOME.x, HOME.y + bob);
      drawChar(c, { pal, dual: true, weapon: 'dual' });
      c.restore();
      return;
    }
    if (G.phase !== 'fly') return;
    // след полёта
    const tr = H.trail;
    if (tr.length > 2) {
      c.save();
      c.lineCap = 'round'; c.lineJoin = 'round';
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 1; i < tr.length; i++) {
          const k = i / (tr.length - 1);
          c.strokeStyle = pass === 0 ? 'rgba(255,255,255,' + (0.22 * k) + ')' : 'rgba(255,255,255,' + (0.78 * k) + ')';
          c.lineWidth = pass === 0 ? 30 * k : 8 * k;
          c.beginPath(); c.moveTo(tr[i - 1].x, tr[i - 1].y); c.lineTo(tr[i].x, tr[i].y); c.stroke();
        }
      }
      c.restore();
    }
    c.save();
    c.translate(H.x, H.y);
    c.rotate(H.spin);
    c.translate(0, 54);
    drawChar(c, { pal, dual: true, weapon: 'dual' });
    c.restore();
  }
  function aimPreview() {
    const a = G.aim; if (!a) return null;
    const dx = a.x - a.sx, dy = a.y - a.sy;
    const len = Math.hypot(dx, dy);
    if (len < 14) return null;
    const power = clamp(len / DRAG_MAX, 0, 1);
    const speed = Math.max(560, MAX_SPEED * power);
    const vx = dx / len * speed, vy = dy / len * speed;
    const pts = [];
    let x = HOME.x, y = HOME.y - 54, px = vx, py = vy;
    const h = 1 / 60;
    for (let i = 0; i < 110; i++) {
      py += GRAV * h; x += px * h; y += py * h;
      if (i % 2 === 0) pts.push({ x, y });
      let hit = false;
      for (const p of G.platforms) {
        if (x > p.x - HERO_R && x < p.x + p.w + HERO_R && y > p.y - HERO_R && y < p.y + COL_H + HERO_R) { hit = true; break; }
      }
      if (hit || x < -40 || x > W + 40 || y > H + 40) break;
    }
    return { pts, dx, dy, len, power, speed };
  }
  function render() {
    const c = ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, W, H);
    if (G.bg) c.drawImage(G.bg, 0, 0);
    c.save();
    if (G.shake > 0.3) c.translate(rnd(-1, 1) * G.shake, rnd(-1, 1) * G.shake);
    // прицел под персонажами
    if (G.screen === 'game' && G.phase === 'aim') {
      const pv = aimPreview();
      if (pv) {
        c.save();
        for (let i = 0; i < pv.pts.length; i++) {
          const p = pv.pts[i], k = 1 - i / pv.pts.length;
          c.globalAlpha = clamp(k * 1.15, 0, 1);
          c.fillStyle = i % 2 ? '#ffffff' : '#ffcf3f';
          c.beginPath(); c.arc(p.x, p.y, 10 - k * 3, 0, TAU); c.fill();
        }
        c.restore();
        // стрелка у героя
        const a = Math.atan2(pv.dy, pv.dx);
        c.save();
        c.translate(HOME.x + Math.cos(a) * 58, HOME.y - 54 + Math.sin(a) * 58);
        c.rotate(a);
        c.fillStyle = '#ffffff';
        c.globalAlpha = .95;
        c.beginPath(); c.moveTo(52, 0); c.lineTo(-6, -21); c.lineTo(5, 0); c.lineTo(-6, 21); c.closePath(); c.fill();
        c.restore();
      }
    }
    for (const p of G.platforms) drawPlatform(c, p);
    drawPieces(c);
    for (const e of G.enemies) if (e.alive) drawEnemy(c, e);
    drawHero(c);
    // кольца
    for (const r of G.rings) {
      const k = r.age / r.life;
      c.save(); c.globalAlpha = (1 - k) * .8;
      c.strokeStyle = 'rgba(' + r.color + ',1)'; c.lineWidth = 10 * (1 - k) + 2;
      c.beginPath(); c.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * Math.sqrt(k), 0, TAU); c.stroke();
      c.restore();
    }
    // искры
    for (const s of G.sparks) {
      const k = 1 - s.age / s.life;
      c.save(); c.globalAlpha = clamp(k, 0, 1); c.fillStyle = s.color;
      c.beginPath(); c.arc(s.x, s.y, s.size * k + 1, 0, TAU); c.fill(); c.restore();
    }
    // монеты
    for (const co of G.coins) {
      if (co.age < co.delay) continue;
      const wob = Math.abs(Math.cos(co.age * 9 + co.x));
      c.save(); c.translate(co.x, co.y);
      c.fillStyle = '#e5a00f'; c.beginPath(); c.ellipse(0, 0, 13 * (0.35 + wob * 0.65), 13, 0, 0, TAU); c.fill();
      c.fillStyle = '#ffcf3f'; c.beginPath(); c.ellipse(-1, -1, 10 * (0.35 + wob * 0.65), 10, 0, 0, TAU); c.fill();
      c.restore();
    }
    // всплывающие надписи
    for (const p of G.popups) {
      const k = p.age / p.life;
      c.save();
      c.globalAlpha = clamp(1 - k * k, 0, 1);
      c.font = '900 ' + p.size + 'px "Segoe UI", "Arial Black", Arial, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 9; c.strokeStyle = '#1b2140'; c.lineJoin = 'round';
      c.strokeText(p.text, p.x, p.y - k * 64);
      c.fillStyle = p.color;
      c.fillText(p.text, p.x, p.y - k * 64);
      c.restore();
    }
    c.restore();
  }

  /* ================= ИНТЕРФЕЙС ================= */
  const SCREENS = ['menu', 'levels', 'heroes', 'win', 'fail', 'pause', 'ad'];
  function setScreen(name) {
    G.screen = name;
    for (const s of SCREENS) $('scr-' + s).hidden = (s !== name);
    $('hud').hidden = !(name === 'game' || name === 'pause');
    if (name === 'levels') renderLevels();
    if (name === 'heroes') renderHeroes();
    if (name === 'pause') $('pauseKicker').textContent = 'Уровень ' + (G.level + 1);
    if (name === 'ad') runAd();
    if (name !== 'game' && name !== 'pause') G.aim = null;
    updateHud();
  }
  function showToast(text) {
    const t = $('toast');
    t.textContent = text; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2100);
  }
  function updateShots() {
    const hero = heroById(S.hero);
    const box = $('shots'); box.innerHTML = '';
    for (let i = 0; i < G.maxShots; i++) {
      const d = document.createElement('div');
      d.className = 'shot' + (i >= G.shotsLeft ? ' used' : '');
      d.innerHTML = faceSVG(hero);
      box.appendChild(d);
    }
  }
  function shownCoins() { return S.coins + Math.round(G.earned * (heroById(S.hero).bonus.coins || 1)); }
  function updateHud() {
    $('lvlLabel').textContent = 'УРОВЕНЬ ' + (G.level + 1);
    const shown = shownCoins();
    G.lastHud = shown;
    $('hudCoins').textContent = shown;
    $('levelsCoins').textContent = S.coins;
    $('heroesCoins').textContent = S.coins;
    for (const id of ['btnSound', 'btnPauseSound']) $(id).textContent = 'Звук: ' + (S.sound ? 'вкл' : 'выкл');
    for (const id of ['btnMusic', 'btnPauseMusic']) $(id).textContent = 'Музыка: ' + (S.music ? 'вкл' : 'выкл');
  }
  function renderLevels() {
    const grid = $('levelsGrid'); grid.innerHTML = '';
    const got = LEVELS.reduce((n, L, i) => n + (S.stars[i] || 0), 0);
    $('levelsStars').textContent = 'Собрано звёзд: ' + got + ' из ' + (LEVELS.length * 3);
    LEVELS.forEach((L, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'lvl-btn';
      const stars = S.stars[i] || 0;
      const unlocked = i <= S.unlockedLevel;
      if (!unlocked) b.classList.add('locked');
      b.dataset.level = String(i);
      b.disabled = !unlocked;
      b.innerHTML = (BOSS_LEVELS.has(i) ? '<span class="boss-tag">БОСС</span>' : '') +
        '<span class="num">' + (i + 1) + '</span>' +
        '<span class="st"><i class="' + (stars > 0 ? 'on' : '') + '">★</i><i class="' + (stars > 1 ? 'on' : '') + '">★</i><i class="' + (stars > 2 ? 'on' : '') + '">★</i></span>';
      b.setAttribute('aria-label', 'Уровень ' + (i + 1) + (unlocked ? ', звёзд: ' + stars : ', закрыт'));
      grid.appendChild(b);
    });
  }
  function renderHeroes() {
    const grid = $('heroesGrid'); grid.innerHTML = '';
    HEROES.forEach((h) => {
      const owned = S.unlocked.includes(h.id);
      const selected = S.hero === h.id;
      const card = document.createElement('div');
      card.className = 'hero-card' + (selected ? ' selected' : '');
      card.dataset.hero = h.id;
      card.innerHTML = '<div class="portrait">' + charSVG(h) + '</div>' +
        '<h3>' + h.name + '</h3><p>' + h.desc + '</p>';
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn';
      if (selected) {
        btn.className += ' btn-chosen'; btn.textContent = '✓ Выбран'; btn.disabled = true;
      } else if (owned) {
        btn.className += ' btn-primary'; btn.textContent = 'Выбрать';
      } else {
        btn.className += ' btn-gold'; btn.textContent = 'Купить · ' + h.price;
        if (S.coins < h.price) { btn.disabled = true; btn.textContent = 'Нужно ' + h.price; }
      }
      btn.dataset.action = selected ? 'none' : owned ? 'select' : 'buy';
      card.appendChild(btn);
      grid.appendChild(card);
    });
  }
  function renderMenuBackdrop() {
    // сцена выбранного (текущего) уровня за меню
    if (!G.platforms.length || G.level !== S.current) loadLevel(S.current);
  }
  function startLevel(i) {
    loadLevel(i);
    setScreen('game');
    ac();
    if (S.music) musicStart();
  }
  function goMenu() {
    if (G.screen !== 'menu') loadLevel(S.current);
    setScreen('menu');
  }
  function runAd() {
    const bar = $('adBar');
    bar.style.transition = 'none'; bar.style.width = '0%';
    void bar.offsetWidth;
    bar.style.transition = 'width 1.5s linear'; bar.style.width = '100%';
    G.adDone = performance.now() + 1600;
    sfx.ad();
  }

  /* ================= ВВОД ================= */
  let drag = null;
  function toWorld(ev) {
    const r = cv.getBoundingClientRect();
    return { x: (ev.clientX - r.left) / r.width * W, y: (ev.clientY - r.top) / r.height * H };
  }
  cv.addEventListener('pointerdown', (ev) => {
    if (G.screen !== 'game' || G.phase !== 'idle' || !G.hero || !G.hero.present) return;
    const p = toWorld(ev);
    drag = { id: ev.pointerId, sx: p.x, sy: p.y, x: p.x, y: p.y };
    G.phase = 'aim';
    G.aim = { sx: p.x, sy: p.y, x: p.x, y: p.y };
    try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
    ev.preventDefault();
  });
  cv.addEventListener('pointermove', (ev) => {
    if (!drag || ev.pointerId !== drag.id) return;
    const p = toWorld(ev);
    drag.x = p.x; drag.y = p.y;
    G.aim = { sx: drag.sx, sy: drag.sy, x: p.x, y: p.y };
  });
  function endDrag(ev, cancel) {
    if (!drag || (ev && ev.pointerId !== drag.id)) return;
    const d = drag; drag = null; G.aim = null;
    if (G.screen !== 'game') { G.phase = 'idle'; return; }
    if (cancel) { G.phase = 'idle'; return; }
    const dx = d.x - d.sx, dy = d.y - d.sy;
    const len = Math.hypot(dx, dy);
    G.phase = 'idle';
    if (len < 26) return;
    const power = clamp(len / DRAG_MAX, 0, 1);
    const speed = Math.max(560, MAX_SPEED * power);
    launch(dx / len * speed, dy / len * speed);
  }
  cv.addEventListener('pointerup', (ev) => endDrag(ev, false));
  cv.addEventListener('pointercancel', (ev) => endDrag(ev, true));
  cv.addEventListener('contextmenu', (e) => e.preventDefault());

  /* ================= КНОПКИ ================= */
  function bind(id, fn) {
    const el = $(id); if (!el) return;
    el.addEventListener('click', (e) => { e.preventDefault(); ac(); fn(e); });
  }
  function toggleSound() { S.sound = !S.sound; save(); updateHud(); if (S.sound) sfx.tap(); }
  function toggleMusic() {
    S.music = !S.music; save(); updateHud();
    if (S.music) { ac(); musicStart(); } else musicStop();
  }
  bind('btnPlay', () => { sfx.tap(); startLevel(S.current); });
  bind('btnLevels', () => { sfx.tap(); renderMenuBackdrop(); setScreen('levels'); });
  bind('btnHeroes', () => { sfx.tap(); renderMenuBackdrop(); setScreen('heroes'); });
  bind('levelsBack', () => { sfx.tap(); goMenu(); });
  bind('heroesBack', () => { sfx.tap(); goMenu(); });
  bind('btnSound', toggleSound);
  bind('btnMusic', toggleMusic);
  bind('btnPauseSound', toggleSound);
  bind('btnPauseMusic', toggleMusic);
  bind('pauseBtn', () => { if (G.screen === 'game') { sfx.tap(); setScreen('pause'); } });
  bind('btnResume', () => { sfx.tap(); setScreen('game'); });
  bind('btnRestart', () => { sfx.tap(); startLevel(G.level); });
  bind('btnPauseLevels', () => { sfx.tap(); renderMenuBackdrop(); setScreen('levels'); });
  bind('btnNext', () => {
    sfx.tap();
    if (G.level + 1 >= LEVELS.length) { renderMenuBackdrop(); setScreen('levels'); showToast('Все 18 уровней пройдены! Ты легенда.'); }
    else startLevel(G.level + 1);
  });
  bind('btnRetryWin', () => { sfx.tap(); startLevel(G.level); });
  bind('btnRetryFail', () => { sfx.tap(); startLevel(G.level); });
  bind('btnWinLevels', () => { sfx.tap(); renderMenuBackdrop(); setScreen('levels'); });
  bind('btnFailLevels', () => { sfx.tap(); renderMenuBackdrop(); setScreen('levels'); });
  bind('btnAdHero', () => { sfx.tap(); setScreen('ad'); });
  bind('btnShare', async () => {
    sfx.tap();
    const url = location.href.split('#')[0];
    const text = SHARE_TEXT + ' Мой результат: уровень ' + (G.level + 1) + ', звёзд: ' + (S.stars[G.level] || 0) + ' из 3.';
    try {
      if (navigator.share) { await navigator.share({ title: 'В КУСКИ!', text, url }); return; }
      if (navigator.clipboard) { await navigator.clipboard.writeText(text + ' ' + url); showToast('Ссылка скопирована'); return; }
      showToast(url);
    } catch (e) { /* игрок закрыл окно шаринга */ }
  });
  $('levelsGrid').addEventListener('click', (e) => {
    const b = e.target.closest('.lvl-btn'); if (!b || b.disabled) return;
    sfx.tap(); startLevel(Number(b.dataset.level));
  });
  $('heroesGrid').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-action]'); if (!b || b.disabled) return;
    const card = b.closest('.hero-card'); const id = card && card.dataset.hero; if (!id) return;
    const h = heroById(id);
    if (b.dataset.action === 'select') {
      S.hero = id; save(); sfx.tap(); renderHeroes(); updateHud();
    } else if (b.dataset.action === 'buy') {
      if (S.coins < h.price || S.unlocked.includes(id)) return;
      S.coins -= h.price; S.unlocked.push(id); S.hero = id; save();
      sfx.buy(); renderHeroes(); updateHud();
      showToast(h.name + ' в отряде!');
    }
  });
  document.addEventListener('pointerdown', () => {
    // первый жест запускает звук и музыку (браузеры требуют жест)
    if (AC && AC.state === 'suspended') AC.resume().catch(() => {});
    if (S.music) musicStart();
  }, { passive: true });

  /* ================= ЦИКЛ ================= */
  let last = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.033, last ? (ts - last) / 1000 : 0);
    last = ts;
    if (G.screen === 'game') {
      if (G.hitstop > 0) G.hitstop -= dt;
      else update(dt);
    } else if (G.screen === 'menu' || G.screen === 'levels' || G.screen === 'heroes') {
      G.time += dt;
      stepBosses(dt);
    } else if (G.screen === 'ad') {
      G.time += dt;
      if (G.adDone && performance.now() >= G.adDone && aliveCount() > 0) { G.adDone = 0; finishAd(); }
      else if (G.adDone && performance.now() >= G.adDone) { G.adDone = 0; }
    }
    render();
  }

  /* старт */
  loadSave();
  loadLevel(S.current);
  renderMenuBackdrop();
  setScreen('menu');
  requestAnimationFrame(frame);

  /* ================= ОТЛАДКА И ТЕСТЫ ================= */
  window.__kuski = {
    G, S, LEVELS, HEROES,
    RULES: { REWARD_BASE, REWARD_PER_LEVEL, COMBO_BONUS, levelReward, comboBonus },
    HOME, W, H,
    start: (i) => startLevel(i),
    menu: () => goMenu(),
    openLevels: () => { renderMenuBackdrop(); setScreen('levels'); },
    openHeroes: () => { renderMenuBackdrop(); setScreen('heroes'); },
    getState: () => ({
      screen: G.screen, phase: G.phase, level: G.level, theme: G.theme,
      shotsLeft: G.shotsLeft, maxShots: G.maxShots, alive: aliveCount(),
      earned: G.earned, combo: G.combo, coins: S.coins, hero: S.hero, unlocked: S.unlocked.slice(),
      heroPresent: !!(G.hero && G.hero.present), winTimer: G.timers.length,
    }),
    enemies: () => G.enemies.map((e) => ({ x: e.x, y: e.y - 60, alive: e.alive, boss: e.boss, armor: e.armor })),
    // запуск в точку (x, y) за время T — для автотестов
    aimAt: (x, y, T) => {
      T = T || 1.0;
      const sx = HOME.x, sy = HOME.y - 54;
      const vx = (x - sx) / T;
      const vy = ((y - sy) - 0.5 * GRAV * T * T) / T;
      return launch(vx, vy);
    },
    launch,
    freeze: () => G.enemies.forEach((e) => { e.walk = 0; e.x = e.bx; }),
    addCoins: (n) => { S.coins += n; save(); updateHud(); },
    setScreen: (name) => setScreen(name),
    refresh: () => { updateHud(); },
    reset: () => { try { localStorage.removeItem(SAVE_KEY_); } catch (e) { /* ignore */ } location.reload(); },
  };
})();
