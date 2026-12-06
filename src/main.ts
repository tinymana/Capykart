import * as THREE from 'three';
import './ui/style.css';
import { Music } from './audio/music';
import { Sound, type SoundName } from './audio/sound';
import { CPU_ROSTER, DIFFICULTIES, type Difficulty } from './game/ai';
import { NO_INPUT, respawn, type KartState } from './game/kart';
import { CPU_LOOK, presetLook } from './game/looks';
import { Race, type Entrant, type RacerLook } from './game/race';
import { Track } from './game/track';
import { COCONUT_COAST } from './game/tracks';
import { Input } from './input/input';
import { AttractCamera, ChaseCamera } from './render/camera';
import { Effects } from './render/effects';
import { buildRacer, poseRacer, rearTyres, type RacerModel } from './render/models';
import { PowerUpView } from './render/powerups';
import { buildWorld } from './render/world';
import { OnlineRace } from './net/online';
import { Hud } from './ui/hud';
import { Multiplayer } from './ui/multiplayer';
import { loadSettings, saveSettings, type Settings } from './ui/settings';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// --- Looks (placeholder cosmetics matching the CD's concept art) ---
const PLAYER_LOOK: RacerLook = presetLook(0);
const CPU_LOOKS: Record<string, RacerLook> = Object.fromEntries(Object.entries(CPU_LOOK).map(([n, i]) => [n, presetLook(i)]));

// --- Boot ---
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const settings: Settings = loadSettings(isTouch);
const track = new Track(COCONUT_COAST);
const input = new Input();
input.autoAccel = settings.autoAccel;
input.steerMode = settings.steering;
input.bindTouch($('touch'));
input.bindWheel($('wheelZone'), $('wheel'));
const sound = new Sound();
sound.setEnabled(settings.sound);
const music = new Music();
music.setEnabled(settings.music);
/** Audio may only start from a tap: wake both the sound effects and the music. */
function unlockAudio(): void {
  sound.unlock();
  music.unlock(sound.ctx);
}
document.addEventListener('visibilitychange', () => music.suspend(document.hidden));
const hud = new Hud(track);

const canvas = $<HTMLCanvasElement>('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.type = THREE.PCFShadowMap;
const camera = new THREE.PerspectiveCamera(66, 1, 0.3, 2400);
const world = buildWorld(track, 'high');
const effects = new Effects(world.scene);
const chase = new ChaseCamera(camera);
const attractCam = new AttractCamera(camera);
const puView = new PowerUpView(world.scene, effects);

// --- Graphics quality: Auto adapts resolution to hold the frame rate (older phones). ---
let pixelCap = 1;
let pixelRatio = 1;
function applyQuality(): void {
  const dpr = devicePixelRatio || 1;
  const q = settings.quality;
  pixelCap = q === 'high' ? Math.min(dpr, 2) : q === 'low' ? Math.min(dpr, 1) : Math.min(dpr, isTouch ? 1.5 : 2);
  pixelRatio = pixelCap;
  renderer.setPixelRatio(pixelRatio);
  const shadows = q === 'high' || (q === 'auto' && !isTouch);
  renderer.shadowMap.enabled = shadows;
  world.sun.castShadow = shadows;
  world.scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (m) (Array.isArray(m) ? m : [m]).forEach((x) => (x.needsUpdate = true));
  });
  resize();
}
function resize(): void {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  // Held upright, widen the view so the road ahead still fits.
  if (typeof chase !== 'undefined') chase.baseFov = camera.aspect < 1 ? 84 : 66;
}
addEventListener('resize', resize);
document.addEventListener('gesturestart', (e) => e.preventDefault());
applyQuality();

// --- Race setup ---
type Mode = 'title' | 'hub' | 'race' | 'paused' | 'results';
let mode: Mode = 'title';
let race!: Race;
let online: OnlineRace | null = null;
let models: RacerModel[] = [];
let spins: { a: number }[] = [];
const tyres = [new THREE.Vector3(), new THREE.Vector3()];

