// Which ships the first mate would take to a battle of the campaign, and why: said at the head of the card table (`deckPage.js`), where there's a fleet to choose from
// and nothing else to go by. What's wanted at each place is set down here with the reason (`WANTS`), and the ships he names are the best he has for it of those he can man. No DOM.

import { ROCK, LAST, fullHands, leastHands, mostAt, mostHands } from './campaign.js';
import { GUN_WEIGHTS, HULLS } from './config.js';
import { addressed } from './story.js';
import { deriveStats, designOf, fit, metalOf } from './shipyard.js';

/** Each design's figures, kept, as the page asks again at every card laid. */
const KNOWN = new Map();
const statsOf = (s) => {
  const key = JSON.stringify([s.hull, s.extra, s.gunWeight, s.guns, s.crew, s.mortar]);
  if (!KNOWN.has(key)) { const d = fit(designOf(s.hull, s)); KNOWN.set(key, { st: deriveStats(d), d }); }
  return KNOWN.get(key);
};
/** How hard she hits, in pounds of shot, of what guns she's left: those in her bow count for half, as they only fire ahead, and a mortar for nothing, being another matter. */
const gunsIn = (s) => {
  const { st, d } = statsOf(s), side = ((d.guns ?? 0) / 2) * GUN_WEIGHTS[d.gunWeight].pounds, all = (d.guns ?? 0) + st.plan.bowGuns.length;
  return HULLS[s.hull].mortar || !all ? 0 : ((side + metalOf(st, d)) / 2) * (1 - (s.hurt?.guns.length ?? 0) / all);
};
/** What a ship may be wanted for: how she's judged for it, 0 if she won't do at all, and what he says of the best (`of`: "of any we can man", if there's a better he can't). */
const GOOD_AT = {
  guns: { of: gunsIn, why: (s, any) => `She hits the hardest${any}` },
  hands: { of: (s, hands) => Math.min(mostHands(s), hands) * (HULLS[s.hull].civilian ? 0.5 : 1), why: (s) => `There’s room in her for ${mostHands(s)} hands` },
  creep: { of: (s, hands) => GOOD_AT.hands.of(s, hands) * (HULLS[s.hull].draught === 'deep' ? 0.5 : 1), why: (s) => GOOD_AT.hands.why(s) },
  swift: { of: (s) => (gunsIn(s) ? statsOf(s).st.maxSpeed * (s.hurt?.masts.length ? 0.6 : 1) : 0), why: (s, any) => `She’s the quickest${any}` },
  shoal: { of: (s) => (HULLS[s.hull].draught === 'deep' ? 0 : gunsIn(s)), why: () => 'She’ll float where a frigate won’t' },
  shells: { of: (s) => (HULLS[s.hull].mortar && !s.hurt?.guns.length ? 1 : 0), why: () => 'She throws shells' },
};

/** What's wanted at each place, a ship at a time and the chief of them first, each `[what, why]`: never anything he couldn't know beforehand. */
const WANTS = {
  cyprus: [['guns', 'there’s a sloop to beat']],
  nile: [['shoal', 'it’s thin water on the side of the Mutine where her guns are gone']],
  lycia: [['guns', 'we’ve two Frenchmen to keep off two fat Dutchmen']],
  crete: [['guns', 'there are two brigs, and only one of us']],
  cyclades: [['guns', 'there’s a gunboat and a sloop to see off before they’ve finished the cheese']],
  porte: [['guns', 'I never yet had a present from a Sultan without wanting a few guns handy']],
  sevastopol: [['hands', 'it’s boarding that’ll do it: I want that frigate, not the hole where she was']],
  cyrene: [['swift', 'I’d like to be in and gone before her people are back with the water']],
  ionian: [['swift', 'that prison ship won’t wait for us']],
  venice: [['shoal', 'it’s more mud than water in there']],
  sirte: [['swift', 'when a ship of the line goes up, I want to be somewhere else']],
  tripoli: [['creep', 'we’re to tiptoe in and board, and ask questions afterwards']],
  malta: [['guns', 'there’s a frigate to beat'], ['swift', 'somebody has to tempt her out, and get away again']],
  naples: [['hands', 'the Coromandel’s packed with soldiers'], ['guns', 'her two brigs will want keeping busy']],
  bon: [['guns', 'a galley’s best met with a broadside, and from the side'], ['swift', 'to get round the end of their line']],
  genoa: [['swift', 'the sooner we’re under that bomb ship’s nose, the better'], ['guns', 'her friends will want talking to']],
  barcelona: [['swift', 'we’ve to be across that prison ship’s bows before she’s by'], ['guns', 'there’s a frigate keeping her company']],
  balearics: [['guns', 'one good broadside in the dark is worth ten after it'], ['guns', 'the rest of them will wake up']],
  barbary: [['guns', 'a galley’s best met with a broadside'], ['hands', 'if she gets alongside, it’ll be numbers that count']],
  lisbon: [['hands', 'I want the Swiftsure back in one piece, and that means boarding'], ['guns', 'there are two frigates nursing her']],
  [LAST]: [['guns', 'they’ve eight batteries in there'], ['shells', 'those batteries have no roofs'], ['guns', 'we’ll want everything we’ve got']],
};
/** ...against the Armament, wherever it is, and against a patrol where he's been already. */
const ARMAMENT_WANTS = [['guns', 'they’ve three ships of the line'], ['guns', 'we’ll want everything we’ve got'], ['guns', 'we’ll want everything we’ve got']];
const PATROL_WANTS = [['guns', 'somebody’s moved in while we were out'], ['guns', 'there may be more of them than we think']];

