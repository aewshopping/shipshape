// What's said to the player in the campaign, and when: the bad news on the beach, what's to be found at each place as he comes to it,
// the taunts of the French admiral, the two scenes with Nelson (`FETCHED`, `CHEERS`), and how it all comes out. Only the words, and which are due: `speaker.js` shows them and game.js asks. Every place's words must be
// true of what's there (`PLACES`, campaign.js), and nothing's told twice (`Campaign.told`).
//
// The player only ever listens (the owner's choice, so nobody need pretend to be somebody else): never give him words, or say what he
// feels, does or looks like, or he or she. To everybody, friend or enemy, he's "Admiral" and the name he gave himself (the owner's): write
// `{you}` for that (`addressed` puts it in), and once in a telling from each of them is enough.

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
    'They’ll sail themselves, both of them, for the west edge of the chart. We only need to get in the way until they’re gone.',
    'Then we go the same way ourselves, sharpish.',
  ),
  crete: softy(
    'Two brigs under French colours. Only one of them isn’t French, {you}. That’s the Speedy! They took her at the Nile.',
    'They’ve still got her own people aboard to work her, with a few soldiers to keep them at it. I wouldn’t like to be the soldiers.',
    'Let’s not get between the pair of them just yet. And I’d go easy on the Speedy.',
  ),
  nile: softy(
    'The Armament has gone, and left the Mutine behind. A brig, short of a mast and most of one broadside, and she can’t leave her anchor.',
    'There are fourteen of Nelson’s men locked up below. Get them out, {you}, and I’m not fussy what becomes of the brig.',
    'Her port guns are gone, so she’s turned that side to the shore. There’s just water enough to slip inside her, as Nelson did.',
    'There’s a gunboat too, to the west of her, and west is our way home. It’ll have views about all this.',
  ),
  cyclades: softy(
    'A French gunboat and two sloops, going through a Dutch merchantman’s papers, {you}. And her cheese.',
    'They’ve a sponge diver roped up aboard the gunboat, to fetch what the Dutchman threw over the side. She doesn’t look pleased.',
    'The gunboat’s guns all point ahead, so keep off its bow. We’re a match for any of them, one at a time.',
  ),
  porte: [
    ...said('bey',
      'Welcome, {you}. The Sultan has heard about you and your little ships. He laughed for some time.',
      'He has no love for the French, and no wish to say so out loud. So here is the Yildiz, his best galley. Nobody gave her to you.',
      'South is the open sea. North is the Bosphorus, then the Black Sea, and nowhere else. Take her out by either, and she is yours.'),
    ...softy('He’s giving us a galley, {you}. I’ve looked for the catch, and I can’t find it.'),
  ],
  sevastopol: softy(
    'The Sérieuse, a frigate, tucked in under the land to mend. There isn’t a mast left in her, {you}, and hardly a gun to port.',
    'She’s going nowhere, so come at her from the east, where she can’t answer, and board. I don’t want her sunk. I want her.',
    'There’s a gunboat on the other side of her, and a brig that’s supposed to be keeping a lookout.',
    'Once she’s ours her people can rig her something to sail by. Then out to the south with her, and no dawdling.',
  ),
  cyrene: softy(
    'The Alouette’s stopped for water, and sent half her people to the beach with the casks. They seem to have found a ball, {you}.',
    'That leaves eight in a sloop of war. But once they see us, the rest will be back in the boat and pulling for her.',
    'So board her, hold on to her, and sail her away west. Taking her’s the easy half.',
    'She was in company with a brig last week, and I’d like to know where that’s got to.',
  ),
  ionian: softy(
    'Two brigs and a sloop, seeing a prison ship to Venice: the Espérance, with a hold full of Nelson’s men.',
    'It’s her we’ve come for, {you}. Get across her bows before she’s over the edge of the chart, and never mind the other three.',
    'And fire away. If she goes down, I’ve ten good swimmers told off to fetch them. Then it’s off to the west.',
  ),
  venice: softy(
    'The Bucentaure, a galley, {you}. There are two dozen of our own men chained to her oars, and a Venetian or two.',
    'Her guns are all in her bow, and so are the two gunboats’. Stay off to one side, then board. They’ll be glad to see us.',
    'There’s more mud than water in here, so mind the dark patches, and go out by the south, as we came in.',
  ),
  sirte: softy(
    'Black as a boot, but that’s the Généreux in there. The heaviest frigate they have, {you}. We’ve no hope of fighting her.',
    'They’ve put our people ashore in tents, so there’s nobody aboard her but French. That’s all I needed to hear.',
    'So I’ve bought us the Oude Lotte. She’s full of tar, brushwood and powder, and men who’ve been paid in advance.',
    'Creep up, and they’ll take her for a lost Dutchman. Throw the irons, and once she’s alongside: the trumpet, Strike, and Burn ship.',
    'Send her people off to us in the boat the moment she’s lit. She goes up two turns after, and I’d not stand near.',
    'A good blaze isn’t enough. I want the Généreux sunk, or ours. Then away west, for there’s another frigate, the Frelon, and she’s quick.',
  ),
  tripoli: softy(
    'That’s Tripoli, {you}, and that’s the Leander, right up at the far end of it.', 'She’s ours. The French lent her to the Pasha, twenty of her crew and all.',
    'Six batteries, and I’d swear they’re all asleep. They’ll stay asleep if we keep our distance and keep our guns quiet.',
    'There’s only a dozen or so aboard her, but there’s a brig moored just to the north of her, and it can’t all be snoring.',
    'Creep up and board her. Then we’ve to sail her out again, north, past the lot of them. She isn’t home till she’s back out here.',
  ),
  malta: softy(
    'Malta. We’ve friends ashore who count things for us, {you}, and here’s tonight’s count.',
    'The Carthage, as big as a frigate gets, is at the very bottom of the harbour. She’s to join the Armament. I’d sooner she didn’t.',
    'Her people are at a party aboard the Boudeuse, a frigate up the side creek, in honour of the Nile. There are ten men left minding her.',
    'But let any ship the French don’t like the look of show her nose in there, and six batteries wake up. And back they’ll all come.',
    'There are two Dutchmen anchored outside, just clear of the guns. Nobody ever looks twice at a Dutchman. I’m only saying.',
    'And once the Carthage is done for, it’s west, as fast as we can go.',
  ),
  naples: softy(
    'That’s the Marie-Galante, with a frigate and a brig, bringing soldiers to the Armament. Stop her, and Gibraltar sleeps the better.',
    'She’s got no guns to speak of, {you}, but she’s packed to the rails. Board her with plenty, or not at all.', 'Sinking her’s quite all right. Then home by the west.',
  ),
  bon: softy(
    'Everybody has to pass here, and the French know it. A galley, a frigate, a brig and a gunboat, lying in wait.',
    'There are Nelson’s men at the galley’s oars. It’s the Sirène I want, and then we’re off to the north.',
    'I’d not take them all at once, {you}. Come at the end of the line, not the middle.',
  ),
  genoa: softy(
    'See the squat one? That’s the Foudre, a bomb ship, bound for Gibraltar. She lobs shells clean over everything.',
    'One more of those, and our batteries are rubble. So she mustn’t get there, {you}. The other three can please themselves.',
    'She can’t drop one close under her own nose. The nearer we are to her, the safer. I can’t believe I’m saying it.',
    'And when she’s done for, we leave by the west.',
  ),
  alboran: softy(
    'The narrows, {you}. The Rock’s just beyond, and they’ve strung everything they have at sea across the way to it.',
    'I’ve counted thirteen. Four are frigates, and one of those is a brute. We’ll not beat that, and nobody’s asking us to.',
    'We only want to be on the other side. Every one of us that can get through to the west, gets through. Nobody stops to argue.',
    'Any ship that doesn’t, the French will have. I’d hate to meet one of our own at Toulon, pointing the wrong way.',
  ),
  lisbon: softy(
    'Look, {you}. That’s the Swiftsure! She’s one of ours. They took her at the Nile, and they’re limping her home to Brest.',
    'Two masts gone and her starboard side half empty, but there’s no bigger frigate afloat. And three dozen of her own people are below.',
    'Two frigates and a brig have charge of her. Get aboard her before they can turn round, and then get her away south.',
  ),
};
/** The Nile while the Armament's still there (`lair`). */
const LAIR_TOLD = softy(
  'There it is, {you}. The whole Armament, moored in rows and mending. You could cross the bay without getting your feet wet.',
  'Mind the wrecks in the shallows. That’s what’s left of the battle. Some of them were ours.',
  'Now look away to the west of them. That’s the Diane, a frigate, lying off all by herself, with a dozen men aboard.',
  'I’d creep round, board her, and be off west before the rest have their boots on. Or there’s the whole lot of them, if you’d rather.',
  'And whatever they lose here, they’ll not have at Gibraltar.',
);
/** Toulon, before Nelson's there and once he is; and what there is to add, if any of his own are there against him. */
const TOULON = {
  early: softy(
    'Toulon. The whole French navy gets its rope and biscuits here. Eight batteries, and four ships wide awake.',
    'Nobody’s ever come in here uninvited and enjoyed it. But there’s no law says we have to win, {you}. We can always leave.',
  ),
  late: softy(
    'He’s in there, {you}. Look, on the quay by the New Basin: the small one, with a soldier either side of him.',
    'Somebody has to go and get him. Lay one of us close in against that quay, as good as stopped, and he’ll be over the rail.',
    'There are eight batteries, and four ships that know we’re coming. Not one of them matters if we don’t come out with Nelson.',
    'We started this with one sloop. I’ve stopped telling people what can’t be done.',
  ),
  ours: softy('Oh, and those are ours in there with them, {you}. The ones we left at the narrows. I can hardly look.'),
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
    ...said('bouillabaisse', 'What is this in front of my Armament? {you}, with a regatta?', 'I am Bouillabaisse. I have beaten Nelson, and I am busy. You will move, or I shall go over you.'),
    ...softy('That’s all of them, {you}. Do for the ships of the line and the rest will run.', 'If it’s too much for us, and I’d say it was, sail off any edge of the map and we’re clear.'),
  ],
  again: said('bouillabaisse', '{you}, again? I begin to think you have nowhere else to be.'),
  rock: [
    ...said('bouillabaisse', 'So! It is {you} who has my Rock. They told me England had run out of admirals.', 'Haul down that flag, and you may go home to your beach. Nothing to say? How very English.', 'Then I shall take it before lunch.'),
    ...softy('They have to come in under our batteries, {you}. Let them come to us.', 'It’s the big ones that count. Beat those, and the rest won’t stop for the argument.', 'Only keep an eye out for bomb ships. They can knock a battery down from where it can’t knock back.'),
  ],
};