function setupRace(attract: boolean): void {
  for (const m of models) world.scene.remove(m.root);
  const cpus = attract ? CPU_ROSTER.slice(0, 5) : CPU_ROSTER.slice(0, 4);
  const entrants: Entrant[] = cpus.map((cpu) => ({ name: cpu.name, look: CPU_LOOKS[cpu.name], cpu }));
  if (!attract) entrants.push({ name: 'You', look: PLAYER_LOOK, cpu: null });
  race = new Race(track, entrants, {
    laps: attract ? 999 : 3,
    difficulty: attract ? 'hard' : settings.difficulty,
    attract,
    assist: settings.assist,
    autoRecover: settings.autoRecover,
    seed: (Math.random() * 1e9) | 0,
    items: attract ? true : settings.items,
  });
  if (attract) {
    // Fast-forward so the title opens mid-race with the pack spread out.
    for (let i = 0; i < 120 * 14; i++) race.step(1 / 120, { steer: 0, throttle: 0, brake: 0, drift: false });
  }
  buildModels();
}

function buildModels(): void {
  for (const m of models) world.scene.remove(m.root);
  models = race.racers.map((r) => {
    const m = buildRacer(r.look);
    world.scene.add(m.root);
    return m;
  });
  spins = race.racers.map(() => ({ a: 0 }));
  chase.reset();
  puView.reset(race);
}

// --- Menus ---
const title = $('title');
const hub = $('hub');
const btns = [...$('menu').querySelectorAll<HTMLButtonElement>('button')];
let sel = 0;
let toastT = 0;
function toast(msg: string): void {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('on');
  toastT = 1.8;
}
function sfx(n: SoundName): void {
  sound.play(n);
}
function mark(i: number): void {
  sel = (i + btns.length) % btns.length;
  btns.forEach((b, j) => b.classList.toggle('sel', j === sel));
}
function openHub(): void {
  unlockAudio();
  music.play('intro');
  sfx('menu');
  mode = 'hub';
  document.body.classList.add('menu-open');
  hub.classList.add('on');
  hub.removeAttribute('aria-hidden');
  mark(0);
  btns[0].focus({ preventScroll: true });
}
function closeHub(): void {
  sfx('back');
  mode = 'title';
  document.body.classList.remove('menu-open');
  hub.classList.remove('on');
  hub.setAttribute('aria-hidden', 'true');
  title.focus({ preventScroll: true });
}
function choose(i: number): void {
  if (i === 0) startRace();
  else if (i === 1) {
    sfx('menu');
    toast('The capybara creator arrives in Phase 3');
  } else {
    sfx('menu');
    mp.open();
  }
}
// 'click', not 'pointerdown': otherwise the same tap lands on START RACE as the menu appears.
title.addEventListener('click', openHub);
btns.forEach((b, i) => {
  b.addEventListener('click', () => choose(i));
  b.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && mark(i));
});
$('back').addEventListener('click', closeHub);
$('opts').addEventListener('click', () => openOptions());

function startRace(): void {
  online = null;
  unlockAudio();
  sfx('go');
  music.play('race');
  setupRace(false);
  showRaceScreen();
}

