import * as THREE from 'three';
import './ui/style.css';
import { Music } from './audio/music';
import { Sound, type SoundName } from './audio/sound';
import { CPU_ROSTER, DIFFICULTIES, type Difficulty } from './game/ai';
import { NO_INPUT, respawn, type KartState } from './game/kart';
import { cpuLook } from './game/looks';
import { ACHIEVEMENTS, applyRace, licenseOf, LICENSES, sanitizeProfile, wearable, type Profile, type RaceSummary } from './game/profile';
import { courseKey, MIRROR, Race, speedClass, type SpeedClass, type Entrant, type RacerLook } from './game/race';
import { Track } from './game/track';
import { ARENAS, courseFor, COURSES } from './game/courses';
import { effectiveWeather, rollWeather, type Weather } from './game/weather';
import { ReplayPlayer, ReplayRecorder } from './game/replay';
import { checkDaily, dailyChallenges, dayKey, DAILY_BONUS, untilTomorrow, type DailyRace } from './game/daily';
import { Tutor, TUTOR_STEPS, TUTORIAL_COINS, type Controls } from './game/tutorial';
import { CHARACTER_BY_ID, CHARACTERS, goalReached, rivalFor, speciesKey, type Species } from './game/characters';
import { OrbitCamera, REPLAY_SHOTS, ReplayCamera } from './render/replaycam';
import { drawCertificate, type CertInfo } from './render/certificate';
import { shareCanvas, slug } from './ui/share';
import { Input } from './input/input';
import { AttractCamera, ChaseCamera } from './render/camera';
import { Effects } from './render/effects';
import { buildRacer, poseRacer, rearTyres, type RacerModel } from './render/models';
import { PowerUpView } from './render/powerups';
import { Studio } from './render/studio';
import { buildWorld } from './render/world';
import { Creator } from './ui/creator';
import { Cloud, CLOUD_ERRORS } from './net/cloud';
import { Records } from './net/records';
import { cupKey, CoursePicker } from './ui/courses';
import { Podium } from './render/podium';
import { HazardView } from './render/hazards';
import { objectMesh } from './render/powerups';
import { RESCUE_TIME } from './game/kart';
import { mat } from './render/materials';
import { DEFAULT_LOOK, sanitizeLook } from './game/cosmetics';
import { GhostPlayer, GhostRecorder, type GhostData } from './game/ghost';
import { OnlineRace } from './net/online';
import { fmtTime, Hud } from './ui/hud';
import { Multiplayer } from './ui/multiplayer';
import { loadSettings, saveSettings, type Settings } from './ui/settings';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// --- Looks (placeholder cosmetics matching the CD's concept art) ---
// --- Profile (local first; synced to the cloud when signed in) ---
const PROFILE_KEY = 'capykart.profile.v1';
function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) return sanitizeProfile(JSON.parse(raw));
    const p = sanitizeProfile(null);
    const oldName = localStorage.getItem('capykart.name');
    if (oldName) p.name = sanitizeProfile({ name: oldName }).name;
    return p;
  } catch {
    return sanitizeProfile(null);
  }
}
const profile: Profile = loadProfile();
const cloud = new Cloud();
void cloud.check();
const profileListeners: (() => void)[] = [];
function saveProfile(): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    /* storage may be unavailable */
  }
  cloud.queueSave(profile);
  updateHubCard();
  for (const f of profileListeners) f();
}
function updateHubCard(): void {
  const el = (id: string) => document.getElementById(id);
  if (!el('pName')) return;
  el('pName')!.textContent = profile.name;
  el('pLicense')!.textContent = `${licenseOf(profile.stats.points).name} license`;
  el('hubCoinsN')!.textContent = String(profile.coins);
  const done = profile.daily?.day === dayKey() ? profile.daily.done.length : 0;
  el('dailyN')!.textContent = `${done}/3`;
  el('dailyBtn')!.classList.toggle('all', done === 3);
  el('dailyBtn')!.classList.toggle('new', done === 0);
}
const playerLook = (): RacerLook => wearable(profile);

// --- Boot ---
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const settings: Settings = loadSettings(isTouch);
let track = new Track(COURSES[0]);
const input = new Input();
input.autoAccel = settings.autoAccel;
input.steerMode = settings.steering;
input.bindTouch($('touch'));
input.bindWheel($('wheelZone'), $('wheel'));
const sound = new Sound();
sound.setEnabled(settings.sound);
sound.voiceOn = settings.announcer;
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
/** One scene for the whole game; each course's scenery is a group that is swapped in and out. */
const scene = new THREE.Scene();
let world = buildWorld(track, 'high');
function mountWorld(): void {
  scene.add(world.root);
  scene.background = world.background;
  scene.fog = world.fog;
}
mountWorld();
const effects = new Effects(scene);
const chase = new ChaseCamera(camera);
const attractCam = new AttractCamera(camera);
const puView = new PowerUpView(scene, effects);

/** Switch courses: new track, scenery and minimap. Karts and effects carry over. */
let hazardView = new HazardView(track);
scene.add(hazardView.group);

