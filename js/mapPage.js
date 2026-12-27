// The map page: what the map chosen on the muster page is made of, for the player to change. It opens over the muster page
// from its Map rows. A picture of the whole map (sketch.js), with the sides and corners of it a mainland may lie along on a pad beside it, and the
// one number it all goes by, stay put at its head; below, the kind of land and a slider for each other choice (`CHOICES`, atlas.js), a gold mark where
// the map has it to begin with. It follows GUIDES/interface-design.md: one that means nothing on the map as it stands is
// dimmed, never taken away.

import { CHOICES, CODE_MAX, CORNERS_OF_MAP, FIGURES, MAPS, OFFERED, OF_A_PORT, SIDES_OF_MAP, asMade, besides, changesTo, meetsIn, readChart, spell, unspell, writeChart } from './atlas.js';
import { DIE } from './icons.js';
import { DAY } from './palette.js';
import { paperOf } from './pixels.js';
import { listing } from './picker.js';
import { ACROSS, sketch } from './sketch.js';

/**
 * Lay out the row with a map's number in `row`: `now()` the map it's of (`{ map, make, seed }`, its seed null for one not yet
 * rolled), and `take(map, kept)` when there's another, typed (`kept`) or rolled with `roll()`. `show()` writes it afresh. A number of
 * five figures or fewer is another seed for the map as it stands; a longer one says for itself which map it is and all its changes.
 */
export function chartField(row, { now, take, roll }) {
  const id = `chart-code-${row.closest('.map-page') ? 'map' : 'battle'}`;
  row.innerHTML = `<label for="${id}" class="row-name">Chart</label>
    <span class="chart-code"><input id="${id}" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="new">
    <button class="die" type="button" title="Another chart" aria-label="Another chart">${DIE}</button></span>`;
  const input = row.querySelector('input');
  let wait = 0;
  const show = () => {
    clearTimeout(wait);
    const map = now();
    input.placeholder = 'new';
    input.value = map.seed ? spell(writeChart(map)) : '';
  };
  input.addEventListener('input', () => {
    const digits = input.value.replace(/\D/g, '');
    if (digits.length > FIGURES || /[^\d ]/.test(input.value)) input.value = digits.slice(0, FIGURES);
  });
  input.addEventListener('change', () => {
    const n = unspell(input.value), chart = now(); // (as text: it may be longer than a number can hold)
    if (!input.value.trim()) take({ ...chart, seed: row.closest('.map-page') ? roll() : null }, false);
    else if (Number(n) && Number(n) <= CODE_MAX) take({ ...chart, seed: Number(n) }, true);
    else if (readChart(n)) take(readChart(n), true);
    else {
      // No map goes by that number: say so in its place a moment, and put back the one there was.
      input.value = '';
      input.placeholder = 'no such chart';
      wait = setTimeout(show, 2000);
      return;
    }
    show();
  });
  input.addEventListener('keydown', (e) => {
    e.stopPropagation(); // typing a number mustn't work the guns
    if (e.key === 'Enter') input.blur();
  });
  row.querySelector('.die').addEventListener('click', () => { take({ ...now(), seed: roll() }, false); show(); });
  return { show };
}

/** Has the map's picture made, by the hand below (sketchWorker.js), or here between frames where there's none to be had. */
class Sketcher {
  #worker = null;
  #id = 0;
  #asked = null;