/**
 * What's to be said as the battle at `place` is about to begin, by the `terms` it's fought on (`battleAt`): `{ key, lines }`, the key to be marked as told in the campaign, or null, if it's all been said.
 */
export function briefing(campaign, place, terms) {
  const fresh = (key, lines) => (lines && !campaign.told.includes(key) ? { key, lines } : null);
  if (terms.lair) return fresh('lair', LAIR_TOLD);
  if (terms.met) return fresh(...(place === ROCK ? ['rock', ARMAMENT_TOLD.rock] : campaign.told.includes('sea') ? ['again', ARMAMENT_TOLD.again] : ['sea', ARMAMENT_TOLD.sea]));
  if (terms.patrol) return PATROLS_TOLD.map((lines, n) => fresh(`patrol ${n}`, lines)).find(Boolean) ?? null;
  if (place === LAST && campaign.beaten) return { key: 'nelson', lines: [...TOULON.late, ...(campaign.forfeit.length ? TOULON.ours : [])] };
  if (terms.play) return { key: place, lines: PLACES_TOLD[place] }; // (it's a story, and it's all told again if it's to be fought again)
  if (place === LAST) return fresh(LAST, TOULON.early);
  return fresh(place, PLACES_TOLD[place]);
}

/** What's said as a battle goes on, by the `key` of the cue it goes with (`play` in `PLACES`): every time it's fought. */
const CUES_TOLD = {
  signal: softy('Somebody’s waving a shirt out of the Speedy’s hatch. It’s nowhere near clean enough for a flag of truce. I think it’s a signal.', 'A bit longer, {you}. They’re up to something.'),
  rising: softy('There they go! The soldiers are over the side, and the Speedy’s ours again!', 'She’ll take her orders from you now, {you}. That’s two brigs’ worth of trouble for the other one.'),
  back: softy('And there’s that brig, coming down from the north. I did say, {you}.', 'We can still have the sloop and be gone. That’s all we came for.'),
  ambush: [
    ...softy('Found the catch. Two sails to the west, {you}, and they’re French frigates!', 'We can run for the open sea with her, or go up the Bosphorus and come out in the Black Sea. I’d not stop to fight.'),
    ...said('bey', 'My gunners take no orders from you, {you}. But if a Frenchman should sail in front of them, accidents happen.'),
  ],
  revolt: softy('Listen to that! The Maltese are over the wall of Fort St Angelo, {you}, and they’re turning its guns round!', 'If the Boudeuse wants us, she’ll have to come out past them first. I’ve always liked the Maltese.'),
  trap: [
    ...softy('Ah. Three more sails, {you}, right across the way out. A ship of the line and two frigates. I think they want him back.'),
    ...said('nelson', 'Never mind manoeuvres, {you}. Go straight at them!'),
    ...softy('Did you see that? He only walked down the deck, and they’re running. I’d call it the Nelson Touch.', 'Every ship of ours is a fifth faster, and every boarder’s worth two on a French deck. Now, out to the east!'),
  ],
};
/** The first time the French don't know he's there, and the first time they find out. */
export const UNSEEN = softy('They don’t know we’re here, {you}. They can see as far as the dashed line. Stay outside it and they never will.', 'So we can choose our moment. But fire a gun, and they’ll hear it wherever they are.');
export const SEEN = softy('That’s done it. They’ve seen us, {you}.');
/** Nelson, as he comes aboard at Toulon; and everybody, once they've brought him out. Each is played by itself, with nothing else to look at (`#scene`, game.js). */
export const FETCHED = said('nelson',
  '{you}! I’ve looked out at that horizon every day, and I never was so glad to see a set of topsails.',
  'They tell me it was all begun with a single sloop. I took it for a joke. I shall enjoy telling people it wasn’t.',
  'I’d give you my right hand, but I left it in Tenerife. You’ll have to make do with my thanks. You have them with all my heart.');