/** The weather the current world was built for (cosmetic only). */
let weatherNow: Weather = 'day';
function loadCourse(id: string, cc: number = settings.cc, wx: Weather = rollWeather(settings.weather, Math.random())): void {
  const def = courseFor(id, cc);
  if (track.def === def && wx === weatherNow) return;
  const same = track.def === def;
  scene.remove(world.root);
  world.dispose();
  weatherNow = wx;
  world = buildWorld(same ? track : (track = new Track(def)), 'high', wx);
  world.sun.castShadow = renderer.shadowMap.enabled;
  mountWorld();
  if (same) return;
  hud.setTrack(track);
  scene.remove(hazardView.group);
  hazardView.dispose();
  hazardView = new HazardView(track);
  scene.add(hazardView.group);
}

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
  scene.traverse((o) => {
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
/** Seconds this race has been held upright (for the 'turn sideways' nudge). */
let uprightTime = 0;
type Mode = 'title' | 'hub' | 'race' | 'paused' | 'results' | 'creator' | 'podium' | 'replay' | 'photo';
let mode: Mode = 'title';
let race!: Race;
let online: OnlineRace | null = null;
let models: RacerModel[] = [];
let spins: { a: number }[] = [];
const tyres = [new THREE.Vector3(), new THREE.Vector3()];

function setupRace(attract: boolean): void {
  for (const m of models) scene.remove(m.root);
  clearGhosts();
  const cpus = attract ? CPU_ROSTER.slice(0, 5) : tt ? [] : battleMode ? CPU_ROSTER.slice(0, 5) : practice ? CPU_ROSTER.slice(0, 3) : CPU_ROSTER.slice(0, 4);
  // In a Grand Prix the cup's friend races as a rival (and Pip the Penguin in Mirror mode).
  if (gp && !attract) {
    const rival = rivalFor(gp.cup);
    if (rival) cpus.splice(3, 1, { ...cpus[3], name: rival.name, pace: cpus[3].pace + 0.01 });
    if (gp.cc === MIRROR) cpus.splice(2, 1, { ...cpus[2], name: CHARACTER_BY_ID.penguin.name, pace: cpus[2].pace + 0.01 });
  }
  const entrants: Entrant[] = cpus.map((cpu) => ({ name: cpu.name, look: cpuLook(cpu.name), cpu }));
  if (!attract) entrants.push({ name: profile.name, look: playerLook(), cpu: null });
  race = new Race(track, entrants, {
    laps: attract ? 999 : practice ? 2 : 3,
    difficulty: attract ? 'hard' : practice ? 'family' : settings.difficulty,
    attract,
    assist: settings.assist,
    autoRecover: settings.autoRecover,
    seed: (Math.random() * 1e9) | 0,
    items: attract || practice ? true : settings.items,
    cc: attract ? 150 : practice ? 50 : gp ? gp.cc : settings.cc,
    timeTrial: !attract && !!tt,
    battle: !attract && battleMode,
  });
  if (attract) {
    // Fast-forward so the title opens mid-race with the pack spread out.
    for (let i = 0; i < 120 * 14; i++) race.step(1 / 120, { steer: 0, throttle: 0, brake: 0, drift: false });
  }
  buildModels();
  addBalloons();
  if (tt && !attract) loadGhosts();
}

function buildModels(): void {
  for (const m of models) scene.remove(m.root);
  recorder = new ReplayRecorder();
  bubbles.length = 0;
  $('emoteBar').hidden = true;
  models = race.racers.map((r) => {
    const m = buildRacer(r.look);
    scene.add(m.root);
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

// --- Announcer: the CD's recorded voice calling the race ---
let ann = { intro: false, shortcut: false, coins: false, place: 9, leadAt: -99, gotchaAt: -99, padAt: -99 };
let greeted = false;
const say = (line: string, priority = 1) => sound.say(line, priority);
/** The opening line: the cup, battle, Time Trial, Mirror or a welcome to the course. */
function announceStart(): void {
  ann = { intro: false, shortcut: false, coins: false, place: 9, leadAt: -99, gotchaAt: -99, padAt: -99 };
  const course = `course_${track.def.id.replace(/-/g, '_')}`;
  ann.intro = online
    ? say('online_ready', 2)
    : battleMode
      ? say('battle_start', 2)
      : tt
        ? say('tt_start', 2)
        : gp && gp.i === 0
          ? say(`cup_${gp.cup.split(' ')[0].toLowerCase()}`, 2) || say('gp_start', 2)
          : race.opts.cc === MIRROR
            ? say('mirror', 2)
            : say(course, 2) || (!!gp && say('gp_next', 2));
}
function mark(i: number): void {
  sel = (i + btns.length) % btns.length;
  btns.forEach((b, j) => b.classList.toggle('sel', j === sel));
}
function openHub(): void {
  unlockAudio();
  music.play('intro');
  checkUnlocks();
  setTimeout(showUnlock, 600);
  if (!greeted) {
    greeted = true;
    // The clips are still loading on the very first tap: give them a moment.
    setTimeout(() => mode === 'hub' && say(profile.stats.races > 0 ? 'welcome_back' : 'title', 2), 1400);
  }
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
  if (i === 0 && profile.stats.races === 0 && !profile.tutorial && !askedFirst) {
    askedFirst = true;
    $('firstTime').hidden = false;
    sfx('menu');
    ($('ftYes') as HTMLButtonElement).focus({ preventScroll: true });
    return;
  }
  if (i === 0) openPicker();
  else if (i === 1) {
    sfx('menu');
    openCreator('hub');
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

// --- Courses, Grand Prix and records ---
const records = new Records();
const picker = new CoursePicker(profile, records, sfx);
const GP_POINTS = [15, 12, 10, 8, 6, 4, 3, 2];
const GP_COINS = [200, 130, 70];
let gp: { cup: string; cc: SpeedClass; i: number; pts: Map<string, number> } | null = null;
let podium: Podium | null = null;
const cupCourses = (cup: string) => COURSES.filter((c) => c.cup === cup);
function openPicker(): void {
  picker.open({
    mode: 'solo',
    current: track.def.id,
    cc: settings.cc,
    setCc: (cc) => {
      settings.cc = cc;
      saveSettings(settings);
    },
    weather: settings.weather,
    setWeather: (w) => {
      settings.weather = w;
      saveSettings(settings);
    },
    pick: (id) => {
      gp = null;
      tt = null;
      battleMode = false;
      startRace(id);
    },
    timeTrial: (id) => startTimeTrial(id),
    battle: (id) => startBattle(id),
    ttBest: (key) => localGhost(key)?.time,
    grandPrix: (cup) => {
      tt = null;
      battleMode = false;
      gp = { cup, cc: settings.cc, i: 0, pts: new Map() };
      startRace(cupCourses(cup)[0].id);
    },
    close: () => btns[sel]?.focus({ preventScroll: true }),
  });
}
void records.refresh();

function startRace(courseId?: string): void {
  if (courseId) loadCourse(courseId);
  online = null;
  document.body.classList.toggle('tt', !!tt);
  unlockAudio();
  sfx('go');
  // Grand Prix, Time Trials and Battle get their own themes; Quick Race keeps the original three.
  raceTheme = battleMode ? 'battle' : tt ? 'timetrial' : gp ? gp.cup : undefined;
  music.play('race', raceTheme);
  setupRace(false);
  resetTally();
  $('reward').innerHTML = '';
  showRaceScreen();
  announceStart();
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
  endReplayUI();
  endPractice();
  online = null;
  clearGhosts();
  battleMode = false;
  tt = null;
  document.body.classList.remove('tt');
  music.play('intro');
  document.body.classList.remove('touchui');
  void immersive(false);
  $('results').hidden = true;
  $('pauseMenu').hidden = true;
  hud.show(false);
  $('touch').hidden = true;
  $('rotate').hidden = true;
  sound.engine(0, false, false, false);
  sound.chillLoop(false);
  setupRace(true);
  title.hidden = false;
  openHub();
}

function pause(on: boolean): void {
  if (on && mode === 'race') {
    mode = 'paused';
    $('pauseMenu').hidden = false;
    sound.engine(0, false, false, false);
  sound.chillLoop(false);
    ($('resume') as HTMLButtonElement).focus({ preventScroll: true });
  } else if (!on && mode === 'paused') {
    mode = 'race';
    $('pauseMenu').hidden = true;
  }
}
$('pause').addEventListener('click', () => pause(true));
$('resume').addEventListener('click', () => pause(false));
$('restart').addEventListener('click', () => startRace());
$('quit').addEventListener('click', () => {
  gp = null;
  tt = null;
  battleMode = false;
  if (online) mp.leave();
  else toMenu();
});
$('again').addEventListener('click', () => {
  if (online) mp.backToLobby();
  else if (tt) startTimeTrial(track.def.id);
  else if (gp && gp.i >= 4) startPodium();
  else if (gp) startRace(cupCourses(gp.cup)[gp.i].id);
  else startRace();
});
$('menuBtn').addEventListener('click', () => {
  gp = null;
  tt = null;
  battleMode = false;
  if (online) mp.leave();
  else toMenu();
});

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
  endReplayUI();
  endPractice();
  online = null;
  clearGhosts();
  battleMode = false;
  tt = null;
  document.body.classList.remove('tt');
  music.play('intro');
  document.body.classList.remove('touchui');
  void immersive(false);
  $('results').hidden = true;
  $('pauseMenu').hidden = true;
  hud.show(false);
  $('touch').hidden = true;
  $('rotate').hidden = true;
  sound.engine(0, false, false, false);
  sound.chillLoop(false);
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
  look: playerLook,
  name: () => profile.name,
  setName(n) {
    profile.name = n;
    saveProfile();
  },
  customize: () => openCreator('mp'),
  joined: () => say('online_join', 1),
  preload(course, cc, wx) {
    // Build the host's chosen course behind the lobby so the race starts without a long load.
    if (courseFor(course, cc) !== track.def || (wx ?? 'day') !== weatherNow) {
      loadCourse(course, cc, wx ?? 'day');
      setupRace(true);
    }
  },
  pickCourse(cur, cc, done) {
    // In a battle room the picker shows the arenas.
    picker.open({ mode: 'lobby', current: cur, cc, pick: done, battle: ARENAS.some((a) => a.id === cur) ? done : undefined, close: () => undefined });
  },
  start(m) {
    unlockAudio();
    battleMode = !!m.battle;
    raceTheme = battleMode ? 'battle' : undefined;
    music.play('race', raceTheme);
    loadCourse(m.course, m.cc, m.weather ?? 'day');
    online = new OnlineRace(track, m, mp.pid, { assist: settings.assist, autoRecover: settings.autoRecover }, (msg) => mp.net?.send(msg), performance.now());
    race = online.race;
    buildModels();
    // Compile every material now rather than stalling on the first frame, then tell the server
    // this device is ready for the countdown.
    renderer.compile(scene, camera);
    mp.net?.send({ t: 'loaded' });
    announceStart();
    resetTally();
    $('reward').innerHTML = '';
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

// --- Customize: creator, garage and shop ---
const studio = new Studio();
studio.bindDrag($('crDrag'));
let creatorReturn: 'hub' | 'mp' = 'hub';
const hornSound = (h: RacerLook['kart']['horn']) => (`horn_${h}` as SoundName);
const creator = new Creator({
  profile: () => profile,
  save: saveProfile,
  preview: (look) => studio.show(look),
  celebrate: () => studio.playCelebration(),
  horn: (h) => sfx(hornSound(h)),
  sfx,
  close() {
    mode = 'hub';
    title.hidden = false;
    hub.classList.add('on');
    hub.removeAttribute('aria-hidden');
    document.body.classList.add('menu-open');
    // The attract race shows off the new look straight away.
    setupRace(true);
    if (creatorReturn === 'mp') mp.open();
    else btns[1].focus({ preventScroll: true });
  },
});
function openCreator(from: 'hub' | 'mp'): void {
  unlockAudio();
  creatorReturn = from;
  mode = 'creator';
  hub.classList.remove('on');
  title.hidden = true;
  creator.open();
}

// --- Profile panel ---
function renderProfile(): void {
  const lic = licenseOf(profile.stats.points);
  ($('profName') as HTMLInputElement).value = profile.name;
  $('profLicense').textContent = `${lic.name} license`;
  $('profLicenseBar').style.width = `${Math.round(lic.progress * 100)}%`;
  $('profLicenseNext').textContent = lic.next ? `${lic.next - profile.stats.points} points to ${LICENSES[lic.index + 1].name}` : 'Top license!';
  const s = profile.stats;
  const best = s.bestLaps['coconut-coast'];
  const cell = (n: string | number, l: string) => `<div><b>${n}</b>${l}</div>`;
  $('profStats').innerHTML = [
    cell(profile.coins, 'Capy Coins'), cell(s.races, 'Races'), cell(s.wins, 'Wins'), cell(s.podiums, 'Podiums'),
    cell(s.bestStreak, 'Best streak'), cell(best ? best.toFixed(2) : '–', 'Best lap (s)'),
  ].join('');
  renderCloud();
  $('profAchs').innerHTML = ACHIEVEMENTS.map((a) => `<div class="${profile.achievements.includes(a.id) ? 'got' : ''}"><b>${a.name}</b><em>${a.coins}</em><span>${a.desc}</span></div>`).join('');
}
// Cloud save: racer name + 4-digit PIN. Guests just keep playing on this device.
let cloudMsg = '';
function renderCloud(): void {
  const el = $('profCloud');
  if (!cloud.available) {
    el.innerHTML = '<span>Your progress is saved on this device. Cloud save (play on any device with a PIN) is coming soon.</span>';
    return;
  }
  if (cloud.session) {
    el.innerHTML = `<span>Saved to the cloud as <b>${escHtml(cloud.session.name)}</b>. Sign in with your name and PIN on any device.</span><div class="pinrow"><button class="pbtn mu mini" id="cloudOut">SIGN OUT</button></div><span class="status">${escHtml(cloudMsg)}</span>`;
  } else {
    el.innerHTML = `<span>Play on another device? Save your racer with a 4-digit PIN (uses the name above; no email).</span>
      <div class="pinrow"><input id="cloudPin" inputmode="numeric" pattern="[0-9]*" maxlength="4" placeholder="PIN" autocomplete="off" aria-label="4-digit PIN">
      <button class="pbtn go mini" id="cloudNew">CREATE</button><button class="pbtn cu mini" id="cloudIn">SIGN IN</button></div><span class="status">${escHtml(cloudMsg)}</span>`;
  }
}
const escHtml = (x: string) => x.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
cloud.onSignedOut = () => {
  cloudMsg = CLOUD_ERRORS['signed-out'];
  if (!$('profilePanel').hidden) renderCloud();
};
$('profCloud').addEventListener('click', async (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  if (b.id === 'cloudOut') {
    cloud.signOut();
    cloudMsg = 'Signed out. Progress stays on this device.';
    renderCloud();
    return;
  }
  const pin = ($('cloudPin') as HTMLInputElement | null)?.value.trim() ?? '';
  cloudMsg = b.id === 'cloudNew' ? 'Saving…' : 'Signing in…';
  renderCloud();
  const r = b.id === 'cloudNew' ? await cloud.register(profile.name, pin, profile) : await cloud.login(profile.name, pin);
  if ('error' in r) {
    cloudMsg = CLOUD_ERRORS[r.error] ?? 'Something went wrong.';
  } else {
    // Signing in brings that racer's saved progress to this device.
    Object.assign(profile, sanitizeProfile(r.profile));
    cloudMsg = b.id === 'cloudNew' ? 'Saved! Sign in with this name and PIN on any device.' : 'Welcome back!';
    saveProfile();
    setupRace(true);
  }
  renderProfile();
});

$('playerCard').addEventListener('click', () => {
  sfx('menu');
  renderProfile();
  $('profilePanel').hidden = false;
});
$('profName').addEventListener('input', () => {
  profile.name = sanitizeProfile({ name: ($('profName') as HTMLInputElement).value }).name;
  saveProfile();
});
$('profDone').addEventListener('click', () => {
  $('profilePanel').hidden = true;
  sfx('back');
});

// --- Race rewards ---
let tally = { tier3: 0, tricks: 0, chills: 0, items: 0, hitsLanded: 0, walls: 0, coins: 0 };
let rewarded = true;
function resetTally(): void {
  tally = { tier3: 0, tricks: 0, chills: 0, items: 0, hitsLanded: 0, walls: 0, coins: 0 };
  rewarded = false;
}
function giveRewards(): void {
  const me = race.player;
  if (!me || rewarded) return;
  rewarded = true;
  const summary: RaceSummary = {
    track: courseKey(track.def.id, race.opts.cc),
    place: me.place,
    field: race.racers.length,
    online: !!online,
    clean: tally.walls === 0,
    bestLap: me.lapTimes.length ? Math.min(...me.lapTimes) : 0,
    raceTime: race.opts.laps === 3 && me.lapTimes.length === 3 ? me.lapTimes.reduce((a, b) => a + b, 0) : 0,
    ...tally,
  };
  const r = applyRace(profile, summary);
  saveProfile();
  const esc = (x: string) => x.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
  $('reward').innerHTML =
    r.lines.map((l) => `<div class="line"><span>${esc(l.label)}</span><b>+${l.coins}</b></div>`).join('') +
    `<div class="line total"><span>Capy Coins</span><b>+${r.total}</b></div>` +
    (r.licenseUp ? `<div class="up">${esc(r.licenseUp)} license unlocked!</div>` : '');
  sfx('coin');
  if (r.achievements.length || r.licenseUp) setTimeout(() => sfx('chillReady'), 400);
}

const pelicans: (THREE.Object3D | undefined)[] = [];

// --- Quick emotes: four bubbles anyone can pop over their kart (no typing, kid-safe) ---
const EMOTES = ['🐹', '👍', '💤', '🎉'];
const emoteTex: THREE.Texture[] = EMOTES.map((e) => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff6e2';
  g.strokeStyle = '#1d1240';
  g.lineWidth = 7;
  g.beginPath();
  g.arc(64, 58, 50, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(50, 102);
  g.lineTo(64, 124);
  g.lineTo(76, 100);
  g.fill();
  g.font = '62px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(e, 64, 62);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
});
const bubbles: { sprite: THREE.Sprite; racer: number; t: number }[] = [];
let lastEmote = -9;
function showEmote(racer: number, e: number): void {
  const m = models[racer];
  if (!m || e < 0 || e > 3) return;
  for (const b of bubbles.filter((x) => x.racer === racer)) b.t = 9;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: emoteTex[e], depthTest: false, transparent: true }));
  sprite.renderOrder = 10;
  sprite.position.set(0, 3.4, 0);
  m.root.add(sprite);
  bubbles.push({ sprite, racer, t: 0 });
  const me = race.player;
  const near = me && Math.hypot(race.racers[racer].kart.x - me.kart.x, race.racers[racer].kart.z - me.kart.z) < 45;
  if (racer === me?.id || near) sfx(e === 0 ? 'squeak' : e === 2 ? 'sleepy' : e === 3 ? hornSound('fanfare') : 'coin');
}
function myEmote(e: number): void {
  const me = race.player;
  if (!me || mode !== 'race' || performance.now() - lastEmote < 1200) return;
  lastEmote = performance.now();
  showEmote(me.id, e);
  if (online) mp.net?.send({ t: 'emote', e });
  $('emoteBar').hidden = true;
}
function poseBubbles(dt: number): void {
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    b.t += dt;
    const pop = Math.min(1, b.t * 6);
    const s = 1.9 * (pop < 1 ? 0.4 + pop * 0.75 : 1 + Math.sin(b.t * 6) * 0.04);
    b.sprite.scale.set(s, s, 1);
    b.sprite.position.y = 3.4 + Math.min(0.5, b.t * 0.3);
    (b.sprite.material as THREE.SpriteMaterial).opacity = b.t > 2 ? Math.max(0, 1 - (b.t - 2) * 3) : 1;
    if (b.t > 2.4) {
      b.sprite.removeFromParent();
      b.sprite.material.dispose();
      bubbles.splice(i, 1);
    }
  }
}
$('emoteBtn').addEventListener('click', () => {
  $('emoteBar').hidden = !$('emoteBar').hidden;
  sfx('menu');
});
$('emoteBar').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-e]');
  if (b) myEmote(Number(b.dataset.e));
});
addEventListener('keydown', (e) => {
  const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
  if (n >= 0 && mode === 'race') myEmote(n);
});

// --- Balloon Battle ---
let battleMode = false;
const BALLOON_COLORS = ['#ff4f6d', '#59c8ff', '#ffd23f', '#7ed06a', '#b98bff', '#ff9a1f', '#ff9ad0', '#ffffff'];
let balloons: THREE.Mesh[][] = [];
const balloonGeo = new THREE.SphereGeometry(0.38, 12, 10).scale(1, 1.2, 1);
const stringGeo = new THREE.CylinderGeometry(0.012, 0.012, 1.4, 3).translate(0, 0.7, 0);
function startBattle(id: string): void {
  gp = null;
  tt = null;
  battleMode = true;
  startRace(id);
}
/** Three balloons on strings above each kart in a battle (one colour per racer). */
function addBalloons(): void {
  balloons = [];
  if (!race.opts.battle) return;
  race.racers.forEach((_r, i) => {
    const m = models[i];
    const col = mat(BALLOON_COLORS[i % BALLOON_COLORS.length], { roughness: 0.25 });
    const set: THREE.Mesh[] = [];
    for (let b = 0; b < 3; b++) {
      const g = new THREE.Group();
      const ball = new THREE.Mesh(balloonGeo, col);
      ball.position.y = 1.55;
      g.add(ball, new THREE.Mesh(stringGeo, mat('#ffffff')));
      // Small and tied to the back, splayed out, so they don't block your view ahead.
      g.position.set(-1.0, 1.0, (b - 1) * 0.42);
      g.rotation.x = (b - 1) * 0.35;
      g.scale.setScalar(0.72);
      m.root.add(g);
      set.push(g as unknown as THREE.Mesh);
    }
    balloons.push(set);
  });
}
function poseBalloons(t: number): void {
  race.racers.forEach((r, i) => {
    const m = models[i];
    if (!m) return;
    m.root.visible = !r.out;
    balloons[i]?.forEach((g, b) => {
      g.visible = b < r.balloons;
      // Trail back in the wind and bob.
      const v = Math.min(1, Math.abs(r.kart.speed) / 20);
      g.rotation.z = 0.35 + v * 0.75 + Math.sin(t * 2.4 + b + i) * 0.08;
    });
  });
}

// --- Time Trials ---
let tt: { key: string; rec: GhostRecorder; ghosts: { player: GhostPlayer; model: RacerModel; mats: THREE.Material[] }[] } | null = null;
const ghostPose = { x: 0, y: 0, z: 0, h: 0 };
const ghostKey = (key: string) => `capykart.ghost.${key}`;
function localGhost(key: string): GhostData | null {
  try {
    const raw = localStorage.getItem(ghostKey(key));
    return raw ? (JSON.parse(raw) as GhostData) : null;
  } catch {
    return null;
  }
}
function startTimeTrial(id: string): void {
  gp = null;
  battleMode = false;
  loadCourse(id);
  tt = { key: courseKey(id, settings.cc), rec: new GhostRecorder(), ghosts: [] };
  startRace();
}
/** A see-through copy of a racer, tinted: white for your ghost, gold for the world record. */
function addGhost(g: GhostData, tint: string): void {
  if (!tt || g.course !== tt.key) return;
  const model = buildRacer(sanitizeLook(g.look));
  const mats: THREE.Material[] = [];
  const tintC = new THREE.Color(tint);
  model.root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = false;
    const one = (m: THREE.Material) => {
      const c = m.clone() as THREE.MeshStandardMaterial;
      c.transparent = true;
      c.opacity = 0.42;
      c.depthWrite = false;
      if (c.color) c.color.lerp(tintC, 0.45);
      mats.push(c);
      return c;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(one) : one(mesh.material);
  });
  model.shadow.visible = false;
  scene.add(model.root);
  tt.ghosts.push({ player: new GhostPlayer(g), model, mats });
}
function clearGhosts(): void {
  if (!tt) return;
  for (const g of tt.ghosts) {
    scene.remove(g.model.root);
    g.mats.forEach((m) => m.dispose());
  }
  tt.ghosts = [];
  tt.rec = new GhostRecorder();
}
function loadGhosts(): void {
  if (!tt) return;
  const key = tt.key;
  const mine = localGhost(key);
  if (mine) addGhost(mine, '#ffffff');
  void records.ttGhost(key).then((wr) => {
    // Skip the record ghost if it's this player's own run (already on track).
    if (wr && tt?.key === key && race.phase !== 'done' && !(mine && wr.name === mine.name && Math.abs(wr.time - mine.time) < 0.01)) addGhost(wr, '#ffd23f');
  });
}
function showTimeTrial(): void {
  const el = $('recordLine');
  $('gpTable').hidden = true;
  $('reward').innerHTML = '';
  const me = race.player;
  if (!tt || !me || !me.finished) {
    el.innerHTML = '';
    return;
  }
  const key = tt.key;
  const time = me.finishTime;
  const ghost = tt.rec.finish({ course: key, name: profile.name, time, laps: me.lapTimes, look: playerLook() });
  const prev = localGhost(key);
  const pb = !prev || time < prev.time;
  if (pb) {
    try {
      localStorage.setItem(ghostKey(key), JSON.stringify(ghost));
    } catch {
      /* storage full: the run still counts online */
    }
  }
  const lines = [`<div class="line">Your time: <b>${fmtTime(time)}</b>${prev ? ` · ghost ${fmtTime(prev.time)}` : ''}</div>`];
  if (pb && prev) lines.unshift('<span class="new">NEW PERSONAL BEST!</span>');
  if (pb && prev) say('tt_pb', 4);
  el.innerHTML = lines.join('');
  if (pb && prev) offerBrag({ kind: 'pb', what: 'Time Trial', course: track.def.name, time: fmtTime(time), cls: clsLabel() }, el);
  if (pb) {
    sfx('chillReady');
    buzz([40, 60, 40]);
  }
  void records.ttSubmit(ghost).then((r) => {
    if (!r || tt?.key !== key) return;
    const extra: string[] = [];
    if (r.wr) extra.push('<span class="new">NEW WORLD RECORD!</span>');
    else if (r.rank > 0) extra.push(`<div class="line">World rank: <b>#${r.rank}</b></div>`);
    const wr = r.top[0];
    if (wr && !r.wr) extra.push(`<div class="line">World record: ${fmtTime(wr.time)} · ${escHtml(wr.name)}</div>`);
    el.innerHTML = (r.wr ? extra.concat(lines) : lines.concat(extra)).join('');
    if (r.wr || pb) offerBrag({ kind: r.wr ? 'wr' : 'pb', what: 'Time Trial', course: track.def.name, time: fmtTime(time), cls: clsLabel() }, el);
    if (r.wr) {
      say('world_record', 6);
      sfx('finish');
      buzz([40, 60, 40, 60, 120]);
    }
  });
}

