// What's said to the player in the campaign, and when: the bad news on the beach, what's to be found at each place as he comes to it,
// the taunts of the French admiral, and how it all comes out. Only the words, and which are due: `speaker.js` shows them and game.js asks. Every place's words must be
// true of what's there (`PLACES`, campaign.js), and nothing's told twice (`Campaign.told`).
//
// The player only ever listens (the owner's choice, so nobody need pretend to be somebody else): never give him words, or say what he
// feels, does or looks like, or he or she. He's "Admiral" to all of them.

import { LAST, PAUSE, ROCK } from './campaign.js';

/** Lines all said by one of them. */
const said = (who, ...lines) => lines.map((says) => ({ who, says }));
const softy = (...lines) => said('softy', ...lines);

/** On the beach, at the very beginning. */
export const BEACH = softy(
  'Admiral! There you are. It’s Thomas Softy, your old first mate. No, please, don’t get up.',
  'I’m sorry to spoil your retirement. I’ve been four days rowing here, and it isn’t with good news.',
  'Nelson caught the French at the Nile, and lost. He’s a prisoner, and so are most of his men, shut up in the holds of French ships.',
  'Now their Armament makes for Gibraltar. Once they have the Rock, there’s nothing left between them and England.',
  'The Admiralty has nobody else to ask, Admiral. So it’s asking you.',
  'As for a fleet, there’s my boat. But there are ships all the way from here to Gibraltar, for anybody with the nerve to take them.',
  'I’ll hold her steady. Mind the wet bit.',
);