export const PASSED = softy('Nelson’s gone over the side, {you}! No, it’s all right. He swam, with the one arm, and we’ve got him.');
export const CHEERS = [
  ...said('hands', 'Three cheers for {you}! Hip, hip, huzzah! Huzzah! HUZZAH!'),
  ...said('nelson', 'The Armament beaten, and Toulon’s door kicked in. I’ve had some victories, {you}, and never enjoyed one so much.'),
  ...said('hands', 'And three for Nelson! And one for the sloop! And one for the cook!'),
  ...said('nelson', 'They were brave men before. You’ve made them believe it. England will hear of every one of them, and she’ll hear of you first.'),
  ...softy('I’ve asked them to keep it down, {you}, but my heart wasn’t in it. I’m not crying. It’s the spray.'),
  ...said('hands', 'Huzzah for {you}! Where are we going next?'),
];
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
  malta: 'The French are having a party at Malta, {you}, and the Maltese aren’t asked. They’ve asked us.',
  naples: 'There’s a fat ship loading there, {you}, and a great many boots going aboard her.',
  bon: 'Everybody has to squeeze past there, {you}. If I were French, it’s where I’d wait for us.',
  genoa: 'Loud bangs from up there, {you}, and no thunder. They’re trying out something new.',
  alboran: 'There’s no other way to the Rock, {you}, and they know it. I’d bring everybody.',
  lisbon: 'Something of ours is limping home that way, {you}, under the wrong flag. She’s no sloop.',
};
/** ...of the Rock, before the Armament's been and after, and Toulon likewise; and of wherever the Armament will be, or is upon them. */
const ROCK_HINTS = { early: 'It all comes down to that rock, {you}. The Governor’s got the kettle on.', late: 'The Rock’s safe, {you}. The Governor will want to show us his silver.' };
const TOULON_HINTS = { early: 'The front door of the whole French navy, {you}. I’d not knock just yet.', late: 'He’s in there, {you}, behind everything they’ve got left. Let’s fetch him out.' };
const FOE_HINTS = { lair: 'They’re all lying there, {you}, mending. Somebody might be careless. We’d have to be quiet.', sure: 'That’s where they’ll all be, {you}, every last one. I’d want a good many more of us.', here: 'They’re on top of us, {you}! We can fight, or run for the edge of the map.', rock: 'Here they come, {you}, every one of them. Let’s see how they like our batteries.' };
/** ...and of a place he's been to already, where there's always a patrol: by how many hands it has, up to so many. */
const PATROL_HINTS = [[20, 'We’ve been there, {you}. Whoever’s in it now, I shouldn’t think they’ll take long.'], [60, 'They’ll have sent somebody to find out what we did there, {you}. We could show them.'], [Infinity, 'We made a mess there, {you}, and they’ve noticed. They’ll have sent somebody who means it.']];
export const HINT_MOST = 115;