// --- Grand Prix trophy ceremony ---
function startPodium(): void {
  if (!gp) return;
  const rows = [...gp.pts.entries()].sort((a, b) => b[1] - a[1]);
  const top = rows.slice(0, 3).map(([n]) => models[race.racers.findIndex((r) => r.name === n)]);
  for (const m of models) m.root.visible = false;
  $('results').hidden = true;
  hud.show(false);
  $('touch').hidden = true;
  mode = 'podium';
  podium = new Podium(scene, track, top);
  const myRank = rows.findIndex(([n]) => n === profile.name) + 1;
  const places = ['1st', '2nd', '3rd'];
  $('podiumCup').textContent = `${gp.cup} · ${speedClass(gp.cc).label}`;
  $('podiumMsg').textContent = myRank === 1 ? 'Champion!' : myRank <= 3 ? `${places[myRank - 1]} place: trophy won!` : `You finished ${myRank}th`;
  $('podiumList').innerHTML = rows
    .slice(0, 3)
    .map(([n, p], i) => `<div class="${n === profile.name ? 'me' : ''}"><b>${['🥇', '🥈', '🥉'][i]}</b> ${escHtml(n)} <span>${p} pts</span></div>`)
    .join('');
  $('podiumUI').hidden = false;
  music.play('trophy');
  setTimeout(() => say(myRank === 1 ? 'gp_champion' : 'gp_podium', 5), 600);
  if (myRank >= 1 && myRank <= 3) offerBrag({ kind: 'trophy', what: 'Grand Prix', course: gp.cup, time: '', cls: speedClass(gp.cc).label, place: myRank }, $('podiumList'));
  sfx('finish');
  setTimeout(() => sfx('crowd'), 400);
  buzz([60, 40, 60, 40, 160]);
  ($('podiumDone') as HTMLButtonElement).focus({ preventScroll: true });
}
function endPodium(): void {
  podium?.dispose();
  podium = null;
  $('podiumUI').hidden = true;
  for (const m of models) m.root.visible = true;
  gp = null;
  toMenu();
  openPicker();
  checkUnlocks();
  showUnlock();
}
$('podiumDone').addEventListener('click', () => {
  sfx('menu');
  endPodium();
});

