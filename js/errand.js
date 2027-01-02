// What the French are about in a battle of the campaign when they don't yet know he's there (`errand` in `PLACES`, campaign.js): cruising, lying at anchor, or seeing a
// ship across the map. Till one of them sights him, or hears a gun of his, they get on with it (`runErrand`, ai.js) and know him for no enemy (`Ship.knowsFoe`); from then on they fight as they always do, all but a ship on passage who
// is no man-of-war, and who carries on for the edge of the map she was making for. Only the rules of it: the rings he sees round them are game.js's.

import { ERRAND, MAP, edgeGap } from './config.js';
import { afloat, clearOf } from './fleet.js';
import { berth } from './staged.js';
import { commandFromUV, holdSpeedU, poseAt } from './movement.js';
import { rand } from './util.js';

/** The lookout a squadron keeps between them: how far they see (`sees`, units), and whether they've been `warned`. */
export class Watch {
  constructor(sees) {
    this.sees = sees;
    this.warned = false;
  }

  /** Any of `ships` that she'd sight: another side's, showing it, and no mere merchantman under his wing, nor one of his that passes for something else, who's nothing to be alarmed at. */
  static sights(s, o) {
    return o.alive && o.side && o.side !== s.side && !o.seemsNeutral && !o.neutral && !o.ally;
  }

  /** Whether one of them has him in sight, wherever the ships now lie: once she has, they all know. Gives the ship who saw him, or null. */
  look(ships) {
    if (this.warned) return null;
    const saw = ships.find((s) => s.unaware && ships.some((o) => Watch.sights(s, o) && Math.hypot(o.x - s.x, o.y - s.y) < this.sees));
    if (saw) this.warned = true;
    return saw ?? null;
  }

  /** A gun of `by`'s has gone off, or his irons over, somewhere on the map: the whole of it hears. Whether it was news to them. */
  heard(by) {
    if (this.warned || by.team === 'enemy' || by.neutral || by.ally) return false;
    this.warned = true;
    return true;
  }
}

/** Room for `s` to float with a little water about her, clear of the rest. */
const lies = (s, others, land) => edgeGap(s.x, s.y) > ERRAND.offshore && clearOf(s, others) && afloat(s, land) && (!land || land.clearance(s.x + Math.cos(s.heading) * ERRAND.ahead, s.y + Math.sin(s.heading) * ERRAND.ahead, s.draught) > ERRAND.room);

/**
 * Send `ships`, the French of a battle whose half of the map is `zone`, about the `errand` they were on, and give the `Watch` they keep, or null if there's no water for it (then they're to be placed as for any battle). `others` are the
 * ships laid already. The errand is `'cruise'`, `'anchor'`, `{ beside }` (hove to about the neutral of that name), `{ passage }`, the name of the one among them that the rest see across the map,
 * or `{ stations }`, where each of them lies by her name and what she does there (`post`).
 */
