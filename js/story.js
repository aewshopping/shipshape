// What's said to the player in the campaign, and when: the bad news on the beach, what's to be found at each place as he comes to it,
// the taunts of the French admiral, and how it all comes out. Only the words, and which are due: `speaker.js` shows them and game.js asks. Every place's words must be
// true of what's there (`PLACES`, campaign.js), and nothing's told twice (`Campaign.told`).
//
// The player only ever listens (the owner's choice, so nobody need pretend to be somebody else): never give him words, or say what he
// feels, does or looks like, or he or she. He's "Admiral" to all of them.

import { LAST, PAUSE, ROCK, START } from './campaign.js';

/** Lines all said by one of them. */
const said = (who, ...lines) => lines.map((says) => ({ who, says }));
const softy = (...lines) => said('softy', ...lines);

/** On the beach, at the very beginning. */
export const BEACH = softy(
  'Admiral! There you are. It’s Thomas Softy, your old first mate. No, please, don’t get up.',
  'I’m sorry to spoil your retirement, and with bad news too.',
  'Nelson caught the French at the Nile, and lost. He’s a prisoner, and so are most of his men, shut up in the holds of French ships.',
  'Now their Armament makes for Gibraltar. Once they have the Rock, there’s nothing left between them and England.',
  'The Admiralty has nobody else to ask, Admiral. So it’s asking you.',
  'A few of us got away in the Kestrel. She’s only a sloop, but there’s nothing her size to touch her. She’s lying round the point.',
  'There’s one other thing. We were followed.',
  'I’ll hold the boat steady. Mind the wet bit.',
);