// --- World records and Grand Prix results ---
function recordHtml(lapNew: boolean, raceNew: boolean): string {
  const wr = records.get(courseKey(track.def.id, race.opts.cc));
  const out: string[] = [];
  if (lapNew) out.push('<span class="new">NEW WORLD RECORD LAP!</span>');
  if (raceNew) out.push('<span class="new">NEW WORLD RECORD RACE!</span>');
  if (wr.lap) out.push(`<div class="line">World record lap: ${fmtTime(wr.lap.time)} · ${escHtml(wr.lap.name)}</div>`);
  if (wr.race) out.push(`<div class="line">World record race: ${fmtTime(wr.race.time)} · ${escHtml(wr.race.name)}</div>`);
  return out.join('');
}
function showRecords(): void {
  const el = $('recordLine');
  el.innerHTML = recordHtml(false, false);
  const me = race.player;
  if (!me || !me.lapTimes.length) return;
  const lap = Math.min(...me.lapTimes);
  const total = race.opts.laps === 3 && me.lapTimes.length === 3 ? me.lapTimes.reduce((a, b) => a + b, 0) : 0;
  const course = courseKey(track.def.id, race.opts.cc);
  const celebrate = (l: boolean, r: boolean) => {
    if (courseKey(track.def.id, race.opts.cc) !== course) return;
    el.innerHTML = recordHtml(l, r);
    if (l || r) {
      offerBrag({ kind: 'wr', what: r ? `${race.opts.laps}-lap race` : 'Fastest lap', course: track.def.name, time: fmtTime(r ? total : lap), cls: clsLabel() }, el);
      say('world_record', 6);
      sfx('chillReady');
      buzz([40, 60, 40, 60, 120]);
    }
  };
  if (online) {
    // The server records online races itself; check back once it has.
    setTimeout(() => void records.refresh(true).then(() => {
      const wr = records.get(course);
      const mine = (w?: { name: string; time: number }, t = 0) => !!w && !!t && w.name === me.name && Math.abs(w.time - t) < 0.005;
      celebrate(mine(wr.lap, lap), mine(wr.race, total));
    }), 1200);
  } else void records.submit(course, profile.name, lap, total, race.opts.laps).then((r) => r && celebrate(r.lap, r.race));
}
function showGrandPrix(): void {
  const el = $('gpTable');
  el.hidden = !gp || !!online;
  if (!gp || online) return;
  for (const r of race.standings()) gp.pts.set(r.name, (gp.pts.get(r.name) ?? 0) + (GP_POINTS[r.place - 1] ?? 1));
  gp.i++;
  const rows = [...gp.pts.entries()].sort((a, b) => b[1] - a[1]);
  const myRank = rows.findIndex(([n]) => n === race.player?.name) + 1;
  let head = `<h3>${escHtml(gp.cup)} ${speedClass(gp.cc).label} · race ${gp.i} of 4</h3>`;
  if (gp.i >= 4) {
    head = `<div class="trophy">${['🏆', '🥈', '🥉'][myRank - 1] ?? '🏁'}</div><h3>${escHtml(gp.cup)}: ${myRank <= 3 ? ['Champion!', '2nd place', '3rd place'][myRank - 1] : `${myRank}th place`}</h3>`;
    if (myRank <= 3) {
      const coins = GP_COINS[myRank - 1];
      profile.coins += coins;
      const key = cupKey(gp.cup, gp.cc);
      const prev = profile.stats.cups[key];
      if (!prev || myRank < prev) profile.stats.cups[key] = myRank;
      saveProfile();
      head += `<div class="reward"><div class="line total"><span>Cup bonus</span><b>+${coins}</b></div></div>`;
      setTimeout(() => sfx('coin'), 700);
    }
  }
  el.innerHTML = head + `<table class="table"><thead><tr><th>#</th><th>Racer</th><th class="n">Points</th></tr></thead><tbody>${rows
    .map(([n, p], i) => `<tr class="${n === race.player?.name ? 'me' : ''}"><td>${i + 1}</td><td>${escHtml(n)}</td><td class="n">${p}</td></tr>`)
    .join('')}</tbody></table>`;
}