// --- Phone niceties: haptics, full screen, keep the screen awake ---
function buzz(pattern: number | number[]): void {
  if (settings.vibrate && 'vibrate' in navigator) navigator.vibrate(pattern);
}
let wakeLock: { release(): Promise<void> } | null = null;
async function immersive(on: boolean): Promise<void> {
  try {
    if (on) {
      const nav = navigator as unknown as { wakeLock?: { request(t: string): Promise<{ release(): Promise<void> }> } };
      if (!wakeLock && nav.wakeLock) wakeLock = await nav.wakeLock.request('screen');
      const el = document.documentElement;
      if (isTouch && el.requestFullscreen && !document.fullscreenElement) {
        await el.requestFullscreen({ navigationUI: 'hide' });
        await (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape');
      }
    } else if (wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch {
    /* not supported here (e.g. iPhone Safari has no element full screen) */
  }
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && (mode === 'race' || mode === 'paused')) {
    wakeLock = null;
    void immersive(true);
  }
});

function applySteerUI(): void {
  const m = settings.steering;
  $('steerButtons').hidden = m !== 'buttons';
  $('wheelZone').hidden = m !== 'wheel';
  $('tiltNote').hidden = m !== 'tilt';
}

function toMenu(): void {
  online = null;
  music.play('intro');
  document.body.classList.remove('touchui');
  void immersive(false);
  $('results').hidden = true;
  $('pauseMenu').hidden = true;
  hud.show(false);
  $('touch').hidden = true;
  $('rotate').hidden = true;
  sound.engine(0, false, false, false);
  setupRace(true);
  title.hidden = false;
  openHub();
}

function pause(on: boolean): void {
  if (on && mode === 'race') {
    mode = 'paused';
    $('pauseMenu').hidden = false;
    sound.engine(0, false, false, false);
    ($('resume') as HTMLButtonElement).focus({ preventScroll: true });
  } else if (!on && mode === 'paused') {
    mode = 'race';
    $('pauseMenu').hidden = true;
  }
}
$('pause').addEventListener('click', () => pause(true));
$('resume').addEventListener('click', () => pause(false));
$('restart').addEventListener('click', startRace);
$('quit').addEventListener('click', () => (online ? mp.leave() : toMenu()));
$('again').addEventListener('click', () => (online ? mp.backToLobby() : startRace()));
$('menuBtn').addEventListener('click', () => (online ? mp.leave() : toMenu()));

// --- Multiplayer ---
function showRaceScreen(): void {
  hub.classList.remove('on');
  document.body.classList.remove('menu-open');
  title.hidden = true;
  mode = 'race';
  hud.show(true);
  const touchUI = isTouch || input.usingTouch;
  $('touch').hidden = !touchUI;
  // Not 'touch': that name is the on-screen controls' own class, and on <body> it disabled every tap.
  document.body.classList.toggle('touchui', touchUI);
  $('gasBtn').hidden = settings.autoAccel;
  applySteerUI();
  if (settings.steering === 'tilt') void input.enableTilt().then((ok) => ok && input.centerTilt());
  void immersive(true);
  $('results').hidden = true;
  $('pauseMenu').hidden = true;
  ($('restart') as HTMLButtonElement).hidden = !!online;
  $('quit').textContent = online ? 'LEAVE RACE' : 'MAIN MENU';
}

function backToMenuScene(): void {
  online = null;
  music.play('intro');
  document.body.classList.remove('touchui');
  void immersive(false);
  $('results').hidden = true;
  $('pauseMenu').hidden = true;
  hud.show(false);
  $('touch').hidden = true;
  $('rotate').hidden = true;
  sound.engine(0, false, false, false);
  setupRace(true);
  title.hidden = false;
  mode = 'hub';
  document.body.classList.add('menu-open');
  hub.classList.add('on');
  hub.removeAttribute('aria-hidden');
}

const mp = new Multiplayer({
  sfx,
  assist: () => settings.assist,
  start(m) {
    unlockAudio();
    music.play('race');
    online = new OnlineRace(track, m, mp.pid, { assist: settings.assist, autoRecover: settings.autoRecover }, (msg) => mp.net?.send(msg), performance.now());
    race = online.race;
    buildModels();
    mp.close();
    finishShownAt = -1;
    showRaceScreen();
  },
  race(m) {
    online?.receive(m, performance.now());
  },
  lobby() {
    backToMenuScene();
    mp.open();
  },
  status(st) {
    if (online && mode !== 'results' && st === 'reconnecting') hud.banner('Reconnecting…', true, 2.5);
  },
  left() {
    if (online || mode === 'race' || mode === 'results' || mode === 'paused') backToMenuScene();
    mp.close();
  },
});

// --- Options ---
type OptDef = { key: keyof Settings; label: string; vals: { v: Settings[keyof Settings]; l: string }[] };
const OPTS: OptDef[] = [
  { key: 'autoAccel', label: 'Auto-accelerate', vals: [{ v: true, l: 'On' }, { v: false, l: 'Off' }] },
  { key: 'assist', label: 'Steering assist', vals: [{ v: true, l: 'On' }, { v: false, l: 'Off' }] },
  { key: 'autoRecover', label: 'Auto recovery', vals: [{ v: true, l: 'On' }, { v: false, l: 'Off' }] },
  { key: 'items', label: 'Items (Quick Race)', vals: [{ v: true, l: 'On' }, { v: false, l: 'Off' }] },
  { key: 'difficulty', label: 'CPU difficulty', vals: DIFFICULTIES.map((d) => ({ v: d.id as Difficulty, l: d.label })) },
  { key: 'quality', label: 'Graphics', vals: [{ v: 'auto', l: 'Auto' }, { v: 'high', l: 'High' }, { v: 'low', l: 'Battery saver' }] },
  { key: 'steering', label: 'Touch steering', vals: [{ v: 'buttons', l: 'Buttons' }, { v: 'wheel', l: 'Drag wheel' }, { v: 'tilt', l: 'Tilt' }] },
  { key: 'music', label: 'Music', vals: [{ v: true, l: 'On' }, { v: false, l: 'Off' }] },
  { key: 'sound', label: 'Sound effects', vals: [{ v: true, l: 'On' }, { v: false, l: 'Off' }] },
  ...('vibrate' in navigator ? [{ key: 'vibrate' as const, label: 'Vibration', vals: [{ v: true, l: 'On' }, { v: false, l: 'Off' }] }] : []),
];
let optsFrom: Mode = 'hub';
function renderOptions(): void {
  $('optRows').innerHTML = OPTS.map(
    (o) => `<div class="opt"><span>${o.label}</span><div class="seg" role="group" aria-label="${o.label}">${o.vals
      .map((v, i) => `<button data-k="${o.key}" data-i="${i}" class="${settings[o.key] === v.v ? 'on' : ''}" aria-pressed="${settings[o.key] === v.v}">${v.l}</button>`)
      .join('')}</div></div>`,
  ).join('');
}
$('optRows').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  const o = OPTS.find((x) => x.key === b.dataset.k)!;
  (settings as unknown as Record<string, unknown>)[o.key] = o.vals[Number(b.dataset.i)].v;
  saveSettings(settings);
  input.autoAccel = settings.autoAccel;
  input.steerMode = settings.steering;
  sound.setEnabled(settings.sound);
  music.setEnabled(settings.music);
  if (o.key === 'quality') applyQuality();
  if (o.key === 'steering' && settings.steering === 'tilt') {
    // iOS asks permission for motion sensors, and only from inside a tap like this one.
    void input.enableTilt().then((ok) => {
      if (ok) return;
      settings.steering = 'buttons';
      input.steerMode = 'buttons';
      saveSettings(settings);
      renderOptions();
      toast("Tilt steering isn't available on this device");
    });
  }
  applySteerUI();
  sfx('menu');
  renderOptions();
});
function openOptions(): void {
  optsFrom = mode;
  renderOptions();
  $('options').hidden = false;
  sfx('menu');
}
$('optsDone').addEventListener('click', () => {
  $('options').hidden = true;
  if (optsFrom === 'hub') btns[sel].focus();
});