/** What's told at each place the first time he comes to it to fight. */
const PLACES_TOLD = {
  lycia: softy(
    'Two Dutchmen, a trawler and a whaler. And two Frenchmen in a rowing boat, helping themselves to the catch.',
    'The Dutch take no side, and they give up to the first man aboard. Take either and we’ll have a proper deck under us.',
    'Row up close, tap the trumpet and order Grapple. When the ropes hold, order Board. I’ll be right behind you.',
  ),
  crete: softy(
    'Three Dutch traders, two trawlers and a fluyt, and one French picket boat to see they behave.',
    'They take no side: they’ll sail with the first man aboard. Grapple from the trumpet, and when the ropes hold, Board.',
    'The French boat has two men in it. So has ours. I make that a fair fight, and I don’t care for those.',
  ),
  nile: softy(
    'The Armament has gone and left the Mutine behind. A brig, short of a mast and most of one broadside, and she can’t leave her anchor.',
    'Two dozen of Nelson’s men are locked up below. Take her whole if you can, Admiral. If she sinks, they go with her.',
    'There’s a gunboat with her that can move. It’ll have views about all this.',
  ),
  cyclades: softy(
    'That’s a French gunboat, going through a Dutch merchantman’s papers. And her cheese.',
    'Its guns all point ahead, so keep off its bow. There’s a fluyt and a trawler here for whoever wins the argument.',
  ),
  porte: [
    ...said('bey',
      'Welcome to the Sultan’s waters, Admiral. The French think we’ve not decided whose side we are on.',
      'The Bonne Mère, the fat one, has forty Englishmen aboard. I would not sink her, if I were you.',
      'My gunners will help. They take no orders from you, but they have been hoping for this all week.'),
    ...softy('Forty hands, Admiral. I could do with a sit down.'),
  ],
  sevastopol: softy(
    'The Sérieuse, a frigate, hiding up here to mend. Two masts out of her, half her crew ashore, and hardly a gun left in her port side.',
    'She can’t leave her anchor, so come at her from the side that can’t answer. There’s only a gunboat to object.',
  ),
  cyrene: softy(
    'The Alouette has stopped for water, and sent half her people off with buckets. That leaves ten men in a sloop of war.',
    'She won’t shift while they’re gone. If we’re quick, they’ll come back to a beach and no ship.',
  ),
  ionian: softy(
    'The Hasard is seeing a prison ship to Venice: the Espérance, with thirty of Nelson’s men battened down.',
    'She’ll run while the brig keeps us busy. Shoot at her sails if you must, Admiral, but not at her hull. They’re in it.',
  ),
  venice: softy(
    'The Bucentaure, a galley. That’s forty of our own men chained to her oars, poor souls.',
    'Her guns are all in her bow, and so are the gunboat’s with her. Stay off to one side, then board. They’ll be glad to see us.',
  ),
  sirte: softy(
    'It’s black as a boot, and there are shoals all about us.',
    'A sloop and a gunboat are out there, waiting for some Dutchman to run aground. Let’s not do it for him.',
  ),
  tripoli: softy(
    'Tripoli. The Pasha’s taken French money, and six batteries’ worth of French gunners. Only a dozen men to each, though.',
    'Fifty of Nelson’s men are in the castle. Win the harbour and they’re free.',
    'There’s a gunboat too, and a pair of Dutchmen, if you’d sooner not argue with a castle.',
  ),
  malta: softy(
    'Malta, Admiral. The Maltese have had the French shut up in there for months, and they’re down to eating the mules.',
    'Nine men to a battery, and thin ones. But it’s still six batteries, and one narrow way in.',
    'The Carthage is inside, a frigate with half a crew. If she could be tempted out, I’d tempt her.',
  ),
  naples: softy(
    'That’s the Marie-Galante between the two brigs, bringing soldiers to the Armament.',
    'She’s got no guns to speak of, but she’s packed to the rails. Board her with plenty, or not at all.',
  ),
  bon: softy(
    'Everybody has to pass here, and the French know it. That’s a galley, a brig and a gunboat, lying in wait.',
    'Thirty of Nelson’s men are pulling the galley’s oars. I dare say they’d row slower if they knew it was us.',
  ),
  genoa: softy(
    'See the squat one? That’s the Foudre, a bomb ship. She lobs shells clean over everything, and they don’t half make a hole in the day.',
    'She can’t drop one close under her own nose, though. The nearer we are to her, the safer. I can’t believe I’m saying it.',
  ),
  barcelona: softy(
    'The Providence, bound for Toulon with fifty prisoners. A frigate, a brig and a sloop to see she gets there.',
    'It’s blowing hard, so mind which way we’re pointing. If she gets off the map she’s gone, and so are they.',
  ),
  balearics: softy(
    'Four of them, creeping along with hardly a light: a frigate, a brig, a sloop and a gunboat.',
    'I don’t think they’ve seen us. I can barely see me.',
  ),
  barbary: softy(
    'The Alceste, a frigate, with a brig and a galley. And that’s thirty-six Englishmen at the galley’s oars.',
    'One more like this and we’ll need a bigger anchorage. If we have the hands, take them all.',
  ),
  lisbon: softy(
    'Look, Admiral. That’s the Swiftsure! She’s one of ours. They took her at the Nile, and they’re limping her home to Brest.',
    'Two masts gone and her starboard side half empty, but she’s a ship of the line. And there are sixty of her own people below.',
    'Two frigates and a brig have charge of her. I’d dearly like her back.',
  ),
};
/** Toulon, before Nelson's there and once he is. */
const TOULON = {
  early: softy(
    'Toulon. The whole French navy gets its rope and biscuits here. Eight batteries, and a ship of the line to mind them.',
    'Nobody’s ever come in here uninvited and enjoyed it. But there’s no law says we have to win, Admiral. We can always leave.',
  ),
  late: softy(
    'He’s in there, Admiral. Behind eight batteries and whatever they’ve got that still floats.',
    'We started this in a rowing boat. I’ve stopped telling people what can’t be done.',
  ),
};
/** A patrol, moved in where he's been: the first time he meets one, and after that a word or two, till there are no more of them. */
const PATROLS_TOLD = [
  softy('We leave a place for five minutes, and there’s a French patrol in it. Well, that’s more ships for us, Admiral.'),
  softy('Another patrol. They do keep bringing us things.'),
  softy('Company, Admiral. Not much of it.'),
  softy('More French. I’d hoped to have breakfast first.'),
  softy('They’ve been back, then. So have we.'),
];
/** The Armament: come up with at sea, the first time and the next, and at the Rock. */
const ARMAMENT_TOLD = {
  sea: [
    ...said('bouillabaisse', 'What is this in front of my Armament? A regatta?', 'I am Bouillabaisse. I have beaten Nelson, and I am busy. You will move, or I shall go over you.'),
    ...softy('That’s all of them, Admiral. Three of the line. If it’s too much for us, sail off any edge of the map and we’re clear.'),
  ],
  again: said('bouillabaisse', 'You again? I begin to think you have nowhere else to be.'),
  rock: [
    ...said('bouillabaisse', 'So! It is you who has my Rock. They told me England had run out of admirals.', 'Haul down that flag, and you may go home to your beach. Nothing to say? How very English.', 'Then I shall take it before lunch.'),
    ...softy('They have to come in under our batteries, Admiral. Let them come to us.'),
  ],
};

/**
 * What's to be said as the battle at `place` is about to begin, by the `terms` it's fought on (`battleAt`): `{ key, lines }`, the key to be marked as told in the campaign, or null, if it's all been said.
 */