// --- Replays, photo mode and brag certificates ---
let recorder = new ReplayRecorder();
let raceTheme: string | undefined;
let replay: ReplayPlayer | null = null;
let replaySpeed = 1;
let replayPaused = false;
let replayWho = -1;
let photoFrom: 'paused' | 'replay' = 'paused';
let photoWho = -1;
const replayCam = new ReplayCamera(camera);
const orbitCam = new OrbitCamera(camera);
orbitCam.bind(canvas);
let hudWasHidden = false;

function replayTarget(): number {
  return replayWho >= 0 ? replayWho : race.player?.id ?? race.standings()[0].id;
}
function startReplay(): void {
  if (recorder.frames.length < 20 || mode !== 'results') return;
  replay = new ReplayPlayer(recorder.frames);
  replaySpeed = 1;
  replayPaused = false;
  replayWho = -1;
  replayCam.reset();
  mode = 'replay';
  $('results').hidden = true;
  hudWasHidden = $('hud').hidden === true;
  hud.show(false);
  $('replayUI').hidden = false;
  $('rpPlay').textContent = '⏸';
  $('rpSpeed').textContent = '1×';
  $('rpCam').textContent = `🎥 ${REPLAY_SHOTS.find((s) => s.id === replayCam.mode)!.label}`;
  music.play('race', raceTheme);
  sfx('menu');
}
function stopReplay(): void {
  if (mode !== 'replay' || !replay) return;
  // Leave every kart where the race really ended, so nothing finishes twice.
  replay.seek(replay.end);
  replay.apply(race);
  endReplayUI();
  music.play('intro');
  mode = 'results';
  hud.show(!hudWasHidden);
  $('results').hidden = false;
  sound.engine(0, false, false, false);
  ($('again') as HTMLButtonElement).focus({ preventScroll: true });
}
/** Hide the replay and photo screens (leaving a race any way at all). */
function endReplayUI(): void {
  replay = null;
  $('replayUI').hidden = true;
  $('photoUI').hidden = true;
  document.body.classList.remove('photo');
}
function stepReplay(dt: number): void {
  const rp = replay!;
  if (!replayPaused) rp.clock = Math.min(rp.end, rp.clock + dt * replaySpeed);
  if (rp.done && !replayPaused) {
    replayPaused = true;
    $('rpPlay').textContent = '▶';
  }
  rp.apply(race);
  const who = race.racers[replayTarget()];
  ($('replayFill') as HTMLElement).style.width = `${(100 * (rp.clock - rp.start)) / Math.max(0.01, rp.end - rp.start)}%`;
  $('replayWho').textContent = who?.name ?? '';
  if (who) {
    replayCam.update(who.kart, track, dt);
    sound.engine(replayPaused ? 0 : who.kart.speed, who.kart.boost > 0, who.kart.drifting && !who.kart.air, !replayPaused);
  }
}
$('replayBtn').addEventListener('click', startReplay);
$('rpDone').addEventListener('click', () => {
  sfx('back');
  stopReplay();
});
$('rpPlay').addEventListener('click', () => {
  if (!replay) return;
  if (replay.done) replay.seek(replay.start);
  replayPaused = !replayPaused;
  $('rpPlay').textContent = replayPaused ? '▶' : '⏸';
  sfx('menu');
});
$('rpRestart').addEventListener('click', () => {
  replay?.seek(replay.start);
  replayCam.reset();
  replayPaused = false;
  $('rpPlay').textContent = '⏸';
  sfx('menu');
});
$('rpSpeed').addEventListener('click', () => {
  replaySpeed = replaySpeed === 1 ? 2 : replaySpeed === 2 ? 0.5 : 1;
  $('rpSpeed').textContent = replaySpeed === 0.5 ? '½×' : `${replaySpeed}×`;
  sfx('menu');
});
$('rpCam').addEventListener('click', () => {
  const i = REPLAY_SHOTS.findIndex((s) => s.id === replayCam.mode);
  const next = REPLAY_SHOTS[(i + 1) % REPLAY_SHOTS.length];
  replayCam.mode = next.id;
  $('rpCam').textContent = `🎥 ${next.label}`;
  sfx('menu');
});
$('rpWho').addEventListener('click', () => {
  replayWho = (replayTarget() + 1) % race.racers.length;
  replayCam.reset();
  sfx('menu');
});
$('rpPhoto').addEventListener('click', () => openPhoto('replay'));

function openPhoto(from: 'paused' | 'replay'): void {
  if (from === 'paused' && (mode !== 'paused' || online)) return;
  if (from === 'replay' && mode !== 'replay') return;
  photoFrom = from;
  photoWho = from === 'replay' ? replayTarget() : race.player?.id ?? 0;
  mode = 'photo';
  $('pauseMenu').hidden = true;
  $('replayUI').hidden = true;
  if (from === 'paused') {
    hudWasHidden = $('hud').hidden === true;
    hud.show(false);
    $('touch').hidden = true;
  }
  $('photoUI').hidden = false;
  document.body.classList.add('photo');
  const tip = $('photoTip');
  tip.style.opacity = '1';
  setTimeout(() => (tip.style.opacity = '0'), 3500);
  sound.engine(0, false, false, false);
  orbitCam.reset(race.racers[photoWho].kart);
  sfx('menu');
}
function closePhoto(): void {
  if (mode !== 'photo') return;
  $('photoUI').hidden = true;
  document.body.classList.remove('photo');
  sfx('back');
  if (photoFrom === 'replay') {
    mode = 'replay';
    $('replayUI').hidden = false;
  } else {
    mode = 'paused';
    hud.show(!hudWasHidden);
    $('touch').hidden = !(isTouch || input.usingTouch);
    $('pauseMenu').hidden = false;
  }
}
$('photoBtn').addEventListener('click', () => openPhoto('paused'));
$('phDone').addEventListener('click', closePhoto);
$('phWho').addEventListener('click', () => {
  photoWho = (photoWho + 1) % race.racers.length;
  orbitCam.reset(race.racers[photoWho].kart);
  sfx('menu');
});
$('phSnap').addEventListener('click', () => {
  // Render now and copy the frame straight away (the WebGL canvas clears after it's shown).
  renderer.render(scene, camera);
  const c = document.createElement('canvas');
  c.width = canvas.width;
  c.height = canvas.height;
  const g = c.getContext('2d')!;
  g.drawImage(canvas, 0, 0);
  // A little watermark.
  const s = Math.max(18, c.height * 0.035);
  g.font = `${s}px "Lilita One", sans-serif`;
  g.textAlign = 'right';
  g.textBaseline = 'bottom';
  g.lineJoin = 'round';
  g.lineWidth = s * 0.22;
  g.strokeStyle = '#1d1240';
  g.strokeText('CAPY KART', c.width - s * 0.8, c.height - s * 0.6);
  g.fillStyle = '#ffd23f';
  g.fillText('CAPY KART', c.width - s * 0.8, c.height - s * 0.6);
  const f = $('flash');
  f.classList.remove('on');
  void f.offsetWidth;
  f.classList.add('on');
  sfx('box');
  buzz(30);
  shareCanvas(c, `capy-kart-${slug(track.def.name)}.jpg`, `My Capy Kart photo at ${track.def.name}!`, 'image/jpeg');
});

/** The latest brag-worthy moment of this race (a button on the results screen shares it). */
let brag: CertInfo | null = null;
function offerBrag(info: Omit<CertInfo, 'name' | 'date'>, into: HTMLElement): void {
  brag = { ...info, name: profile.name, date: new Date() };
  if (!into.querySelector('.brag')) into.insertAdjacentHTML('beforeend', '<button class="pbtn go mini brag" type="button">BRAG 🏆</button>');
}
document.addEventListener('click', (e) => {
  if (!(e.target as HTMLElement).closest('.brag') || !brag) return;
  const pic = studio.portrait(renderer, playerLook(), 512);
  const cert = drawCertificate(brag, pic);
  sfx('chillReady');
  shareCanvas(cert, `capy-kart-${brag.kind}-${slug(brag.course)}.png`, brag.kind === 'trophy' ? `I won the ${brag.course} in Capy Kart! 🏆` : `I set a ${brag.kind === 'wr' ? 'WORLD RECORD' : 'personal best'} on ${brag.course} in Capy Kart: ${brag.time}! 🏁`);
});
const clsLabel = () => speedClass(race.opts.cc).label;