export function sendOut(ships, errand, zone, others = [], land = null, night = false) {
  const watch = new Watch(night ? ERRAND.night : ERRAND.day);
  if (errand.stations) return post(ships, errand.stations, watch, others, land);
  const [near, far] = ERRAND.off, out = () => zone.depth / 2 - rand(near, far) + ERRAND.front;
  const charge = ships.find((s) => s.name === errand.passage), side = Math.random() < 0.5 ? 1 : -1, along = zone.facing + (side * Math.PI) / 2;
  const held = errand.beside && others.find((s) => s.name === errand.beside), order = charge ? [charge, ...ships.filter((s) => s !== charge)] : ships, laid = [...others];
  const lead = order[0], ground = {};
  for (const [k, s] of order.entries()) {
    let best = null, least = Infinity;
    for (let tries = 0; tries < 400 && !(best && (s !== lead || tries > (s.moored ? 80 : 0))); tries++) {
      const loose = 1 + tries / 60; // (looking wider the longer it takes)
      if (held) {
        s.heading = held.heading + rand(-0.3, 0.3);
        const a = held.heading + (k % 2 ? 1 : -1) * (Math.PI / 2) + rand(-0.5, 0.5), r = (held.plan.beam + s.plan.beam) / 2 + ERRAND.alongside * rand(0.6, 1.4) * loose;
        Object.assign(s, { x: held.x + Math.cos(a) * r, y: held.y + Math.sin(a) * r });
      } else if (s === lead) {
        s.heading = charge ? along : rand(-Math.PI, Math.PI);
        Object.assign(s, zone.world(out(), charge ? -side * ERRAND.start * rand(0.7, 1.2) : rand(-ERRAND.abroad, ERRAND.abroad)));
      } else {
        const a = lead.heading + stationOf(k)[0] + rand(-0.3, 0.3) * loose, r = stationOf(k)[1] * loose;
        s.heading = errand === 'anchor' ? lead.heading + rand(-0.5, 0.5) : lead.heading;
        Object.assign(s, { x: lead.x + Math.cos(a) * r, y: lead.y + Math.sin(a) * r });
      }
      if (!lies(s, laid, land)) continue;
      const off = s.moored && land ? land.clearance(s.x, s.y, s.draught) : 0; // (one at anchor lies as far in as there's a good berth for her)
      if (off < least) { best = { x: s.x, y: s.y, heading: s.heading }; least = off; }
    }
    if (!best) return null;
    Object.assign(s, best);
    laid.push(s);
    if (s === lead) Object.assign(ground, { x: s.x, y: s.y });
  }
  const kind = charge ? 'passage' : errand === 'cruise' ? 'cruise' : 'anchor';
  // Where one on passage leaves the map: straight across it, or as near to that as there's a way out by sea.
  let mark = null;
  if (charge) for (let t = 0; t < 40 && !mark; t++) {
    const p = zone.world(out(), 0), at = { x: p.x + Math.cos(along) * 2 * MAP.half, y: p.y + Math.sin(along) * 2 * MAP.half }, slide = rand(-1, 1) * t * 20;
    const m = Math.abs(at.x) > Math.abs(at.y) ? { x: Math.sign(at.x) * (MAP.half - 4), y: at.y + slide } : { x: at.x + slide, y: Math.sign(at.y) * (MAP.half - 4) };
    if (edgeGap(m.x, m.y) > 0 && (!land || land.clearance(m.x, m.y, charge.draught) > ERRAND.room)) mark = m;
  }
  for (const [k, s] of order.entries()) {
    s.watch = watch;
    s.errand = { kind: s.moored ? 'anchor' : kind === 'passage' && s !== lead ? 'escort' : s === lead ? kind : kind === 'cruise' ? 'escort' : kind, lead, station: stationOf(k), ground, mark: s === lead || (charge && s.stats.hull?.role) ? mark : null, spot: null, turns: 0 };
    s.inLine = false;
    s.speed = s.ownSpeed = s.errand.kind === 'anchor' ? 0 : ERRAND.pace * Math.min(s.topSpeedAt(s.heading), lead.topSpeedAt(lead.heading));
    if (s.errand.kind === 'anchor') s.lieAtAnchor();
    s.command = commandFromUV(holdSpeedU(s), 0, s);
  }
  return watch;
}

/**
 * Lay each of `ships` at her own of the `stations`: `{ at: [x, y, degrees], route, out }`, in the map's own units and degrees clockwise from east, or as near there as she'll float. She rounds the points of her `route`, `[x, y]` each, over and over, or
 * if it leads `out`, once, and off the map from the last; with none she lies at anchor. One who's told of no station keeps company with the first of them. It wants the land always the same (`seed`, `comes`).
 */
