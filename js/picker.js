// The shipyard's screen, opened from the battle settings: each side's squadron,
// as many ships as it brings, and a design for every one. A squadron is a list,
// a row a ship; her card shows her hull, her picture from above as the map
// draws her, her figures against a frigate's, and the choices her hull allows
// (her length, guns and their weight, crew; a ship of the line always carries chasers). It only shows and gathers
// the choices: what they make of her is shipyard.js's business.

import { HULLS, GUN_WEIGHTS, MORTARS, SHIP, HOLD, WIND } from './config.js';
import { designOf, fit, deriveStats, shipOptions, lengthRange, portsOf } from './shipyard.js';
import { Ship } from './ship.js';
import { ShipArt } from './shipArt.js';
import { layShadows } from './shadows.js';
import { RAMPS } from './palette.js';
import { ART_UNIT } from './pixels.js';

const HULL_ORDER = Object.keys(HULLS);
const DEG = 180 / Math.PI;
/** A frigate as built: the mark on every bar. */
const FRIGATE_DESIGN = designOf('frigate');
const FRIGATE = deriveStats(FRIGATE_DESIGN);
/**
 * The weight of metal she throws: one broadside's guns and her bow guns, in pounds of shot. It's only ever shown
 * as a bar against a frigate's, so a captain sees what more guns, or heavier, are worth without counting pounds.
 */
const metal = (st, d) => ((d.guns ?? 0) / 2) * GUN_WEIGHTS[d.gunWeight].pounds
  + st.plan.bowGuns.reduce((sum, g) => sum + GUN_WEIGHTS[g.weight].pounds, 0);
/** The bars: what each reads and its full length; each is marked where a frigate as built would stand. */
const BARS = [
  { label: 'Guns', of: (st, d) => metal(st, d), max: metal(FRIGATE, FRIGATE_DESIGN) * 4 },
  { label: 'Top speed', of: (st) => st.maxSpeed, max: SHIP.maxSpeed * 1.28 },
  { label: 'Acceleration', of: (st) => st.accel, max: SHIP.accel * 1.67 },
  { label: 'Turning', of: (st) => st.turnAtMaxSpeed, max: SHIP.turnAtMaxSpeed * 2.5 },
  { label: 'Hold', of: (st) => st.hold, max: HOLD.capacity * 2.2 },
  { label: 'Berths', of: (st) => st.berths, max: FRIGATE.berths * 2 },
];
const TEAMS = ['player', 'enemy'];

/** Men a tap of the crew stepper adds or takes away: fewer on a small or oared hull, one at a time in an open boat. */
const crewStep = (d) => (HULLS[d.hull].open ? 1 : HULLS[d.hull].oars || HULLS[d.hull].length < 20 ? 2 : 5);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Show the shipyard in `root` (the overlay): `ships` each side's designs, one a ship (changed in place, and as
 * many as the side brings, 1 to `most`), `names` the names of each side's places, `wind` whether the battle has one.
 * It opens on a side's squadron, a row a ship; a row opens her card. `onDone(ships)` when the player goes back.
 */