// --- Daily challenges ---
function renderDaily(): void {
  const today = dayKey();
  const done = profile.daily?.day === today ? profile.daily.done : [];
  const stars = ['⭐', '⭐⭐', '⭐⭐⭐'];
  $('dailyList').innerHTML = dailyChallenges(today)
    .map((c) => {
      const ok = done.includes(c.id);
      return `<li class="${ok ? 'done' : ''}"><span class="tier">${stars[c.tier]}<b>${['Easy', 'Medium', 'Hard'][c.tier]}</b></span><span>${escHtml(c.text)}</span><span class="pay">${ok ? '✓ Done' : `+${c.coins}`}</span></li>`;
    })
    .join('');
  $('dailyBonus').textContent = done.length === 3 ? `All three done! Bonus +${DAILY_BONUS} collected 🎉` : `Finish all three for a +${DAILY_BONUS} bonus`;
  $('dailyNext').textContent = `New challenges in ${untilTomorrow()}`;
}
function openDaily(): void {
  renderDaily();
  $('daily').hidden = false;
  sfx('menu');
  ($('dailyDone') as HTMLButtonElement).focus({ preventScroll: true });
}
$('dailyBtn').addEventListener('click', openDaily);
$('dailyClose').addEventListener('click', () => {
  $('daily').hidden = true;
  sfx('back');
});
$('dailyDone').addEventListener('click', () => {
  $('daily').hidden = true;
  openPicker();
});
/** Check today's challenges against the race that just ended and pay out. */
function runDaily(): void {
  const me = race.player;
  if (!me || race.opts.attract || (!me.finished && !race.opts.battle)) return;
  const wx = effectiveWeather(track.def.theme, weatherNow);
  const r: DailyRace = {
    course: track.def.id,
    cup: track.def.cup,
    cc: race.opts.cc ?? 100,
    weather: wx === 'snow' ? 'rain' : wx,
    place: me.place,
    field: race.racers.length,
    online: !!online,
    battle: !!race.opts.battle,
    timeTrial: !!tt,
    clean: tally.walls === 0,
    coins: tally.coins,
    tier3: tally.tier3,
    tricks: tally.tricks,
    chills: tally.chills,
    hitsLanded: tally.hitsLanded,
    items: tally.items,
  };
  profile.daily ??= { day: dayKey(), done: [] };
  const res = checkDaily(profile.daily, r);
  profile.stats.dailies += res.completed.length;
  if (checkUnlocks()) setTimeout(() => hud.banner('NEW FRIEND UNLOCKED!', false, 2.5), 2400);
  if (!res.coins) {
    saveProfile();
    return;
  }
  profile.coins += res.coins;
  saveProfile();
  updateHubCard();
  const rows = res.completed.map((c) => `<div class="line daily"><span>📅 Daily: ${escHtml(c.text)}</span><b>+${c.coins}</b></div>`);
  if (res.bonus) rows.push(`<div class="line daily"><span>📅 All three dailies done!</span><b>+${DAILY_BONUS}</b></div>`);
  $('reward').insertAdjacentHTML('beforeend', rows.join(''));
  hud.banner(res.bonus ? 'ALL DAILIES DONE!' : 'DAILY CHALLENGE!', false, 2.2);
  setTimeout(() => sfx('chillReady'), 600);
}


/** The first few times you get something to throw, say you can throw it backwards. */
function backTip(): void {
  const it = race.player?.items.item;
  if (!it || !['orange', 'coconut', 'bamboo'].includes(it) || tutor) return;
  let n = 0;
  try {
    n = Number(localStorage.getItem('capykart.backTip') ?? 0);
    if (n >= 3) return;
    localStorage.setItem('capykart.backTip', String(n + 1));
  } catch {
    return;
  }
  const how = controlsNow() === 'touch' ? 'Hold BRAKE + ITEM' : controlsNow() === 'pad' ? 'Stick down + ITEM' : 'Hold ↓ + E';
  setTimeout(() => mode === 'race' && hud.banner(`${how} to throw it backwards!`, false, 2.6), 900);
}

// --- Practice lap (tutorial) ---
let practice = false;
let askedFirst = false;
let tutor: Tutor | null = null;
let lastSteer = 0;
const tutorFlags = { boosted: false, gotItem: false };
function controlsNow(): Controls {
  if ([...(navigator.getGamepads?.() ?? [])].some((p) => p && p.connected)) return 'pad';
  return isTouch || input.usingTouch ? 'touch' : 'keys';
}
function showCoach(): void {
  if (!tutor) return;
  const s = tutor.step;
  $('coachTitle').textContent = s.title;
  $('coachText').textContent = s.id === 'go' && settings.autoAccel ? 'Your kart drives itself. Just steer!' : s.text[controlsNow()];
  $('coachDots').innerHTML = TUTOR_STEPS.map((_, i) => `<i class="${i <= tutor!.i ? 'on' : ''}"></i>`).join('');
  for (const b of document.querySelectorAll('#touch .pulse')) b.classList.remove('pulse');
  const btn = s.btn === 'gas' ? $('gasBtn') : s.btn === 'item' ? $('itemBtn') : s.btn === 'drift' ? document.querySelector('#touch [data-act="drift"]') : null;
  btn?.classList.add('pulse');
  const c = $('coach');
  c.hidden = false;
  c.style.animation = 'none';
  void c.offsetWidth;
  c.style.animation = '';
}
function startPractice(): void {
  $('firstTime').hidden = true;
  gp = null;
  tt = null;
  battleMode = false;
  practice = true;
  loadCourse('coconut-coast', 50, 'day');
  startRace();
  tutor = new Tutor();
  tutorFlags.boosted = tutorFlags.gotItem = false;
  showCoach();
}
function stepPractice(dt: number): void {
  const me = race.player;
  if (!tutor || !me) return;
  $('coach').hidden = mode !== 'race';
  if (mode !== 'race' || race.phase !== 'racing') return;
  const changed = tutor.update(dt, {
    speed: me.kart.speed,
    steer: lastSteer,
    drifting: me.kart.drifting,
    boosted: tutorFlags.boosted,
    gotItem: tutorFlags.gotItem,
    hasItem: !!me.items.item,
    used: tally.items,
  });
  tutorFlags.boosted = tutorFlags.gotItem = false;
  if (changed) {
    sfx('chillReady');
    showCoach();
  }
}
function endPractice(): void {
  tutor = null;
  practice = false;
  $('coach').hidden = true;
  for (const b of document.querySelectorAll('#touch .pulse')) b.classList.remove('pulse');
}
/** Results of the practice lap: a one-off reward, then normal races from here on. */
function finishPractice(): void {
  if (!practice) return;
  const first = !profile.tutorial;
  endPractice();
  if (!first) return;
  profile.tutorial = true;
  profile.coins += TUTORIAL_COINS;
  saveProfile();
  updateHubCard();
  $('reward').insertAdjacentHTML('beforeend', `<div class="line daily"><span>🎓 Practice lap complete!</span><b>+${TUTORIAL_COINS}</b></div>`);
}
$('coachSkip').addEventListener('click', () => {
  endPractice();
  sfx('back');
});
$('howBtn').addEventListener('click', () => {
  unlockAudio();
  startPractice();
});
$('ftYes').addEventListener('click', startPractice);
$('ftNo').addEventListener('click', () => {
  $('firstTime').hidden = true;
  openPicker();
});