/** What Softy says of `place` as it's tapped on the chart, by the `terms` there'd be if he sailed for it now and whether the Armament's sure to be there (`met`), to a player called by his name. */
export function hintOf(campaign, place, terms, met) {
  const says = terms.lair ? FOE_HINTS.lair : met ? FOE_HINTS[place !== campaign.at ? 'sure' : place === ROCK ? 'rock' : 'here']
    : place === ROCK ? ROCK_HINTS[campaign.beaten ? 'late' : 'early']
      : terms.patrol ? PATROL_HINTS.find(([most]) => terms.ships.enemy.reduce((n, s) => n + (HULLS[s.hull].fort ? 0 : s.crew), 0) <= most)[1]
        : place === LAST ? TOULON_HINTS[campaign.beaten ? 'late' : 'early'] : HINTS[place];
  return addressed([{ who: 'softy', says }], campaign.name)[0].says;
}
/** Every one of them, for `lab/campaign-check.mjs`. */
export const ALL_HINTS = { ...HINTS, ...Object.fromEntries([ROCK_HINTS, TOULON_HINTS, FOE_HINTS].flatMap((h, n) => Object.entries(h).map(([k, l]) => [`${['rock', 'toulon', 'armament'][n]} ${k}`, l]))), ...Object.fromEntries(PATROL_HINTS.map(([n, l]) => [`patrol ${n}`, l])) };