// --- Per-frame race presentation ---
const v3 = new THREE.Vector3();
let finishShownAt = -1;

function handleEvents(): void {
  const me = race.player;
  for (const ev of race.events) {
    const r = ev.racer >= 0 ? race.racers[ev.racer] : null;
    const m = r ? models[r.id] : null;
    const mine = !!r && r === me;
    if (r && m) {
      if (ev.type.startsWith('boost') || ev.type === 'trick-boost') {
        v3.set(r.kart.x, r.kart.y + 0.6, r.kart.z);
        effects.burst(v3, r.kart.boostTier || 1);
      }
      if (ev.type === 'land') effects.landingPuff(v3.set(r.kart.x, r.kart.y, r.kart.z));
      if (ev.type === 'hit') effects.stars(v3.set(r.kart.x, r.kart.y + 1.5, r.kart.z));
    }
    if (mode !== 'race') continue;
    if (ev.type === 'burst' && me) sfx('burst');
    if (!mine && ev.racer !== -1) continue;
    if (ev.type.startsWith('use:')) {
      const id = ev.type.slice(4);
      sfx(id === 'duck' ? 'quack' : id === 'bubble' ? 'shield' : id === 'freeze' ? 'freeze' : id === 'sleepy' ? 'sleepy' : id === 'pelican' ? 'pelican' : id === 'stampede' ? 'stampede' : id === 'golden' ? 'boost' : id === 'slick' || id === 'bananas' ? 'drop' : 'throw');
      if (id === 'golden' || id === 'stampede') chase.shake = 0.2;
      continue;
    }
    if (ev.type.startsWith('hit-by-me:')) {
      hud.banner('GOTCHA!', false, 1);
      continue;
    }
    switch (ev.type) {
      case 'go': sfx('go'); buzz(40); break;
      case 'hop': sfx('hop'); break;
      case 'tier1': sfx('tier1'); break;
      case 'tier2': sfx('tier2'); break;
      case 'tier3': sfx('tier3'); break;
      case 'boost1': case 'boost2': case 'boost3': case 'trick-boost': sfx('boost'); chase.shake = 0.15; buzz(25); break;
      case 'trick': sfx('trick'); break;
      case 'land': sfx('land'); buzz(15); break;
      case 'wall': sfx('wall'); chase.shake = 0.25; buzz(35); break;
      case 'bump': sfx('bump'); buzz(20); break;
      case 'respawn': hud.banner('Back on track!'); break;
      case 'box': sfx('box'); break;
      case 'item-get': sfx('item'); hud.itemName(me!); break;
      case 'hit': sfx('splat'); chase.shake = 0.35; buzz([30, 30, 60]); break;
      case 'blocked': sfx('shield'); hud.banner('BLOCKED!', false, 1); break;
      case 'duck-saved': sfx('quack'); hud.banner('Saved by the duck!', false, 1.4); break;
      case 'chill-ready': sfx('chillReady'); hud.banner('CHILL READY!', false, 1.4); break;
      case 'chill': sfx('chill'); hud.banner('CHILL MODE', false, 1.8); chase.shake = 0.2; buzz(60); break;
      case 'lap': sfx('lap'); break;
      case 'final-lap': sfx('final'); hud.banner('FINAL LAP!'); break;
      case 'finish':
        sfx('finish');
        buzz([60, 40, 60, 40, 120]);
        hud.banner(me && me.place === 1 ? 'YOU WIN!' : 'FINISH!', false, 3);
        effects.celebrate(v3.set(me!.kart.x, me!.kart.y, me!.kart.z));
        break;
      case 'results': finishShownAt = performance.now(); break;
    }
  }
}