// --- Characters: unlocking the capybara's friends ---
const unlockQueue: Species[] = [];
/** Unlock any friend whose goal has been reached; returns true if any were new. */
function checkUnlocks(): boolean {
  let any = false;
  for (const ch of CHARACTERS) {
    if (ch.id === 'capybara' || profile.owned.includes(speciesKey(ch.id))) continue;
    if (!goalReached(ch, { cups: profile.stats.cups, dailies: profile.stats.dailies })) continue;
    profile.owned.push(speciesKey(ch.id));
    unlockQueue.push(ch.id);
    any = true;
  }
  if (any) saveProfile();
  return any;
}
/** Show the next "new friend" card (on the menus only). */
function showUnlock(): void {
  if (!unlockQueue.length || !$('unlock').hidden || !(mode === 'hub' || mode === 'title' || !$('courses').hidden)) return;
  const id = unlockQueue[0];
  const ch = CHARACTER_BY_ID[id];
  const look = cpuLook(ch.name);
  ($('unlockPic') as HTMLImageElement).src = studio.portrait(renderer, look, 384).toDataURL('image/png');
  $('unlockName').textContent = ch.name;
  $('unlockHow').textContent = `${ch.how.replace(/^Win/, 'You won').replace(/^Complete/, 'You completed')}! ${ch.label}s can wear every hat, outfit and kart.`;
  $('unlock').hidden = false;
  sfx('chillReady');
  setTimeout(() => sfx('finish'), 250);
  ($('unlockTry') as HTMLButtonElement).focus({ preventScroll: true });
}
function closeUnlock(tryOn: boolean): void {
  const id = unlockQueue.shift();
  $('unlock').hidden = true;
  if (tryOn && id) {
    // Put the new friend on, keeping the player's outfit and kart.
    profile.look.capy.species = id;
    profile.look.capy.fur = CHARACTER_BY_ID[id].fur[0];
    saveProfile();
    unlockQueue.length = 0;
    if (!$('courses').hidden) picker.close();
    openCreator('hub');
    return;
  }
  sfx('back');
  setTimeout(showUnlock, 300);
}
$('unlockTry').addEventListener('click', () => closeUnlock(true));
$('unlockLater').addEventListener('click', () => closeUnlock(false));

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
  { key: 'announcer', label: 'Announcer', vals: [{ v: true, l: 'On' }, { v: false, l: 'Off' }] },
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
  sound.voiceOn = settings.announcer;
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
      if (ev.type === 'pop') effects.burst(v3.set(r.kart.x, r.kart.y + 2.8, r.kart.z), 3);
    }
    // Emotes from other players (online) and the CPUs' cheeky reactions (solo).
    if (r && ev.type.startsWith('emote:') && !mine) showEmote(r.id, Number(ev.type.slice(6)));
    if (r && !online && r.ai && ev.type.startsWith('hit-by-me:') && Math.random() < 0.45) showEmote(r.id, Math.random() < 0.65 ? 3 : 1);
    if (r && !online && r.ai && ev.type === 'hit' && Math.random() < 0.25) showEmote(r.id, 2);
    if (r && !online && r.ai && ev.type === 'finish' && r.place === 1) showEmote(r.id, 3);
    if (mode !== 'race') continue;
    // Balloon Battle callouts.
    if (r && ev.type === 'pop') {
      sfx('burst');
      if (mine) {
        buzz([30, 30, 60]);
        hud.banner(r.balloons === 1 ? 'LAST BALLOON!' : 'POP!', true, 1.2);
      }
    }
    if (r && ev.type === 'out') hud.banner(mine ? "YOU'RE OUT!" : `${r.name} is out!`, mine, mine ? 2.5 : 1.5);
    if (r && ev.type === 'out' && mine) say('battle_out', 4);
    if (r && ev.type === 'popped-one' && mine) say('battle_pop', 2);
    if (r && ev.type === 'popped-one' && mine) {
      sfx('coin');
      hud.banner('POPPED ONE!', false, 1);
    }
    if (ev.type === 'burst' && me) sfx('burst');
    if (!mine && ev.racer !== -1) continue;
    if (ev.type.startsWith('use:')) {
      tally.items++;
      const id = ev.type.slice(4);
      const USE_SFX: Record<string, SoundName> = { duck: 'quack', bubble: 'shield', freeze: 'freeze', sleepy: 'sleepy', pelican: 'pelican', stampede: 'stampede', golden: 'golden', slick: 'drop', bananas: 'drop', coconut: 'coconut', bamboo: 'bamboo' };
      sfx(USE_SFX[id] ?? 'throw');
      if (id === 'golden' || id === 'stampede') chase.shake = 0.2;
      continue;
    }
    if (ev.type.startsWith('hitby:')) {
      const cause = ev.type.slice(6);
      sfx(cause === 'slick' || cause === 'banana' ? 'slip' : 'splat');
      setTimeout(() => sfx('squeak'), 250); // the capybara has thoughts about this
      continue;
    }
    if (mine && (ev.type === 'boost1' || ev.type === 'boost2' || ev.type === 'boost3')) tutorFlags.boosted = true;
    if (mine && ev.type === 'item-get') {
      tutorFlags.gotItem = true;
      backTip();
    }
    if (ev.type.startsWith('hit-by-me:')) {
      tally.hitsLanded++;
      if (!race.opts.battle && race.clock - ann.gotchaAt > 3 && Math.random() < 0.6) {
        ann.gotchaAt = race.clock;
        say('gotcha', 2);
      }
      hud.banner('GOTCHA!', false, 1);
      continue;
    }
    switch (ev.type) {
      case 'go': sfx('go'); say('go', 3); buzz(40); setTimeout(() => sfx(hornSound(playerLook().kart.horn)), 350); break;
      case 'hop': sfx('hop'); break;
      case 'tier1': sfx('tier1'); break;
      case 'tier2': sfx('tier2'); break;
      case 'tier3': sfx('tier3'); break;
      case 'boost1': case 'boost2': case 'boost3': case 'trick-boost':
        if (ev.type === 'boost3') tally.tier3++;
        if (ev.type === 'trick-boost') tally.tricks++;
        sfx('boost'); chase.shake = 0.15; buzz(25); break;
      case 'boost-pad':
        sfx('boost'); chase.shake = 0.12; buzz(20);
        if (race.clock - ann.padAt > 10 && Math.random() < 0.25) { ann.padAt = race.clock; say('boost_pad', 1); }
        break;
      case 'boost-rocket': sfx('golden'); hud.banner('ROCKET START!', false, 1.4); say('rocket', 4); chase.shake = 0.2; buzz([30, 30, 60]); break;
      case 'stall': sfx('slip'); hud.banner('Too early!', false, 1.2); say('too_early', 4); break;
      case 'trick': sfx('trick'); break;
      case 'land': sfx('land'); buzz(15); break;
      case 'wall': tally.walls++; sfx('wall'); chase.shake = 0.25; buzz(35); break;
      case 'bump': sfx('bump'); if (Math.random() < 0.5) setTimeout(() => sfx('squeak'), 120); buzz(20); break;
      case 'respawn': hud.banner('Pelican rescue!'); sfx('pelican'); say('pelican', 2); break;
      case 'hazard': sfx('slip'); buzz([30, 30, 60]); break;
      case 'coin': tally.coins++; sfx('coin'); buzz(8); break;
      case 'box': sfx('box'); break;
      case 'item-get': sfx('item'); hud.itemName(me!); break;
      case 'hit': chase.shake = 0.35; buzz([30, 30, 60]); if (!race.opts.battle && Math.random() < 0.35) say('got_hit', 1); break;
      case 'roulette': if (sound.has('roulette')) sfx('roulette'); break;
      case 'blocked': sfx('blocked'); hud.banner('BLOCKED!', false, 1); break;
      case 'duck-saved': sfx('quack'); hud.banner('Saved by the duck!', false, 1.4); break;
      case 'chill-ready': sfx('chillReady'); hud.banner('CHILL READY!', false, 1.4); break;
      case 'chill': tally.chills++; sfx('chill'); hud.banner('CHILL MODE', false, 1.8); chase.shake = 0.2; buzz(60); say('chill', 2); break;
      case 'lap': sfx('lap'); break;
      case 'final-lap': sfx('final'); hud.banner('FINAL LAP!'); music.setRate(1.06); say('final_lap', 3); break;
      case 'finish':
        sfx('finish');
        setTimeout(() => sfx('crowd'), 300);
        buzz([60, 40, 60, 40, 120]);
        hud.banner(me && me.place === 1 ? 'YOU WIN!' : 'FINISH!', false, 3);
        if (!tt && me) say(['', 'finish_1st', 'finish_2nd', 'finish_3rd'][me.place] ?? 'finish_other', 5) || say('finish_other', 5);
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
    poseRacer(m, k, ground, t, dt, spins[i], r.finished && race.phase !== 'countdown' ? (replay ? replay.clock : race.clock) - r.finishTime : -1);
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
    // The Rescue Pelican lowers the kart back onto the road.
    let pel = pelicans[i];
    if (k.rescue > 0) {
      if (!pel) {
        pel = pelicans[i] = objectMesh('pelican');
        pel.scale.setScalar(1.6);
        scene.add(pel);
      }
      const lift = (k.rescue / RESCUE_TIME) ** 2 * 9;
      m.root.position.y += lift;
      pel.visible = true;
      pel.position.set(m.root.position.x, m.root.position.y + 2.6, m.root.position.z);
      pel.rotation.y = -k.h;
      pel.children.forEach((c) => c.name === 'wing' && (c.rotation.x = Math.sin(t * 14) * 0.6 * c.userData.side));
    } else if (pel) {
      // Flies off once it lets go.
      pel.position.y += dt * 9;
      pel.position.x += Math.cos(k.h) * dt * 6;
      pel.position.z += Math.sin(k.h) * dt * 6;
      pel.children.forEach((c) => c.name === 'wing' && (c.rotation.x = Math.sin(t * 14) * 0.6 * c.userData.side));
      if (pel.position.y > m.root.position.y + 30) pel.visible = false;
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
    if (changed === '3' || changed === '2' || changed === '1') {
      sfx('beep');
      // The countdown is called only when there was no opening line to talk over it.
      if (!ann.intro) say(`count_${changed}`, 1);
    }
    if (race.phase === 'racing' && !race.opts.battle && !tt && !me.finished) {
      if (me.place === 1 && ann.place > 1 && race.clock > 5 && race.clock - ann.leadAt > 15) {
        ann.leadAt = race.clock;
        say('lead', 1);
      }
      ann.place = me.place;
      if (me.kart.inShortcut && !ann.shortcut) ann.shortcut = say('shortcut', 1) || true;
      if (me.kart.coins >= 10 && !ann.coins) ann.coins = say('coins_max', 1) || true;
    }
    if (me.wrongWay > 1 && !wrongShown) {
      hud.banner('WRONG WAY!', true, 1.5);
      sfx('wrong');
      wrongShown = true;
    }
    if (me.wrongWay === 0) wrongShown = false;
  }
  sound.engine(me.kart.speed, me.kart.boost > 0, me.kart.drifting && !me.kart.air, mode === 'race');
  const loopPlaying = sound.chillLoop(mode === 'race' && me.kart.chillTime > 0);
  sound.rainLoop(mode === 'race' && effectiveWeather(track.def.theme, weatherNow) === 'rain');
  if (mode === 'race') {
    chillBeat -= dt;
    if (chillBeat <= 0) {
      chillBeat = 0.13;
      if (me.kart.chillTime > 0 && !loopPlaying) sfx('chillNote');
      else if (me.items.roulette > 0 && !sound.has('roulette')) sfx('tick');
    }
  }
  // A short nudge at the start of an upright race, not a sign parked over the kart.
  const upright = isTouch && innerHeight > innerWidth && mode === 'race';
  uprightTime = upright ? uprightTime + dt : 0;
  $('rotate').hidden = !upright || uprightTime > 5;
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
    if (!$('profilePanel').hidden) {
      if (p === 'Escape' || p === 'PadB') ($('profDone') as HTMLButtonElement).click();
      continue;
    }
    if (!$('unlock').hidden) {
      if (p === 'Escape' || p === 'PadB') closeUnlock(false);
      if (p === 'Enter' || p === 'PadA') closeUnlock(true);
      continue;
    }
    if (!$('daily').hidden) {
      if (p === 'Escape' || p === 'PadB') ($('dailyClose') as HTMLButtonElement).click();
      if (p === 'Enter' || p === 'PadA') ($('dailyDone') as HTMLButtonElement).click();
      continue;
    }
    if (!$('firstTime').hidden) {
      if (p === 'Escape' || p === 'PadB') ($('ftNo') as HTMLButtonElement).click();
      if (p === 'Enter' || p === 'PadA') ($('ftYes') as HTMLButtonElement).click();
      continue;
    }
    if (mode === 'creator') {
      if (p === 'Escape' || p === 'PadB') creator.done();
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
      if (p === 'KeyH') sfx(hornSound(playerLook().kart.horn));
      if (!online && (p === 'KeyR' || p === 'PadSelect') && race.phase === 'racing' && race.player && !race.player.finished) respawn(race.player.kart, track);
    } else if (mode === 'paused') {
      if (p === 'Escape' || p === 'KeyP' || p === 'PadStart' || p === 'PadB') pause(false);
    } else if (mode === 'replay') {
      if (p === 'Escape' || p === 'PadB') stopReplay();
      if (p === 'Space' || p === 'PadA') ($('rpPlay') as HTMLButtonElement).click();
    } else if (mode === 'photo') {
      if (p === 'Escape' || p === 'PadB') closePhoto();
      if (p === 'Space' || p === 'Enter' || p === 'PadA') ($('phSnap') as HTMLButtonElement).click();
    } else if (mode === 'podium') {
      if (p === 'Enter' || p === 'PadA' || p === 'Escape' || p === 'PadB') endPodium();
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
  if (mode === 'creator') {
    studio.update(dt, t, innerWidth, innerHeight);
    if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on');
    renderer.render(studio.scene, studio.camera);
    return;
  }
  const simulating = !online && (mode === 'race' || mode === 'results' || mode === 'title' || mode === 'hub');
  if (simulating) {
    acc += dt;
    const playerInput = mode === 'race' ? input.read() : { steer: 0, throttle: 0, brake: 0, drift: false };
    lastSteer = playerInput.steer;
    while (acc >= STEP) {
      race.step(STEP, playerInput);
      handleEvents();
      acc -= STEP;
      const p = race.player;
      if (tt && p && race.clock >= 0 && !p.finished && mode === 'race') tt.rec.add(race.clock, p.kart);
    }
  }

  // Record what's on screen for the replay (solo and online), from just before GO to the results.
  if (mode === 'race' && race.player) recorder.add(race);
  if (tutor) stepPractice(dt);
  if (mode === 'replay' && replay) {
    stepReplay(dt);
    hazardView.update(replay.clock);
    poseAll(t, dt);
    if (race.opts.battle) poseBalloons(t);
    puView.update(race, models, t, dt);
    effects.update(dt);
    const k = race.racers[replayTarget()].kart;
    world.update(t, dt, v3.set(k.x, k.y, k.z));
    renderer.render(scene, camera);
    return;
  }
  if (mode === 'photo') {
    const k = race.racers[photoWho].kart;
    orbitCam.update(k, track);
    world.update(t, dt, v3.set(k.x, k.y, k.z));
    renderer.render(scene, camera);
    return;
  }
  if (mode === 'podium' && podium) {
    podium.update(dt, camera, effects);
    effects.update(dt);
    world.update(t, dt, podium.center);
    renderer.render(scene, camera);
    return;
  }
  hazardView.update(race.clock);
  poseAll(t, dt);
  if (race.opts.battle) poseBalloons(t);
  poseBubbles(dt);
  if (tt) for (const g of tt.ghosts) {
    g.player.at(Math.max(0, race.clock), ghostPose);
    g.model.root.position.set(ghostPose.x, ghostPose.y, ghostPose.z);
    g.model.root.rotation.y = -ghostPose.h;
  }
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
    if (tt) showTimeTrial();
    else if (race.opts.battle) {
      giveRewards();
      $('recordLine').innerHTML = '';
      $('gpTable').hidden = true;
    } else {
      giveRewards();
      showRecords();
      showGrandPrix();
    }
    finishPractice();
    runDaily();
    $('again').textContent = online ? (mp.isHost ? 'BACK TO LOBBY' : 'WAITING FOR HOST') : tt ? 'RETRY' : race.opts.battle ? 'BATTLE AGAIN' : gp ? (gp.i >= 4 ? 'TROPHY CEREMONY' : `NEXT: ${cupCourses(gp.cup)[gp.i].name.toUpperCase()}`) : 'RACE AGAIN';
    ($('again') as HTMLButtonElement).disabled = !!online && !mp.isHost;
    $('menuBtn').textContent = online ? 'LEAVE ROOM' : 'MAIN MENU';
    $('results').hidden = false;
    $('touch').hidden = true;
    // A short jingle: the fanfare for a win, "nice try" otherwise.
    const me = race.player;
    music.play(me && me.place === 1 && !me.out ? 'trophy' : 'results');
    if (race.opts.battle && me) say(me.place === 1 && !me.out ? 'battle_win' : me.out ? 'battle_out' : 'battle_time', 5);
    ($('again') as HTMLButtonElement).focus({ preventScroll: true });
  }
  if (toastT > 0) {
    toastT -= dt;
    if (toastT <= 0) $('toast').classList.remove('on');
  }
  // Music sits back when paused, during Chill Mode's own melody, and on the results screen.
  const chilling = !!me && me.kart.chillTime > 0 && mode === 'race';
  music.duck((mode === 'paused' ? 0.35 : chilling ? 0.45 : mode === 'results' ? 0.7 : 1) * (sound.speaking ? 0.6 : 1));
  if (aerial) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const smp of track.samples) {
      minX = Math.min(minX, smp.x);
      maxX = Math.max(maxX, smp.x);
      minZ = Math.min(minZ, smp.z);
      maxZ = Math.max(maxZ, smp.z);
    }
    const size = Math.max(maxX - minX, maxZ - minZ);
    camera.position.set((minX + maxX) / 2, size * 0.75, minZ - size * 0.55);
    camera.lookAt((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
  }
  renderer.render(scene, camera);
}
/** Debug: a bird's-eye view of the whole course (used to check scenery). */
let aerial = false;

