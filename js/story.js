// What's said to the player in the campaign, and when: the bad news on the beach, what's to be found at each place as he comes to it,
// the taunts of the French admiral, and how it all comes out. Only the words, and which are due: `speaker.js` shows them and game.js asks. Every place's words must be
// true of what's there (`PLACES`, campaign.js), and nothing's told twice (`Campaign.told`).
//
// The player only ever listens (the owner's choice, so nobody need pretend to be somebody else): never give him words, or say what he
// feels, does or looks like, or he or she. To the first mate he's always "Admiral" and the name he gave himself: write `{you}` for that
// (`addressed` puts it in), and once in a telling is enough. To the others he's only "Admiral".

import { LAST, PAUSE, ROCK, START } from './campaign.js';
import { HULLS } from './config.js';

/** Lines all said by one of them. */
const said = (who, ...lines) => lines.map((says) => ({ who, says }));
const softy = (...lines) => said('softy', ...lines);

/** Lines as they're to be said to a player called `name`: his rank and name wherever they have `{you}`, or, with no name given, his rank. */
export const addressed = (lines, name) => lines.map((l) => ({ ...l, says: l.says.replaceAll('{you}', name ? `Admiral ${name}` : 'Admiral') }));

/** On the beach, at the very beginning. */
export const BEACH_WHEN = '1798, somewhere in the Mediterranean...';
export const BEACH = softy(
  '{you}! There you are. It’s Thomas Softy, your old first mate. No, please, don’t get up.',
  'I’m sorry to spoil your retirement, and with bad news too.',
  'Nelson caught the French at the Nile, and lost. He’s a prisoner, and so are most of his men, shut up in the holds of French ships.',
  'Now their Armament makes for Gibraltar. Once they have the Rock, there’s nothing left between them and England.',
  'The Admiralty has nobody else to ask. So it’s asking you, {you}.',
  'A few of us got away in the Nimble. She’s only a sloop, but there’s nothing her size to touch her. She’s lying round the point.',
  'There’s one other thing. We were followed.',
  'I’ll hold the boat steady. Mind the wet bit.',
);

