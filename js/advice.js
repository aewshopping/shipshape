// Which ships the first mate would take to a battle of the campaign, and why: said at the head of the card table (`deckPage.js`), where there's a fleet to choose from
// and nothing else to go by. What's wanted at each place is set down here with the reason (`WANTS`), and the ships he names are the best he has for it of those he can man. No DOM.

import { ROCK, LAST, allSail, floatsAt, fullHands, inLair, leastHands, mostAt, mostHands } from './campaign.js';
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
  nile: [['shoal', 'it’s thin water on the side of the Mutine where her guns are gone'], ['guns', 'there’s a gunboat to keep quiet']],
  lycia: [['guns', 'we’ve two Frenchmen to keep off two fat Dutchmen']],
  crete: [['guns', 'there are two brigs, and only one of us']],
  cyclades: [['guns', 'there are three of them to see off before they’ve finished the cheese'], ['swift', 'somebody has to stop them running']],
  porte: [['guns', 'I never yet had a present from a Sultan without wanting a few guns handy']],
  sevastopol: [['hands', 'it’s boarding that’ll do it: I want that frigate, not the hole where she was'], ['guns', 'she’s friends about']],
  cyrene: [['hands', 'her people will want her back, and there’s a beach full of them']],
  ionian: [['swift', 'that prison ship won’t wait for us'], ['guns', 'she’ll not be by herself']],
  venice: [['shoal', 'it’s more mud than water in there'], ['shoal', 'two of us can come at them from both sides']],
  sirte: [['swift', 'when that much powder goes up, I want to be somewhere else']],
  tripoli: [['creep', 'we’re to tiptoe in and board, and ask questions afterwards']],
  malta: [['swift', 'we’ll be leaving in a hurry'], ['guns', 'there’s a frigate that won’t be pleased with us']],
  naples: [['hands', 'the Marie-Galante’s packed with soldiers'], ['guns', 'her guards will want keeping busy']],
  bon: [['guns', 'a galley’s best met with a broadside, and from the side'], ['swift', 'somebody must get round the end of their line'], ['guns', 'there are four of them']],
  genoa: [['swift', 'the sooner we’re under that bomb ship’s nose, the better'], ['guns', 'her friends will want talking to'], ['guns', 'there are a good few of them']],
  lisbon: [['hands', 'I want the Swiftsure back in one piece, and that means boarding'], ['guns', 'there are frigates nursing her'], ['guns', 'there are frigates nursing her']],
  [LAST]: [['guns', 'they’ve eight batteries in there'], ['swift', 'somebody has to nip in and fetch him'], ['guns', 'we’ll want everything we’ve got'], ['shells', 'those batteries have no roofs']],
};
/** ...at the Nile with the Armament still in it; against the Armament anywhere else; and against a patrol where he's been already. */
const LAIR_WANTS = [['swift', 'I’d like to be gone before they’ve all got their boots on'], ['hands', 'if we do take something, somebody has to sail her home']];
const ARMAMENT_WANTS = [['guns', 'it’s ships of the line we’ve to beat'], ...Array(3).fill(['guns', 'we’ll want everything we’ve got'])];
const PATROL_WANTS = [['guns', 'somebody’s moved in while we were out'], ['guns', 'there may be more of them than we think']];

/** How he puts it, a different way from one place to the next. */
const OPENERS = ['I’d take the #, {you}.', 'The # for this one, {you}.', 'This is a job for the #, {you}.'];

/** Where a ship left behind is a ship lost: every one that can be sailed at all, the best of them first. */
function everyone(campaign, place) {
  const most = mostAt(place, campaign), picks = [];
  let hands = campaign.hands;
  for (const ship of [...campaign.fleet].sort((a, b) => leastHands(a) - leastHands(b))) {
    if (picks.length >= most || leastHands(ship) > hands) continue;
    picks.push({ ship, want: null, why: null });
    hands -= leastHands(ship);
  }
  return picks.sort((a, b) => gunsIn(b.ship) - gunsIn(a.ship));
}

/** The ships he'd take to `place`, the chief of them first, each `{ ship, want, why }`: no more than there's room for, nor than he can man. */
export function picksFor(campaign, place) {
  if (allSail(place, campaign)) return everyone(campaign, place);
  const wants = inLair(place, campaign) ? LAIR_WANTS : campaign.meets(place) || place === ROCK ? ARMAMENT_WANTS : campaign.quiet(place) ? PATROL_WANTS : WANTS[place] ?? PATROL_WANTS, picks = [];
  let hands = campaign.hands;
  for (const [want, why] of wants.slice(0, mostAt(place, campaign))) {
    const free = campaign.fleet.filter((s) => floatsAt(s, place, campaign) && !picks.some((p) => p.ship === s) && hands >= (picks.length ? Math.ceil(fullHands(s) * 0.6) : leastHands(s)));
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
  if (allSail(place, campaign)) {
    const left = campaign.fleet.length - picks.length;
    return tell(`${left ? `All we’ve hands for, {you}, and that leaves ${left === 1 ? 'one' : left} the French will have` : 'All of us, {you}: whatever stays behind, the French will have'}. Share the sailors out thin. And it’s speed we want, not glory.`);
  }
  const { ship, want, why } = first, said = [];
  if (campaign.fleet.length === 1) said.push(`It’s the ${ship.name} or swimming, {you}.${why ? ` Mind, ${why}.` : ''}`);
  else if (!want) said.push(`I’d take the ${ship.name}, {you}. Not that she’ll frighten anybody.`);
  else {
    const better = campaign.fleet.some((s) => GOOD_AT[want].of(s, Infinity) > GOOD_AT[want].of(ship, Infinity));
    said.push(`${OPENERS[place.length % OPENERS.length].replace('#', ship.name)} ${GOOD_AT[want].why(ship, better ? ' of any we can man' : '')}${why ? `, and ${why}` : ''}.`);
  }
  // A second for a reason of her own has it told, if there's the room to; for the same, she's company.
  const lead = [...said], list = (of) => of.map((p) => `the ${p.ship.name}`).join(', ').replace(/, ([^,]*)$/, ' and $1'), fits = (add) => tell([...said, add].join(' ')).length <= ADVICE_MOST;
  const own = rest.filter((p, k) => p.why && p.want !== want && rest.findIndex((o) => o.want === p.want) === k), same = rest.filter((p) => !own.includes(p));
  for (const p of own) said.push(`${big(`the ${p.ship.name}`)} too: ${p.why}.`);
  if (same.length) said.push(`And ${list(same)} with her.`);
  if (rest.length && !fits('')) said.splice(0, said.length, ...lead, `And ${list(rest)} with her.`);
  // (The biggest of his ships may be just the wrong one: she'd never get in.)
  const deep = (want === 'shoal' || !floatsAt(ship, place, campaign)) && campaign.fleet.find((s) => !picks.some((p) => p.ship === s) && (!floatsAt(s, place, campaign) || HULLS[s.hull].draught === 'deep'));
  const last = deep ? `Not the ${deep.name}: she’d be aground by breakfast.` : ship.hurt && campaign.fleet.length > 1 && !rest.length ? 'Even knocked about as she is.' : '';
  if (last && fits(last)) said.push(last);
  return tell(said.join(' '));
}
/** The places there's advice for, and the most letters of it there's room for (for `lab/campaign-check.mjs`). */
export const ADVISED = Object.keys(WANTS);
export const ADVICE_MOST = 215;