// --- Go ---
updateHubCard();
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
  loadCourse,
  set aerial(v: boolean) { aerial = v; },
  get hazardView() { return hazardView; },
  startBattle,
  /** Test: jump straight to a trophy ceremony with the current racers. */
  demoPodium() {
    gp = { cup: 'Tropical Cup', cc: 100, i: 4, pts: new Map(race.racers.map((r, i) => [r.name, 60 - i * 9])) };
    startPodium();
  },
  get online() { return online; },
  get music() { return music; },
  get mp() { return mp; },
  get sound() { return sound; },
  get input() { return input; },
  /** Test: jump to the results and watch the replay so far. */
  demoReplay() {
    mode = 'results';
    startReplay();
  },
  openPhoto,
  pause,
  /** Website art: a portrait of a named racer (CPU, rival or the player's own look). */
  portraitOf(name?: string, size = 384) {
    return studio.portrait(renderer, name ? cpuLook(name) : playerLook(), size).toDataURL('image/png');
  },
  /** Test: the player's look with some capybara parts changed, from a given angle. */
  portraitWith(capy: Record<string, unknown>, angle = -0.55, size = 320) {
    const look = structuredClone(DEFAULT_LOOK);
    Object.assign(look.capy, capy);
    return studio.portrait(renderer, look, size, angle).toDataURL('image/png');
  },
  /** Test: a portrait of a species (signature colour) as a data URL. */
  demoSpecies(id: Species) {
    const look = structuredClone(DEFAULT_LOOK);
    look.capy.species = id;
    look.capy.fur = CHARACTER_BY_ID[id].fur[0];
    look.capy.hat = 'none';
    look.capy.glasses = 'none';
    return studio.portrait(renderer, look, 384).toDataURL('image/png');
  },
  /** Test: a certificate as a data URL. */
  demoCert(kind: 'wr' | 'pb' | 'trophy' = 'wr') {
    const pic = studio.portrait(renderer, playerLook(), 512);
    return drawCertificate({ kind, name: profile.name, what: kind === 'trophy' ? 'Grand Prix' : 'Fastest lap', course: kind === 'trophy' ? 'Mana Cup' : track.def.name, time: kind === 'trophy' ? '' : '0:41.27', cls: '150cc', place: 1, date: new Date() }, pic).toDataURL('image/png');
  },
  get info() { return { ...renderer.info.render, pixelRatio }; },
  get settings() { return settings; },
  showEmote,
  openPicker,
};