/** What's to be said over the chart once a place is won: what came of it, and anything somebody there has told him of another. */
const WON_TOLD = {
  nile: softy('The Mutine’s people say the Généreux never sailed with the rest, {you}.', 'She’s the biggest frigate they’ve got, and she’s in the Gulf of Sirte, fast asleep.'),
  lycia: softy('The Dutchmen are clear, and their master’s as good as his word. The Halcyon’s ours, {you}, crew and all.', 'He’s stopped crying. Now I’ve started.'),
  cyclades: softy('The diver’s told me where they were bound, {you}. There’s a prison ship due off the Ionian Isles, on her way to Venice.', 'She’s full of Nelson’s people. I doubt she’ll be by herself.'),
  porte: softy('She’s ours, {you}, and nobody gave her to us. I’ve written that down in case anybody asks.', 'Her guns all point ahead. So does everybody’s breakfast, the way she goes.'),
  sirte: softy('That’s the Généreux dealt with, {you}. I’m told they’re blaming the cook.', 'Our people watched it all from the beach. They’d like to sail with us, and to know if we’ve another.'),
  alboran: softy('We’re through, {you}! I keep counting us, and I keep having to stop and start again.', 'There’s the Rock. And there’s nobody on it in a big French hat. We’re first.'),
  malta: softy('The Maltese rang every bell on the island, {you}. The French marched out at noon, and asked if anybody had any bread.'),
  naples: softy('One of those soldiers had the Toulon mail, {you}. The Armament’s waiting on another bomb ship, out of the Ligurian Sea.', 'I’d sooner it went on waiting.'),
};

/** ...and of stealing out of the Nile with the Armament in it. */
const LAIR_WON = softy('Out from under the noses of the whole Armament, {you}! I waved. It seemed only polite.', 'That’s one they’ll be without at Gibraltar. And there they still lie, for a turn or two yet.');

/** ...and of beating the Armament, at the Rock or before it ever got there: what the Governor has for him, and what's come from England (the owner's). */
const REWARD = [
  ...said('governor', 'Half the town wants to sail with you. I’ve let them. You’ve a full crew now for every ship you have.',
    'And look what’s just come out from England: the Victory, a ship of the line, and the Vesuvius, a bomb ship.', 'A little late for the battle, I grant you. But they’re yours to command.'),
  ...softy('A ship of the line, {you}. Ours. I’m going to go and stand on it.'),
];
const RELIEVED = {
  rock: [...said('governor', 'You’ve done it, {you}! I watched the whole thing over breakfast. I have never enjoyed an egg so much.'), ...REWARD],
  sea: [...softy('Two sails coming up, {you}, and they’re ours! And there’s a letter from the Governor of Gibraltar.'),
    ...said('governor', 'You’ve done it, {you}! The whole Armament, and it never got within sight of me. I had sharpened a sword and everything.'), ...REWARD],
};