export function showShips(root, { ships, names, most, wind }, onDone) {
  let side = 'player';
  let at = { team: 'player', k: 0 };
  const sideName = (team) => (team === 'player' ? 'Kestrel' : 'Black Gannet');
  root.innerHTML = `
    <div class="panel settings picker">
      <h2>Choose the Ships</h2>
      <section class="pick-list">
        <div class="pick-sides" role="tablist" aria-label="Squadrons">
          ${TEAMS.map((team) => `<button class="pick-side ${team}" type="button" role="tab" data-act="side" data-team="${team}">${sideName(team)}<span></span></button>`).join('')}
        </div>
        <div class="pick-tools">
          <div class="pick-ctl"><span class="pick-lab">Ships</span><div class="pick-step">
            <button class="step" type="button" data-act="count" data-by="-1" aria-label="One ship fewer">−</button>
            <output data-out="count"></output>
            <button class="step" type="button" data-act="count" data-by="1" aria-label="One ship more">+</button>
          </div></div>
          <label class="pick-ctl"><span class="pick-lab">Make every ship</span>
            <select class="pick-all" aria-label="Make every ship of this squadron one kind">
              <option value="">Choose…</option>
              ${HULL_ORDER.map((h) => `<option value="${h}">${HULLS[h].name}</option>`).join('')}
            </select>
          </label>
        </div>
        <ol class="pick-rows"></ol>
        <div class="btn-row"><button class="btn sail done" type="button">Back</button></div>
      </section>
      <section class="pick-one hidden">
        <div class="pick-head">
          <button class="pick-arrow" type="button" data-act="ship" data-by="-1" aria-label="The ship before">‹</button>
          <h3 class="pick-who"></h3>
          <button class="pick-arrow" type="button" data-act="ship" data-by="1" aria-label="The next ship">›</button>
        </div>
        <article class="pick-card">
          <div class="pick-hull">
            <button class="pick-arrow" type="button" data-act="hull" data-by="-1" aria-label="The hull before">‹</button>
            <h3 class="pick-name"></h3>
            <button class="pick-arrow" type="button" data-act="hull" data-by="1" aria-label="The next hull">›</button>
          </div>
          <canvas class="pick-pic"></canvas>
          <p class="pick-cap"></p>
          <div class="pick-bars"></div>
          <div class="pick-ctls"></div>
          <p class="pick-note"></p>
        </article>
        <div class="btn-row"><button class="btn sail listed" type="button" data-act="list">Done</button></div>
      </section>
    </div>`;
  root.classList.remove('hidden', 'curtain');
  const $ = (sel) => root.querySelector(sel);
  const pic = $('.pick-pic');
  const design = () => ships[at.team][at.k];
  const set = (d) => { ships[at.team][at.k] = fit(d); };

  // Her picture, drawn as the map draws her, a moment after the choices settle (a new form is painted afresh).
  let painting = 0;
  const repaint = () => {
    clearTimeout(painting);
    painting = setTimeout(() => paintShip(pic, design(), at.team, names[at.team][at.k]), 80);
  };

  /** The squadron's list: the side's tabs, its number, a row a ship. */
  function showList() {
    $('.pick-list').classList.remove('hidden');
    $('.pick-one').classList.add('hidden');
    for (const b of root.querySelectorAll('.pick-side')) {
      const on = b.dataset.team === side;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
      b.querySelector('span').textContent = ` · ${ships[b.dataset.team].length}`;
    }
    const list = ships[side];
    $('[data-out="count"]').textContent = `${list.length}`;
    $('[data-act="count"][data-by="-1"]').disabled = list.length <= 1;
    $('[data-act="count"][data-by="1"]').disabled = list.length >= most;
    $('.pick-all').value = '';
    $('.pick-rows').replaceChildren(...list.map((d, k) => {
      const st = deriveStats(d);
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `pick-row ${side}`;
      b.dataset.act = 'open';
      b.dataset.k = String(k);
      b.innerHTML = '<b></b><span class="pick-kind"></span><span class="pick-brief"></span><i aria-hidden="true">›</i>';
      b.querySelector('b').textContent = names[side][k];
      b.querySelector('.pick-kind').textContent = HULLS[d.hull].name;
      b.querySelector('.pick-brief').textContent = `${plural((d.guns ?? 0) + st.plan.bowGuns.length, 'gun')} · ${d.crew} hands`;
      li.append(b);
      return li;
    }));
  }

  /** One ship's card. */
  function showOne() {
    $('.pick-list').classList.add('hidden');
    $('.pick-one').classList.remove('hidden');
    const who = $('.pick-who');
    who.className = `pick-who ${at.team}`;
    who.textContent = names[at.team][at.k];
    $('[data-act="ship"][data-by="-1"]').disabled = at.k <= 0;
    $('[data-act="ship"][data-by="1"]').disabled = at.k >= ships[at.team].length - 1;
    show(true);
    root.scrollTop = 0;
  }

  // On the panel, not the overlay it lies in: the overlay outlives it, and serves the other screens.
  $('.picker').addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const by = Number(el.dataset.by ?? 0);
    switch (el.dataset.act) {
      case 'side': side = el.dataset.team; showList(); return;
      case 'count': {
        // A new ship is built like the last; one fewer drops the last.
        const list = ships[side];
        if (by > 0 && list.length < most) list.push({ ...list[list.length - 1] });
        if (by < 0 && list.length > 1) list.pop();
        showList();
        return;
      }
      case 'open': at = { team: side, k: Number(el.dataset.k) }; showOne(); return;
      case 'ship': at = { ...at, k: at.k + by }; showOne(); return;
      case 'list': clearTimeout(painting); showList(); $(`[data-act="open"][data-k="${at.k}"]`)?.focus(); return;
      default: break;
    }
    const d = { ...design() };
    switch (el.dataset.act) {
      case 'hull': {
        const i = (HULL_ORDER.indexOf(d.hull) + by + HULL_ORDER.length) % HULL_ORDER.length;
        set(designOf(HULL_ORDER[i]));
        break;
      }
      case 'len': {
        // Lengthened with every port armed, she arms the new pair too.
        const full = d.guns >= 2 * portsOf(d).length;
        d.extra += by;
        if (by > 0 && full) d.guns += 2;
        set(d);
        break;
      }
      case 'guns': d.guns += 2 * by; set(d); break;
      case 'weight': d.gunWeight = el.dataset.w; set(d); break;
      case 'mortar': d.mortar = el.dataset.w; set(d); break;
      case 'crew': d.crew += by * crewStep(d); set(d); break;
      default: return;
    }
    const again = `[data-act="${el.dataset.act}"]${el.dataset.by ? `[data-by="${el.dataset.by}"]` : el.dataset.w ? `[data-w="${el.dataset.w}"]` : ''}`;
    show(el.dataset.act === 'hull');
    // A new hull lays her controls out afresh: keep the keyboard's place on the button pressed.
    if (document.activeElement === document.body) root.querySelector(again)?.focus();
  });
  // Every ship of the squadron made one kind, as built.
  $('.pick-all').addEventListener('change', (e) => {
    const hull = e.target.value;
    if (!HULLS[hull]) return;
    ships[side] = ships[side].map(() => fit(designOf(hull)));
    showList();
  });
  $('.done').addEventListener('click', () => { clearTimeout(painting); onDone(ships); }, { once: true });
  showList();

  /** Bring the card up to date with her design (`rebuilt`: a new hull or ship, so her controls change too). */
  function show(rebuilt = false) {
    const d = design();
    const h = HULLS[d.hull];
    const st = deriveStats(d);
    const card = $('.pick-card');
    card.className = `pick-card ${at.team}`;
    $('.pick-name').textContent = h.name;
    const rig = h.masts.length ? `${plural(h.masts.length, 'mast')}, ${st.rig.name}${h.oars ? ', and oars' : ''}` : 'oars only';
    $('.pick-cap').textContent = `${st.length.toFixed(1)} long, ${st.beam} in the beam · ${rig}`;
    const said = [];
    $('.pick-bars').innerHTML = BARS.map((r) => {
      const v = r.of(st, d);
      const f = r.of(FRIGATE, FRIGATE_DESIGN);
      const cls = Math.abs(v - f) < 0.02 * f ? '' : v > f ? 'up' : 'down';
      said.push(`${r.label} ${cls === 'up' ? 'more than' : cls === 'down' ? 'less than' : 'as'} a frigate's`);
      const pct = (x) => `${Math.min(100, (x / r.max) * 100).toFixed(1)}%`;
      return `<div class="pick-bar"><b>${r.label}</b><div class="bar ${cls}"><i style="width:${pct(v)}"></i><u style="left:${pct(f)}"></u></div></div>`;
    }).join('');
    $('.pick-bars').setAttribute('aria-label', said.join(', '));
    if (rebuilt) $('.pick-ctls').innerHTML = controls(d);
    fill(d, st);
    $('.pick-note').innerHTML = notes(d, st, wind);
    repaint();
  }

  /** The controls her hull allows, laid out for her. */
  function controls(d) {
    const h = HULLS[d.hull];
    const unit = h.oars ? 'a rowing bench' : 'a gun port a side';
    const stepper = (act, label, less, more) => `
      <div class="pick-ctl"><span class="pick-lab">${label}</span><div class="pick-step">
        <button class="step" type="button" data-act="${act}" data-by="-1" aria-label="${less}">−</button>
        <output data-out="${act}"></output>
        <button class="step" type="button" data-act="${act}" data-by="1" aria-label="${more}">+</button>
      </div></div>`;
    // Her length goes by her ports (or her oars), so that's what the stepper counts.
    // One built at a single length has none.
    const [lo, hi] = lengthRange(h);
    let out = lo < hi ? stepper('len', 'Ship length', `Shorten her by ${unit}`, `Lengthen her by ${unit}`) : '';
    if (h.slide) {
      out += `<div class="pick-ctl"><span class="pick-lab">Guns</span><p class="pick-fixed">An extra heavy slide gun ahead${h.flank ? `, ${h.flank} heavy guns beside it` : ''}</p></div>`;
    } else if (h.mortar) {
      out += `<div class="pick-ctl"><span class="pick-lab">Mortar</span><div class="pick-choice two">${Object.entries(MORTARS).map(([k, w]) =>
        `<button type="button" data-act="mortar" data-w="${k}" aria-pressed="false">${GUN_WEIGHTS[w].name}</button>`).join('')}</div></div>`;
    } else if (h.oars || !h.ports) {
      out += '<div class="pick-ctl"><span class="pick-lab">Guns</span><p class="pick-fixed">None</p></div>';
    } else {
      out += stepper('guns', 'Guns', 'Two fewer guns', 'Two more guns');
      out += `<div class="pick-ctl wide"><span class="pick-lab">Gun weight</span><div class="pick-choice">${Object.entries(GUN_WEIGHTS).filter(([, w]) => !w.slideOnly).map(([k, w]) =>
        `<button type="button" data-act="weight" data-w="${k}" aria-pressed="false">${w.name}</button>`).join('')}</div></div>`;
    }
    out += stepper('crew', '<span data-out="berths">Crew</span>', 'Fewer men', 'More men');
    if (h.chasers) out += `<div class="pick-ctl wide"><p class="pick-fixed">Bow chasers: a pair of light guns firing ahead</p></div>`;
    return out;
  }

  /** Her controls' figures, and which of them can go further. */
  function fill(d, st) {
    const h = HULLS[d.hull];
    const out = (k) => root.querySelector(`[data-out="${k}"]`);
    const btn = (act, by) => root.querySelector(`[data-act="${act}"][data-by="${by}"]`);
    const [lo, hi] = lengthRange(h);
    if (lo < hi) {
      out('len').textContent = `${Math.round(st.length)}`;
      btn('len', -1).disabled = d.extra <= lo;
      btn('len', 1).disabled = d.extra >= hi;
    }
    for (const b of root.querySelectorAll('[data-act="mortar"]')) b.setAttribute('aria-pressed', String(d.mortar === b.dataset.w));
    if (!h.oars && h.ports) {
      out('guns').textContent = `${d.guns}`;
      btn('guns', -1).disabled = d.guns <= 0;
      btn('guns', 1).disabled = d.guns >= 2 * st.ports;
      for (const b of root.querySelectorAll('[data-act="weight"]')) {
        const w = GUN_WEIGHTS[b.dataset.w];
        b.setAttribute('aria-pressed', String(d.gunWeight === b.dataset.w));
        b.disabled = st.beam < w.beam;
        b.title = b.disabled ? `${w.name} guns need a beam of ${w.beam}` : `${w.name} guns`;
      }
    }
    out('crew').textContent = `${d.crew}`;
    out('berths').textContent = `Crew, of ${st.berths}`;
    btn('crew', -1).disabled = d.crew <= crewStep(d);
    btn('crew', 1).disabled = d.crew >= st.berths;
  }
}