/** What's told at each place the first time he comes to it to fight. */
const PLACES_TOLD = {
  [START]: softy(
    'That’s her, Admiral. The Colibri. She’s been behind us since the Nile, and I’ve had enough of looking at her.',
    'She’s a gun short of us on each side, near enough, and her people can’t agree which end is the front.',
    'Drag the gold ring to lay our course, then Set Sail. Get her square on our side, and the guns will see to themselves.',
  ),
  lycia: softy(
    'Two Dutch merchantmen, Admiral, and a French sloop and a gunboat that want whatever’s in them.',
    'There’s a brig in it for whoever sees them clear, their master says. He cried a bit when he said it.',
    'They’ll sail themselves, and make for the open sea. All we need do is get in the way.',
  ),
  crete: softy(
    'Two brigs under French colours. Only one of them isn’t French, Admiral. That’s the Speedy! They took her at the Nile.',
    'They’ve still got her own people aboard to work her, with a few soldiers to keep them at it. I wouldn’t like to be the soldiers.',
    'Let’s not get between the pair of them just yet. And I’d go easy on the Speedy.',
  ),
  nile: softy(
    'The Armament has gone and left the Mutine behind. A brig, short of a mast and most of one broadside, and she can’t leave her anchor.',
    'Two dozen of Nelson’s men are locked up below. I’d like them back, Admiral, and I’m not fussy what becomes of the brig.',
    'There’s a gunboat with her that can move. It’ll have views about all this.',
  ),
  cyclades: softy(
    'A French gunboat and a sloop, going through a Dutch merchantman’s papers. And her cheese.',
    'The gunboat’s guns all point ahead, so keep off its bow. There’s a fluyt and a trawler here for whoever wins the argument.',
  ),
  porte: [
    ...said('bey',
      'Welcome, Admiral. The Sultan has heard about you and your little ship. He laughed for some time.',
      'He has no love for the French, and no wish to say so out loud. So here is the Yildiz, his best galley. Nobody gave her to you.',
      'Her people will serve you well. Take her out to sea, off the edge of the chart, and she is yours.'),
    ...softy('He’s giving us a galley, Admiral. I’ve looked for the catch, and I can’t find it.'),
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
    'A brig and a sloop, seeing a prison ship to Venice: the Espérance, with thirty of Nelson’s men battened down.',
    'She’ll run while the others keep us busy. Fire away, Admiral. If she goes down, I’ve ten good swimmers told off to fetch them.',
  ),
  venice: softy(
    'The Bucentaure, a galley. That’s forty of our own men chained to her oars, poor souls.',
    'Her guns are all in her bow, and so are the gunboat’s with her. Stay off to one side, then board. They’ll be glad to see us.',
  ),
  sirte: softy(
    'It’s black as a boot, and there are shoals all about us.',
    'A brig, a sloop and a gunboat are out there, waiting for some Dutchman to run aground. Let’s not do it for him.',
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
    'We started this with one sloop. I’ve stopped telling people what can’t be done.',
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
  if (terms.play) return { key: place, lines: PLACES_TOLD[place] }; // (it's a story, and it's all told again if it's to be fought again)
  if (place === LAST) return campaign.beaten ? fresh('nelson', TOULON.late) : fresh(LAST, TOULON.early);
  return fresh(place, PLACES_TOLD[place]);
}

/** What's said as a battle goes on, by the `key` of the cue it goes with (`play` in `PLACES`): every time it's fought. */
const CUES_TOLD = {
  signal: softy('Somebody’s waving a shirt out of the Speedy’s hatch. It’s nowhere near clean enough for a flag of truce. I think it’s a signal.', 'A bit longer, Admiral. They’re up to something.'),
  rising: softy('There they go! The soldiers are over the side, and the Speedy’s ours again!', 'She’ll take her orders from you now, Admiral. That’s two brigs’ worth of trouble for the other one.'),
  ambush: [
    ...softy('Found the catch. Sails to the west, Admiral, two of them, and they’re French!', 'We can run for the open sea with her, or stand and fight. Or get back under the Sultan’s guns, up by the point.'),
    ...said('bey', 'My gunners take no orders from you, Admiral. But if a Frenchman should sail in front of them, accidents happen.'),
  ],
};
/** The first time the French don't know he's there, and the first time they find out. */
export const UNSEEN = softy('They don’t know we’re here, Admiral. The dashed line is as far as they can see. Outside it, they’ll carry on with whatever they’re up to.', 'So we can choose our moment. But fire a gun, and they’ll hear it wherever they are.');
export const SEEN = softy('That’s done it. They’ve seen us, Admiral.');
/** ...and what's to be said then. */
export const cueTold = (key) => CUES_TOLD[key] ?? null;

/** Softy on each captain (captains.js), as they sign on. */
const CAPTAINS_TOLD = {
  griet: softy('The convoy’s mate wants to come too. Griet van Dam. She’s been looking at our sails, and she sighed.'),
  pike: softy('The Speedy’s captain has asked to stay, Admiral. Mr Pike. He’s already sharpening something.'),
  eleni: softy('A sponge diver’s come aboard, name of Kanaris. She threw a hook across the harbour for a bet. I owe her a shilling.'),
  kemal: softy('Kemal Reis came with the galley, and says he’ll stay with it. He officially isn’t here.'),
  ivan: softy('There’s a Mr Grekov asking for a command. I said, what sort of ship? He said, a hard one.'),
  avery: softy('We’ve a new captain, Admiral. Tom Avery. I didn’t hear him come in. Nobody did.'),
  flint: softy('Old Josiah Flint was in the prison ship! Nelson’s own gunner. Do speak up when you talk to him.'),
  zorzi: softy('A Signor Contarini wishes to serve, Admiral. He steers beautifully. He sings while he does it, mind.'),
  rahma: softy('Rahma al-Masri’s joined us. She told me where my hat would land before the wind took it.'),
  matteo: softy('One of the Knights has come aboard, Admiral. Fra Matteo. He’s blessed the ship, and re-nailed most of it.'),
  carmela: softy('We’ve a surgeon who wants a ship of her own. Esposito. She says my knee is a disgrace.'),
  tarrant: softy('Jack Tarrant’s signed on. He’s been sunk four times. I asked if that was a recommendation.'),
  jordi: softy('A Mr Puig would like to join us. He won’t say what he does. He’s never been late, whatever the wind.'),
  hawke: softy('Captain Hawke was below in the Swiftsure! Good. I’ve seen her guns fire twice while the other fellow’s yawned.'),
};

/** What's to be said over the campaign's chart, the first of them that's due (`when`) and hasn't been. */
const CHART_TOLD = [
  { key: 'free', when: (c) => c.over, lines: [
    ...said('nelson', 'So you’re the one. They told me it was done with one sloop to begin with, and I took it for a joke.', 'The Armament beaten, and now Toulon. You’ve left me nothing to do, Admiral, and I never was so glad of it.',
      'I’d give you my right hand, but I left it in Tenerife. You’ll have to take my word: England is safe.'),
    ...softy('Shall I bring the boat round, Admiral? I expect your beach is where we left it.')] },
  { key: 'lost', when: (c) => c.lost, lines: [
    ...said('bouillabaisse', 'Gibraltar is mine, and England is next. You were very nearly a nuisance.', 'Do go back to your beach. It suited you.'),
    ...softy('We could always start again, Admiral. I’ve still got the boat.')] },
  { key: 'thanks', when: (c) => c.news?.joined?.includes('Halcyon'), lines: softy(
    'The Dutchmen are clear, and their master’s as good as his word. The Halcyon’s ours, crew and all.', 'He’s stopped crying. Now I’ve started.') },
  { key: 'galley', when: (c) => c.fleet.some((s) => s.name === 'Yildiz'), lines: softy(
    'She’s ours, Admiral, and nobody gave her to us. I’ve written that down in case anybody asks.', 'Her guns all point ahead. So does everybody’s breakfast, the way she goes.') },
  { key: 'chart', when: (c) => !c.opening, lines: softy(
    'This is the chart, Admiral, and that’s us at Cyprus, off in the corner. The gold places are as far as we can get in a turn.',
    `The Armament’s mending at the Nile, and there it stays for ${['no', 'one', 'two', 'three', 'four', 'five'][PAUSE]} turns. Then it’s off to Gibraltar, and nobody knows by what road.`,
    'We must be there first. But there’s no use being first with a sloop, so we’d best find some friends on the way.',
    'The Lycian Shore and Crete are nearest, and there’s trouble at both. And I hear the Sultan’s in a giving mood, up at the Porte.') },
  { key: 'gibraltar', when: (c) => c.at === ROCK && !c.beaten, lines: [
    ...said('governor', 'Welcome to Gibraltar, Admiral. I was expecting the French. I can’t tell you what a pleasure it is to be wrong.',
      'The batteries are yours, and my dockyard will see to your ships. When you’re ready, we’ll wait for them together.',
      'I’ve had the good silver buried. Purely as a precaution.')] },
  { key: 'beaten', when: (c) => c.beaten, lines: [
    ...softy('We’ve beaten them, Admiral. The whole Armament. I had to sit down for a minute.', 'And there’s word of Nelson! They’ve taken him to Toulon and locked him up behind every gun they’ve got left.', 'I’ll tell the others, shall I? They’ll only ask where we’re going.')] },
  { key: 'beaten off', when: (c) => c.news?.outcome === 'lost', lines: softy(
    'Well. We’re alive, and I’ve known days I couldn’t say that.', 'The ships that sailed are gone, but whoever stayed behind is still ours. Gibraltar hasn’t moved. We’ll just have to be there with less.') },
  { key: 'sailed', when: (c) => !c.beaten && c.turn > PAUSE, lines: softy(
    'The Armament’s out, Admiral. It moves when we do, a place a turn, and it isn’t saying which way it’ll go.', 'If it’s going to be somewhere next turn, you’ll be told so, tap by tap. I’d have a look before we sail into it.') },
  { key: 'fleet', when: (c) => c.fleet.length > 1 || c.captains.length > 1, lines: softy(
    'More than one of us! I make that a fleet.', 'Tap Fleet and you’ll find every ship and captain we’ve got, on cards. Drag a ship to a space, and a captain over her, and they’ll sail to the next fight.', 'Every captain’s good at something, and it only works in the ship they’re in. There’s never room for everybody, so choose well.') },
  { key: 'freed', when: (c) => c.news?.freed > 0, lines: softy(
    'Nelson’s men, Admiral, straight out of the hold and asking for work.', 'There are more of them below in every Frenchman afloat. Beat her and they’re free. If she sinks, we fish them out, so blaze away.') },
  { key: 'hurt', when: (c) => c.mendable, lines: softy(
    'We’ve lost guns or masts, and they won’t grow back. Repair will see to every ship we have, but it costs us a turn.') },
];
/** What's to be said over the chart now, as `briefing` has it. */
export function newsTold(campaign) {
  const fresh = (key) => !campaign.told.includes(key), due = CHART_TOLD.find(({ key, when }) => fresh(key) && when(campaign)) ?? null, joins = campaign.news?.joins, met = joins && `captain ${joins}`;
  if (!met || !fresh(met) || campaign.over || campaign.lost) return due;
  return { key: met, lines: [...(due?.lines ?? []), ...CAPTAINS_TOLD[joins]], also: due?.key }; // (whoever's just signed on is always spoken for, whatever else there is)
}

/** Everything there is to be said, for `lab/campaign-check.mjs`: each lot of lines by its key. */
export const ALL_TOLD = { beach: BEACH, unseen: UNSEEN, seen: SEEN, ...PLACES_TOLD, ...CUES_TOLD, ...TOULON, ...ARMAMENT_TOLD, ...Object.fromEntries(PATROLS_TOLD.map((l, n) => [`patrol ${n}`, l])), ...Object.fromEntries(Object.entries(CAPTAINS_TOLD).map(([k, l]) => [`captain ${k}`, l])), ...Object.fromEntries(CHART_TOLD.map(({ key, lines }) => [`chart: ${key}`, lines])) };
