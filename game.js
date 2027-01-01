/* В КУСКИ! 3D — слэш-аркада на Three.js. Логика та же, графика — объёмная. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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
  // Темы: цвета неба, тумана, света, пола и дальних домов
  const THEMES = [
    { // 0 — город, голубой день
      skyTop: 0x8fb0ff, skyMid: 0xc6d8ff, skyBottom: 0xeef3ff, fog: 0xb9cdf7, fogDensity: 0.012,
      sunColor: 0xfff2d0, sunInt: 2.5, sunDisk: 0xfff7dc,
      hemiSky: 0xcfe0ff, hemiGround: 0x51629e, hemiInt: 1.0, accent: 0xffc37a,
      floor: 0xff8a2a, far: 0x9aaee8, mid: 0x8296dc, near: 0x6a7ec8, glow: 0.12,
    },
    { // 1 — закат, крем и розовый
      skyTop: 0xff9d6b, skyMid: 0xffc79a, skyBottom: 0xffe9cf, fog: 0xffd2b0, fogDensity: 0.014,
      sunColor: 0xffc27a, sunInt: 2.8, sunDisk: 0xffd27a,
      hemiSky: 0xffd9bd, hemiGround: 0x8a4a55, hemiInt: 1.05, accent: 0xffa25a,
      floor: 0xff5fa2, far: 0xe0a48e, mid: 0xc98a82, near: 0xb27072, glow: 0.22,
    },
    { // 2 — мятный день
      skyTop: 0x9fe3d3, skyMid: 0xc6f2e6, skyBottom: 0xeafcf5, fog: 0xc4efe2, fogDensity: 0.013,
      sunColor: 0xffffff, sunInt: 2.2, sunDisk: 0xf6fff0,
      hemiSky: 0xd6f6ec, hemiGround: 0x4f7a6c, hemiInt: 1.05, accent: 0xffe0a0,
      floor: 0x7a4fd6, far: 0xaee3d4, mid: 0x95d4c2, near: 0x7cc2ad, glow: 0.1,
    },
    { // 3 — ночной город
      skyTop: 0x141a44, skyMid: 0x2c367a, skyBottom: 0x4a5cb0, fog: 0x2c367a, fogDensity: 0.015,
      sunColor: 0x9fb4ff, sunInt: 2.0, sunDisk: 0xffe9a8,
      hemiSky: 0x5a6bd0, hemiGround: 0x1a1f4a, hemiInt: 0.75, accent: 0xffb066,
      floor: 0x2f6fe0, far: 0x2a3476, mid: 0x222a62, near: 0x1a2150, glow: 0.9,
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
    screen: 'menu', level: 0, theme: 0,
    phase: 'idle',          // idle | aim | fly
    time: 0, shake: 0, hitstop: 0,
    platforms: [], enemies: [], pieces: [], coins: [], sparks: [], rings: [], popups: [], timers: [],
    hero: null, shotsLeft: 3, maxShots: 3, earned: 0, combo: 0, comboT: 0,
    aim: null, won: false, adTimer: 0, adDone: 0, lastHud: -1,
  };

  /* ================= DOM ================= */
  const $ = (id) => document.getElementById(id);
  const cv = $('game');
  let toastTimer = 0;

  /* ================= THREE.JS: ОСНОВА ================= */
  const K = 0.01;                         // 100 px игры = 1 метр
  const wx = (x) => (x - 360) * K;
  const wy = (y) => (640 - y) * K;
  const CAM_Y = 3.2, CAM_Z = 21.5, LOOK_Y = 0.2;

  function detectSoftwareGL() {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return false;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
      return /swiftshader|llvmpipe|software/i.test(String(name));
    } catch (e) { return false; }
  }
  // На программном рендере (без видеокарты) — облегчённый режим, чтобы кадры шли чаще.
  // Параметр ?quality=high включает полную графику, ?quality=low — облегчённую.
  const QS = new URLSearchParams(location.search);
  const Q = QS.get('quality');
  const LOW = Q === 'high' ? false : Q === 'low' ? true : detectSoftwareGL();
  if (LOW) document.getElementById('app').classList.add('low');
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !LOW, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = !LOW;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 9 / 16, 0.1, 140);
  camera.position.set(0, CAM_Y, CAM_Z);
  camera.lookAt(0, LOOK_Y, 0);

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  function resize() {
    const r = cv.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width || 1)), h = Math.max(1, Math.round(r.height || 1));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, LOW ? 0.75 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  /* ---------- Свет ---------- */
  const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x51629e, 1.0);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff2d0, 2.5);
  sun.position.set(5.4, 12, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(LOW ? 1024 : 2048, LOW ? 1024 : 2048);
  sun.shadow.radius = 2.5;
  sun.shadow.camera.left = -7; sun.shadow.camera.right = 7;
  sun.shadow.camera.top = 9; sun.shadow.camera.bottom = -9;
  sun.shadow.camera.near = 2; sun.shadow.camera.far = 40;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  const spot = new THREE.SpotLight(0xffc37a, 45, 22, 0.62, 0.85, 1.6);
  spot.position.set(1.2, 8.5, 5.5);
  spot.target.position.set(0.2, 0.5, 0);
  scene.add(spot, spot.target);

  const accent = new THREE.PointLight(0xffc37a, 22, 9, 2);
  accent.position.set(-2.0, -4.2, 2.4);
  scene.add(accent);

  /* ---------- Небо, солнце, окружение ---------- */
  const skyUniforms = {
    topColor: { value: new THREE.Color(0x8fb0ff) },
    midColor: { value: new THREE.Color(0xc6d8ff) },
    bottomColor: { value: new THREE.Color(0xeef3ff) },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: [
      'uniform vec3 topColor; uniform vec3 midColor; uniform vec3 bottomColor; varying vec3 vPos;',
      'void main(){',
      '  float h = normalize(vPos).y;',
      '  vec3 c = h > 0.0 ? mix(midColor, topColor, smoothstep(0.0, 0.75, h)) : mix(midColor, bottomColor, smoothstep(0.0, 0.55, -h));',
      '  gl_FragColor = vec4(c, 1.0);',
      '}',
    ].join('\n'),
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(80, 32, 16), skyMat);
  sky.frustumCulled = false;
  scene.add(sky);

  const sunDisk = new THREE.Mesh(
    new THREE.SphereGeometry(1.45, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xfff7dc, fog: false, toneMapped: false }),
  );
  sunDisk.position.set(-4.9, 5.6, -17);
  scene.add(sunDisk);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envCache = [];
  function buildEnv(T, themeIdx) {
    if (envCache[themeIdx]) { scene.environment = envCache[themeIdx].texture; return; }
    const es = new THREE.Scene();
    es.add(new THREE.Mesh(new THREE.SphereGeometry(12, 24, 12), skyMat));
    const key1 = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    key1.position.set(4, 5, 4); es.add(key1);
    const key2 = new THREE.Mesh(new THREE.SphereGeometry(1.2, 12, 8), new THREE.MeshBasicMaterial({ color: T.accent }));
    key2.position.set(-5, 2, 3); es.add(key2);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial({ color: T.floor }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -6; es.add(ground);
    const rt = pmrem.fromScene(es, 0.04);
    envCache[themeIdx] = rt;
    scene.environment = rt.texture;
    es.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && o.material !== skyMat) o.material.dispose();
    });
  }

  /* ---------- Процедурные текстуры (canvas) ---------- */
  function makeCanvas(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h); return c;
  }
  function texFrom(canvas, { srgb = true, repeat = null } = {}) {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    t.anisotropy = maxAniso;
    return t;
  }
  const hex = (n) => '#' + n.toString(16).padStart(6, '0');

  // Фасад дома: цвет и свечение окон
  const facadeTex = texFrom(makeCanvas(64, 128, (x, w, h) => {
    x.fillStyle = '#f2f2f6'; x.fillRect(0, 0, w, h);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) {
      x.fillStyle = ((i * 7 + j * 13) % 5) ? '#3a4560' : '#56628a';
      x.fillRect(6 + i * 14, 8 + j * 15, 8, 9);
    }
  }), { repeat: [1, 1.6] });
  const facadeEmisTex = texFrom(makeCanvas(64, 128, (x, w, h) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) {
      if (((i * 5 + j * 11) % 3) === 0) continue;
      x.fillStyle = ((i + j) % 2) ? '#ffd98a' : '#ffe9b8';
      x.fillRect(6 + i * 14, 8 + j * 15, 8, 9);
    }
  }), { repeat: [1, 1.6] });

  // Материалы площадок по видам: 0 камень, 1 красная, 2 дерево, 3 сланец
  const platMats = [];
  const PLAT_SPECS = [
    { a: '#8e9ce2', b: '#6a78c8', top: '#d3dcff', speck: '#aab6f0' },
    { a: '#e0584a', b: '#b83a30', top: '#e9edf7', speck: '#c94a3e' },
    { a: '#c07a45', b: '#8f5527', top: '#f0c594', speck: '#a8683a' },
    { a: '#5a6584', b: '#394262', top: '#a9b6d8', speck: '#6b7798' },
  ];
  function platMaterial(kind) {
    kind = kind || 0;
    if (platMats[kind]) return platMats[kind];
    const s = PLAT_SPECS[kind] || PLAT_SPECS[0];
    const R = mulberry(700 + kind * 131);
    const c = makeCanvas(128, 128, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, s.a); g.addColorStop(1, s.b);
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      if (kind === 2) {
        for (let i = 0; i < 4; i++) { x.fillStyle = 'rgba(0,0,0,.16)'; x.fillRect(0, i * 32, w, 2); }
        x.fillStyle = 'rgba(0,0,0,.08)';
        for (let i = 0; i < 30; i++) x.fillRect(R() * w, R() * h, 10 + R() * 40, 1.5);
      } else {
        for (let i = 0; i < 90; i++) {
          x.fillStyle = s.speck; x.globalAlpha = 0.25 + R() * 0.35;
          x.beginPath(); x.arc(R() * w, R() * h, 1 + R() * 4, 0, TAU); x.fill();
        }
        x.globalAlpha = 1;
        if (kind === 1) {
          for (let i = 0; i < 26; i++) {
            x.fillStyle = 'rgba(0,0,0,.22)';
            x.beginPath(); x.arc(10 + (i % 8) * 16, 16 + Math.floor(i / 8) * 32, 3, 0, TAU); x.fill();
          }
        }
      }
      x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, h - 10, w, 10);
    });
    const colTex = texFrom(c, { repeat: [2, 1] });
    const material = new THREE.MeshStandardMaterial({
      map: colTex, roughness: kind === 1 ? 0.42 : 0.82, metalness: kind === 1 ? 0.35 : 0.05,
    });
    platMats[kind] = { material, topColor: s.top };
    return platMats[kind];
  }

  // Пол: полосы в цвет темы
  const floorMats = [];
  function floorMaterial(themeIdx) {
    if (floorMats[themeIdx]) return floorMats[themeIdx];
    const T = THEMES[themeIdx];
    const c = makeCanvas(256, 128, (x, w, h) => {
      x.fillStyle = hex(T.floor); x.fillRect(0, 0, w, h);
      x.fillStyle = 'rgba(0,0,0,.14)';
      for (let i = -2; i < 10; i++) {
        x.beginPath(); x.moveTo(i * 48, 0); x.lineTo(i * 48 + 24, 0);
        x.lineTo(i * 48 + 24 - 60, h); x.lineTo(i * 48 - 60, h); x.closePath(); x.fill();
      }
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(255,255,255,.25)'); g.addColorStop(.25, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.3)');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    });
    const material = new THREE.MeshStandardMaterial({ map: texFrom(c, { repeat: [4, 2] }), roughness: 0.65, metalness: 0.05 });
    floorMats[themeIdx] = material;
    return material;
  }

  /* ---------- Материалы персонажей ---------- */
  const matCache = new Map();
  function mat(color, opts = {}) {
    const c = new THREE.Color(color);
    const key = c.getHexString() + '|' + (opts.rough ?? 0.6) + '|' + (opts.metal ?? 0) + '|' + (opts.emissive ?? 0) + '|' + (opts.ei ?? 1);
    let m = matCache.get(key);
    if (!m) {
      const p = { color: c, roughness: opts.rough ?? 0.6, metalness: opts.metal ?? 0 };
      if (opts.emissive) { p.emissive = new THREE.Color(opts.emissive); p.emissiveIntensity = opts.ei ?? 1; }
      m = new THREE.MeshStandardMaterial(p);
      matCache.set(key, m);
    }
    return m;
  }
  const bladeMats = new Map();
  function bladeMat(color) {
    const c = new THREE.Color(color);
    const key = c.getHexString();
    let m = bladeMats.get(key);
    if (!m) {
      m = new THREE.MeshPhysicalMaterial({
        color: c, metalness: 0.95, roughness: 0.22, clearcoat: 0.7, clearcoatRoughness: 0.15, envMapIntensity: 1.3,
      });
      bladeMats.set(key, m);
    }
    return m;
  }
  function matForKey(pal) {
    return (key) => {
      switch (key) {
        case 'suit': return mat(pal.suit, { rough: 0.78 });
        case 'trim': return mat(pal.trim, { rough: 0.55 });
        case 'boot': return mat(pal.boot || '#1a1d28', { rough: 0.6 });
        case 'head': return mat(pal.head, { rough: 0.7 });
        case 'hair': return mat(pal.hair || '#222634', { rough: 0.92 });
        case 'mask': return mat(pal.mask || '#222634', { rough: 0.7 });
        case 'white': return mat(0xffffff, { rough: 0.3 });
        case 'black': return mat(0x14161f, { rough: 0.4 });
        case 'blade': return bladeMat(pal.blade || '#e4ebf7');
        case 'dark': return mat(0x2a2f3c, { rough: 0.45, metal: 0.55 });
        case 'wood': return mat(0x8a5a2b, { rough: 0.85 });
        case 'glow': return mat(0xff4b3e, { rough: 0.3, emissive: 0xff3826, ei: 2.2 });
        case 'steel': return mat(0x9aa3b8, { rough: 0.35, metal: 0.85 });
        case 'horn': return mat(0xe8edf7, { rough: 0.3, metal: 0.6 });
        case 'visor': return mat(0x252a38, { rough: 0.25, metal: 0.6 });
        default: return mat(0xff00ff);
      }
    };
  }

  /* ---------- Персонажи из простых фигур ---------- */
  const UNIT = {
    box: new THREE.BoxGeometry(1, 1, 1),
    sph: new THREE.SphereGeometry(1, 14, 10),
    cap: new THREE.CapsuleGeometry(1, 1, 4, 12),
    cone: new THREE.ConeGeometry(1, 1, 10),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
    octa: new THREE.OctahedronGeometry(1, 0),
  };
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();

  // Добавить деталь в общий список: геометрия копируется и ставится по месту.
  function P(bucket, key, g, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) {
    _m4.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
    const gm = g.clone().applyMatrix4(_m4);
    (bucket[key] || (bucket[key] = [])).push(gm);
  }
  function mergeBucket(bucket, mf) {
    const g = new THREE.Group();
    for (const key of Object.keys(bucket)) {
      const list = bucket[key];
      const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (list.length > 1) list.forEach((q) => q.dispose());
      const mesh = new THREE.Mesh(merged, mf(key));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    }
    return g;
  }
  function addBladeArm(bucket, side, len = 0.82) {
    const sx = 0.23 * side, sy = 0.90, hx = 0.34 * side, hy = 0.60;
    const dx = hx - sx, dy = hy - sy, L = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx) - Math.PI / 2;
    P(bucket, 'trim', UNIT.box, 0.11, L + 0.06, 0.11, (sx + hx) / 2, (sy + hy) / 2, 0.02, 0, 0, ang);
    P(bucket, 'boot', UNIT.sph, 0.06, 0.06, 0.06, hx, hy, 0.04);
    const a = 0.95;
    const dirx = Math.sin(a) * side, diry = Math.cos(a);
    const cx = hx + dirx * (len / 2 + 0.06), cy = hy + diry * (len / 2 + 0.06);
    const rz = -a * side;
    P(bucket, 'blade', UNIT.box, 0.085, len, 0.03, cx, cy, 0.06, 0, 0, rz);
    P(bucket, 'blade', UNIT.box, 0.13, 0.06, 0.06, hx + dirx * 0.06, hy + diry * 0.06, 0.06, 0, 0, rz);
    P(bucket, 'blade', UNIT.cone, 0.05, 0.16, 0.03, cx + dirx * (len / 2 + 0.08), cy + diry * (len / 2 + 0.08), 0.06, 0, 0, rz);
  }
  function addStaffArm(bucket) {
    const sx = 0.23, sy = 0.90, hx = 0.36, hy = 0.62;
    const dx = hx - sx, dy = hy - sy, L = Math.hypot(dx, dy), ang = Math.atan2(dy, dx) - Math.PI / 2;
    P(bucket, 'trim', UNIT.box, 0.11, L + 0.06, 0.11, (sx + hx) / 2, (sy + hy) / 2, 0.02, 0, 0, ang);
    P(bucket, 'boot', UNIT.sph, 0.06, 0.06, 0.06, hx, hy, 0.04);
    P(bucket, 'wood', UNIT.cyl, 0.035, 1.0, 0.035, hx + 0.04, 0.62, 0.06, 0, 0, -0.18);
    P(bucket, 'blade', UNIT.sph, 0.07, 0.07, 0.07, hx + 0.13, 1.12, 0.06);
    P(bucket, 'blade', UNIT.sph, 0.06, 0.06, 0.06, hx - 0.05, 0.12, 0.06);
  }
  function addRocketArm(bucket) {
    P(bucket, 'dark', UNIT.box, 0.12, 0.30, 0.12, 0.29, 0.74, 0.04, 0, 0, -0.6);
    P(bucket, 'dark', UNIT.cyl, 0.10, 0.62, 0.10, 0.44, 0.64, 0.08, 0, 0, -Math.PI / 2 + 0.15);
    P(bucket, 'glow', UNIT.cyl, 0.11, 0.05, 0.11, 0.75, 0.61, 0.08, 0, 0, -Math.PI / 2 + 0.15);
  }
  // Собирает фигурку: низ (ноги и пояс) и верх (торс, голова, руки, оружие) отдельно — это нужно для разрезания.
  function buildChar(pal, opts = {}) {
    const dual = !!opts.dual, boss = !!opts.boss, weapon = opts.weapon || 'katana';
    const lower = {}, upper = {}, helm = {};
    // ноги, ступни, пояс
    P(lower, 'suit', UNIT.box, 0.15, 0.36, 0.16, -0.11, 0.27, 0);
    P(lower, 'suit', UNIT.box, 0.15, 0.36, 0.16, 0.11, 0.27, 0);
    P(lower, 'boot', UNIT.box, 0.21, 0.11, 0.30, -0.11, 0.06, 0.04);
    P(lower, 'boot', UNIT.box, 0.21, 0.11, 0.30, 0.11, 0.06, 0.04);
    P(lower, 'trim', UNIT.box, 0.47, 0.12, 0.30, 0, 0.46, 0);
    // торс и плечи
    P(upper, 'suit', UNIT.cap, 0.21, 0.20, 0.18, 0, 0.72, 0);
    P(upper, 'trim', UNIT.sph, 0.09, 0.08, 0.09, -0.23, 0.90, 0);
    P(upper, 'trim', UNIT.sph, 0.09, 0.08, 0.09, 0.23, 0.90, 0);
    // голова
    P(upper, 'head', UNIT.sph, 0.17, 0.17, 0.17, 0, 1.07, 0);
    if (pal.hair) P(upper, 'hair', UNIT.sph, 0.185, 0.18, 0.185, 0, 1.10, -0.03);
    if (pal.mask) P(upper, 'mask', UNIT.box, 0.345, 0.15, 0.31, 0, 1.06, 0.015);
    P(upper, 'white', UNIT.sph, 0.048, 0.055, 0.03, -0.075, 1.09, 0.158);
    P(upper, 'white', UNIT.sph, 0.048, 0.055, 0.03, 0.075, 1.09, 0.158);
    P(upper, 'black', UNIT.sph, 0.022, 0.026, 0.016, -0.07, 1.09, 0.18);
    P(upper, 'black', UNIT.sph, 0.022, 0.026, 0.016, 0.07, 1.09, 0.18);
    // руки и оружие
    if (dual) { addBladeArm(upper, 1); addBladeArm(upper, -1); }
    else if (weapon === 'staff') addStaffArm(upper);
    else if (weapon === 'rocket') addRocketArm(upper);
    else addBladeArm(upper, 1);
    // шлем босса
    if (boss) {
      P(helm, 'steel', UNIT.sph, 0.215, 0.22, 0.215, 0, 1.09, 0);
      P(helm, 'horn', UNIT.cone, 0.06, 0.32, 0.06, -0.18, 1.33, 0, 0, 0, 0.55);
      P(helm, 'horn', UNIT.cone, 0.06, 0.32, 0.06, 0.18, 1.33, 0, 0, 0, -0.55);
      P(helm, 'visor', UNIT.box, 0.37, 0.13, 0.06, 0, 1.06, 0.165);
      P(helm, 'glow', UNIT.sph, 0.045, 0.03, 0.03, -0.09, 1.06, 0.198);
      P(helm, 'glow', UNIT.sph, 0.045, 0.03, 0.03, 0.09, 1.06, 0.198);
    }
    const mf = matForKey(pal);
    const root = new THREE.Group();
    const lowerG = mergeBucket(lower, mf);
    const upperG = mergeBucket(upper, mf);
    root.add(lowerG, upperG);
    root.userData.lower = lowerG;
    root.userData.upper = upperG;
    if (boss) {
      const hg = mergeBucket(helm, mf);
      root.add(hg);
      root.userData.helmet = hg;
    }
    return root;
  }

  /* ---------- Город на фоне (инстансинг) ---------- */
  function buildCity(T, seed, xMin, xMax) {
    const R = mulberry(seed);
    const g = new THREE.Group();
    const facadeMat = new THREE.MeshStandardMaterial({
      map: facadeTex, roughness: 0.9, metalness: 0,
      emissive: 0xffffff, emissiveMap: facadeEmisTex, emissiveIntensity: T.glow,
    });
    const layers = [
      { z: -16, color: T.far, n: 20, minH: 1.6, maxH: 3.6, wMin: 0.9, wMax: 1.8, baseY: -4.4 },
      { z: -11, color: T.mid, n: 16, minH: 2.2, maxH: 4.6, wMin: 1.0, wMax: 2.0, baseY: -5.0 },
      { z: -7, color: T.near, n: 12, minH: 2.8, maxH: 5.6, wMin: 1.1, wMax: 2.2, baseY: -5.4 },
    ];
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    for (const L of layers) {
      const im = new THREE.InstancedMesh(geo, facadeMat, L.n);
      const col = new THREE.Color();
      for (let i = 0; i < L.n; i++) {
        const w = L.wMin + R() * (L.wMax - L.wMin);
        const h = L.minH + R() * (L.maxH - L.minH);
        const x = xMin + (i + R() * 0.7) * ((xMax - xMin) / L.n);
        _m4.compose(_v.set(x, L.baseY, L.z + R() * 1.5), _q.identity(), _s.set(w, h, 1.4));
        im.setMatrixAt(i, _m4);
        col.setHex(L.color).offsetHSL(0, 0, (R() - 0.5) * 0.06);
        im.setColorAt(i, col);
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.frustumCulled = false;
      g.add(im);
    }
    // общий BoxGeometry живёт вместе с группой; слой и текстуры кэшированы
    g.userData.sharedGeo = geo;
    g.userData.sharedMat = facadeMat;
    return g;
  }
  let bgRoot = null;
  const dynamicRoot = new THREE.Group();
  scene.add(dynamicRoot);

  /* ---------- Эффекты (инстансинг) ---------- */
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const coinMesh = new THREE.InstancedMesh(
    (() => { const q = new THREE.CylinderGeometry(0.13, 0.13, 0.045, 20); q.rotateX(Math.PI / 2); return q; })(),
    mat(0xffc93a, { rough: 0.28, metal: 1.0, emissive: 0xffb020, ei: 0.35 }),
    96,
  );
  coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  coinMesh.frustumCulled = false;
  coinMesh.count = 0;
  scene.add(coinMesh);

  const sparkMesh = new THREE.InstancedMesh(UNIT.octa, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 200);
  sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sparkMesh.frustumCulled = false;
  sparkMesh.count = 0;
  scene.add(sparkMesh);

  const ringPool = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.0, 48),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
    );
    m.visible = false; m.frustumCulled = false; scene.add(m);
    ringPool.push(m);
  }

  const aimDots = new THREE.InstancedMesh(UNIT.sph, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 64);
  aimDots.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  aimDots.frustumCulled = false; aimDots.count = 0; aimDots.visible = false;
  scene.add(aimDots);
  const aimArrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.38, 12),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
  );
  aimArrow.visible = false;
  scene.add(aimArrow);

  const trailPos = new Float32Array(22 * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setDrawRange(0, 0);
  const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, toneMapped: false }));
  trail.frustumCulled = false; trail.visible = false;
  scene.add(trail);

  let heroView = null;

  function disposeRoot(root, detach = true) {
    if (!root) return;
    root.traverse((o) => {
      if (o.geometry && o.geometry !== UNIT.box && o.geometry !== UNIT.sph && o.geometry !== UNIT.cap && o.geometry !== UNIT.cone && o.geometry !== UNIT.cyl && o.geometry !== UNIT.octa) o.geometry.dispose();
    });
    if (detach && root.parent) root.parent.remove(root);
  }
  function clearDynamic() {
    for (const p of G.pieces) if (p.view && p.view.parent) p.view.parent.remove(p.view);
    for (const p of G.popups) if (p.el) p.el.remove();
    if (bgRoot) {
      bgRoot.traverse((o) => { if (o.geometry && o.geometry !== bgRoot.userData.sharedGeo) o.geometry.dispose(); });
      if (bgRoot.userData.sharedGeo) bgRoot.userData.sharedGeo.dispose();
      if (bgRoot.userData.sharedMat) bgRoot.userData.sharedMat.dispose();
      scene.remove(bgRoot); bgRoot = null;
    }
    disposeRoot(dynamicRoot, false);
    while (dynamicRoot.children.length) dynamicRoot.remove(dynamicRoot.children[0]);
    heroView = null;
    for (const m of ringPool) m.visible = false;
    coinMesh.count = 0; sparkMesh.count = 0;
    aimDots.count = 0; aimDots.visible = false; aimArrow.visible = false;
    trail.visible = false;
  }

  function buildLevelVisual(idx) {
    const L = LEVELS[idx];
    const T = THEMES[L.t];
    clearDynamic();
    // небо, туман, свет, окружение
    skyUniforms.topColor.value.setHex(T.skyTop);
    skyUniforms.midColor.value.setHex(T.skyMid);
    skyUniforms.bottomColor.value.setHex(T.skyBottom);
    scene.background = new THREE.Color(T.skyBottom);
    scene.fog = new THREE.FogExp2(T.fog, T.fogDensity);
    hemi.color.setHex(T.hemiSky); hemi.groundColor.setHex(T.hemiGround); hemi.intensity = T.hemiInt;
    sun.color.setHex(T.sunColor); sun.intensity = T.sunInt;
    spot.color.setHex(T.accent);
    accent.color.setHex(T.accent);
    sunDisk.material.color.setHex(T.sunDisk);
    buildEnv(T, L.t);
    // город на фоне
    bgRoot = buildCity(T, 1000 + idx * 7919, -9, 9);
    scene.add(bgRoot);
    // пол
    const floor = new THREE.Mesh(new THREE.BoxGeometry(38, 0.9, 10), floorMaterial(L.t));
    floor.position.set(0, -5.4 - 0.45, -1.2);
    floor.receiveShadow = true;
    dynamicRoot.add(floor);
    // площадки
    for (const p of G.platforms) {
      const pm = platMaterial(p.kind || 0);
      const w = p.w * K, h = 0.30, d = 2.4;
      const topY = wy(p.y);
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), pm.material);
      body.position.set(wx(p.x + p.w / 2), topY - h / 2, 0);
      body.castShadow = true; body.receiveShadow = true;
      dynamicRoot.add(body);
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.06, 0.06, d + 0.06),
        mat(parseInt(pm.topColor.slice(1), 16), { rough: 0.45 }),
      );
      trim.position.set(body.position.x, topY - 0.01, 0);
      trim.receiveShadow = true;
      dynamicRoot.add(trim);
    }
    // герой
    const hero = heroById(S.hero);
    const heroPal = {
      suit: hero.suit, trim: hero.trim, head: hero.head, hair: hero.hair, mask: hero.mask, blade: hero.blade, boot: hero.boot,
    };
    const char = buildChar(heroPal, { dual: true });
    const pivot = new THREE.Group();
    char.position.y = -0.54;
    pivot.add(char);
    dynamicRoot.add(pivot);
    heroView = { pivot, char };
    // враги
    for (const e of G.enemies) {
      const v = buildChar(e.pal, { weapon: e.weapon, boss: e.boss });
      dynamicRoot.add(v.root || v);
      e.view = v;
    }
  }

  /* ================= ЗАГРУЗКА УРОВНЯ ================= */
  function loadLevel(idx) {
    idx = clamp(idx, 0, LEVELS.length - 1);
    const L = LEVELS[idx];
    const hero = heroById(S.hero);
    G.level = idx;
    G.theme = L.t;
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
        flying: false, vx: 0, vy: 0, alive: true, tilt: 0, inv: 0, view: null,
      };
    });
    G.pieces = []; G.coins = []; G.sparks = []; G.rings = []; G.popups = []; G.timers = [];
    G.earned = 0; G.combo = 0; G.comboT = 0; G.shake = 0; G.hitstop = 0;
    G.aim = null; G.won = false; G.phase = 'idle';
    G.hero = { x: HOME.x, y: HOME.y - 54, vx: 0, vy: 0, spin: 0, spinV: 0, restT: 0, trail: [], present: true };
    buildLevelVisual(idx);
    $('hint').hidden = !!(S.tutorial || idx > 0);
    updateShots();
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
    B.trail.push({ x: B.x, y: B.y });
    if (B.trail.length > 22) B.trail.shift();
    if (B.x < HERO_R) { B.x = HERO_R; if (B.vx < 0) { B.vx = -B.vx * 0.55; sfx.bounce(); } }
    if (B.x > W - HERO_R) { B.x = W - HERO_R; if (B.vx > 0) { B.vx = -B.vx * 0.55; sfx.bounce(); } }
    if (B.y < -700) { B.y = -700; if (B.vy < 0) B.vy = 0; }
    if (B.y > H + 90 || B.flyT > 9) { endFlight(); return; }
    for (let i = 0; i < G.platforms.length; i++) collidePlatform(B, G.platforms[i]);
    for (let i = 0; i < G.enemies.length; i++) {
      const e = G.enemies[i];
      if (e.alive) trySlice(B, e);
    }
    if (G.phase !== 'fly') return;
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
      e.armor = 0;
      e.inv = 0.6;
      e.flying = true;
      e.vx = sign(H.vx || 1) * 540;
      e.vy = -320;
      const dir = sign(H.vx || 1);
      // шлем слетает отдельной деталью
      let wrap = null;
      const helmet = e.view && e.view.userData ? e.view.userData.helmet : null;
      if (helmet) {
        e.view.remove(helmet);
        e.view.userData.helmet = null;
        helmet.position.y = -1.05;
        wrap = new THREE.Group();
        wrap.add(helmet);
        dynamicRoot.add(wrap);
      }
      G.pieces.push({ x: ecx, y: ecy - 46, vx: dir * 320 + rnd(-80, 80), vy: -520, a: 0, va: rnd(-9, 9), age: 0, life: 2.4, scale: 1, view: wrap });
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
    const cut = rnd(-0.5, 0.5);
    // две половинки фигурки — верх и низ
    let wUp = null, wLo = null;
    if (e.view && e.view.userData) {
      const up = e.view.userData.upper.clone(true);
      const lo = e.view.userData.lower.clone(true);
      up.position.y = -0.60; lo.position.y = -0.60;
      wUp = new THREE.Group(); wUp.add(up); dynamicRoot.add(wUp);
      wLo = new THREE.Group(); wLo.add(lo); dynamicRoot.add(wLo);
      e.view.visible = false;
    }
    for (let half = 0; half < 2; half++) {
      G.pieces.push({
        x: ecx, y: ecy, vx: dir * rnd(120, 320) + rnd(-60, 60) + (half ? 0 : rnd(-40, 40)),
        vy: (half ? -1 : 1) * rnd(180, 380) - 180,
        a: cut + (half ? Math.PI : 0) * (Math.random() < .5 ? 0 : 1), va: rnd(-9, 9) * (half ? -1 : 1),
        age: 0, life: 2.6, scale: e.boss ? 1.14 : 1,
        view: half ? wLo : wUp,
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
    const el = document.createElement('div');
    el.className = 'popup';
    el.textContent = text;
    el.style.color = color;
    el.style.fontSize = (Math.round((size || 44) / 7.2 * 10) / 10) + 'cqw';
    $('popups').appendChild(el);
    G.popups.push({ x, y, text, color, size: size || 44, age: 0, life: .95, el });
  }

  /* ================= ФИЗИКА КУСОЧКОВ, МОНЕТ, ЭФФЕКТОВ ================= */
  function stepPieces(dt) {
    for (let i = G.pieces.length - 1; i >= 0; i--) {
      const p = G.pieces[i];
      p.age += dt;
      if (p.age > p.life || p.y > H + 160) {
        if (p.view && p.view.parent) p.view.parent.remove(p.view);
        G.pieces.splice(i, 1); continue;
      }
      p.vy += GRAV * 0.85 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt;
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
      const p = G.popups[i]; p.age += dt;
      if (p.age > p.life) { if (p.el) p.el.remove(); G.popups.splice(i, 1); }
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
    if (e.view) e.view.visible = false;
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

  /* ================= ОТРИСОВКА 3D ================= */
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

  function syncScene() {
    const t = G.time;
    // ----- Герой -----
    if (heroView) {
      const hv = heroView;
      if (G.phase === 'fly' && G.hero) {
        hv.pivot.position.set(wx(G.hero.x), wy(G.hero.y), 0.08);
        hv.pivot.rotation.set(0, Math.sin(t * 4) * 0.22, -G.hero.spin);
        hv.pivot.visible = true;
      } else if (G.hero && G.hero.present) {
        const bob = Math.sin(t * 2.4) * 0.03;
        hv.pivot.position.set(wx(HOME.x), wy(HOME.y) + 0.54 + bob, 0.08);
        hv.pivot.rotation.set(0, Math.sin(t * 1.6) * 0.22, 0);
        hv.pivot.visible = true;
      } else {
        hv.pivot.visible = false;
      }
    }
    // ----- След полёта -----
    if (G.phase === 'fly' && G.hero && G.hero.trail.length > 2) {
      const tr = G.hero.trail;
      for (let i = 0; i < tr.length; i++) {
        trailPos[i * 3] = wx(tr[i].x);
        trailPos[i * 3 + 1] = wy(tr[i].y);
        trailPos[i * 3 + 2] = 0.02;
      }
      trailGeo.setDrawRange(0, tr.length);
      trailGeo.attributes.position.needsUpdate = true;
      trail.visible = true;
    } else trail.visible = false;
    // ----- Враги -----
    for (const e of G.enemies) {
      if (!e.view) continue;
      if (!e.alive) { e.view.visible = false; continue; }
      e.view.visible = true;
      const bob = e.flying ? 0 : Math.sin((t + e.ph) * 2.2) * 0.02;
      e.view.position.set(wx(e.x), wy(e.y) + bob, 0);
      e.view.rotation.set(0, Math.PI + (e.flying ? 0 : Math.sin((t + e.ph) * 1.2) * 0.22), e.flying ? -e.tilt : 0);
      if (e.armor > 0 && e.view.userData.helmet) e.view.userData.helmet.visible = true;
    }
    // ----- Куски -----
    for (const p of G.pieces) {
      if (!p.view) continue;
      const fade = clamp((p.life - p.age) / 0.4, 0, 1);
      p.view.position.set(wx(p.x), wy(p.y), 0.12);
      p.view.rotation.set(p.a * 0.9, p.a * 0.5, -p.a);
      p.view.scale.setScalar(Math.max(0.01, fade));
    }
    // ----- Монеты (инстансинг) -----
    let n = 0;
    for (const c of G.coins) {
      if (c.age < c.delay || n >= 96) continue;
      dummy.position.set(wx(c.x), wy(c.y), 0.28);
      dummy.rotation.set(0, c.age * 9 + c.x * 0.03, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      coinMesh.setMatrixAt(n++, dummy.matrix);
    }
    coinMesh.count = n;
    coinMesh.instanceMatrix.needsUpdate = true;
    // ----- Искры (инстансинг) -----
    n = 0;
    for (const s of G.sparks) {
      if (n >= 200) break;
      const k = clamp(1 - s.age / s.life, 0, 1);
      dummy.position.set(wx(s.x), wy(s.y), 0.38);
      dummy.rotation.set(s.age * 10, s.age * 7, 0);
      dummy.scale.setScalar(Math.max(0.001, s.size * K * k * 1.8));
      dummy.updateMatrix();
      sparkMesh.setMatrixAt(n, dummy.matrix);
      sparkMesh.setColorAt(n, tmpColor.set(s.color));
      n++;
    }
    sparkMesh.count = n;
    sparkMesh.instanceMatrix.needsUpdate = true;
    if (sparkMesh.instanceColor) sparkMesh.instanceColor.needsUpdate = true;
    // ----- Кольца -----
    for (let i = 0; i < ringPool.length; i++) {
      const r = G.rings[i], m = ringPool[i];
      if (!r) { m.visible = false; continue; }
      const k = r.age / r.life;
      m.visible = true;
      m.position.set(wx(r.x), wy(r.y), 0.18);
      m.scale.setScalar(Math.max(0.01, (r.r0 + (r.r1 - r.r0) * Math.sqrt(k)) * K));
      m.material.opacity = (1 - k) * 0.8;
      m.material.color.setStyle('rgb(' + r.color + ')');
    }
    // ----- Прицел -----
    if (G.screen === 'game' && G.phase === 'aim') {
      const pv = aimPreview();
      if (pv) {
        const count = Math.min(pv.pts.length, 64);
        for (let i = 0; i < count; i++) {
          const p = pv.pts[i], k = 1 - i / count;
          dummy.position.set(wx(p.x), wy(p.y), 0.2);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar((10 - k * 3) * K);
          dummy.updateMatrix();
          aimDots.setMatrixAt(i, dummy.matrix);
          aimDots.setColorAt(i, tmpColor.set(i % 2 ? 0xffffff : 0xffcf3f));
        }
        aimDots.count = count; aimDots.visible = true;
        aimDots.instanceMatrix.needsUpdate = true;
        if (aimDots.instanceColor) aimDots.instanceColor.needsUpdate = true;
        const ang = Math.atan2(-pv.dy, pv.dx);
        const cx = HOME.x + Math.cos(ang) * 58, cy = (HOME.y - 54) - Math.sin(ang) * 58;
        aimArrow.position.set(wx(cx), wy(cy), 0.25);
        aimArrow.rotation.set(0, 0, ang - Math.PI / 2);
        aimArrow.visible = true;
      } else { aimDots.count = 0; aimDots.visible = false; aimArrow.visible = false; }
    } else if (aimDots.visible || aimArrow.visible) { aimDots.count = 0; aimDots.visible = false; aimArrow.visible = false; }
    // ----- Всплывающие надписи -----
    for (const p of G.popups) {
      if (!p.el) continue;
      const k = p.age / p.life;
      _v.set(wx(p.x), wy(p.y - k * 64), 0.3).project(camera);
      p.el.style.left = ((_v.x * 0.5 + 0.5) * 100).toFixed(2) + '%';
      p.el.style.top = ((-_v.y * 0.5 + 0.5) * 100).toFixed(2) + '%';
      p.el.style.opacity = String(clamp(1 - k * k, 0, 1));
    }
  }

  function render() {
    const sh = G.shake * 0.004;
    camera.position.set(rnd(-1, 1) * sh, CAM_Y + rnd(-1, 1) * sh, CAM_Z);
    camera.lookAt(0, LOOK_Y, 0);
    camera.updateMatrixWorld();
    syncScene();
    renderer.render(scene, camera);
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
    loadLevel(S.current);
  }
  function startLevel(i) {
    loadLevel(i);
    setScreen('game');
    ac();
    if (S.music) musicStart();
  }
  function goMenu() {
    if (G.screen !== 'menu') loadLevel(S.current);
    else if (!heroView) loadLevel(S.current);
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
  const raycaster = new THREE.Raycaster();
  const planeZ0 = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const ndc = new THREE.Vector2();
  const hitPoint = new THREE.Vector3();
  function toWorld(ev) {
    const r = cv.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    if (!raycaster.ray.intersectPlane(planeZ0, hitPoint)) return { x: 0, y: 0 };
    return { x: hitPoint.x / K + 360, y: 640 - hitPoint.y / K };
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
    if (AC && AC.state === 'suspended') AC.resume().catch(() => {});
    if (S.music) musicStart();
  }, { passive: true });

  /* ================= ЦИКЛ ================= */
  let last = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0);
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
  resize();
  loadLevel(S.current);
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
    renderInfo: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, gl: renderer.getContext().getParameter(renderer.getContext().VERSION) }),
    reset: () => { try { localStorage.removeItem(SAVE_KEY_); } catch (e) { /* ignore */ } location.reload(); },
  };
})();