/** What else to know of her: how she turns, sail against oars, the wind, and whether she has hands enough. */
function notes(d, st, wind) {
  const h = HULLS[d.hull];
  const out = [];
  const guns = (d.guns ?? 0) + st.plan.bowGuns.length;
  const fast = Math.round(st.turnAtMaxSpeed * DEG);
  const armed = h.mortar ? `A ${d.mortar} mortar` : guns ? plural(guns, 'gun') : 'No guns';
  out.push(h.oars
    ? `${armed}. Pivots on the spot under oars; turns ${fast}° a turn at full speed.`
    : `${armed}. Turns ${Math.round(st.turnAtMinSpeed * DEG)}° a turn at her slowest, ${fast}° at full speed.`);
  if (st.sailSpeed && st.oarSpeed) out.push(`Under sail ${st.sailSpeed.toFixed(1)}, under oars ${st.oarSpeed.toFixed(1)}.`);
  if (h.open) out.push('An open boat: no pump, so her hands bail, and no helm: she steers by her oars.');
  if (h.mortar) {
    out.push(d.mortar === 'medium'
      ? 'It throws a shell every turn, but the blast reaches half as far as a heavy one’s and lights fewer fires.'
      : 'It throws a shell about every other turn, with a wide blast that sets much of a deck alight.');
    out.push('It bears on anything ahead of her beam, but nothing close to, and shoots best when she’s lain still a few turns.');
  }
  if (h.role === 'fishing') out.push('A fishing boat: broad and bluff, built to carry her nets and catch, not to sail fast.');
  if (h.role === 'merchant') out.push('A merchantman: a deep hold and few hands.');
  if (wind) {
    const rig = st.rig;
    if (!rig.close) out.push('The wind doesn’t slow her: she rows straight into it.');
    else {
      const sail = st.sailSpeed * (1 - WIND.cap * rig.foul);
      const into = Math.cbrt(sail ** 3 + (st.oarSpeed ?? 0) ** 3);
      out.push(`Into the wind she makes ${into.toFixed(1)}; no loss beyond ${Math.round(rig.close * DEG)}° off it.`);
    }
  }
  if (d.crew < st.hands) {
    const rowing = st.oars ? `, so only ${st.rowers} of ${st.oars} oars are pulled` : '';
    out.push(`<span class="warn">Short-handed: ${st.hands} hands to work her${rowing}.</span>`);
  }
  return out.join(' ');
}