/** What's to be said over the campaign's chart, the first of them that's due (`when`) and hasn't been. */
const CHART_TOLD = [
  { key: 'free', when: (c) => c.over, lines: [
    ...said('nelson', 'England is safe, {you}, and so am I. You’ve left me nothing whatever to do.'),
    ...softy('Shall I bring the boat round, {you}? I expect your beach is where we left it.', 'I’ve told the others they can’t all come. They’ve gone to look for their buckets.')] },
  { key: 'no ships', when: (c) => c.lost && !c.fleet.length, lines: [
    ...softy('That was the last of them, {you}. There isn’t a plank left with our name on it.'),
    ...said('bouillabaisse', 'You began with one ship, {you}, and you have ended with none. I call that careless.'),
    ...softy('The rowing boat still floats, though. We could always start again.')] },
  { key: 'lost', when: (c) => c.lost, lines: [
    ...said('bouillabaisse', 'Gibraltar is mine, {you}, and England is next. You were very nearly a nuisance.', 'Do go back to your beach. It suited you.'),
    ...softy('We could always start again, {you}. I’ve still got the boat.')] },
  { key: 'chart', when: (c) => !c.opening, lines: softy(
    'This is the chart, {you}, and that’s us at Cyprus, off in the corner. The gold places are as far as we can get in a turn.',
    `The Armament’s mending at the Nile, and there it stays for ${['no', 'one', 'two', 'three', 'four', 'five'][PAUSE]} turns. Then it’s off to Gibraltar, and nobody knows by what road.`,
    'We must be there first. But there’s no use being first with a sloop, so we’d best find some friends on the way.',
    'The Lycian Shore and Crete are nearest, and there’s trouble at both. And I hear the Sultan’s in a giving mood, up at the Porte.') },
  { key: 'gibraltar', when: (c) => c.at === ROCK && !c.beaten, lines: [
    ...said('governor', 'Welcome to Gibraltar, {you}. I was expecting the French. I can’t tell you what a pleasure it is to be wrong.',
      'The batteries are yours, and my dockyard will see to your ships. When you’re ready, we’ll wait for them together.',
      'I’ve had the good silver buried. Purely as a precaution.')] },
  { key: 'beaten', when: (c) => c.beaten, lines: [
    ...softy('We’ve beaten them, {you}. The whole Armament. I had to sit down for a minute.', 'And there’s word of Nelson! They’ve taken him to Toulon and locked him up behind every gun they’ve got left.', 'I’ll tell the others, shall I? They’ll only ask where we’re going.')] },
  { key: 'bound', when: (c) => !!c.bound, lines: softy('We’re up the Bosphorus, {you}, and there’s no room to turn round in it. It’s the Black Sea next, like it or not.') },
  { key: 'behind', when: (c) => c.news?.behind > 0 || c.forfeit.length > 0, lines: softy('The ones who didn’t get through are under French colours by now, {you}.', 'They’ll take them to Toulon. We’ll get them back, or we’ll sink them. I’d sooner get them back.') },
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
  const fresh = (key) => !campaign.told.includes(key), due = CHART_TOLD.find(({ key, when }) => fresh(key) && when(campaign)) ?? null, { place, outcome, joins, met, lair } = campaign.news ?? {};
  if (campaign.over || campaign.lost) return due;
  const told = [];
  if (outcome === 'won' && lair) told.push({ key: 'won lair', lines: LAIR_WON });
  else if (outcome === 'won' && !met && WON_TOLD[place]) told.push({ key: `won ${place}`, lines: WON_TOLD[place] });
  if (campaign.news?.relief?.length) told.push({ key: 'relief', lines: RELIEVED[place === ROCK ? 'rock' : 'sea'] });
  if (joins && CAPTAINS_TOLD[joins]) told.push({ key: `captain ${joins}`, lines: CAPTAINS_TOLD[joins] });
  const all = [...told.filter(({ key }) => fresh(key)), ...(due ? [due] : [])];
  return all.length ? { key: all[0].key, lines: all.flatMap((t) => t.lines), also: all.slice(1).map((t) => t.key) } : null;
}

/** Everything there is to be said, for `lab/campaign-check.mjs`: each lot of lines by its key. */
export const ALL_TOLD = { beach: BEACH, unseen: UNSEEN, seen: SEEN, fetched: FETCHED, passed: PASSED, cheers: CHEERS, lair: LAIR_TOLD, 'won lair': LAIR_WON, 'relief at the Rock': RELIEVED.rock, 'relief at sea': RELIEVED.sea, ...PLACES_TOLD, ...CUES_TOLD, ...TOULON, ...ARMAMENT_TOLD, ...Object.fromEntries(PATROLS_TOLD.map((l, n) => [`patrol ${n}`, l])), ...Object.fromEntries(Object.entries(CAPTAINS_TOLD).map(([k, l]) => [`captain ${k}`, l])), ...Object.fromEntries(Object.entries(WON_TOLD).map(([k, l]) => [`won ${k}`, l])), ...Object.fromEntries(CHART_TOLD.map(({ key, lines }) => [`chart: ${key}`, lines])) };