/** What's told at each place the first time he comes to it to fight. */
const PLACES_TOLD = {
  [START]: softy(
    'That’s her, {you}. The Colibri. She’s been behind us since the Nile, and I’ve had enough of looking at her.',
    'She’s a gun short of us on each side, near enough, and her people can’t agree which end is the front.',
    'Drag the gold ring to lay our course, then Set Sail. Get her square on our side, and the guns will see to themselves.',
  ),
  lycia: softy(
    'Two Dutch merchantmen, {you}, and a French sloop and a gunboat that want whatever’s in them.',
    'There’s a brig in it for whoever sees them clear, their master says. He cried a bit when he said it.',
    'They’ll sail themselves, and make for the open sea. We needn’t beat anybody. We only need to get in the way until they’re gone.',
  ),
  crete: softy(
    'Two brigs under French colours. Only one of them isn’t French, {you}. That’s the Speedy! They took her at the Nile.',
    'They’ve still got her own people aboard to work her, with a few soldiers to keep them at it. I wouldn’t like to be the soldiers.',
    'Let’s not get between the pair of them just yet. And I’d go easy on the Speedy.',
  ),
  nile: softy(
    'The Armament has gone and left the Mutine behind. A brig, short of a mast and most of one broadside, and she can’t leave her anchor.',
    'Two dozen of Nelson’s men are locked up below. Get them out, {you}, and I’m not fussy what becomes of the brig.',
    'Her port guns are gone, so she’s turned that side to the shore. There’s just water enough to slip inside her, as Nelson did.',
    'There’s a gunboat too, to the west of her. It’ll have views about all this.',
  ),
  cyclades: softy(
    'A French gunboat and a sloop, going through a Dutch merchantman’s papers, {you}. And her cheese.',
    'They’ve a sponge diver roped up aboard the gunboat, to fetch what the Dutchman threw over the side. She doesn’t look pleased.',
    'The gunboat’s guns all point ahead, so keep off its bow. We’re more than a match for either of them, one at a time.',
  ),
  porte: [
    ...said('bey',
      'Welcome, Admiral. The Sultan has heard about you and your little ship. He laughed for some time.',
      'He has no love for the French, and no wish to say so out loud. So here is the Yildiz, his best galley. Nobody gave her to you.',
      'Her people will serve you well. Take her out to sea, off the edge of the chart, and she is yours.'),
    ...softy('He’s giving us a galley, {you}. I’ve looked for the catch, and I can’t find it.'),
  ],
  sevastopol: softy(
    'The Sérieuse, a frigate, hiding up here to mend. Two masts out of her, half her crew ashore, and hardly a gun left to port.',
    'She can’t leave her anchor, so come at her from the east, where she can’t answer, and board.', 'I don’t want her sunk, {you}. I want her.',
    'There’s only a gunboat to object, and it’s lying on the other side of her.',
  ),
  cyrene: softy(
    'The Alouette has stopped for water, and sent half her people off with buckets. That leaves ten men in a sloop of war.',
    'She was in company with a brig last week, and I’d like to know where that’s got to. So let’s not hang about.',
    'Lay us alongside and board, {you}. If we’re quick, they’ll come back to a beach and no ship.',
  ),
  ionian: softy(
    'A brig and a sloop, seeing a prison ship to Venice: the Espérance, with thirty of Nelson’s men battened down.',
    'It’s her we’ve come for, {you}. Get across her bows before she’s over the edge of the chart, and never mind the other two.',
    'And fire away. If she goes down, I’ve ten good swimmers told off to fetch them.',
  ),
  venice: softy(
    'The Bucentaure, a galley, {you}. That’s forty of our own men chained to her oars, and a Venetian or two.',
    'Her guns are all in her bow, and so are the gunboat’s with her. Stay off to one side, then board. They’ll be glad to see us.',
  ),
  sirte: softy(
    'Black as a boot, but that’s the Généreux at anchor in there. A ship of the line, {you}. We’ve not a hope of fighting her.',
    'They’ve put forty of our people ashore in tents, so there’s nobody aboard her but French. That’s all I needed to hear.',
    'So I’ve bought us the Oude Lotte. She’s full of tar, brushwood and powder, and twenty men who’ve been paid in advance.',
    'Creep up, throw the irons, and once she’s hauled alongside: the trumpet, Strike, and Burn ship. She goes up two turns after.',
    'Send her people off to us in the boat the moment she’s lit, and we’ll all stand well back.',
    'They’ve only a gunboat awake. Creep in, and they’ll take her for a lost Dutchman till she’s knocking on the side.',
  ),
  tripoli: softy(
    'That’s Tripoli, {you}, and that’s the Leander under the castle.', 'She’s ours. The French lent her to the Pasha, fifty of her crew and all.',
    'Six batteries, and I’d swear they’re all asleep. They’ll stay asleep if we keep our distance and keep our guns quiet.',
    'We’ll never fight our way in. But there’s only a dozen or so aboard her. Creep up, board her, and she’s home again.',
  ),
  malta: softy(
    'Malta, {you}. The Maltese have had the French shut up in there for months, and they’re down to eating the mules.',
    'The Carthaginoise is their last way home, a frigate with half a crew. Without her, they’ll haul the flag down by themselves.',
    'There are six batteries round her, so I’d not go in and knock. Show ourselves at the mouth, and see if she’ll come out to us.',
  ),
  naples: softy(
    'That’s the Coromandel between the two brigs, bringing soldiers to the Armament. Stop her, and Gibraltar sleeps the better.',
    'She’s got no guns to speak of, {you}, but she’s packed to the rails. Board her with plenty, or not at all.', 'Sinking her’s quite all right.',
  ),
  bon: softy(
    'Everybody has to pass here, and the French know it. That’s a galley, a brig and a gunboat, lying in wait.',
    'Thirty of Nelson’s men are pulling the galley’s oars. It’s her I want. Any one of the three’s no match for us.',
    'So I’d not take them all at once, {you}. Come at the end of the line, not the middle.',
  ),
  genoa: softy(
    'See the squat one? That’s the Foudre, a bomb ship, bound for Gibraltar. She lobs shells clean over everything.',
    'If she’s there with the Armament, our batteries are rubble. So she mustn’t be, {you}. The other two can please themselves.',
    'She can’t drop one close under her own nose. The nearer we are to her, the safer. I can’t believe I’m saying it.',
  ),
  barcelona: softy(
    'The Providence, bound for Toulon with fifty prisoners. A frigate, a brig and a sloop to see she gets there.',
    'We don’t have to beat a frigate. We have to beat a fat merchantman with one for a friend. Wait ahead of her, and let her come to us.',
    'If she gets off the map she’s gone, {you}, and so are they.',
  ),
  balearics: softy(
    'Four of them, creeping along with hardly a light: a frigate, a brig, a sloop and a gunboat.',
    'I don’t think they’ve seen us, {you}. I can barely see me.', 'It’s the frigate that matters: do for her, and the rest will go home to bed.',
    'One good broadside across her stern before she’s awake would be worth ten after.',
  ),
  barbary: softy(
    'The Alceste, a frigate, with a brig and a galley. And that’s thirty-six Englishmen at the galley’s oars.',
    'Never mind the frigate, {you}, if she’ll never mind us. It’s the galley we’re here for.',
    'She’ll come rushing at us, they always do. So let her. She’ll leave her friends behind.',
  ),
  lisbon: softy(
    'Look, {you}. That’s the Swiftsure! She’s one of ours. They took her at the Nile, and they’re limping her home to Brest.',
    'Two masts gone and her starboard side half empty, but she’s a ship of the line. And there are sixty of her own people below.',
    'Two frigates and a brig have charge of her. If we’re aboard her before they can turn round, that’s the job done.',
  ),
};
/** Toulon, before Nelson's there and once he is. */
const TOULON = {
  early: softy(
    'Toulon. The whole French navy gets its rope and biscuits here. Eight batteries, and a ship of the line to mind them.',
    'Nobody’s ever come in here uninvited and enjoyed it. But there’s no law says we have to win, {you}. We can always leave.',
  ),
  late: softy(
    'He’s in there, {you}. Behind eight batteries and whatever they’ve got that still floats.',
    'Leave them without a ship to their name, the Governor says, and they’ll trade him for a quiet life.',
    'We started this with one sloop. I’ve stopped telling people what can’t be done.',
  ),
};
/** A patrol, moved in where he's been: the first time he meets one, and after that a word or two, till there are no more of them. */
const PATROLS_TOLD = [
  softy('We leave a place for five minutes, and there’s a French patrol in it. Well, that’s more ships for us, {you}.'),
  softy('Another patrol, {you}. They do keep bringing us things.'),
  softy('Company, {you}. Not much of it.'),
  softy('More French, {you}. I’d hoped to have breakfast first.'),
  softy('They’ve been back, then, {you}. So have we.'),
];
/** The Armament: come up with at sea, the first time and the next, and at the Rock. */
const ARMAMENT_TOLD = {
  sea: [
    ...said('bouillabaisse', 'What is this in front of my Armament? A regatta?', 'I am Bouillabaisse. I have beaten Nelson, and I am busy. You will move, or I shall go over you.'),
    ...softy('That’s all of them, {you}. Do for the three of the line and the rest will run.', 'If it’s too much for us, sail off any edge of the map and we’re clear.'),
  ],
  again: said('bouillabaisse', 'You again? I begin to think you have nowhere else to be.'),
  rock: [
    ...said('bouillabaisse', 'So! It is you who has my Rock. They told me England had run out of admirals.', 'Haul down that flag, and you may go home to your beach. Nothing to say? How very English.', 'Then I shall take it before lunch.'),
    ...softy('They have to come in under our batteries, {you}. Let them come to us.', 'It’s the three big ones that count. Beat those, and the rest won’t stop for the argument.'),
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
  signal: softy('Somebody’s waving a shirt out of the Speedy’s hatch. It’s nowhere near clean enough for a flag of truce. I think it’s a signal.', 'A bit longer, {you}. They’re up to something.'),
  rising: softy('There they go! The soldiers are over the side, and the Speedy’s ours again!', 'She’ll take her orders from you now, {you}. That’s two brigs’ worth of trouble for the other one.'),
  back: softy('And there’s that brig, coming down from the north. I did say, {you}.', 'We can still have the sloop and be gone. That’s all we came for.'),
  ambush: [
    ...softy('Found the catch. Sails to the west, {you}, two of them, and they’re French!', 'We can run for the open sea with her, or stand and fight. Or get back under the Sultan’s guns, up by the point.'),
    ...said('bey', 'My gunners take no orders from you, Admiral. But if a Frenchman should sail in front of them, accidents happen.'),
  ],
};
/** The first time the French don't know he's there, and the first time they find out. */
export const UNSEEN = softy('They don’t know we’re here, {you}. They can see as far as the dashed line. Stay outside it and they never will.', 'So we can choose our moment. But fire a gun, and they’ll hear it wherever they are.');
export const SEEN = softy('That’s done it. They’ve seen us, {you}.');
/** ...and what's to be said then. */
export const cueTold = (key) => CUES_TOLD[key] ?? null;

/** Softy on each captain who joins (`joins` in `PLACES`), as they sign on: how they came to be there. */
const CAPTAINS_TOLD = {
  griet: softy('The convoy’s mate wants to come too, {you}. Griet van Dam. She’s been looking at our sails, and she sighed.'),
  pike: softy('The Speedy’s captain has asked to stay, {you}. Mr Pike. He’s already sharpening something.'),
  eleni: softy('That sponge diver’s asked for a berth, {you}. Kanaris. She threw a hook across the harbour for a bet. I owe her a shilling.'),
  kemal: softy('Kemal Reis came with the galley, {you}, and says he’ll stay with it. He officially isn’t here.'),
  flint: softy('Old Josiah Flint was in the prison ship, {you}! Nelson’s own gunner. Do speak up when you talk to him.'),
  zorzi: softy('A Signor Contarini was on the galley’s third oar, {you}. He’d like to steer, for a change. He sings while he does it, mind.'),
  rahma: softy('The castle’s best gunner has rowed out to join us, {you}. Rahma al-Masri. She says she was missing us on purpose, and it hurt.'),
  matteo: softy('The Maltese have sent us one of their Knights, {you}. Fra Matteo. He’s blessed the ship, and re-nailed most of it.'),
  hawke: softy('Captain Hawke was below in the Swiftsure, {you}! Good. I’ve seen her guns fire twice while the other fellow’s yawned.'),
};

/**
 * What Softy has to say of each place on the chart, as it's tapped: a hint of what may be in store, and never what's there (the owner's: that's for him to sail in and see). One or two short sentences, `{you}` in each, that go in the
 * room there is for them under the chart (`HINT_MOST` letters, with the longest name there may be).
 */
const HINTS = {
  [START]: 'She’s still out there, {you}, and so are we. Shall we have another go?',
  nile: 'They left in a hurry, {you}. I hear they left something behind. And somebody.',
  lycia: 'Somebody’s been calling for help off there all week, {you}. In Dutch, I think.',
  crete: 'A fisherman saw two Frenchmen there, {you}. He swears one was singing in English.',
  cyclades: 'Shouting, and a strong smell of cheese, {you}. I think somebody’s being robbed.',
  porte: 'The Sultan’s asked us to call, {you}. He says he has nothing for us, and to bring a big bag.',
  sevastopol: 'It’s a long way up, {you}. I’m told somebody big has crept in there to lick her wounds.',
  cyrene: 'There’s good water there, {you}. People go ashore for it, and don’t always hurry back.',
  ionian: 'Everything bound for Venice goes by there, {you}. Some of it goes by in chains.',
  venice: 'Fog and sandbanks, {you}. And I keep hearing English songs, in time with the oars.',
  sirte: 'Something very large is asleep in there, {you}. We couldn’t fight it. But I’ve had an idea.',
  tripoli: 'The Pasha’s been lent something of ours, {you}. His gunners sleep well. Let’s not wake them.',
  malta: 'Bells, flags and empty bellies, {you}. The Maltese want their island back.',
  naples: 'There’s a fat ship loading there, {you}, and a great many boots going aboard her.',
  bon: 'Everybody has to squeeze past there, {you}. If I were French, it’s where I’d wait for us.',
  genoa: 'Loud bangs from up there, {you}, and no thunder. They’re trying out something new.',
  barcelona: 'A sad sort of convoy goes along that shore, {you}, with a good strong guard on it.',
  balearics: 'Dark nights there, {you}, and nobody showing a lamp. We might see them first.',
  barbary: 'I can hear a drum along that shore, {you}, and I know the men who’re rowing to it.',
  lisbon: 'Something of ours is limping home that way, {you}, under the wrong flag. She’s no sloop.',
};
/** ...of the Rock, before the Armament's been and after, and Toulon likewise; and of wherever the Armament will be, or is upon them. */
const ROCK_HINTS = { early: 'It all comes down to that rock, {you}. The Governor’s got the kettle on.', late: 'The Rock’s safe, {you}. The Governor will want to show us his silver.' };
const TOULON_HINTS = { early: 'The front door of the whole French navy, {you}. I’d not knock just yet.', late: 'He’s in there, {you}, behind everything they’ve got left. Let’s fetch him out.' };
const FOE_HINTS = { sure: 'That’s where they’ll all be, {you}, every last one. I’d want a good many more of us.', here: 'They’re on top of us, {you}! We can fight, or run for the edge of the map.', rock: 'Here they come, {you}, every one of them. Let’s see how they like our batteries.' };
/** ...and of a place he's been to already, where there's always a patrol: by how many hands it has, up to so many. */
const PATROL_HINTS = [[20, 'We’ve been there, {you}. Whoever’s in it now, I shouldn’t think they’ll take long.'], [60, 'They’ll have sent somebody to find out what we did there, {you}. We could show them.'], [Infinity, 'We made a mess there, {you}, and they’ve noticed. They’ll have sent somebody who means it.']];
export const HINT_MOST = 115;

/** What Softy says of `place` as it's tapped on the chart, by the `terms` there'd be if he sailed for it now and whether the Armament's sure to be there (`met`), to a player called by his name. */
export function hintOf(campaign, place, terms, met) {
  const says = met ? FOE_HINTS[place !== campaign.at ? 'sure' : place === ROCK ? 'rock' : 'here']
    : place === ROCK ? ROCK_HINTS[campaign.beaten ? 'late' : 'early']
      : terms.patrol ? PATROL_HINTS.find(([most]) => terms.ships.enemy.reduce((n, s) => n + (HULLS[s.hull].fort ? 0 : s.crew), 0) <= most)[1]
        : place === LAST ? TOULON_HINTS[campaign.beaten ? 'late' : 'early'] : HINTS[place];
  return addressed([{ who: 'softy', says }], campaign.name)[0].says;
}
/** Every one of them, for `lab/campaign-check.mjs`. */
export const ALL_HINTS = { ...HINTS, ...Object.fromEntries([ROCK_HINTS, TOULON_HINTS, FOE_HINTS].flatMap((h, n) => Object.entries(h).map(([k, l]) => [`${['rock', 'toulon', 'armament'][n]} ${k}`, l]))), ...Object.fromEntries(PATROL_HINTS.map(([n, l]) => [`patrol ${n}`, l])) };

/** What's to be said over the chart once a place is won: what came of it, and anything somebody there has told him of another. */
const WON_TOLD = {
  nile: softy('The Mutine’s people say the Généreux never sailed with the rest, {you}.', 'She’s in the Gulf of Sirte, with hardly a soul awake to watch her.'),
  lycia: softy('The Dutchmen are clear, and their master’s as good as his word. The Halcyon’s ours, {you}, crew and all.', 'He’s stopped crying. Now I’ve started.'),
  cyclades: softy('The diver’s told me where they were bound, {you}. There’s a prison ship due off the Ionian Isles, on her way to Venice.', 'She’s lightly guarded, and full of Nelson’s people.'),
  porte: softy('She’s ours, {you}, and nobody gave her to us. I’ve written that down in case anybody asks.', 'Her guns all point ahead. So does everybody’s breakfast, the way she goes.'),
  sirte: softy('That’s a ship of the line gone, {you}, and not one of them saw who did it. I’m told they blame the cook.', 'Our forty watched it from the beach. They’d like to sail with us, and to know if we’ve another.'),
  malta: softy('The Maltese rang every bell on the island, {you}. The French marched out at noon, and asked if anybody had any bread.'),
  naples: softy('One of those soldiers was carrying the Toulon mail, {you}. The Armament’s waiting on a bomb ship, out of the Ligurian Sea.', 'I’d sooner it went on waiting.'),
};

/** What's to be said over the campaign's chart, the first of them that's due (`when`) and hasn't been. */
const CHART_TOLD = [
  { key: 'free', when: (c) => c.over, lines: [
    ...said('nelson', 'So you’re the one. They told me it was done with one sloop to begin with, and I took it for a joke.', 'The Armament beaten, and now Toulon. You’ve left me nothing to do, Admiral, and I never was so glad of it.',
      'I’d give you my right hand, but I left it in Tenerife. You’ll have to take my word: England is safe.'),
    ...softy('Shall I bring the boat round, {you}? I expect your beach is where we left it.')] },
  { key: 'no ships', when: (c) => c.lost && !c.fleet.length, lines: [
    ...softy('That was the last of them, {you}. There isn’t a plank left with our name on it.'),
    ...said('bouillabaisse', 'You began with one ship, and you have ended with none. I call that careless.'),
    ...softy('The rowing boat still floats, though, {you}. We could always start again.')] },
  { key: 'lost', when: (c) => c.lost, lines: [
    ...said('bouillabaisse', 'Gibraltar is mine, and England is next. You were very nearly a nuisance.', 'Do go back to your beach. It suited you.'),
    ...softy('We could always start again, {you}. I’ve still got the boat.')] },
  { key: 'chart', when: (c) => !c.opening, lines: softy(
    'This is the chart, {you}, and that’s us at Cyprus, off in the corner. The gold places are as far as we can get in a turn.',
    `The Armament’s mending at the Nile, and there it stays for ${['no', 'one', 'two', 'three', 'four', 'five'][PAUSE]} turns. Then it’s off to Gibraltar, and nobody knows by what road.`,
    'We must be there first. But there’s no use being first with a sloop, so we’d best find some friends on the way.',
    'The Lycian Shore and Crete are nearest, and there’s trouble at both. And I hear the Sultan’s in a giving mood, up at the Porte.') },
  { key: 'gibraltar', when: (c) => c.at === ROCK && !c.beaten, lines: [
    ...said('governor', 'Welcome to Gibraltar, Admiral. I was expecting the French. I can’t tell you what a pleasure it is to be wrong.',
      'The batteries are yours, and my dockyard will see to your ships. When you’re ready, we’ll wait for them together.',
      'I’ve had the good silver buried. Purely as a precaution.')] },
  { key: 'beaten', when: (c) => c.beaten, lines: [
    ...softy('We’ve beaten them, {you}. The whole Armament. I had to sit down for a minute.', 'And there’s word of Nelson! They’ve taken him to Toulon and locked him up behind every gun they’ve got left.', 'I’ll tell the others, shall I? They’ll only ask where we’re going.')] },
  { key: 'beaten off', when: (c) => c.news?.outcome === 'lost', lines: softy(
    'Well, {you}. We’re alive, and I’ve known days I couldn’t say that.', 'The ships that sailed are gone, but whoever stayed behind is still ours. Gibraltar hasn’t moved. We’ll just have to be there with less.') },
  { key: 'sailed', when: (c) => !c.beaten && c.turn > PAUSE, lines: softy(
    'The Armament’s out, {you}. It moves when we do, a place a turn, and it isn’t saying which way it’ll go.', 'If it’s going to be somewhere next turn, you’ll be told so, tap by tap. I’d have a look before we sail into it.') },
  { key: 'fleet', when: (c) => c.fleet.length > 1 || c.captains.length > 1, lines: softy(
    'More than one of us, {you}! I make that a fleet.', 'Every ship and captain we’ve got is a card. Drag a ship to a space, and a captain over her, and off they sail.', 'Every captain’s good at two things, and it only works in the ship they’re in. There’s seldom room for everybody, so choose well.') },
  { key: 'mourned', when: (c) => c.news?.down?.length, lines: softy(
    'We’ve lost a captain, {you}. I’ve known a few go, and I never got used to it.', 'If the surgeons can get to them they may yet come round. If they can’t, they’re gone. Best we keep them out of the worst of it.') },
  { key: 'freed', when: (c) => c.news?.freed > 0, lines: softy(
    'Nelson’s men, {you}, straight out of the hold and asking for work.', 'There are more of them below in every Frenchman afloat. Beat her and they’re free. If she sinks, we fish them out, so blaze away.') },
  { key: 'hurt', when: (c) => c.mendable, lines: softy(
    'We’ve patched the hull, the deck and the sails, {you}. We always do, on the way.', 'But guns and masts won’t grow back. Repair will replace them in every ship we have, and it costs us a turn.') },
];
/** What's to be said over the chart now, as `briefing` has it: what came of the place just won and who's signed on there before anything else (`also`, the keys of all that's told with it). */
export function newsTold(campaign) {
  const fresh = (key) => !campaign.told.includes(key), due = CHART_TOLD.find(({ key, when }) => fresh(key) && when(campaign)) ?? null, { place, outcome, joins, met } = campaign.news ?? {};
  if (campaign.over || campaign.lost) return due;
  const told = [];
  if (outcome === 'won' && !met && WON_TOLD[place]) told.push({ key: `won ${place}`, lines: WON_TOLD[place] });
  if (joins && CAPTAINS_TOLD[joins]) told.push({ key: `captain ${joins}`, lines: CAPTAINS_TOLD[joins] });
  const all = [...told.filter(({ key }) => fresh(key)), ...(due ? [due] : [])];
  return all.length ? { key: all[0].key, lines: all.flatMap((t) => t.lines), also: all.slice(1).map((t) => t.key) } : null;
}

/** Everything there is to be said, for `lab/campaign-check.mjs`: each lot of lines by its key. */
export const ALL_TOLD = { beach: BEACH, unseen: UNSEEN, seen: SEEN, ...PLACES_TOLD, ...CUES_TOLD, ...TOULON, ...ARMAMENT_TOLD, ...Object.fromEntries(PATROLS_TOLD.map((l, n) => [`patrol ${n}`, l])), ...Object.fromEntries(Object.entries(CAPTAINS_TOLD).map(([k, l]) => [`captain ${k}`, l])), ...Object.fromEntries(Object.entries(WON_TOLD).map(([k, l]) => [`won ${k}`, l])), ...Object.fromEntries(CHART_TOLD.map(({ key, lines }) => [`chart: ${key}`, lines])) };
