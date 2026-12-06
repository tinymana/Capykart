// Capy Kart website. No build step: plain JS reading devnotes.json.

const el = (tag, attrs = {}, ...children) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  for (const c of children) n.append(c);
  return n;
};

const CUPS = [
  { name: 'Tropical Cup', color: '#ff9a1f', courses: [
    ['coconut-coast', 'Coconut Coast', 'Beach straight, waterfall bridge and a big jump'],
    ['amazon-mayhem', 'Amazon Mayhem', 'Twisting jungle trail past a lost temple'],
    ['banana-bay', 'Banana Bay', 'Harbour sweepers by the lighthouse'],
    ['watermelon-falls', 'Watermelon Falls', 'Up and over the juicy cliffs'],
  ] },
  { name: 'Chill Cup', color: '#9fd8ff', courses: [
    ['hot-spring-speedway', 'Hot Spring Speedway', 'Steamy onsen village under the torii'],
    ['snowy-capy-village', 'Snowy Capy Village', 'Pine forest, chalets and snowmen'],
    ['bamboo-gardens', 'Bamboo Gardens', 'Through the bamboo grove to the pagoda'],
    ['lazy-river-raceway', 'Lazy River Raceway', 'Long riverside curves with floating capys'],
  ] },
  { name: 'Neon Cup', color: '#ff4fd8', courses: [
    ['tokyo-driftwood', 'Tokyo Driftwood', 'Neon city at night, made for drifting'],
    ['capy-city', 'Capy City', 'Downtown blocks and a park loop'],
    ['disco-speedway', 'Disco Speedway', 'Under the giant mirror ball'],
    ['midnight-market', 'Midnight Market', 'Lantern-lit stalls and tight turns'],
  ] },
  { name: 'Chaos Cup', color: '#e8473c', courses: [
    ['volcano-vacation', 'Volcano Vacation', 'Lava pools at the foot of the volcano'],
    ['capy-carnival', 'Capy Carnival', 'Ferris wheel, big top and candy trees'],
    ['kitchen-catastrophe', 'Kitchen Catastrophe', 'Tiny karts, giant kitchen'],
    ['rainbow-rapids', 'Rainbow Rapids', 'Over the rapids under the rainbows'],
  ] },
  { name: 'Mana Cup', color: '#b98bff', courses: [
    ['crystal-caverns', 'Crystal Caverns', 'Glowing mana crystals in the deep'],
    ['desert-drift', 'Desert Drift', 'Wide dunes, pyramids and cacti'],
    ['cloud-nine', 'Cloud Nine', 'A road across the clouds'],
    ['capy-castle', 'Capy Castle', 'Round the castle, over the moat'],
  ] },
];

function renderCourses() {
  const list = document.getElementById('cup-list');
  list.replaceChildren(
    ...CUPS.map((cup) =>
      el('div', { class: 'cup' },
        (() => {
          const h = el('h3', {}, el('i', { style: `background:${cup.color}` }), cup.name);
          return h;
        })(),
        el('div', { class: 'cup-grid' },
          ...cup.courses.map(([id, name, blurb]) =>
            el('figure', { class: 'course', style: 'margin:0' },
              el('img', { src: `assets/courses/${id}.webp`, alt: `${name}: ${blurb}`, loading: 'lazy', width: '640', height: '360' }),
              el('div', {}, el('b', {}, name), el('span', {}, blurb)),
            ),
          ),
        ),
      ),
    ),
  );
}

const TAG_LABEL = { new: 'New', improved: 'Improved', fixed: 'Fixed' };

function formatDate(iso) {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

async function loadNotes() {
  const list = document.getElementById('notes');
  try {
    const res = await fetch('devnotes.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.statusText);
    const { notes } = await res.json();
    list.replaceChildren(
      ...notes.map((note) =>
        el('article', { class: 'note', id: `v${note.version}` },
          el('div', { class: 'note-head' },
            el('span', { class: 'note-ver' }, `v${note.version}`),
            el('h3', {}, note.title),
            el('time', { datetime: note.date }, formatDate(note.date)),
          ),
          el('ul', {}, ...note.items.map((it) =>
            el('li', { 'data-tag': it.tag }, el('span', { class: `tag ${it.tag}` }, TAG_LABEL[it.tag] ?? it.tag), it.text),
          )),
        ),
      ),
    );
    const latest = notes[0];
    if (latest) {
      const a = el('a', { href: `#v${latest.version}` }, `New in v${latest.version}: ${latest.title}`);
      document.getElementById('latest-version').replaceChildren(a);
    }
  } catch {
    list.replaceChildren(el('p', { class: 'fineprint' }, 'Dev notes could not be loaded.'));
  }
}

function setupFilters() {
  const chips = document.querySelectorAll('.note-filters .chip');
  chips.forEach((chip) =>
    chip.addEventListener('click', () => {
      chips.forEach((c) => c.classList.toggle('on', c === chip));
      const tag = chip.dataset.tag;
      document.querySelectorAll('.note').forEach((note) => {
        let any = false;
        note.querySelectorAll('li').forEach((li) => {
          const show = tag === 'all' || li.dataset.tag === tag;
          li.hidden = !show;
          any ||= show;
        });
        note.hidden = !any;
      });
    }),
  );
}

// "Play here" loads the game in a frame only when asked, so the page stays fast.
function setupGame() {
  const panel = document.getElementById('play');
  const frameBox = panel.querySelector('.game-frame');
  const open = () => {
    if (!frameBox.querySelector('iframe')) {
      const f = el('iframe', { src: 'play/', title: 'Capy Kart', allow: 'fullscreen; autoplay; gamepad; accelerometer; gyroscope', allowfullscreen: '' });
      frameBox.append(f);
      f.addEventListener('load', () => f.focus());
    }
    panel.hidden = false;
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  document.getElementById('play-here').addEventListener('click', open);
  document.getElementById('close-game').addEventListener('click', () => {
    frameBox.replaceChildren();
    panel.hidden = true;
    document.getElementById('top').scrollIntoView({ behavior: 'smooth' });
  });
  document.getElementById('fullscreen').addEventListener('click', () => {
    (frameBox.requestFullscreen ?? frameBox.webkitRequestFullscreen)?.call(frameBox);
    frameBox.querySelector('iframe')?.focus();
  });
  if (location.hash === '#play') open();
}

renderCourses();
setupGame();
setupFilters();
loadNotes();
