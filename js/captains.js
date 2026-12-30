// The campaign's captains: the player himself, and those who throw in with him as he goes, each good at something from the first
// (`SKILLS`, config.js) and at something more for every battle won in command. Only who they are; which of them has which ship is the
// campaign's to say (`Campaign.deck`, campaign.js), what they look like is crewArt.js's (`COATS`), and how a skill tells is up to the rule it touches.

import { SKILLS } from './config.js';

/** The player's own card, by its key: the name's his own, and so is the choice of what he's good at. */
export const YOU = 'you';

/**
 * The others, by key (kept in the campaigns saved): `name` (and one `short` enough for the front of a card, if that's too long for it), the `skill` each has when they join, the place in `PLACES` that's won when they do, and a word about
 * them for the back of the card. (No two of them have one skill to begin with, but for the last, so there's always a reason to have each.)
 */
export const CAPTAINS = Object.freeze({
  griet: { name: 'Griet van Dam', short: 'Van Dam', skill: 'canvas', place: 'lycia', tale: 'Sewed her first topsail at six, and has never thrown away a scrap of canvas.' },
  pike: { name: 'Nathaniel Pike', short: 'Pike', skill: 'cutlass', place: 'crete', tale: 'Had the Speedy before the French did. Has taken it personally.' },
  eleni: { name: 'Eleni Kanaris', short: 'Kanaris', skill: 'irons', place: 'cyclades', tale: 'A sponge diver from Kalymnos. Can put a hook through a porthole.' },
  kemal: { name: 'Kemal Reis', skill: 'oars', place: 'porte', tale: 'The Sultan’s best galley captain. The Sultan says he never heard of him.' },
  ivan: { name: 'Ivan Grekov', skill: 'ram', place: 'sevastopol', tale: 'Believes a ship has one gun, and that it’s the front.' },
  avery: { name: 'Tom Avery', skill: 'muskets', place: 'cyrene', tale: 'A poacher till the Navy caught him. Still walks very quietly.' },
  flint: { name: 'Josiah Flint', skill: 'guns', place: 'ionian', tale: 'Nelson’s old gunner. Says “What?” a great deal.' },
  zorzi: { name: 'Zorzi Contarini', short: 'Contarini', skill: 'helm', place: 'venice', tale: 'Learnt to steer on the Grand Canal, in the fog, with a wedding aboard.' },
  rahma: { name: 'Rahma al-Masri', short: 'al-Masri', skill: 'aim', place: 'tripoli', tale: 'Reckons the fall of a shot in her head, and is cross if it argues.' },
  matteo: { name: 'Fra Matteo Falzon', short: 'Fra Matteo', skill: 'holy', place: 'malta', tale: 'A Knight of Malta. Prays with one hand, and hammers with the other.' },
  carmela: { name: 'Carmela Esposito', short: 'Esposito', skill: 'bones', place: 'naples', tale: 'A surgeon who got tired of waiting for the ship to come to her.' },
  tarrant: { name: 'Jack Tarrant', skill: 'pumps', place: 'bon', tale: 'Sunk four times, and only ever got his boots wet.' },
  jordi: { name: 'Jordi Puig', skill: 'wind', place: 'barcelona', tale: 'A smuggler. Has never been caught, nor explained how.' },
  hawke: { name: 'Eleanor Hawke', short: 'Hawke', skill: 'guns', place: 'lisbon', tale: 'Went to sea as Edward. By the time they noticed, she had the ship.' },
});

/** The one who joins for winning a place, or null. */
export const captainAt = (place) => Object.keys(CAPTAINS).find((k) => CAPTAINS[k].place === place) ?? null;
/** One of them as the campaign keeps its men (`Campaign.men`). */
export const joining = (key) => ({ name: CAPTAINS[key].name, captain: true, key, skills: [CAPTAINS[key].skill] });
/** Whether a man of the campaign's has a card of his own. */
export const carded = (m) => !!m.key;
/** A list of skills as it may be trusted, from a campaign saved: only those there are, and none twice. */
export const skillsOf = (list) => (Array.isArray(list) ? [...new Set(list)].filter((k) => SKILLS[k]) : []);

/** What a captain learns for a battle won, by a throw of the dice (`roll`): the skill, any he hasn't got as likely as another, or null if there are none left. */
export function learn(captain, roll) {
  const left = Object.keys(SKILLS).filter((k) => !captain.skills.includes(k));
  if (!left.length) return null;
  const skill = left[Math.floor(roll() * left.length)];
  captain.skills = [...captain.skills, skill];
  return skill;
}