/** Paint her into `cv` as the map draws her, bow to the right, on the sea, as large as whole pixels allow. */
function paintShip(cv, design, team, name) {
  const W = cv.clientWidth;
  const H = cv.clientHeight;
  if (!W || !H) return;
  const pr = window.devicePixelRatio || 1;
  cv.width = Math.round(W * pr);
  cv.height = Math.round(H * pr);
  const ctx = cv.getContext('2d');
  ctx.setTransform(pr, 0, 0, pr, 0, 0);
  ctx.fillStyle = RAMPS.sea[3];
  ctx.fillRect(0, 0, W, H);
  const ship = new Ship({ name, team, x: 0, y: 0, heading: 0, ...shipOptions(fit(design)) });
  const P = ship.plan;
  // Her yards reach out past her rail: leave room for them.
  let s = Math.min((W - 12) / (P.length + 3), (H - 6) / (P.beam * 1.4));
  const d = (s * pr) / ART_UNIT;
  if (d >= 1) s = (Math.floor(d) * ART_UNIT) / pr;
  const mid = (P.lines.stern + P.lines.stem) / 2;
  const at = { x: W / 2 - mid * s, y: H / 2, rot: 0, s };
  const art = new ShipArt();
  layShadows(ctx, (g) => art.drawShadow(g, ship, at));
  art.draw(ctx, ship, { ...at, time: 0, dt: 0 });
}