  /** `got({ pixels, zones })` as each stage of the last picture asked for is done. */
  constructor(got) {
    this.got = got;
    try {
      this.#worker = new Worker(new URL('./sketchWorker.js', import.meta.url), { type: 'module' });
      this.#worker.onmessage = ({ data }) => { if (data.id === this.#id && data.pixels) this.got(data); };
      this.#worker.onerror = (e) => { e.preventDefault(); this.#alone(); };
    } catch { this.#worker = null; }
  }

  /** The worker can't be had (an old browser, or a page shut in a frame): draw it on this side of the hatch. */
  #alone() {
    this.#worker?.terminate();
    this.#worker = null;
    if (this.#asked) this.ask(...this.#asked);
  }

  /** Ask for the picture of the map a `number` stands for, about squadrons of these `ships`. */
  async ask(number, ships) {
    const id = ++this.#id;
    this.#asked = [number, ships];
    if (this.#worker) { this.#worker.postMessage({ id, number, ships }); return; }
    await new Promise((go) => setTimeout(go, 60));
    if (id !== this.#id) return;
    for (const stage of sketch(number, ships)) {
      if (stage) this.got(stage);
      await new Promise((go) => setTimeout(go));
      if (id !== this.#id) return;
    }
  }

  /** The page is shut. */
  close() {
    this.#id++;
    this.#worker?.terminate();
  }
}

/**
 * The most megabytes a map should ask of a phone (`weighs`, sketch.js). The rest of the game holds about 45 more, and the meanest iPhones let a page
 * have 224 of pictures, so this leaves as much again to spare. The heaviest the page can make comes to about 100: it's a mark to build new land by.
 */
export const MB_MOST = 100;

/** What a map's megabytes go on, by the parts `weighs` tells them in, as the page has them: each named for the choices that make it more or less. */
const WEIGHTS = { every: 'Every map', mainland: 'Mainland', isles: 'Islands', rock: 'Rocky shore', shoals: 'Shoals' };
/** The megabytes a bar is all its length for: always the same, so one never moves but by its own part. */
const BAR_MB = 40;

/** The parts of a map's weight in whole megabytes that come to the whole of it, rounded: those nearest the next are rounded up. */
function wholes(parts) {
  const all = Object.entries(parts), out = Object.fromEntries(all.map(([k, v]) => [k, Math.floor(v)]));
  let over = Math.round(all.reduce((s, [, v]) => s + v, 0)) - Object.values(out).reduce((s, v) => s + v, 0);
  for (const [k] of all.sort(([, a], [, b]) => (b % 1) - (a % 1))) if (over-- > 0) out[k]++;
  return out;
}

/** The pad's squares, laid out as the map is, with the open sea in the middle: each its bit of the `coast` choice, what it's lettered and what it's called. */
const PAD = ['northwest', 'north', 'northeast', 'west', null, 'east', 'southwest', 'south', 'southeast'].map((at) => at && {
  at, bit: SIDES_OF_MAP[at] ?? CORNERS_OF_MAP[at], letters: (at in SIDES_OF_MAP ? [at] : besides(at)).map((w) => w[0].toUpperCase()).join(''),
  name: at in SIDES_OF_MAP ? `Land along the ${at}` : `Land in the ${at} corner`,
});

/** A time in milliseconds as it's told, in seconds to a tenth. */
export const seconds = (ms) => (ms < 95 ? 'under 0.1 s' : `${(ms / 1000).toFixed(1)} s`);

/** A row for a choice: a slider with its marks under it, or for one between kinds of thing (`kinds`), a list to choose from. */
const rowOf = (key) => {
  const { word, words, kinds } = CHOICES[key];
  if (kinds) return `<div class="row pick" data-key="${key}"><span class="row-name">${word}</span>${listing(key, word, 'The one before', 'The next', words.map((w, k) => [k, w]))}</div>`;
  return `<label class="row slide" data-key="${key}"><span class="row-name">${word}</span>
    <span class="slide-way"><span class="slide-marks">${words.map(() => '<i></i>').join('')}</span><input type="range" min="0" max="${words.length - 1}" step="1"></span><output></output></label>`;
};

/**
 * Open the page over the muster page `under`, in `root`: the map chosen (`map`, `make`, `seed`, `kept`), `name(map)` what a map's called,
 * the `ships` mustered (their zones are on the picture), and `roll()` for another seed. `done(map, kept)` gives back the map as he leaves it.
 */
export function showMapPage(root, under, { map, make, seed, kept, name, ships, roll }, done) {
  let chart = { map, make: { ...make }, seed: seed ?? roll() };
  let undo = null; // what a Reset took away, until something else is changed
  const page = document.createElement('div');
  page.className = 'muster map-page';
  page.innerHTML = `
    <header class="muster-head"><h1></h1><p class="map-took" aria-live="off"><span class="took"></span><span class="weighs"></span></p></header>
    <div class="map-top">
      <div class="map-look">
        <canvas class="map-pic" role="img" aria-label="The whole map, and where the fleets begin"></canvas>
        <div class="map-sides"><span class="row-name" id="map-sides">${CHOICES.coast.word}</span>
          <div class="compass" role="group" aria-labelledby="map-sides">
            ${PAD.map((p) => (p ? `<button type="button" data-coast="${p.bit}" title="${p.name}" aria-label="${p.name}">${p.letters}</button>` : '<i></i>')).join('')}
          </div></div>
      </div>
      <div class="row chart-row"></div>
    </div>
    <main class="muster-body">${OFFERED.map(rowOf).join('')}
      <section class="weights" aria-labelledby="map-weights"><h2 class="row-name" id="map-weights">Memory</h2>
        <p class="hint">Up to ${MB_MOST} MB suits most phones.</p>
        <ul>${Object.entries(WEIGHTS).map(([k, word]) => `<li data-part="${k}"><span>${word}</span><i><b></b></i><span class="mb"></span></li>`).join('')}</ul></section></main>
    <footer class="muster-foot"><button class="key reset" type="button">Reset</button><button class="key main done" type="button">Done</button></footer>`;
  root.append(page);
  under.inert = true;
  const $ = (sel) => page.querySelector(sel);

  // The picture, a pixel of it a whole number of the screen's, and the fleets' zones over it.
  const pic = $('.map-pic'), { cv: sheet, g: paper } = paperOf(ACROSS, ACROSS);
  const times = Math.max(1, Math.ceil((pic.clientWidth * devicePixelRatio) / ACROSS - 0.01));
  pic.width = pic.height = ACROSS * times;
  const draw = ({ pixels, zones, took, mb }) => {
    if (took) {
      $('.map-took .took').textContent = `Worked out in ${seconds(took)}`;
      const parts = wholes(mb), all = Object.values(parts).reduce((s, v) => s + v);
      $('.map-took .weighs').textContent = `About ${all} of ${MB_MOST} MB`;
      $('.map-took').classList.toggle('over', all > MB_MOST);
      for (const row of page.querySelectorAll('.weights li')) {
        const part = row.dataset.part;
        row.querySelector('.mb').textContent = `${parts[part]} MB`;
        row.querySelector('b').style.width = `${Math.min(100, (mb[part] / BAR_MB) * 100)}%`;
      }
    }
    const ctx = pic.getContext('2d');
    if (!ctx) return;
    paper.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer), ACROSS, ACROSS), 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet, 0, 0, pic.width, pic.height);
    ctx.lineWidth = times;
    for (const { team, at } of zones) {
      ctx.beginPath();
      for (const [x, y] of at) ctx.lineTo(x * pic.width, y * pic.height);
      ctx.closePath();
      ctx.strokeStyle = { player: DAY.blue[4], enemy: DAY.red[4] }[team] ?? DAY.white[5];
      ctx.stroke();
    }
  };
  const sketcher = new Sketcher(draw);

  const numbered = chartField($('.chart-row'), { now: () => chart, roll, take: (next, typed) => { chart = next; kept = typed; undo = null; show(); } });

  /** Set everything on the page by the map as it stands, and have its picture made. */
  const show = () => {
    const was = asMade(chart.map), now = chart.make, changes = changesTo(chart.map, now);
    $('h1').textContent = name(chart.map);
    // (Of a port there's little to choose: its land is what it is.)
    const port = !!MAPS[chart.map].port;
    $('.map-sides').hidden = port;
    for (const row of page.querySelectorAll('.muster-body > [data-key]')) row.hidden = port && !OF_A_PORT.includes(row.dataset.key);
    for (const p of PAD) {
      if (!p) continue;
      // (A corner two sides meet in is land whatever he says of it: lit, and dimmed.)
      const b = page.querySelector(`[data-coast="${p.bit}"]`), met = p.at in CORNERS_OF_MAP && meetsIn(now.coast, p.at);
      b.setAttribute('aria-pressed', String(met || !!(now.coast & p.bit)));
      b.disabled = met;
    }
    for (const row of page.querySelectorAll('.slide')) {
      const key = row.dataset.key, { words, when } = CHOICES[key], off = !!when && !when(now), input = row.querySelector('input');
      row.classList.toggle('off', off);
      input.disabled = off;
      input.value = now[key];
      input.setAttribute('aria-valuetext', words[now[key]]);
      row.querySelector('output').textContent = words[now[key]];
      row.querySelectorAll('.slide-marks i').forEach((mark, k) => mark.classList.toggle('made', k === was[key]));
    }
    for (const row of page.querySelectorAll('.pick')) {
      const { key } = row.dataset, { when } = CHOICES[key], off = !!when && !when(now);
      row.classList.toggle('off', off);
      row.querySelector('select').value = now[key];
      for (const el of row.querySelectorAll('button, select')) el.disabled = off;
    }
    $('.reset').textContent = undo ? 'Undo' : 'Reset';
    $('.reset').disabled = !undo && !changes;
    numbered.show();
    sketcher.ask(writeChart(chart), ships);
  };
  /** Change one of its choices. */
  const change = (key, value) => {
    if (chart.make[key] === value) return;
    chart = { ...chart, make: { ...chart.make, [key]: value } };
    undo = null;
    show();
  };
  page.addEventListener('input', (e) => { const row = e.target.closest('.slide'); if (row) change(row.dataset.key, Number(e.target.value)); });
  page.addEventListener('change', (e) => { const row = e.target.closest('.pick'); if (row) change(row.dataset.key, Number(e.target.value)); });
  page.addEventListener('keydown', (e) => e.stopPropagation()); // (the arrows work a slider here, not the ship)
  page.addEventListener('click', (e) => {
    e.stopPropagation(); // (none of it is the muster page's)
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.coast) change('coast', chart.make.coast ^ Number(b.dataset.coast));
    else if (b.closest('.pick')) { const { key } = b.closest('.pick').dataset, n = CHOICES[key].words.length; change(key, (chart.make[key] + Number(b.dataset.by) + n) % n); }
    else if (b.classList.contains('reset')) {
      const before = chart.make;
      chart = { ...chart, make: undo ?? asMade(chart.map) };
      undo = undo ? null : before;
      show();
    } else if (b.classList.contains('done')) {
      sketcher.close();
      page.remove();
      under.inert = false;
      done(chart, kept);
      under.querySelector('.edit-map').focus({ preventScroll: true });
    }
  });
  show();
  $('.done').focus({ preventScroll: true });
}