/** How he puts it, a different way from one place to the next. */
const OPENERS = ['I’d take the #, {you}.', 'The # for this one, {you}.', 'This is a job for the #, {you}.'];

/** The ships he'd take to `place`, the chief of them first, each `{ ship, want, why }`: no more than there's room for, nor than he can man. */
export function picksFor(campaign, place) {
  const wants = campaign.meets(place) || place === ROCK ? ARMAMENT_WANTS : campaign.quiet(place) ? PATROL_WANTS : WANTS[place] ?? PATROL_WANTS, picks = [];
  let hands = campaign.hands;
  for (const [want, why] of wants.slice(0, mostAt(place, campaign))) {
    const free = campaign.fleet.filter((s) => !picks.some((p) => p.ship === s) && hands >= (picks.length ? Math.ceil(fullHands(s) * 0.6) : leastHands(s)));
    // (Half manned she's half the ship. And with nothing that will do for what's wanted, it's guns, and then anything that floats.)
    const best = (w) => free.map((s) => [s, GOOD_AT[w].of(s, hands) * Math.min(1, hands / fullHands(s))]).filter(([, good]) => good > 0).sort((a, b) => b[1] - a[1])[0]?.[0];
    let of = want, ship = best(want);
    if (!ship) { of = 'guns'; ship = best('guns'); }
    if (!ship && !picks.length) { of = null; [ship] = free; }
    if (!ship) continue;
    picks.push({ ship, want: of, why: of === want ? why : null });
    hands -= fullHands(ship);
  }
  return picks;
}

/** What he says of it, to a player called by his name; or, with no `place`, of the fleet at large. */
export function adviceOn(campaign, place) {
  const tell = (says) => addressed([{ who: 'softy', says }], campaign.name)[0].says;
  if (!place) return tell('That’s all of us, {you}. Tap a ship, a captain or a sailor for a closer look.');
  const picks = picksFor(campaign, place), [first, ...rest] = picks, big = (s) => s.replace(/^./, (c) => c.toUpperCase());
  if (!first) return tell('We’ve nobody to sail anything, {you}.');
  const { ship, want, why } = first, said = [];
  if (campaign.fleet.length === 1) said.push(`It’s the ${ship.name} or swimming, {you}.${why ? ` Mind, ${why}.` : ''}`);
  else if (!want) said.push(`I’d take the ${ship.name}, {you}. Not that she’ll frighten anybody.`);
  else {
    const better = campaign.fleet.some((s) => GOOD_AT[want].of(s, Infinity) > GOOD_AT[want].of(ship, Infinity));
    said.push(`${OPENERS[place.length % OPENERS.length].replace('#', ship.name)} ${GOOD_AT[want].why(ship, better ? ' of any we can man' : '')}${why ? `, and ${why}` : ''}.`);
  }
  // A second for a reason of her own has it told; for the same, she's company.
  const own = rest.filter((p) => p.why && p.want !== want), same = rest.filter((p) => !own.includes(p)).map((p) => `the ${p.ship.name}`);
  for (const p of own) said.push(`${big(`the ${p.ship.name}`)} too: ${p.why}.`);
  if (same.length) said.push(`And ${same.join(' and ')} with her.`);
  // (The biggest of his ships may be just the wrong one: she'd never get in.)
  const deep = want === 'shoal' && campaign.fleet.find((s) => HULLS[s.hull].draught === 'deep');
  if (deep) said.push(`Not the ${deep.name}: she’d be aground by breakfast.`);
  else if (ship.hurt && campaign.fleet.length > 1 && !rest.length) said.push('Even knocked about as she is.');
  return tell(said.join(' '));
}
/** The places there's advice for, and the most letters of it there's room for (for `lab/campaign-check.mjs`). */
export const ADVISED = Object.keys(WANTS);
export const ADVICE_MOST = 215;
