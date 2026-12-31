// The campaign's captains: the player himself, and those who throw in with him as he goes. Each is good at two things and never any more (the owner's), and each of the two may be brought on from
// the first level to the third (`SKILLS`, config.js), a level for a battle won, as the player chooses. Only who they are; where each joins him is the place's to say (`joins` in `PLACES`, campaign.js), which of them has which ship the
// campaign's (`Campaign.deck`), what they look like crewArt.js's (`COATS`), and how a skill tells is up to the rule it touches.

import { SKILLS, SKILL_LEVELS } from './config.js';

/** The player's own card, by its key: the name's his own, and so is the choice of what he's good at. */
export const YOU = 'you';
/** How many things a captain's good at, and how good at one he can be. */
export const SKILLS_EACH = 2;
export const LEVEL_MOST = SKILL_LEVELS.length;

/**
 * The others, by key (kept in the campaigns saved): `name` (and one `short` enough for the front of a card, if that's too long for it), the two `skills` each has and how good at them they are when they join (those met further west know their
 * business better), and a word about them for the back of the card. One who's at no place in `PLACES` is still waiting for a story to come aboard by.
 */
export const CAPTAINS = Object.freeze({
  griet: { name: 'Griet van Dam', short: 'Van Dam', skills: { canvas: 1, wind: 1 }, tale: 'Sewed her first topsail at six, and has never thrown away a scrap of canvas.' },
  pike: { name: 'Nathaniel Pike', short: 'Pike', skills: { cutlass: 1, muskets: 1 }, tale: 'Had the Speedy before the French did. Has taken it personally.' },
  eleni: { name: 'Eleni Kanaris', short: 'Kanaris', skills: { irons: 1, cutlass: 1 }, tale: 'A sponge diver from Kalymnos. Can put a hook through a porthole.' },
  kemal: { name: 'Kemal Reis', skills: { oars: 1, ram: 1 }, tale: 'The Sultan’s best galley captain. The Sultan says he never heard of him.' },
  ivan: { name: 'Ivan Grekov', skills: { ram: 1, holy: 1 }, tale: 'Believes a ship has one gun, and that it’s the front.' },
  avery: { name: 'Tom Avery', skills: { muskets: 1, aim: 1 }, tale: 'A poacher till the Navy caught him. Still walks very quietly.' },
  flint: { name: 'Josiah Flint', skills: { guns: 1, aim: 1 }, tale: 'Nelson’s old gunner. Says “What?” a great deal.' },
  zorzi: { name: 'Zorzi Contarini', short: 'Contarini', skills: { helm: 1, oars: 1 }, tale: 'Learnt to steer on the Grand Canal, in the fog, with a wedding aboard.' },
  rahma: { name: 'Rahma al-Masri', short: 'al-Masri', skills: { aim: 2, helm: 1 }, tale: 'Reckons the fall of a shot in her head, and is cross if it argues.' },
  matteo: { name: 'Fra Matteo Falzon', short: 'Fra Matteo', skills: { holy: 2, bones: 1 }, tale: 'A Knight of Malta. Prays with one hand, and hammers with the other.' },
  carmela: { name: 'Carmela Esposito', short: 'Esposito', skills: { bones: 2, pumps: 1 }, tale: 'A surgeon who got tired of waiting for the ship to come to her.' },
  tarrant: { name: 'Jack Tarrant', skills: { pumps: 2, canvas: 1 }, tale: 'Sunk four times, and only ever got his boots wet.' },
  jordi: { name: 'Jordi Puig', skills: { wind: 2, helm: 1 }, tale: 'A smuggler. Has never been caught, nor explained how.' },
  hawke: { name: 'Eleanor Hawke', short: 'Hawke', skills: { guns: 2, wind: 2 }, tale: 'Went to sea as Edward. By the time they noticed, she had the ship.' },
});

/** One of them as the campaign keeps its men (`Campaign.men`). */
export const joining = (key) => ({ name: CAPTAINS[key].name, captain: true, key, skills: { ...CAPTAINS[key].skills } });
/** Whether a man of the campaign's has a card of his own. */
export const carded = (m) => !!m.key;

/**
 * What a captain's good at, as it may be trusted, from a campaign saved: two of the skills there are, each at a level there is. From one kept as it was when they were only a list, and might be any number, he keeps
 * the first two; and short of two, he's given what he has to begin with, or, the player, whatever comes first.
 */
export function skillsOf(saved, key) {
  const had = Array.isArray(saved) ? saved.map((k) => [k, 1]) : Object.entries(saved ?? {}), out = {};
  for (const [k, level] of [...had, ...Object.entries(CAPTAINS[key]?.skills ?? {}), ['wind', 1], ['guns', 1]]) {
    if (SKILLS[k] && !(k in out) && Object.keys(out).length < SKILLS_EACH) out[k] = Math.max(1, Math.min(LEVEL_MOST, Math.round(level) || 1));
  }
  return out;
}

/** The things a captain might yet be better at. */
export const raisable = (m) => Object.keys(m.skills).filter((k) => m.skills[k] < LEVEL_MOST);
