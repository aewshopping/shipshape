// The challenge battles: every battle of the campaign to be fought by itself, whenever he likes, with nothing won or lost by it. Each is the campaign's own (its place, what wins it, all that's staged there), and
// it's fought from a campaign made up for it (`trialOf`), just as far on as he'd be, with a ship of every kind to choose from and every captain there is. The one he's really in is never touched. Only the
// rules of it, with nothing of the page's (challengePage.js).

import { COMES, Campaign, FIRST, HAVEN, LAST, MATE, PAUSE, PLACES, ROCK, START, STRAIT, WAYS, beyond, mostAt, roadOf, turnsTo } from './campaign.js';
import { CAPTAINS, LEVEL_MOST, YOU, joining, skillsOf } from './captains.js';
import { designOf, fit } from './shipyard.js';

/** The Armament met at sea on its way: a challenge that's no place's own battle, but fought at one. */
export const AT_SEA = 'sea';
const SEA_AT = 'malta';
/** The Nile once it's sailed from there, and left only a brig behind: as he finds the place if he's slow about it. */
export const LATE = 'mutine';

/** The ship of each kind he has to choose from, by name: none that's anybody else's anywhere on the voyage. The sloop is the very one he begins with. */
const NAMES = { line: 'Vanguard', frigate: 'Indefatigable', brig: 'Cruizer', sloop: FIRST.name, galley: 'Charles Galley', gunboat: 'Plumper', bomb: 'Vesuvius', rowboat: 'Jolly Boat', trawler: 'Good Intent', whaler: 'Truelove', fluyt: 'Warley' };
/** Who has the ships as they're first laid out: himself, and then the first of these who'll do. */
const FIRST_MEN = ['pike', 'griet', 'flint', 'kemal', 'matteo', 'zorzi', 'eleni'];
/** The places past the narrows, where he may have a ship of the line: none before them (the owner's). */
const BEYOND = [ROCK, LAST, 'lisbon'];

/**
 * The challenges, in about the order he'd come to them: the `key` of each (its place's, but for `AT_SEA`), and the ships as they're first laid out for him (`hand`), about what he'd have by then. He may change them for any others.
 */
export const CHALLENGES = [
  ['cyprus', 'sloop'], ['nile', 'brig', 'sloop'], [LATE, 'brig', 'sloop'], ['lycia', 'sloop'], ['crete', 'sloop'], ['cyclades', 'brig', 'sloop'], ['cyrene', 'brig'], ['porte', 'brig'], ['sevastopol', 'brig', 'sloop'], ['ionian', 'brig', 'sloop'], ['sirte', 'brig'], ['venice', 'galley', 'gunboat'], ['tripoli', 'brig'],
  ['malta', 'brig', 'galley'], [AT_SEA, 'frigate', 'brig', 'galley', 'sloop'], ['naples', 'frigate', 'brig'], ['bon', 'frigate', 'brig', 'galley'], ['genoa', 'frigate', 'brig', 'sloop'], [STRAIT, 'frigate', 'brig', 'galley', 'bomb', 'sloop', 'gunboat', 'fluyt'],
  ['lisbon', 'frigate', 'brig', 'galley'], [ROCK, 'line', 'frigate', 'brig', 'galley'], [LAST, 'line', 'frigate', 'brig', 'bomb'],
].map(([key, ...hand]) => ({ key, place: { [AT_SEA]: SEA_AT, [LATE]: HAVEN }[key] ?? key, hand }));

/** What a challenge is called. */
export const challengeName = ({ key, place }) => (key === AT_SEA ? 'The Armament at sea' : key === LATE ? 'The Nile, once they’ve sailed' : PLACES[place].name);

/** The place next to this one that he'd come by, on the shortest road from where he begins (but not by `foe`, where the Armament's coming from). */
const from = (place, foe = null) => WAYS.map((w) => beyond(w, place)).filter((p) => p && p !== foe).sort((a, b) => turnsTo(START, a) - turnsTo(START, b))[0];

/**
 * A campaign made up for one of the challenges: he lies next door to it, never having been there, with the Armament out of the way (or about to be met, where that's the battle), and all his cards, a few of them laid. `name` is the player's, and `skills`
 * the keys of what he's good at, if he's chosen them; as good at them as a captain would be who had come so far (a level for every three turns). Whoever joins him for winning a place isn't to be had there: that's
 * where they are. Of sailors he has only a full crew for each of the ships laid out (the owner's: they're to be scarce), to share among any others as he likes. It's never kept, nor settled (`trial`).
 */
export function trialOf({ key, place, hand }, { name = null, skills } = {}, seed = 1 + Math.floor(Math.random() * 99999)) {
  const road = roadOf(seed).places, met = [AT_SEA, ROCK, HAVEN].includes(key), first = key === START, level = Math.min(LEVEL_MOST, 1 + Math.floor(turnsTo(START, place) / 3));
  const at = first ? START : from(place, key === AT_SEA ? road[road.indexOf(place) - 1] : null);
  const turn = key === AT_SEA ? PAUSE + road.indexOf(place) - 1 : key === ROCK ? COMES - 1 : first ? 0 : turnsTo(START, place) - 1;
  const fleet = Object.entries(NAMES).filter(([hull]) => hull !== 'line' || BEYOND.includes(key)).map(([hull, s]) => (hull === FIRST.hull ? { ...FIRST, hands: 0 } : { ...fit(designOf(hull)), name: s, hands: 0 }));
  const others = Object.keys(CAPTAINS).filter((k) => k !== PLACES[place].joins?.who), own = skillsOf(skills, YOU);
  const dealt = hand.map((hull) => fleet.find((s) => s.hull === hull)), sailors = dealt.reduce((n, s) => n + s.crew, 0) - Math.min(hand.length, 1 + FIRST_MEN.length) - 1; // (each of them has a captain, and the first mate's another hand)
  const men = [{ captain: true, admiral: true, key: YOU, skills: Object.fromEntries(Object.keys(own).map((k) => [k, level])) }, { name: MATE, mate: true }, ...others.map(joining), ...Array.from({ length: sailors }, () => ({}))];
  const c = new Campaign({ seed, name, log: first ? [START] : [START, at], won: first ? [] : [START], turn, beaten: !met && !first, fleet: [...dealt, ...(key === STRAIT ? [] : fleet.filter((s) => !dealt.includes(s)))], men, told: ['beach', 'chart'], deck: [] }); // (at the narrows, where a ship left ashore is one lost, those are all he has)
  c.trial = true;
  const posted = [YOU, ...FIRST_MEN.filter((k) => others.includes(k))];
  c.fitTo(mostAt(place, c), place);
  hand.slice(0, mostAt(place, c)).forEach((hull, k) => {
    c.post(c.captains.find((m) => m.key === posted[k]), k); // (first, or she'd be crewed a hand short)
    c.lay(c.fleet.find((s) => s.hull === hull), k);
  });
  return c;
}

/** What to call the ships there are for a trial (for `lab/campaign-check.mjs`): every kind that sails, and nobody else's names. */
export const TRIAL_SHIPS = NAMES;