function poseAll(t: number, dt: number): void {
  race.racers.forEach((r, i) => {
    const m = models[i];
    const k = r.kart;
    const ground = track.project(k.x, k.z, k.si).y;
    poseRacer(m, k, ground, t, dt, spins[i]);
    if (r.ox || r.oz || r.oy) m.root.position.add(v3.set(r.ox, r.oy, r.oz));
    if (k.drifting || (k.offroad && !k.air && Math.abs(k.speed) > 6) || k.boost > 0) {
      rearTyres(m, tyres);
      const fx = Math.cos(k.h);
      const fz = Math.sin(k.h);
      tyres.forEach((p, j) => {
        if (k.drifting && !k.air) effects.driftSparks(p, k.tier, j ? 1 : -1, fx, fz);
        else if (k.offroad && !k.air) effects.sandKick(p, Math.abs(k.speed));
      });
    }
  });
}

/** The kart as drawn: simulation state plus any network-correction smoothing. */
function displayKart(r: Race['racers'][number]): KartState {
  if (!r.ox && !r.oy && !r.oz) return r.kart;
  return { ...r.kart, x: r.kart.x + r.ox, y: r.kart.y + r.oy, z: r.kart.z + r.oz };
}

let wrongShown = false;
let chillBeat = 0;
function updateRaceHud(dt: number): void {
  const me = race.player!;
  const changed = hud.update(race, me, dt);
  if (mode === 'race') {
    if (changed === '3' || changed === '2' || changed === '1') sfx('beep');
    if (me.wrongWay > 1 && !wrongShown) {
      hud.banner('WRONG WAY!', true, 1.5);
      sfx('wrong');
      wrongShown = true;
    }
    if (me.wrongWay === 0) wrongShown = false;
  }
  sound.engine(me.kart.speed, me.kart.boost > 0, me.kart.drifting && !me.kart.air, mode === 'race');
  if (mode === 'race') {
    chillBeat -= dt;
    if (chillBeat <= 0) {
      chillBeat = 0.13;
      if (me.kart.chillTime > 0) sfx('chillNote');
      else if (me.items.roulette > 0) sfx('tick');
    }
  }
  $('rotate').hidden = !(isTouch && innerHeight > innerWidth && mode === 'race');
}