export function briefing(campaign, place, terms) {
  const fresh = (key, lines) => (lines && !campaign.told.includes(key) ? { key, lines } : null);
  if (terms.met) return fresh(...(place === ROCK ? ['rock', ARMAMENT_TOLD.rock] : campaign.told.includes('sea') ? ['again', ARMAMENT_TOLD.again] : ['sea', ARMAMENT_TOLD.sea]));
  if (terms.patrol) return PATROLS_TOLD.map((lines, n) => fresh(`patrol ${n}`, lines)).find(Boolean) ?? null;
  if (place === LAST) return campaign.beaten ? fresh('nelson', TOULON.late) : fresh(LAST, TOULON.early);
  return fresh(place, PLACES_TOLD[place]);
}

/** What's to be said over the campaign's chart, the first of them that's due (`when`) and hasn't been. */
const CHART_TOLD = [
  { key: 'free', when: (c) => c.over, lines: [
    ...said('nelson', 'So you’re the one. They told me a rowing boat, and I took it for a joke.', 'The Armament beaten, and now Toulon. You’ve left me nothing to do, Admiral, and I never was so glad of it.',
      'I’d give you my right hand, but I left it in Tenerife. You’ll have to take my word: England is safe.'),
    ...softy('Shall I bring the boat round, Admiral? I expect your beach is where we left it.')] },
  { key: 'lost', when: (c) => c.lost, lines: [
    ...said('bouillabaisse', 'Gibraltar is mine, and England is next. You were very nearly a nuisance.', 'Do go back to your beach. It suited you.'),
    ...softy('We could always start again, Admiral. I’ve still got the boat.')] },
  { key: 'chart', when: () => true, lines: softy(
    'This is the chart, Admiral, and that’s us at Cyprus, off in the corner. The gold places are as far as we can get in a turn.',
    `The Armament’s mending at the Nile, and there it stays for ${['no', 'one', 'two', 'three', 'four', 'five'][PAUSE]} turns. Then it’s off to Gibraltar, and nobody knows by what road.`,
    'We must be there first. But there’s no use being first in a rowing boat, so we’d best pick up a fleet on the way.',
    'I’d begin with the Lycian Shore or Crete. Small pickings. But then, so are we.') },
  { key: 'gibraltar', when: (c) => c.at === ROCK && !c.beaten, lines: [
    ...said('governor', 'Welcome to Gibraltar, Admiral. I was expecting the French. I can’t tell you what a pleasure it is to be wrong.',
      'The batteries are yours, and my dockyard will see to your ships. When you’re ready, we’ll wait for them together.',
      'I’ve had the good silver buried. Purely as a precaution.')] },
  { key: 'beaten', when: (c) => c.beaten, lines: [
    ...softy('We’ve beaten them, Admiral. The whole Armament. I had to sit down for a minute.', 'And there’s word of Nelson! They’ve taken him to Toulon and locked him up behind every gun they’ve got left.', 'I’ll tell the others, shall I? They’ll only ask where we’re going.')] },
  { key: 'beaten off', when: (c) => c.news?.outcome === 'lost', lines: softy(
    'Well. We’re alive, and I’ve known days I couldn’t say that.', 'There’s always a boat to be had on some beach, Admiral. We’ve done it before with less. No, that’s not true. With the same.') },
  { key: 'sailed', when: (c) => !c.beaten && c.turn > PAUSE, lines: softy(
    'The Armament’s out, Admiral. It moves when we do, a place a turn, and it isn’t saying which way it’ll go.', 'If it’s going to be somewhere next turn, you’ll be told so, tap by tap. I’d have a look before we sail into it.') },
  { key: 'fleet', when: (c) => c.fleet.some((s) => s.hull !== 'rowboat'), lines: softy(
    'We’ve a ship! A real one, with an inside.', 'Tap Fleet to see what we have. You choose who sails to the next fight, and how many hands go in each.') },
  { key: 'freed', when: (c) => c.news?.freed > 0, lines: softy(
    'Nelson’s men, Admiral, straight out of the hold and asking for work.', 'There are more of them below in every Frenchman afloat. But we only get them if we take the ship, not if we sink her.') },
  { key: 'hurt', when: (c) => c.mendable, lines: softy(
    'We’ve lost guns or masts, and they won’t grow back. Repair will see to every ship we have, but it costs us a turn.') },
];
/** What's to be said over the chart now, as `briefing` has it. */
export const newsTold = (campaign) => CHART_TOLD.find(({ key, when }) => !campaign.told.includes(key) && when(campaign)) ?? null;

/** Everything there is to be said, for `lab/campaign-check.mjs`: each lot of lines by its key. */
export const ALL_TOLD = { beach: BEACH, ...PLACES_TOLD, ...TOULON, ...ARMAMENT_TOLD, ...Object.fromEntries(PATROLS_TOLD.map((l, n) => [`patrol ${n}`, l])), ...Object.fromEntries(CHART_TOLD.map(({ key, lines }) => [`chart: ${key}`, lines])) };