function post(ships, stations, watch, others, land) {
  const laid = [...others], lead = ships.find((s) => stations[s.name]) ?? ships[0];
  for (const [k, s] of ships.entries()) {
    const { at = [lead.x + ERRAND.apart, lead.y, 0], route = null, out = false } = stations[s.name] ?? {};
    berth(s, at, (at[2] * Math.PI) / 180, laid, land);
    laid.push(s);
    s.watch = watch;
    s.errand = { kind: s.moored || (stations[s.name] && !route) ? 'anchor' : route ? 'route' : 'escort', lead, station: stationOf(k), route, out, leg: 0, mark: null };
    s.inLine = false;
    s.speed = s.ownSpeed = s.errand.kind === 'anchor' ? 0 : ERRAND.pace * s.topSpeedAt(s.heading);
    if (s.errand.kind === 'anchor') s.lieAtAnchor();
    s.command = commandFromUV(holdSpeedU(s), 0, s);
  }
  return watch;
}

/** Everybody at a port asleep, but for whoever's on watch and sees no further than `sees`: give the `Watch` they keep. */
export function lullAll(ships, sees) {
  const watch = new Watch(sees);
  for (const s of ships) Object.assign(s, { watch, errand: { kind: 'anchor', lead: s } });
  return watch;
}

/** Where the `k`th of them keeps about their leader: how far round from right ahead of her, radians, and how far off. */
const stationOf = (k) => [[0, 0], [0.9, ERRAND.apart], [-0.9, ERRAND.apart], [2.5, ERRAND.apart], [-2.5, ERRAND.apart]][Math.min(k, 4)];

/** Where `me` steers for who's to leave the map at `mark`, on its edge: there, and once she's near, on over it and away. */
export function overEdge(me, mark) {
  const on = Math.hypot(mark.x - me.x, mark.y - me.y) < ERRAND.over ? 200 : 0, past = (v) => v + (Math.abs(v) >= MAP.half - 5 ? Math.sign(v) * on : 0);
  return { x: past(mark.x), y: past(mark.y) };
}

/** Where a ship on an errand is making for this turn (`planned`: those of her side whose moves are settled already), and the pace she'd keep (`v`, null for whatever gets her there), or null if she's only to lie still. */
export function boundFor(me, planned) {
  const e = me.errand, lead = e.lead;
  if (e.kind === 'anchor') return null;
  const pace = ERRAND.pace * me.topSpeedAt(me.heading);
  if (e.kind === 'escort' && lead !== me && lead.alive && lead.side === me.side && !lead.escaped) {
    // Her station, where it will be once they've both sailed this turn.
    const { x, y, heading } = planned.has(lead) ? poseAt(lead.pose, lead.command) : { x: lead.x + Math.cos(lead.heading) * lead.speed * 3, y: lead.y + Math.sin(lead.heading) * lead.speed * 3, heading: lead.heading };
    return { x: x + Math.cos(heading + e.station[0]) * e.station[1], y: y + Math.sin(heading + e.station[0]) * e.station[1], v: null };
  }
  if (e.route) {
    const [x, y] = e.route[e.leg];
    if (Math.hypot(x - me.x, y - me.y) < ERRAND.near && !(e.out && e.leg === e.route.length - 1)) e.leg = (e.leg + 1) % e.route.length;
    const [tx, ty] = e.route[e.leg];
    if (!e.out || e.leg < e.route.length - 1) return { x: tx, y: ty, v: pace };
    e.mark = { x: tx, y: ty }; // (the last of it is where she leaves the map)
  }
  if (e.mark) {
    return { ...overEdge(me, e.mark), v: me.watch?.warned ? me.topSpeedAt(me.heading) : pace, out: true };
  }
  // Up and down the water she began in: somewhere new in it once she's near the last, or has been long enough about it.
  if (!e.spot || Math.hypot(e.spot.x - me.x, e.spot.y - me.y) < ERRAND.near || ++e.turns > ERRAND.turns) {
    e.turns = 0;
    for (let k = 0; k < 12; k++) {
      const a = rand(-Math.PI, Math.PI), r = ERRAND.beat * rand(0.5, 1);
      e.spot = { x: e.ground.x + Math.cos(a) * r, y: e.ground.y + Math.sin(a) * r };
      if (edgeGap(e.spot.x, e.spot.y) > 150 && Math.hypot(e.spot.x - me.x, e.spot.y - me.y) > ERRAND.near) break;
    }
  }
  return { ...e.spot, v: pace };
}