// --- Main loop ---
let fpsFrames = 0;
let fpsTime = 0;
let fastWindows = 0;
function adaptResolution(realDt: number): void {
  if (settings.quality !== 'auto' || document.hidden) return;
  fpsFrames++;
  fpsTime += realDt;
  if (fpsTime < 1.5) return;
  const fps = fpsFrames / fpsTime;
  fpsFrames = 0;
  fpsTime = 0;
  let next = pixelRatio;
  if (fps < 48) {
    next = Math.max(0.6, pixelRatio - 0.15);
    fastWindows = 0;
  } else if (fps > 57 && ++fastWindows >= 3) {
    next = Math.min(pixelCap, pixelRatio + 0.1);
    fastWindows = 0;
  }
  if (Math.abs(next - pixelRatio) > 0.01) {
    pixelRatio = next;
    renderer.setPixelRatio(pixelRatio);
    resize();
  }
}

const STEP = 1 / 120;
let acc = 0;
let last = performance.now();
let t = 0;

function frame(now: number): void {
  requestAnimationFrame(frame);
  const realDt = Math.min(0.25, (now - last) / 1000);
  const dt = Math.min(0.1, realDt);
  last = now;
  adaptResolution(realDt);
  t += dt;

  for (const p of input.takePresses()) {
    if (!$('options').hidden) {
      if (p === 'Escape' || p === 'PadB') ($('optsDone') as HTMLButtonElement).click();
      continue;
    }
    if (mp.isOpen) {
      if ((p === 'Escape' || p === 'PadB') && !mp.inRoom) mp.close(true);
      continue;
    }
    if (mode === 'title') openHub();
    else if (mode === 'hub') {
      if (p === 'ArrowDown' || p === 'KeyS' || p === 'PadDown') { mark(sel + 1); btns[sel].focus(); sfx('menu'); }
      else if (p === 'ArrowUp' || p === 'KeyW' || p === 'PadUp') { mark(sel - 1); btns[sel].focus(); sfx('menu'); }
      else if (p === 'Enter' || p === 'Space' || p === 'KeyA' || p === 'PadA') choose(sel);
      else if (p === 'Escape' || p === 'Backspace' || p === 'KeyB' || p === 'PadB') closeHub();
    } else if (mode === 'race') {
      if (p === 'Escape' || p === 'KeyP' || p === 'PadStart') pause(true);
      if (!online && (p === 'KeyR' || p === 'PadSelect') && race.phase === 'racing' && race.player && !race.player.finished) respawn(race.player.kart, track);
    } else if (mode === 'paused') {
      if (p === 'Escape' || p === 'KeyP' || p === 'PadStart' || p === 'PadB') pause(false);
    } else if (mode === 'results') {
      if (p === 'Enter' || p === 'PadA') ($('again') as HTMLButtonElement).click();
      if (p === 'Escape' || p === 'PadB') ($('menuBtn') as HTMLButtonElement).click();
    }
  }

  if (online) {
    // Online, the server runs in real time, so prediction must too (even on a slow frame).
    online.step(realDt, mode === 'race' ? input.read() : NO_INPUT, now);
    handleEvents();
  }
  const simulating = !online && (mode === 'race' || mode === 'results' || mode === 'title' || mode === 'hub');
  if (simulating) {
    acc += dt;
    const playerInput = mode === 'race' ? input.read() : { steer: 0, throttle: 0, brake: 0, drift: false };
    while (acc >= STEP) {
      race.step(STEP, playerInput);
      handleEvents();
      acc -= STEP;
    }
  }

  poseAll(t, dt);
  puView.update(race, models, t, dt);
  effects.update(dt);
  const me = race.player;
  if (me && (mode === 'race' || mode === 'paused' || mode === 'results')) {
    if (mode !== 'paused' || online) chase.update(displayKart(me), track, dt);
    updateRaceHud(dt);
    world.update(t, dt, v3.set(me.kart.x, me.kart.y, me.kart.z));
  } else {
    attractCam.update(race, dt);
    const lead = race.standings()[0].kart;
    world.update(t, dt, v3.set(lead.x, lead.y, lead.z));
  }
  if (finishShownAt > 0 && performance.now() - finishShownAt > 1500 && mode === 'race') {
    finishShownAt = -1;
    mode = 'results';
    hud.results(race);
    $('again').textContent = online ? (mp.isHost ? 'BACK TO LOBBY' : 'WAITING FOR HOST') : 'RACE AGAIN';
    ($('again') as HTMLButtonElement).disabled = !!online && !mp.isHost;
    $('menuBtn').textContent = online ? 'LEAVE ROOM' : 'MAIN MENU';
    $('results').hidden = false;
    $('touch').hidden = true;
    ($('again') as HTMLButtonElement).focus({ preventScroll: true });
  }
  if (toastT > 0) {
    toastT -= dt;
    if (toastT <= 0) $('toast').classList.remove('on');
  }
  // Music sits back when paused, during Chill Mode's own melody, and on the results screen.
  const chilling = !!me && me.kart.chillTime > 0 && mode === 'race';
  music.duck(mode === 'paused' ? 0.35 : chilling ? 0.45 : mode === 'results' ? 0.7 : 1);
  renderer.render(world.scene, camera);
}

// --- Go ---
setupRace(true);
const bar = $('loadbar');
bar.style.width = '100%';
requestAnimationFrame((n) => {
  last = n;
  requestAnimationFrame(frame);
  setTimeout(() => {
    $('loading').classList.add('gone');
    title.hidden = false;
    setTimeout(() => $('press').classList.add('on'), 700);
    // A reload in the middle of an online session rejoins the same room.
    if (mp.resume()) {
      openHub();
      mp.open();
    }
  }, 250);
});

// Debug/test hook (used by the automated browser tests).
(window as unknown as Record<string, unknown>).__capy = {
  get mode() { return mode; },
  get race() { return race; },
  startRace,
  toMenu,
  get online() { return online; },
  get music() { return music; },
  get mp() { return mp; },
  get info() { return { ...renderer.info.render, pixelRatio }; },
};
