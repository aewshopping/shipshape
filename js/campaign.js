// The campaign: the Mediterranean from Cyprus to Gibraltar, the places a fleet may call at and the ways between them, how far
// the player has come, his ships and sailors, and the battle that waits at each place. The Armament has beaten Nelson at the
// Nile and makes for Gibraltar. It isn't hunting anybody, but if it's there first the war is lost. The player, on a beach in Cyprus with an old first mate and a rowing
// boat, sails faster than it does, and must be there before it, taking what neutrals and roving Frenchmen he can on the way; hold the Rock against
// it with the fleet he's made (or beat it at sea, if they meet and he can); and then fetch Nelson out of Toulon.
//
// It goes by turns: to sail to the next place and fight there is one, and to stop and repair the fleet is one. The Armament lies at the Nile for `PAUSE` of them, and then goes a place a turn too, by a road of its own in each campaign (`roadOf`).
//
// The land is a grid of square tiles (`TILES`), and a battle's map is read off the tiles about its place (`landAbout`), so what's
// seen on the campaign's map is what's fought beside: its coasts on the same sides, and the same kind of land. No DOM here;
// it's painted by `campaignArt.js` and shown by `campaignPage.js`.

import { CLIMES, CORNERS_OF_MAP, MAPS, SIDES_OF_MAP, asMade, besides } from './atlas.js';
import { CAPTAINS, YOU, carded, joining, raisable, skillsOf } from './captains.js';
import { CREW, HULLS } from './config.js';
import { sailorName } from './names.js';
import { garrisonOf } from './ports.js';
import { deriveStats, designOf, fit } from './shipyard.js';
import { streamOf } from './util.js';

/**
 * The chart, a letter a tile, north at the top: `.` sea. The kinds of coast are those a battle may be fought beside (`CLIMES`):
 * `l` limestone, `a` Aegean, `o` olives, `d` desert, `m` marsh. Inland, and only for the look of it: `p` plains, `f` forest,
 * `h` hills, `M` mountains, `r` a river. `V` is a volcano and `G` the Rock, coasts of olives both.
 */
export const TILES = [
  '...............fpppfpppfhhMMMMMMMhhfffppppffpffhMMMhhpppmm....pf...',
  '...............pppfpppfhMMMhppppm..ohfffpppppfhMMMhppppmm....ffhh..',
  '...............pppphhhhMMMMMhrrrrr...lhhffpprrrpppppprrrr.....hho..',
  '...............pppfhhhhrMMMhhMMhpo...lhMhfhffhrrrrrrrrpr...........',
  '...............ppfhpphhrhMhl...ohMo...lhMhfhMhhhppfpphpp...........',
  '....lhMMhhMMhhhMhhpMhl.rll.....ohMo.....lhMhMhhMhpphhpo............',
  '....ophhppphhhMMMMMMl........l..ohMo.....lMhMhhMMhphhpo............',
  '....ohpppppphpphhhhhl.......lh...ohMo.....lMhhMMMhhphho............',
  '.....ohpppppppphhhhpl........l....ohMpo....lhMhhhMMhhpo......fhhf..',
  '.....ophppppppphphh................ohhpo...lhhMhhMhhppoo.ohhfhhfhhf',
  '.....ophppppppphhl..........lo.......VMhpo.lMhMho....o...ohhfhhhhMh',
  '.....ofpppppphppo.....l.....oh........Mo.o..hMhpo..a....ahhfhhhhMMh',
  '....ohpppppphppho...lh......ho........Mo...lhMhho.....ahhhhpphhhhhh',
  '....oppppppphpphl..l...................o.....hMha....ahhpphhpppphhh',
  '.....ophphhhhppo............................l.hhha...ohhhppphhppphh',
  '.....ohppphhhhho..................ohhV........lhha.a..ahhhphhhpphhh',
  '.....oohhhMMhl.....................oho........lhl.....ahhhhphhhhMMh',
  '........oGo........dhdddhddhddhd.....o.........l.......ahl..MMho.oh',
  '.................hhMhhMhhMhhhhd.....l.................a...........h',
  '........dh.....dhMMhMMMhhMMhhhdd................lMhl..........oh..h',
  '........dhhhMMMhhhMMMhhhhddddddd.............................oMo..h',
  '.......dhhMMMhhMMMhhddddhdddddd..................................lM',
  '......dhhMMhMMMhddddddhhdddddddd.................................lh',
  '.....dhMMhMMhhddddddddhhddddddddd................................oh',
  '....dhhhMhhdddddddddddhhdddddddddhddd.........hhd...............ohh',
  '....dhhhhddddddddddddddhhdddddddddhddd......ddhdddd.............dhd',
  '...ddhhdddddddddddhhhdddddddddddddddhdddddd.ddddhdddddd.dmrmrmdddhd',
  '...ddddddddddddhhddddddddddddhhddddddddddd.dddddddhddddddmrrrmddhhd',
  '...ddddddddhhddddddddddddddddddhhddddddddddddddddddddddddddrddddhhd',
];
export const ACROSS = TILES[0].length;
export const DOWN = TILES.length;

/** What a tile is: its letter, or sea off the edge of the chart. */
export const tileAt = (x, y) => TILES[y]?.[x] ?? '.';
export const isLand = (x, y) => tileAt(x, y) !== '.';

/** The kind of land each coast is, by its letter (`CLIMES`, by name so its order there may change). */
const CLIME = Object.fromEntries(Object.entries({ l: 'Limestone', a: 'Aegean', o: 'Olives', d: 'Desert', m: 'Marsh', V: 'Olives', G: 'Olives' })
  .map(([k, word]) => [k, CLIMES.findIndex((c) => c.word === word)]));

/** Ships by name, as the shipyard first offers their kind: `['brig', 'Hasard']`, any changes to her design, and how it stands with her (`PLACES`). */
const ships = (...list) => list.map(([hull, name, changes, state]) => ({ ...fit(designOf(hull, changes)), name, ...state }));
/** A clime's number, by its name. */
const land = (word) => ({ clime: CLIMES.findIndex((c) => c.word === word) });

/**
 * The places, from east to west and so from the easiest to the hardest: where each lies (`at`, a tile of sea), its `name`, the French there the first time he comes (`enemy`: none at the Rock but the
 * Armament, when it comes; and at the Nile only once that's gone) and the `neutral` ships to be had, and what else is settled about a
 * battle there: `night`, or choices of its map (`make`) the tiles can't say. What brings those ships there is told by `story.js`, and what's here must bear it out.
 * How it stands with a ship: `held`, how many of Nelson's men are prisoners in her hold (else a share of her crew, `HELD`); `hurt`, guns and masts she's without (`Shipboard.hurts`);
 * `bare`, that she's no masts in her at all; `moored`, that she lies at anchor and won't leave it, whatever comes. A place's own `held` are prisoners ashore, freed by winning it. There's always
 * something to be had at each of them: ships, sailors, or both (`lab/campaign-check.mjs`).
 * `map` is its real harbour, if that's been drawn (`ports.js`), with how that `lies`, in the page's words, and `hands`, how many are in each of its batteries if they're short of them. The Rock's he `holds` himself, and the Armament comes in
 * against him there. The Sublime Porte's is the Sultan's, his `ally`: its batteries fight on his side, but their own officers command them. (The Armament's met in no other, but at sea off it, on the land the tiles show.)
 * `errand` is what the French are about till they find out he's there (`sendOut`, errand.js), or, at a port, `asleep`, how near he may come before anybody sees him, units; without either, they know from the first.
 * `goal` is what wins it, beaten all of them or not (`goalMet`, staged.js); without one, only beating them all does. `word` is a line of the page's about it, if there's more to say.
 * `spaces` is how many of his own ships he may bring (`mostAt`): one unless it says; one or two to begin with, more as he goes west, and at the narrows as many as he can man (the owner's).
 * `out` is the one way he may leave by, once the thing's done and all through the battle (`WayOut`, wayout.js): a side of the map, and how far from its middle he's clear of them, if it isn't the usual; or a list, if there's more than one way, any that leads only one way on saying where (`to`). A battle that's only to beat them all has none: there's nobody left to get away from.
 * `draught` is the deepest any ship of his may be that goes there (`DRAUGHT`, config.js), where there are shoals all over it: what makes a little ship worth having (the owner's). `berths` and `traders` say where the French ships, and the neutrals, lie in a real harbour, in order, if it isn't at its usual moorings; and `sally`, that they come out at once.
 * `ashore` is a party of a ship's people on the beach, `hands` of her crew and not over and above it, who'll row back to her when the alarm's given; `guests`, those of one ship's people who are aboard another when it is, likewise. `wrecks` are only to be seen: `[hull, x, y, degrees]`.
 * `joins` is `who` of the captains (captains.js) throws in with him for winning it, and the ship they were `from`, if they only can when she's his, or beaten: only where the story has a reason for it.
 * `blows` is the quarter the wind's in, degrees round from the east by the south, where it matters to the plan of it; else it's whatever the map's code brings. `seed` lays the same map every time, `comes` always has him come in by the same side of it, and an errand's `stations` say just where each of the French lies on it, and sails (`sendOut`): for a battle that hangs on where things are.
 * `play` makes a story of it, the first time he comes: `ready`, that it begins as the ships lie, with none to be placed, and `at`, where his do then (`layAt`, staged.js);
 * `gift`, a ship that's his from the first, `people` naming her crew (`names.js`), if she comes through it (one in `guise` passes for a neutral, till she does something hostile; one `packed` is a fireship, and goes up so many times as hard); `escort`, ships on his side that sail for themselves (`ally`); `cues`, what happens as it goes on, and `fetch`, somebody to be fetched off a quay, where (`on`, a point of the harbour's plan), how near a ship must come and how slowly (`Staged`);
 * and `reward`, ships that join him for winning, hands and all, so long as one of any `escort` came through it.
 * (Some are keyed by the town they were first named for: campaigns kept from one visit to the next go by the keys.)
 * How to make one: GUIDES/campaign-missions.md.
 */
/** What makes a big frigate of one. No other ship of the line but the Armament's is ever there to be taken (the owner's): any of those he takes is his, wherever it was, and England sends him one once it's beaten (`RELIEF`). */
const BIG = { extra: 2, guns: 14, gunWeight: 'heavy' };
export const PLACES = {
  // Where he begins, and must win before he goes anywhere: a duel.
  cyprus: { name: 'Cyprus', at: [60, 20], enemy: ships(['sloop', 'Colibri', { crew: 17 }]), word: 'One sloop against another.', play: { ready: true } },
  // Where the Armament lies to begin with, at its repairs, with one frigate to be cut out from the lee of it (`lair`); and only those it left behind after that: prisoners to be got out of a brig at anchor.
  nile: { name: 'The Nile', at: [59, 25], seed: 201, comes: 'north', out: { side: 'west' }, spaces: 2, wrecks: [['line', 20, 338, 176], ['line', 92, 352, 200], ['frigate', 292, 366, 165], ['line', 372, 348, 20], ['line', -70, 356, 148]],
    errand: { stations: { Mutine: { at: [160, 312, 180] }, Vautour: { at: [20, 300, 200] } } }, // (her bare side to the shore, with just water enough inside her)
    goal: { beat: 'Mutine' },
    enemy: ships(['brig', 'Mutine', { crew: 12 }, { moored: true, held: 14, hurt: { guns: [0, 1, 2], masts: [1] } }], ['gunboat', 'Vautour', { crew: 14 }]),
    lair: { blows: 8, goal: { take: 'Diane' }, word: 'The Armament lies at anchor under repair, and one of its frigates a little way off from the rest.', state: { Diane: { crew: 13, moored: true, held: 0 } }, errand: { stations: {
      Orient: { at: [90, 262, 178] }, Franklin: { at: [172, 258, 176] }, Spartiate: { at: [252, 262, 180] }, Aquilon: { at: [332, 266, 184] }, Guerrier: { at: [130, 176, 178] }, Conquérant: { at: [212, 172, 180] }, 'Guillaume Tell': { at: [292, 176, 182] },
      Salamandre: { at: [392, 214, 180] }, Bombarde: { at: [448, 262, 180] }, Justice: { at: [60, 120, 190] }, Artémise: { at: [372, 110, 180] }, Diane: { at: [-180, 250, 170] } } } } },
  // A convoy to be seen clear.
  lycia: { name: 'Lycian Shore', at: [57, 18], comes: 'east', out: { side: 'west' }, errand: 'cruise', enemy: ships(['sloop', 'Levrette', { crew: 14 }], ['gunboat', 'Crachefeu', { crew: 10 }]), word: 'A Dutch convoy wants an escort.',
    goal: { safe: ['Vrouw Anna', 'Zeester'] }, joins: { who: 'griet' }, play: { escort: ships(['fluyt', 'Vrouw Anna'], ['trawler', 'Zeester']), reward: ships(['brig', 'Halcyon', { crew: 16 }]) } },
  // Two against him, till one of them changes sides.
  crete: { name: 'Crete', at: [50, 20], errand: 'cruise', enemy: ships(['brig', 'Railleur', { crew: 28 }], ['brig', 'Speedy', { crew: 28 }, { held: 0 }]), word: 'One of them is a British brig, taken at the Nile.',
    joins: { who: 'pike', from: 'Speedy' }, play: { cues: [{ key: 'signal', turn: 3, of: 'Speedy' }, { key: 'rising', turn: 6, rise: 'Speedy' }] } },
  // Three small ships, busy robbing another.
  cyclades: { name: 'The Cyclades', at: [52, 16], spaces: 2, errand: { beside: 'Windhond' }, enemy: ships(['gunboat', 'Guêpe', { crew: 16 }], ['sloop', 'Mutin'], ['sloop', 'Étourdie', { crew: 16 }]), neutral: ships(['fluyt', 'Windhond', { crew: 10 }, { moored: true }], ['trawler', 'Meermin', { crew: 6 }]), make: { isles: 4 },
    joins: { who: 'eleni', from: 'Guêpe' } },
  // A present, and an ambush.
  porte: { name: 'Sublime Porte', at: [56, 10], port: true, map: 'porte', holds: 'player', ally: true, out: [{ side: 'south', at: 430 }, { side: 'north', at: 660, to: 'sevastopol' }], lies: 'The Golden Horn, under the Seraglio', word: 'The Sultan has a present for you.', goal: { away: 'Yildiz' }, joins: { who: 'kemal', from: 'Yildiz' }, play: {
    ready: true, at: [[-170, 150, 100], [-110, 120, 100]], gift: ships(['galley', 'Yildiz', { extra: 4, crew: 48 }]), people: 'sultan',
    cues: [{ key: 'ambush', turn: 3, come: ships(['frigate', 'Hirondelle'], ['frigate', 'Bergère']), from: [-590, 360] }] } },
  // A frigate with no masts in her, to be cut out from her anchorage before they're stepped.
  sevastopol: { name: 'Black Sea', at: [64, 3], seed: 301, comes: 'south', spaces: 2, out: { side: 'south' }, errand: { stations: { Sérieuse: { at: [60, -372, 90] }, Hargneuse: { at: [-60, -300, 90] }, Corcyre: { at: [-260, -180, 0], route: [[240, -200], [-280, -190]] } } }, // (her bare side, and no gunboat, to the east)
    enemy: ships(['frigate', 'Sérieuse', { crew: 22 }, { moored: true, bare: true, hurt: { guns: [0, 1, 2, 3], masts: [] } }], ['gunboat', 'Hargneuse'], ['brig', 'Corcyre', { crew: 26 }]), neutral: ships(['fluyt', 'Zeepaard', { crew: 10 }]),
    goal: { take: 'Sérieuse' } },
  // A sloop to be cut out while most of her people are ashore, before her consort's back.
  cyrene: { name: 'Cyrenaica', at: [46, 23], seed: 401, comes: 'north', out: { side: 'west' }, errand: { stations: { Alouette: { at: [206, 350, 150] } } }, ashore: [{ from: 'Alouette', hands: 12, at: [60, 420] }], enemy: ships(['sloop', 'Alouette', { crew: 20 }, { moored: true }]), neutral: ships(['whaler', 'Jonas', { crew: 12 }]), goal: { take: 'Alouette' },
    play: { cues: [{ key: 'back', turn: 8, come: ships(['brig', 'Fidèle']), from: [0, -590] }] } },
  // A prison ship to be stopped before she's across the map.
  ionian: { name: 'Ionian Isles', at: [42, 16], spaces: 2, comes: 'east', out: { side: 'west' }, errand: { passage: 'Espérance' }, enemy: ships(['brig', 'Hasard'], ['brig', 'Salamine', { crew: 26 }], ['sloop', 'Pétrel'], ['fluyt', 'Espérance', { crew: 12 }, { held: 16 }]), neutral: ships(['trawler', 'Kabeljauw', { crew: 6 }]), make: { isles: 3 },
    goal: { beat: 'Espérance' }, joins: { who: 'flint', from: 'Espérance' } },
  // Our own men, chained to the oars of what's to be fought, where nothing that draws much water can go.
  venice: { name: 'Venice Lagoon', at: [34, 2], spaces: 2, draught: 'shallow', out: { side: 'south' }, comes: 'south', errand: 'cruise', enemy: ships(['galley', 'Bucentaure', { crew: 40 }, { held: 24 }], ['gunboat', 'Arrogante'], ['gunboat', 'Tyrannique', { crew: 18 }]), neutral: ships(['fluyt', 'Halve Maen', { crew: 10 }]), make: { ...land('Marsh'), shoals: 3, spits: 4 },
    goal: { beat: 'Bucentaure' }, joins: { who: 'zorzi', from: 'Bucentaure' } },
  // A big frigate far too strong for him, lying over shoals that keep out her like, and a fireship to send among her people.
  sirte: { name: 'Gulf of Sirte', at: [41, 25], held: 16, draught: 'middling', out: { side: 'west' }, enemy: ships(['frigate', 'Généreux', { ...BIG, crew: 46 }, { moored: true, held: 0 }], ['frigate', 'Frelon', { guns: 6, gunWeight: 'light', crew: 32 }, { held: 0 }]), night: true, make: { shoals: 2 },
    goal: { beat: 'Généreux' }, play: { gift: ships(['fluyt', 'Oude Lotte', { crew: 14 }, { guise: true, packed: 5 }]) }, errand: { stations: { Généreux: { at: [-110, 290, 170] }, Frelon: { at: [60, 262, 190] } } }, seed: 101, comes: 'north' },
  // A frigate to be cut out by night from under a sleeping castle, and sailed out again past everybody she's woken.
  tripoli: { name: 'Tripoli', at: [36, 23], port: true, map: 'tripoli', hands: 12, asleep: 70, night: true, out: { side: 'north' }, lies: 'The harbour, behind its reef and shoals', enemy: ships(['frigate', 'Leander', { crew: 14 }, { moored: true, held: 20, hurt: { guns: [0, 1, 2, 5, 6], masts: [2] } }], ['brig', 'Scorpion', { crew: 24 }]), neutral: ships(['trawler', 'Garnaal', { crew: 6 }], ['fluyt', 'Vliegende Vis', { crew: 10 }]),
    berths: [[372, 590, -70], [392, 540, -60]], goal: { take: 'Leander' }, joins: { who: 'rahma' } },
  // A big frigate with nearly all her people at a party, at the bottom of a harbour nobody can get into but a merchantman.
  malta: { name: 'Malta', at: [38, 20], spaces: 2, port: true, map: 'malta', hands: 9, asleep: 210, night: true, out: { side: 'west', at: 430 }, lies: 'The harbour, behind its narrow mouth',
    enemy: ships(['frigate', 'Carthage', { ...BIG, crew: 10 }, { moored: true, held: 0 }], ['frigate', 'Boudeuse', { crew: 60 }, { held: 0 }]), neutral: ships(['fluyt', 'Gouden Leeuw', { crew: 8 }, { moored: true, packed: 5 }], ['fluyt', 'Zwarte Ruiter', { crew: 8 }, { moored: true, packed: 5 }]),
    berths: [[940, 712, -126], [800, 620, -216]], traders: [[785, 147, -60], [727, 169, -60]], guests: { of: 'Carthage', at: 'Boudeuse', hands: 34 },
    goal: { beat: 'Carthage' }, joins: { who: 'matteo' }, play: { cues: [{ key: 'revolt', after: 'Carthage', revolt: 'Fort St Angelo', hands: 24, people: 'malta' }] } },
  // A ship full of soldiers, to be kept from where she's bound.
  naples: { name: 'Bay of Naples', at: [36, 11], comes: 'south', out: { side: 'west' }, errand: { passage: 'Marie-Galante' }, spaces: 2, enemy: ships(['frigate', 'Fortune', { crew: 34 }], ['brig', 'Sardine'], ['fluyt', 'Marie-Galante', { crew: 34 }, { held: 8 }]), neutral: ships(['fluyt', 'Goudvink', { crew: 10 }]),
    goal: { beat: 'Marie-Galante' } },
  // A line of them lying in wait, to be taken one at a time.
  bon: { name: 'Cape Bon', at: [32, 18], errand: 'anchor', spaces: 3, comes: 'east', out: { side: 'north' }, enemy: ships(['galley', 'Sirène', {}, { held: 16 }], ['frigate', 'Égyptienne'], ['brig', 'Bécasse', { crew: 26 }], ['gunboat', 'Fauvette']), neutral: ships(['whaler', 'Walvis', { crew: 14 }]), make: { coast: SIDES_OF_MAP.west, shore: 3 },
    goal: { beat: 'Sirène' } },
  // A bomb ship, to be got close to.
  genoa: { name: 'Ligurian Sea', at: [30, 4], errand: 'cruise', spaces: 3, comes: 'south', out: { side: 'west' }, enemy: ships(['bomb', 'Foudre'], ['frigate', 'Courageuse'], ['brig', 'Ligurienne'], ['sloop', 'Renard']), neutral: ships(['fluyt', 'Zilveren Maan', { crew: 10 }]), goal: { beat: 'Foudre' } },
  // The narrows, a day short of the Rock, with everything the French have at sea drawn across them: all he can man against all of that, and whatever doesn't get by is lost to him.
  alboran: { name: 'Alboran Narrows', at: [14, 17], spaces: Infinity, comes: 'east', out: { side: 'west', at: 420 }, goal: { through: true }, word: 'Every ship you can man may sail. Any left behind, or that don’t get through, the French will have.', make: { coast: SIDES_OF_MAP.north | SIDES_OF_MAP.south, ...land('Olives'), shoals: 3, shore: 3 },
    enemy: ships(['frigate', 'Duquesne', BIG], ['frigate', 'Sensible'], ['frigate', 'Vestale'], ['frigate', 'Alceste'], ['brig', 'Lodi'], ['brig', 'Cygne'], ['brig', 'Alerte'], ['galley', 'Hydre', {}, { held: 20 }], ['bomb', 'Éclatante'], ['sloop', 'Pluvier'], ['sloop', 'Furet'], ['gunboat', 'Incommode'], ['gunboat', 'Rafale']) },
  // The first of the two great battles.
  gibraltar: { name: 'Gibraltar', at: [10, 18], spaces: 4, port: true, map: 'gibraltar', holds: 'player', lies: 'The harbour, under the Rock' },
  // One of our own, the biggest frigate we have, to be taken back.
  lisbon: { name: 'Atlantic', at: [3, 13], errand: { passage: 'Swiftsure' }, spaces: 3, comes: 'south', out: { side: 'south' }, enemy: ships(['frigate', 'Swiftsure', { ...BIG, crew: 34 }, { held: 36, hurt: { guns: [7, 8, 9, 10], masts: [0, 2] } }], ['frigate', 'Minerve'], ['frigate', 'Carrère'], ['brig', 'Néarque']), neutral: ships(['whaler', 'Potvis', { crew: 14 }]),
    goal: { take: 'Swiftsure' }, joins: { who: 'hawke', from: 'Swiftsure' } },
  // The other, and the last: Nelson to be fetched off the quay, and then got away with. (Before the Armament's beaten he isn't there, and there's only their squadron to be dealt with: `early`.)
  toulon: { name: 'Toulon', at: [25, 6], spaces: 4, port: true, map: 'toulon', sally: true, out: { side: 'east' }, lies: 'The arsenal, behind its two roads', enemy: ships(['line', 'Indivisible'], ['frigate', 'Junon'], ['frigate', 'Créole'], ['bomb', 'Volcan']), goal: { fetch: 'Nelson', say: 'Fetch Nelson off the quay' },
    early: { enemy: ships(['frigate', 'Romaine', BIG], ['frigate', 'Junon'], ['frigate', 'Créole'], ['bomb', 'Volcan']), goal: { beat: ['Romaine', 'Junon', 'Créole', 'Volcan'], say: 'Take or sink every ship they have there' } },
    play: { fetch: { on: [958, 435], within: 50, slow: 6 }, cues: [{ key: 'trap', fetched: true, come: ships(['line', 'Jemmapes'], ['frigate', 'Muiron'], ['frigate', 'Badine']), from: [640, 120] }] } },
};
/** A place as it's spoken of: "Malta", "the Gulf of Sirte". */
export const called = (place) => PLACES[place].name.replace(/^(The )?(?=.*(Shore|Nile|Porte|Cyclades|Isles|Gulf|Bay|Sea|Atlantic|Lagoon))/, 'the ');

export const START = 'cyprus';
/** Where the Armament is bound, and where Nelson's held once it's beaten, the last place of all. */
export const ROCK = 'gibraltar';
/** The narrows before it, which everybody must pass: whoever's been through there has Gibraltar next. */
export const STRAIT = 'alboran';
export const LAST = 'toulon';

/**
 * The ways between them, each `[from, to, ...the tiles of sea it bends at]`, set down from east to west but sailed either way: as straight as the land lets them be, so it's
 * plain what they join. Seven turns is the shortest road to the Rock. Everything off that road (the Sublime Porte and the Black Sea beyond it, Venice,
 * Tripoli, the Ligurian Sea, the Atlantic, Toulon, the Nile itself) is something to be had for the turns it costs. None is ever shut. All of them come together at the narrows (`STRAIT`).
 */
export const WAYS = [
  ['cyprus', 'nile'],
  ['cyprus', 'lycia'],
  ['cyprus', 'crete'],
  ['nile', 'crete'],
  ['lycia', 'cyclades', [53, 18.9]],
  ['crete', 'cyclades'],
  ['crete', 'cyrene'],
  ['cyclades', 'porte', [52.3, 11.6]],
  ['porte', 'sevastopol', [56, 8]],
  ['cyclades', 'ionian', [46.9, 18.2]],
  ['cyrene', 'ionian'],
  ['cyrene', 'sirte'],
  ['ionian', 'venice', [42, 9.3]],
  ['ionian', 'malta'],
  ['sirte', 'tripoli'],
  ['sirte', 'malta'],
  ['tripoli', 'malta'],
  ['malta', 'naples', [37.9, 14]],
  ['malta', 'bon'],
  ['naples', 'genoa', [32.5, 9.9]],
  ['naples', 'alboran', [28.6, 14.6]],
  ['bon', 'alboran', [31.6, 15.6]],
  ['genoa', 'alboran', [24.6, 9.4], [20.4, 13.4]],
  ['toulon', 'alboran', [21, 10.4]],
  ['alboran', 'gibraltar'],
  ['gibraltar', 'lisbon', [4.5, 17.5]],
  ['genoa', 'toulon', [27.5, 5]],
].map((w) => ({ from: w[0], to: w[1], by: w.slice(2) }));
/** Where a way leads from `place`: its other end, or null if it doesn't touch there. */
export const beyond = ({ from, to }, place) => (place === from ? to : place === to ? from : null);

/** Turns it takes to sail from one place to another by the shortest road, `open` saying which ways may be sailed. */
export function turnsTo(from, to, open = () => true) {
  const far = new Map([[from, 0]]);
  for (const [k, n] of far) for (const w of WAYS) {
    const on = open(w) && beyond(w, k);
    if (on && !far.has(on)) far.set(on, n + 1);
  }
  return far.get(to) ?? Infinity;
}

/** The Armament: every ship of it, wherever it's met. (Thirteen of the line and four frigates fought at the Nile; Nelson had six of the one and one of the other before they had him: the owner's.) Those he sinks or takes are gone from it for good. */
export const ARMAMENT = ships(['line', 'Orient'], ['line', 'Franklin'], ['line', 'Guerrier'], ['line', 'Spartiate'], ['line', 'Aquilon'], ['line', 'Conquérant'], ['line', 'Guillaume Tell'], ['frigate', 'Diane'], ['frigate', 'Justice'], ['frigate', 'Artémise'], ['bomb', 'Salamandre'], ['bomb', 'Bombarde']);
/** What beats it, wherever it's met: its ships of the line gone, the rest have no more stomach for it. */
/** What comes out from England to join him once the Armament's beaten, at the Rock or anywhere else, and never before (the owner's): till then he has only what he's come by on the way. */
export const RELIEF = ships(['line', 'Victory'], ['bomb', 'Vesuvius']);
const BROKEN = Object.freeze({ beat: ARMAMENT.filter((s) => s.hull === 'line').map((s) => s.name), struck: true, say: 'Take or sink the ships of the line' });
/** Where it lies to begin with, and the turns it stays there, putting right what Nelson did to it; then it goes a place a turn, as he does, and so the turn it's at the Rock. */
export const HAVEN = 'nile';
export const PAUSE = 4;
const LEGS = turnsTo(HAVEN, ROCK);
export const COMES = PAUSE + LEGS;
/** The places it may make for next from one: any that brings it a turn nearer the Rock. That much anybody can tell. */
const onward = (place) => WAYS.map((w) => beyond(w, place)).filter((k) => k && turnsTo(k, ROCK) === turnsTo(place, ROCK) - 1);
/** The road it takes in a campaign, place by place: one of the shortest, by the campaign's seed, and nobody's told which. The last asked for is kept. */
let laid = { seed: null };
export function roadOf(seed) {
  if (laid.seed !== seed) {
    const roll = streamOf(seed, 'armament'), places = [HAVEN];
    while (places.at(-1) !== ROCK) { const all = onward(places.at(-1)); places.push(all[Math.floor(roll() * all.length)]); }
    laid = { seed, places, ways: places.slice(1).map((to, k) => WAYS.find((w) => w.from === places[k] && w.to === to)) };
  }
  return laid;
}
/** How many legs of it it's sailed by a `turn` (or part of the way through one). */
export const marched = (turn) => Math.max(0, Math.min(LEGS, turn - PAUSE));

/**
 * The patrols that move in wherever he's been, from the least to the strongest, each with a neutral or two it has stopped if there's nothing else to be won by it: one of the
 * two a turn's own dice choose. How strong goes by how far west the place lies, but never more than his own company is fit for (`FIT`: under so many
 * men, no stronger), so there are always ships and sailors to be had for a turn, however low he's brought.
 */
const PATROLS = [
  [[[['rowboat', { crew: 2 }]], ['trawler']], [[['rowboat', { crew: 3 }]], ['trawler', 'trawler']]],
  [[[['gunboat', { crew: 14 }]], ['trawler']], [[['sloop', { crew: 12 }]], []]],
  [[[['sloop']], []], [[['gunboat']], ['fluyt']]],
  [[[['brig', { crew: 24 }]], []], [[['sloop'], ['gunboat']], []]],
  [[[['brig'], ['sloop']], []], [[['galley'], ['gunboat']], ['trawler']]],
  [[[['frigate'], ['sloop']], []], [[['brig'], ['brig']], ['fluyt']]],
];
const FIT = [12, 30, 60, 110, 170];
/** What they're called: nothing any other ship in the campaign is. */
const FRENCH = ['Ariane', 'Belette', 'Curieux', 'Dédaigneuse', 'Épervier', 'Fouine', 'Gracieuse', 'Héroïne', 'Insurgente', 'Jalouse', 'Légère', 'Magicienne', 'Naïade', 'Observateur', 'Poulette', 'Requin', 'Sylphe', 'Topaze', 'Utile', 'Vigilante'];
const DUTCH = ['Bonte Koe', 'Dolfijn', 'Eenhoorn', 'Grutto', 'Kievit', 'Lepelaar', 'Oude Jan', 'Pelikaan', 'Snoek', 'Vrouw Antje'];
/** The patrol he'll find at `place` next turn: the same for as long as he puts off going there, and another the turn after. */
function patrolAt(place, { seed, turn, men, fleet }) {
  const roll = streamOf(seed, `patrol:${place}:${turn}`), far = Math.max(0, Math.min(PATROLS.length, turnsTo(START, place)) - 1), able = FIT.filter((n) => men.length >= n).length;
  const [french, dutch] = PATROLS[Math.min(far, able)][roll() < 0.5 ? 0 : 1], taken = new Set(fleet.map((s) => s.name));
  const named = (list) => {
    const start = Math.floor(roll() * list.length), turned = [...list.slice(start), ...list.slice(0, start)];
    const name = [...turned, ...turned.map((n) => `${n} II`), ...turned.map((n) => `${n} III`)].find((n) => !taken.has(n)) ?? `${list[start]} ${taken.size}`;
    taken.add(name);
    return name;
  };
  return { enemy: ships(...french.map(([hull, changes]) => [hull, named(FRENCH), changes])), neutral: ships(...dutch.map((hull) => [hull, named(DUTCH)])), night: roll() < 0.25 };
}

/** How far short of a bend a way begins to turn, in tiles. */
const TURN = 0.9;
/** A way as a line of points in tiles, straight from place to place but for its bends, each rounded off in `n` steps. */
export function curveOf({ from, to, by }, n = 8) {
  const pts = [PLACES[from].at, ...by, PLACES[to].at].map(([x, y]) => [x + 0.5, y + 0.5]);
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const b = pts[i], short = [pts[i - 1], pts[i + 1]].map((p) => {
      const t = Math.min(0.5, TURN / Math.hypot(p[0] - b[0], p[1] - b[1]));
      return [0, 1].map((j) => b[j] + (p[j] - b[j]) * t);
    });
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      out.push([0, 1].map((j) => short[0][j] * (1 - t) ** 2 + 2 * b[j] * t * (1 - t) + short[1][j] * t * t));
    }
  }
  out.push(pts.at(-1));
  return out;
}

/** How far back along the last of a way it's judged where a ship comes in from, in tiles. */
const LAST_OF = 2.5;
/** Which way a ship come to `place` from `from` lies as she comes in, by the last of the way there: so far east and so far south, a unit off. */
function offingOf(place, from) {
  const way = WAYS.find((w) => beyond(w, place) === from), pts = curveOf(way);
  if (way.from === place) pts.reverse();
  const [x, y] = pts.at(-1), back = pts.findLast(([i, j]) => Math.hypot(i - x, j - y) >= LAST_OF) ?? pts[0], far = Math.hypot(back[0] - x, back[1] - y);
  return [(back[0] - x) / far, (back[1] - y) / far];
}
/**
 * The side of the map he comes in by to the battle at `place`, the enemy across it from him: the way he sailed there, or, if it's the Armament that comes, away from
 * the way it does; and never a side that's land (`coast`).
 */
function sideFor(place, campaign, met, coast) {
  const { at, log, turn, seed } = campaign, here = place === at, off = [0, 0];
  const lean = ([x, y], by) => { off[0] += x * by; off[1] += y * by; };
  if (met) {
    const { places } = roadOf(seed), now = turn + (here ? 0 : 1), k = marched(now);
    if (k > marched(now - 1)) lean(offingOf(place, places[k - 1]), -1);
  }
  if (!here) lean(offingOf(place, at), 1);
  if (Math.hypot(...off) < 0.2 && log.length > 1) lean(offingOf(at, log.at(-2)), 1); // (both by the one way, or neither come from anywhere: as he last sailed)
  const out = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] }, facing = ([x, y]) => x * off[0] + y * off[1];
  return Object.keys(out).filter((side) => !(coast & SIDES_OF_MAP[side])).sort((a, b) => facing(out[b]) - facing(out[a]))[0] ?? 'east';
}

/** The tiles of the piece of land each tile belongs to: how a small island is told from the main. */
const PIECES = (() => {
  const size = new Map(), key = (x, y) => y * ACROSS + x;
  for (let y = 0; y < DOWN; y++) for (let x = 0; x < ACROSS; x++) {
    if (!isLand(x, y) || size.has(key(x, y))) continue;
    const piece = [[x, y]], n = { tiles: 1 };
    size.set(key(x, y), n);
    for (const [i, j] of piece) for (const [u, v] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      if (!isLand(u, v) || size.has(key(u, v))) continue;
      size.set(key(u, v), n);
      n.tiles++;
      piece.push([u, v]);
    }
  }
  return (x, y) => size.get(key(x, y))?.tiles ?? 0;
})();
/** The most tiles there are in an island a battle is fought among, rather than beside as a coast. */
const ISLE = 5;
/** How far off, in tiles, an island is still in the battle, and what so many of them make on the `isles` slider. */
const NEAR = 3;
const islesFor = (n) => (n > 5 ? 4 : n > 2 ? 3 : Math.min(n, 2));

/**
 * What the tiles about a place make of a battle's map (`CHOICES`, atlas.js): the main within a tile of it on any side is a coast on
 * that side, or in a corner if that's all there is of it; the small islands near are its islands; and the land is of the kind there's most of.
 */
export function landAbout([x, y]) {
  const main = (i, j) => PIECES(x + i, y + j) > ISLE;
  const beside = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };
  const corners = { northeast: [1, -1], southeast: [1, 1], southwest: [-1, 1], northwest: [-1, -1] };
  let coast = 0;
  for (const [side, [i, j]] of Object.entries(beside)) if (main(i, j)) coast |= SIDES_OF_MAP[side];
  for (const [corner, [i, j]] of Object.entries(corners)) {
    if (main(i, j) && !besides(corner).some((side) => coast & SIDES_OF_MAP[side])) coast |= CORNERS_OF_MAP[corner];
  }
  let isles = 0;
  const kinds = new Map();
  for (let j = -NEAR; j <= NEAR; j++) for (let i = -NEAR; i <= NEAR; i++) {
    const off = Math.max(Math.abs(i), Math.abs(j)), kind = CLIME[tileAt(x + i, y + j)];
    const small = isLand(x + i, y + j) && !main(i, j);
    if (small) isles++;
    // What lies close by tells the most.
    if (kind !== undefined) kinds.set(kind, (kinds.get(kind) ?? 0) + (small ? 1.5 : 1) / off ** 2);
  }
  const clime = [...kinds].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  return { coast, isles: islesFor(isles), clime };
}

/** The map a campaign's battles are made from, all sea till the tiles say what's about it, and how a coast there is laid. */
const MAP = 'islands';
const PLAIN = { shoals: 1, shore: 2, size: 1, bays: 2, fauna: 3 };

/** Hands a ship can't fight without: a couple more than she'd strike at. (One can take a boat out.) */
export const leastHands = ({ hull }) => (HULLS[hull].dogged ? 1 : Math.round(CREW.strikeFrac * HULLS[hull].start.crew) + 2);
/** Hands her kind is built to sail with, and the most she has berths for. */
export const fullHands = ({ hull }) => HULLS[hull].start.crew;

/** Nelson's men in the hold of a French ship, set free if she's taken (a rowing boat has no hold). */
const heldIn = (s) => s.held ?? (s.hull === 'rowboat' ? 0 : Math.round(HELD * fullHands(s)));

/** What's to happen in the battle at a place, if he's not been there and it isn't the Armament he finds: null if it's a battle like any other. */
const playAt = (place, campaign, met = campaign.meets(place)) => ((!met && (place === START ? campaign.opening : !campaign.quiet(place)) && !(place === LAST && !campaign.beaten) && PLACES[place].play) || null);
/** The most of his ships that ever sail together: the spaces on the page he chooses them on. */
export const SPACES = 4;
/** The most of his ships there could be room for anywhere: a squadron. */
const SQUADRON = 16;
/** Whether the Armament still lies at the Nile under repair, for him to find there at the end of the next leg: then there's a battle of its own to be had of it (`lair`). */
export const inLair = (place, campaign, met = campaign.meets(place)) => met && place === HAVEN && campaign.turn + (place === campaign.at ? 0 : 1) <= PAUSE;
/** ...and the most he may take to a place: all of them against the Armament at sea, two to clear out a patrol, and at the narrows the first time, every one he has. */
export const mostAt = (place, campaign) => {
  const met = campaign.meets(place);
  if (!met && campaign.quiet(place) && place !== START && place !== ROCK) return 2;
  return met && !inLair(place, campaign) ? SPACES : Math.max(1, Math.min(PLACES[place].spaces ?? 1, Math.max(SPACES, Math.min(SQUADRON, campaign.fleet.length))));
};
/** Whether every ship he has should sail for a place: where any that doesn't get through it is lost to him. */
export const allSail = (place, campaign) => !!PLACES[place].goal?.through && !campaign.meets(place) && !campaign.quiet(place);
/** Draughts, the least first. */
const DEEP = ['shallow', 'middling', 'deep'];
const draws = ({ hull }) => DEEP.indexOf(HULLS[hull].draught);
/** The deepest draught there's water for at a place, by its name, as he'd find it next turn: null if it's all one. With nothing in his fleet that'll float there, it's as deep as the least of them wants (somebody knows a channel). */
export function draughtAt(place, campaign) {
  const { draught } = PLACES[place];
  if (!draught || campaign.meets(place) || campaign.quiet(place)) return null;
  const most = Math.max(DEEP.indexOf(draught), Math.min(...campaign.fleet.map(draws)));
  return most < DEEP.length - 1 ? DEEP[most] : null;
}
/** Whether there's water enough for `ship` at a place. */
export const floatsAt = (ship, place, campaign) => { const most = place && draughtAt(place, campaign); return !most || draws(ship) <= DEEP.indexOf(most); };
const berths = new Map();
export const mostHands = (d) => {
  const key = [d.hull, d.extra, d.guns, d.gunWeight].join();
  if (!berths.has(key)) berths.set(key, deriveStats(fit(designOf(d.hull, d))).berths);
  return berths.get(key);
};
/** What a ship's worth in a fight, to say which should have sailors first. */
const worth = (d) => HULLS[d.hull].length * HULLS[d.hull].beam * (HULLS[d.hull].civilian ? 0.25 : 1) * (1 + 0.15 * Math.max(0, (d.guns ?? 0) - (d.hurt?.guns.length ?? 0)) + (HULLS[d.hull].slide || HULLS[d.hull].mortar ? 1 : 0));

/** Nelson's men, prisoners in the hold of every Frenchman since the Nile: the share of a full crew of hers there are of them, set free if she's taken, unless it's known how many she has (`held`). */
const HELD = 0.15;

/** The ship he begins with: as good a sloop as is built, and every man of his has a berth in her, with some to spare (the owner's: sailors are to be scarce). */
export const FIRST = ships(['sloop', 'Nimble', { extra: 1, guns: 8, crew: 22 }])[0];

/** His first mate, who's with him from the first: he tells the story (`story.js`), and like the admiral he always lives to fight another day. */
export const MATE = 'Thomas Softy';
/** Who has the Armament. (No other squadron of theirs has an admiral with it.) */
export const FOE = 'Amiral Bouillabaisse';
/** ...and what he's good at: going over people. */
export const FOE_SKILLS = Object.freeze({ ram: 3, guns: 1 });

/**
 * The battle at a place, as the muster page would give it. Its ships and the choices its map is made by are always the same, but not the map itself: that's drawn afresh each time he
 * goes there (but for a real harbour), and the same for as long as he hasn't sailed. `men` is who
 * sails in each of his ships (`Campaign.companies`). If the Armament will be there when he is, it's the Armament he fights, and nobody else has
 * stayed to see it; and at the Rock he holds the harbour, its batteries after his ships. Anywhere he's been already a `patrol` has moved in, and if he won the port there it's he who holds it. `enemy` is empty only at the Rock before the Armament comes, or after.
 * At a port of an `ally`'s its batteries are with him. `play` is what's to happen there (`PLACES`), or null: then there may be nobody of the enemy's to begin with, only some to come (`cues`). `goal` is what wins it, if it isn't beating them all. `comes` is the side of the map he comes in by (`sideFor`), but at a real harbour, whose way in is where it is.
 * `hidden`: he can't see the French as he places his ships, for it's they who are coming at him: in a harbour he holds, or where the Armament has come upon him. Sailing in to attack he sees them all (the owner's), but any still to come.
 * (`met`, given: for the page to tell of it as far as he knows himself.)
 */
export function battleAt(place, campaign, met = campaign.meets(place)) {
  const play = playAt(place, campaign, met), been = campaign.quiet(place) && !play, patrol = !met && been && place !== ROCK, lair = inLair(place, campaign, met), own = lair || (!met && !patrol), base = PLACES[place]; // (`own`: it's the place's own battle, and no other come upon there)
  const first = lair ? { ...base, ...base.lair } : place === LAST && !campaign.beaten ? { ...base, ...base.early } : base;
  const { enemy = [], neutral = [], night = false } = patrol ? patrolAt(place, campaign) : met ? { ...first, enemy: campaign.armament.map((s) => ({ ...s, ...(lair && first.state[s.name]) })), neutral: [] } : first;
  const again = own && !met && place === LAST ? campaign.forfeit : []; // (and at Toulon, whatever of his they had off him at the narrows)
  const holds = first.holds ?? (patrol && campaign.won.includes(place) ? 'player' : 'enemy');
  const map = ((!met || first.holds === 'player') && first.map) || MAP, forts = MAPS[map].port && (enemy.length || play) ? garrisonOf(map, first.hands) : [];
  // (A ship he took there is his, and can't be there when he comes again. What else is left of a place's guns and ships from the last time is still to be settled: for now it's all there.)
  const left = (list) => structuredClone(list.filter((s) => !campaign.fleet.some((o) => o.name === s.name)));
  const make = MAPS[map].port ? asMade(map) : { ...asMade(MAP), ...PLAIN, ...landAbout(first.at), ...first.make };
  const friends = (list, how) => (list ?? []).map((s) => ({ ...s, ...how }));
  return {
    ships: {
      player: [...campaign.sailing.map((s) => ({ ...s, crew: s.hands })), ...friends(play?.gift, { gift: true, people: play?.people }), ...friends(play?.escort, { ally: true }), ...(holds === 'player' ? forts : [])],
      enemy: [...left(enemy), ...left(again).slice(0, SQUADRON - enemy.length), ...(holds === 'enemy' ? forts : [])], neutral: left(neutral),
    },
    men: campaign.companies.aboard,
    captain: play?.gift && first.joins && play.gift.some((s) => s.name === first.joins.from) ? joining(first.joins.who) : null, // (who comes with a ship that's given him)
    weather: night ? 'night' : 'day', wind: true, blows: (own && first.blows) ?? null, terrain: map, holds, hands: first.hands, errand: (met && !lair) || MAPS[map].port || play?.ready ? null : patrol ? 'cruise' : first.errand ?? null, // (the Armament has been told of him)
    asleep: (own && first.asleep) || 0, goal: met && !lair ? BROKEN : (own && first.goal) || null, out: (own && first.out) || null,
    ashore: (own && !met && first.ashore) || null, guests: (own && !met && first.guests) || null, wrecks: first.wrecks ?? null, berths: (own && first.berths) || null, traders: (own && first.traders) || null, sally: !!(own && first.sally), word: (own && first.word) || '',
    ally: !!first.ally, met, lair, patrol, play, hidden: holds === 'player' || (met && !lair && place === campaign.at), comes: MAPS[map].port ? null : (own && first.comes) || sideFor(place, campaign, met, make.coast),
    maps: { [map]: make },
    chart: { code: (own && first.seed) || 1 + Math.floor(streamOf(campaign.seed, `${place}:${campaign.turn}`)() * 99999), kept: true },
  };
}

/** What's been knocked about in a ship: her guns lost and the masts she carries only a jury rig for, by number, and how many of her `boats` are gone (`Ship.hurts`), or null if she's sound. */
const hurtOf = (h) => (h?.guns?.length || h?.masts?.length || h?.boats ? { guns: [...h.guns], masts: [...h.masts], ...(h.boats ? { boats: h.boats } : {}) } : null);
const sound = ({ hurt, ...ship }) => ship;
/** A ship as he keeps her: nothing left of how it stood with her in French hands. */
const kept = ({ french, held, moored, bare, gift, guise, packed, people, ...ship }) => ({ ...ship, hands: 0, hurt: hurtOf(ship.hurt) });
/** The soundest sailors first, and of those alike in that, the ones who've seen the most battles. (The first mate's first of all: he goes nowhere while there's a place by the admiral.) */
const inOrder = (men) => [...men].sort((a, b) => !!b.mate - !!a.mate || (a.wounds ?? 0) - (b.wounds ?? 0) || (b.battles ?? 0) - (a.battles ?? 0));
/** A list of the men with the first mate in it, if he's one of the company: he's never lost. */
const withMate = (men, mate) => (mate && !men.some((m) => m.mate) ? [...men, mate] : men);

/**
 * A campaign: its `seed`, which every battle's map comes from; his `name`, as he gave it (null in one begun before he was asked); the `log`, the places he's come to, the last where he lies now, and those of them he's `won`; the `turn`s gone by;
 * `bound`, the one place he can sail to next, by the way he left the last (`WayOut`), if it's only one;
 * `forfeit`, those of his own that never got through them, now the French's;
 * `sunk`, the names of the Armament's ships that are gone, `met`, the last turn he fought it, whether it's `beaten`, and whether the Rock is `fallen` to it with him there; his `fleet`, the ships he's taken, each a design with her
 * `name`, the `hands` who'll sail in her next battle (none: she stays out of it) and what's `hurt` in her, if anything is;
 * his `men`, each `{ name, look, ship, captain, admiral, battles, wounds, kills, revived, falls }`: what he's called and how he looks (`lookOf`, crewArt.js) for as long as he lives, so the man on a card is the man in the battle, the ship he's told off to (none: he's in the pool) and what he's done, once he's done it; the first mate among them marked (`mate`), and those with cards of their own (captains.js; the player's is one, the admiral) having a `key` and the two `skills` they're good at, each with its level;
 * `owed`, the keys of those who may be brought on a level in one of them, for the battle just won (`raise`); the `deck`, as he's laid his cards: a list of spaces, each with the name of the `ship` in it and the key of the `captain` over her, either of them null; the `news` of the last battle, for the page to tell; and what's been `told` him of the story, by its keys (`story.js`), so nothing's told twice.
 */
export class Campaign {
  constructor({ seed = 1 + Math.floor(Math.random() * 99999), name = null, log = [START], won = [], turn = 0, sunk = [], met = -1, beaten = false, fallen = false, fleet, men, deck, skills = ['wind', 'guns'], owed = [], news = null, told = [], sent = [], forfeit = [], bound = null } = {}) {
    Object.assign(this, { seed, name, log, won, turn, sunk, met, beaten, fallen, owed, news, told, forfeit, bound });
    this.men = men ?? [{ captain: true, admiral: true, key: YOU, skills: skillsOf(skills, YOU) }, { name: MATE, mate: true }, ...Array.from({ length: FIRST.crew - 2 }, () => ({}))];
    this.fleet = fleet ?? [{ ...FIRST, hands: FIRST.crew }];
    this.deck = Array.from({ length: Math.max(SPACES, deck?.length ?? 0) }, (_, k) => ({ ship: null, captain: null, ...(deck ?? [{ ship: FIRST.name, captain: YOU }])[k] }));
    this.#tellOff();
  }

  /** One kept between visits, checked: null if it isn't a voyage that could have been made. */
  static from(saved) {
    const { seed, name, turn, sunk, met, beaten, fallen, owed, news, deck, bound } = saved ?? {};
    let { men, won, told, log, fleet, forfeit } = saved ?? {};
    // (One from when there were three ways to the Rock: they're all the one now.)
    const now = (list) => (Array.isArray(list) ? list.map((k) => (['barcelona', 'balearics', 'barbary'].includes(k) ? STRAIT : k)) : list);
    [log, won, told] = [log, won, told].map(now);
    if (Array.isArray(log)) log = log.filter((k, i) => k !== STRAIT || log[i - 1] !== STRAIT);
    const count = (n) => Number.isInteger(n), counts = (list) => Array.isArray(list) && list.every(count);
    if (!count(seed) || !count(turn) || !count(met) || !Array.isArray(sunk) || !Array.isArray(log) || log[0] !== START) return null;
    if (!log.every((place, i) => PLACES[place] && (!i || WAYS.some((w) => beyond(w, place) === log[i - 1])))) return null;
    if (!Array.isArray(men) || !men.length || !Array.isArray(fleet)) return null;
    const fine = (s) => HULLS[s?.hull] && !HULLS[s.hull].fort && typeof s.name === 'string' && count(s.hands) && (!s.hurt || (counts(s.hurt.guns) && counts(s.hurt.masts) && count(s.hurt.boats ?? 0)));
    if (!fleet.every(fine)) return null;
    forfeit = Array.isArray(forfeit) ? forfeit.filter(fine) : [];
    if (Array.isArray(saved.sent)) fleet = [...fleet, ...saved.sent.filter(fine)]; // (one from when a ship of the line was sent round to wait for him past the narrows)
    // (One begun before there was a story to it: every place come to was his, and he's told nothing of what's past.)
    won = Array.isArray(won) ? won.filter((place) => PLACES[place]) : log.slice(1).filter((place) => place !== ROCK);
    told = Array.isArray(told) ? told.filter((k) => typeof k === 'string') : ['beach', 'chart', ...log];
    // (And one from before he began with a ship, and hardly begun: better begun again. Further on, he's done with Cyprus.)
    if (told.includes('chart') && !won.includes(START)) {
      if (!turn && log.length === 1) return new Campaign({ seed, name: typeof name === 'string' && name ? name : null });
      won = [START, ...won];
    }
    men = withMate(men, { name: MATE, mate: true }).map(({ key, skills, laid, ...m }) => (m.admiral ? { ...m, key: YOU, skills: skillsOf(skills, YOU) } : CAPTAINS[key] ? { ...m, key, skills: skillsOf(skills, key) } : m));
    const asBuilt = (list) => list.map(({ hurt, ...s }) => ({ ...fit(designOf(s.hull, s)), name: s.name, hands: s.hands, ...(hurt ? { hurt } : {}) }));
    const c = new Campaign({ seed, name: typeof name === 'string' && name ? name : null, log, won, turn, sunk, met, beaten: !!beaten, fallen: !!fallen, men, owed: Array.isArray(owed) ? owed : [], news: news ?? null, told, bound: PLACES[bound] ? bound : null, forfeit: asBuilt(forfeit), fleet: asBuilt(fleet), deck: Array.isArray(deck) ? deck.map((d) => ({ ship: d?.ship ?? null, captain: d?.captain ?? null })) : [] });
    if (!c.men.some((m) => m.admiral)) Object.assign(c.men[0], { captain: true, admiral: true, key: YOU, skills: skillsOf(null, YOU) });
    c.owed = c.owed.filter((key) => c.captains.some((m) => m.key === key && raisable(m).length));
    // (One from before there were cards to lay, or with more ships out than there are spaces now.)
    if (!Array.isArray(deck) || c.fleet.some((s) => !!s.hands !== c.sailing.includes(s))) c.muster();
    c.#tidy();
    if (c.ashore < 0) c.muster();
    return c;
  }

  /** What's kept of it. */
  toJSON() {
    const { seed, name, log, won, turn, sunk, met, beaten, fallen, fleet, men, deck, owed, news, told, forfeit, bound } = this;
    return { seed, name, log, won, turn, sunk, met, beaten, fallen, fleet, men, deck, owed, news, told, forfeit, bound };
  }

  get at() { return this.log.at(-1); }
  /** Won outright: Nelson's out of Toulon. (He isn't in it till the Armament's beaten, so taken before that it must be taken again.) */
  get over() { return this.beaten && this.at === LAST; }
  /** Whether he's still to win the first battle of all, off the beach where it begins. */
  get opening() { return !this.won.includes(START); }
  /** Whether whoever was at a place to begin with is gone, by his having been there (there's only a patrol now); and whether it's his, as the map shows it: he won it, or never had to. */
  quiet(place) { return this.log.includes(place) && !(place === LAST && this.beaten && !this.over); }
  holds(place) { return this.quiet(place) && place !== this.foeAt && [START, ROCK, ...this.won].includes(place); }

  // ------------------------------------------------------------- the Armament

  /** What's left of it, as it would fight. */
  get armament() { return ARMAMENT.filter((s) => !this.sunk.includes(s.name)); }
  /** Turns till it's at the Rock. */
  get left() { return Math.max(0, COMES - this.turn); }
  /** Lost outright: he hasn't a ship left; or it's at the Rock, and he isn't, or he couldn't hold it. */
  get lost() { return this.fallen || !this.fleet.length || (!this.beaten && !this.left && this.at !== ROCK); }
  /** Whether it will be at `place` when he is: next turn, or if he lies there already, now. */
  meets(place) { return !this.beaten && this.#calls(this.turn + (place === this.at ? 0 : 1)) === place; }
  /** The place it lies at in a turn, and where it lies now, till it's beaten. */
  #calls(turn) { return roadOf(this.seed).places[marched(turn)]; }
  get foeAt() { return this.beaten ? null : this.#calls(this.turn); }
  /** What he can tell of its being at `place` next turn: that it's 'sure' to be, that it 'may', or null, that it won't. It's seen where it lies, and known to be bound for the Rock, but not by what road. */
  forecast(place) {
    if (this.beaten) return null;
    const all = this.turn < PAUSE ? [HAVEN] : this.left ? onward(this.foeAt) : [ROCK];
    return all.includes(place) ? (all.length > 1 ? 'may' : 'sure') : null;
  }
  /** Whether there's a battle to be fought where he lies, before anything else: the first of all, or with the Armament, come up with him. (Once fought, they leave one another alone that turn.) */
  get facing() { return this.opening || (this.meets(this.at) && this.met !== this.turn); }
  /** Whether he holds the Rock before it's come, and may wait for it there. */
  get waiting() { return this.at === ROCK && !this.beaten && !this.facing && !this.lost; }

  /** The ways he may take now, and the places they lead to. */
  get ways() { return this.lost || this.over || this.facing ? [] : WAYS.filter((w) => { const k = beyond(w, this.at); return k && (!this.bound || k === this.bound); }); }
  get next() { return this.ways.map((w) => beyond(w, this.at)); }
  /** Whether a way has been sailed, one way or the other. */
  sailed(way) { return this.log.some((place, i) => i > 0 && beyond(way, place) === this.log[i - 1]); }

  // ------------------------------------------------------------------- repairs

  /** Guns, masts and boats to be replaced in all the fleet. */
  get hurt() {
    const all = this.fleet.map((s) => s.hurt).filter(Boolean);
    return { guns: all.reduce((n, h) => n + h.guns.length, 0), masts: all.reduce((n, h) => n + h.masts.length, 0), boats: all.reduce((n, h) => n + (h.boats ?? 0), 0) };
  }
  get mendable() { const { guns, masts, boats } = this.hurt; return !this.lost && !this.over && !this.facing && guns + masts + boats > 0; }

  /** Stop where he lies for a turn, and make every ship as good as new. */
  repair() {
    this.turn++;
    this.fleet = this.fleet.map(sound);
    this.news = { place: this.at, outcome: 'mended' };
  }

  /** Hold the Rock till the Armament's there: there's time to repair the fleet, if there's any time at all. */
  wait() {
    if (this.left) this.fleet = this.fleet.map(sound);
    this.turn = Math.max(this.turn, COMES);
    this.news = { place: ROCK, outcome: 'waited' };
  }

  // ---------------------------------------------------------------- his fleet

  /** The ships that sail to the next battle, in the order of their spaces. */
  get sailing() { return this.deck.map((d) => this.#ship(d.ship)).filter(Boolean); }
  #ship(name) { return this.fleet.find((s) => s.name === name) ?? null; }
  /** Those with cards of their own, and who among them has a ship for the next battle: only he counts as one of her hands, the rest being nobody's to order about. */
  get captains() { return this.men.filter(carded); }
  captainOf(ship) { const key = this.deck.find((d) => d.ship === ship.name)?.captain; return this.captains.find((m) => m.key === key) ?? null; }
  /** The sailors there are to go round (those with ships of their own among them), and those of them not told off to any. */
  get hands() { const posted = this.sailing.map((s) => this.captainOf(s)); return this.men.filter((m) => !carded(m) || posted.includes(m)).length; }
  get ashore() { return this.hands - this.fleet.reduce((n, s) => n + s.hands, 0); }
  /** The sailors told off to no ship, in the order they'd be sent to one: the soundest first, and then the oldest hands. */
  get pool() { return inOrder(this.men.filter((m) => !carded(m) && !m.ship)); }

  /** A name and a face for everyone who hasn't them yet, and every one of them told off to a ship, or to none, as the hands she's to have and her captain say: nobody's moved who needn't be. The first mate goes with the admiral, if there's room by him. */
  #tellOff() {
    const taken = new Set(this.men.map((m) => m.name));
    for (const m of this.men) if (!carded(m) && !m.mate) { m.name ??= sailorName('player', taken); m.look ??= Math.floor(Math.random() * CREW.looks); }
    const out = this.sailing, room = new Map(out.map((s) => [s.name, s.hands - (this.captainOf(s) ? 1 : 0)])), plain = this.men.filter((m) => !carded(m));
    for (const m of plain) if (!room.has(m.ship)) delete m.ship;
    const mate = plain.find((m) => m.mate), flag = out.find((s) => this.captainOf(s)?.admiral);
    if (mate && flag && room.get(flag.name) > 0) mate.ship = flag.name;
    const aboard = (s) => inOrder(plain.filter((m) => m.ship === s.name));
    for (const s of out) for (const m of aboard(s).slice(Math.max(0, room.get(s.name)))) delete m.ship;
    const free = inOrder(plain.filter((m) => !m.ship)), last = free.findIndex((m) => m.mate);
    if (last >= 0) free.push(...free.splice(last, 1)); // (with no room by the admiral, he's the last to be told off)
    for (const s of out) {
      const hers = aboard(s), head = !this.captainOf(s) && !hers.some((m) => m.captain) ? free.findIndex((m) => m.captain) : -1;
      for (let n = room.get(s.name) - hers.length; n > 0 && free.length; n--) free.splice(head >= 0 && n === room.get(s.name) - hers.length ? head : 0, 1)[0].ship = s.name;
    }
  }

  /** Who sails in each of the `sailing`, her captain first: whoever's card is over her, else one of her hands who's been a captain already, else the first of them but the mate, who's promoted. Then who's `ashore`. */
  get companies() {
    const heads = this.sailing.map((s) => this.captainOf(s));
    const aboard = this.sailing.map((s, k) => {
      const hers = inOrder(this.men.filter((m) => !carded(m) && m.ship === s.name)), head = heads[k] ?? hers.find((m) => m.captain && !m.mate) ?? hers.find((m) => !m.mate) ?? hers[0];
      return [head, ...hers.filter((m) => m !== head)].filter(Boolean);
    });
    return { aboard, ashore: [...this.pool, ...this.captains.filter((m) => !heads.includes(m))] };
  }

  /** Sailors he's short of, to man `ship` as well as those that sail already, with no more in any than she needs; `out`, whose place she'd be taking. */
  short(ship, out = null) {
    return Math.max(0, leastHands(ship) + this.sailing.reduce((n, s) => n + (s === ship || s === out ? 0 : leastHands(s)), 0) - this.hands);
  }

  /** Lay a ship in a space, the ship that was there going back to his hand, or to the space she came from. False if there aren't the hands for her. */
  lay(ship, space) {
    const to = this.deck[space], from = this.deck.find((d) => d.ship === ship.name), was = this.#ship(to.ship);
    if (to === from) return true;
    if (!from && this.short(ship, was)) return false;
    if (from) from.ship = to.ship;
    to.ship = ship.name;
    if (!from) {
      if (was) was.hands = 0;
      // (With a full crew for her in the pool, the others are left as he manned them.)
      if (this.ashore >= fullHands(ship)) ship.hands = Math.min(this.trial ? ship.crew : mostHands(ship), this.ashore);
      else this.#share(this.sailing);
    }
    this.#tidy(); // (moved out from under her captain, she's a hand short)
    return true;
  }
  /** Lay a captain over a space, likewise. */
  post(captain, space) {
    const to = this.deck[space], from = this.deck.find((d) => d.captain === captain.key);
    if (from) from.captain = to.captain;
    to.captain = captain.key;
    this.#tidy();
  }
  /** Take a card back into his hand: a ship, or a captain. */
  lift({ name, key }) {
    for (const d of this.deck) {
      if (key ? d.captain === key : d.ship === name) d[key ? 'captain' : 'ship'] = null;
    }
    this.#tidy();
  }

  /** Bring a ship to the next battle, or leave her out of it, and share the sailors out again: into the first space free of so many (`most`). */
  turnOut(ship, most = SPACES) {
    if (ship.hands) this.lift(ship);
    else {
      const space = this.deck.findIndex((d, k) => k < most && !d.ship);
      if (space >= 0) this.lay(ship, space);
    }
  }

  /** Give a ship `n` hands more, or fewer, of those ashore. */
  crew(ship, n) {
    const to = Math.max(leastHands(ship), Math.min(mostHands(ship), ship.hands + Math.min(n, this.ashore)));
    if (ship.hands) ship.hands = to;
    this.#tellOff();
  }

  /** The ship `man` may be sent to from the pool, the one with the most room of those that sail; or, if he's aboard one, whether he may be sent ashore (`ship`, null). The first mate stays by the admiral, and a captain goes with his card. */
  berthFor(man) {
    if (carded(man) || man.mate) return null;
    const room = (s) => mostHands(s) - s.hands, from = this.#ship(man.ship);
    if (from) return from.hands > leastHands(from) ? { from, ship: null } : null;
    const ship = this.sailing.filter((s) => room(s) > 0).sort((a, b) => room(b) - room(a))[0];
    return ship ? { from: null, ship } : null;
  }

  /** Send that very man where he may go (`berthFor`). */
  send(man) {
    const to = this.berthFor(man);
    if (!to) return;
    if (to.ship) { man.ship = to.ship.name; to.ship.hands++; } else { delete man.ship; to.from.hands--; }
    this.#tellOff();
  }

  /** Nobody and nothing in a space that isn't there to be, and the hands shared out again if they no longer add up. */
  #tidy() {
    for (const d of this.deck) {
      if (!this.#ship(d.ship)) d.ship = null;
      if (!this.captains.some((m) => m.key === d.captain)) d.captain = null;
    }
    const out = this.sailing;
    while (out.length && out.reduce((n, s) => n + leastHands(s), 0) > this.hands) this.deck.find((d) => d.ship === out.at(-1).name && out.pop()).ship = null;
    if (this.ashore < 0 || this.fleet.some((s) => !!s.hands !== out.includes(s)) || out.some((s) => s.hands < leastHands(s))) this.#share(out);
    this.#tellOff();
  }

  /** Room for only so many ships (`most`), and at `place` for none that draws too much: those there, and their captains, moved up into the first spaces, and the last of them left out. */
  fitTo(most, place = null) {
    for (const d of this.deck) if (d.ship && !floatsAt(this.#ship(d.ship), place, this)) d.ship = null;
    const out = this.deck.filter((d) => d.ship), rest = this.deck.filter((d) => !d.ship && d.captain);
    this.deck = Array.from({ length: Math.max(SPACES, most) }, (_, k) => (k < most && (out[k] ?? rest[k - out.length])) || { ship: null, captain: null });
    this.#tidy();
  }

  /** With a ship left but too few sailors to take any of them out, enough come forward for the one that needs the fewest: it's losing his ships that ends it, not his men. */
  #volunteers(place = null) {
    const afloat = this.fleet.filter((s) => floatsAt(s, place, this)), need = Math.min(...afloat.map(leastHands));
    while (afloat.length && this.hands < need) this.men.push({});
  }

  /** As he'd do himself if he were in a hurry: his best ships in as many spaces as there are full crews for, and room for (`most`), any of `first` before the rest; himself in the first of them, and the rest of the captains where they'd do the most good. */
  muster(most = SPACES, first = [], place = null) {
    this.deck = Array.from({ length: Math.max(SPACES, most) }, (_, k) => this.deck[k] ?? { ship: null, captain: null });
    for (const d of this.deck) d.ship = d.captain = null;
    this.#volunteers(place);
    this.fleet.sort((a, b) => worth(b) - worth(a));
    const out = [];
    let left = this.hands;
    const all = !!place && allSail(place, this), want = (s) => (out.length && !all ? fullHands(s) : leastHands(s)); // (where any left behind is lost, it's enough that she can be sailed)
    for (const s of [...first, ...this.fleet.filter((o) => !first.includes(o))].filter((o) => floatsAt(o, place, this))) {
      if (out.length >= most || left < want(s) || (out.length && !all && HULLS[s.hull].open)) continue;
      out.push(s);
      left -= all ? leastHands(s) : fullHands(s);
    }
    out.forEach((s, k) => { this.deck[k].ship = s.name; });
    const fit = this.captains.filter((m) => !m.admiral), rows = (s) => !!HULLS[s.hull].oars;
    out.forEach((s, k) => {
      const suits = (m) => Object.keys(m.skills).filter((x) => (x === 'oars' ? rows(s) : x === 'canvas' || x === 'wind' ? !HULLS[s.hull].open : true)).reduce((n, x) => n + 1 + m.skills[x], 0);
      this.deck[k].captain = k ? fit.sort((a, b) => suits(a) - suits(b)).pop()?.key ?? null : YOU;
    });
    this.#share(out);
    this.#tellOff();
  }

  /** Share the sailors among the ships that sail, each by her size: what she can't do without, then a full crew, then as many as she'll berth. */
  #share(out) {
    for (const s of this.fleet) s.hands = out.includes(s) ? leastHands(s) : 0;
    const most = this.trial ? (s) => s.crew : mostHands; // (a challenge has only a full crew for each ship it deals: challenge.js)
    for (let left = this.ashore; left > 0; left--) {
      const want = out.filter((s) => s.hands < most(s)).sort((a, b) => a.hands / fullHands(a) - b.hands / fullHands(b))[0];
      if (!want) break;
      want.hands++;
    }
  }

  // --------------------------------------------------------- how a battle ended

  /** Come to a place with nobody there to fight: the Rock, ahead of the Armament or with it beaten. */
  arrive(place) {
    this.turn++;
    this.bound = null;
    this.log.push(place);
    this.news = { place, outcome: 'come' };
  }

  /**
   * Reckon up the battle at `place`: `outcome` 'won', 'away' (he got clear with something, and sails on) or 'lost'; `lost`, the names of his
   * own ships gone (one given him there never was, till now); `hurts`, by name, what's hurt in those he still has; `taken`, those he took, each a design with her name, what's `hurt` in her, whether she was `french` and any prisoners `held` in her; `men`, who's left of all that sailed;
   * `beat`, the names of the enemy's ships sunk or taken; `reward`, any ships that join him for it (`PLACES`); and `forfeit`, those of his own left in French hands, or adrift with nobody in them, as he got away (`fled`: with some of them still about).
   * `to` is the one place the way he left by leads to, if it's only one.
   * At the narrows any ship he didn't sail is lost to him too, if they were never cleared.
   * Beat the Armament, wherever it is, and two ships come out from England to join him (`RELIEF`), and the Governor of Gibraltar finds hands enough for a full crew in every ship he has (the owner's).
   * Whoever wins has every prisoner out of the ships he's beaten, sunk or taken, so there's no call to spare one for their sake (the owner's: a battle's for blazing away in).
   * Lose the battle for the Rock, or leave it, and the war is lost; so it is when the last of his ships is. Only the first battle of all, lost or left, is as if it had never been, and is tried again.
   * A captain dead and not brought round, or carried off, is lost for good, but the admiral himself and his first mate always come ashore somewhere (the owner's). Every captain who was there when it was won may be brought on (`owed`).
   */
  settle(place, { outcome, lost, hurts = {}, taken, men, beat = [], reward = [], forfeit = [], fled = false, to = null }) {
    const met = this.meets(place), here = place === this.at, lair = inLair(place, this, met), narrows = place === STRAIT && !met && !this.quiet(place);
    if (here ? !this.facing : !this.next.includes(place)) return;
    if (place === ROCK && outcome !== 'won') { this.#fall(); return; }
    if (this.opening && outcome !== 'won') { this.news = { place, outcome: 'again' }; return; }
    const had = this.men.length, left = this.armament.filter((s) => s.hull === 'line' && !beat.includes(s.name));
    const beaten = met && ((outcome === 'won' && !lair) || !left.length), relief = beaten ? RELIEF : [];
    const first = outcome === 'won' && (!met || lair) && !this.won.includes(place); // (any prisoners ashore are freed with the place)
    const { ships: { enemy }, play } = battleAt(place, this), came = (play?.cues ?? []).flatMap((c) => c.come ?? []), led = this.sailing.map((s) => this.captainOf(s)?.key).filter(Boolean);
    const open = [...enemy, ...came].filter((s) => !HULLS[s.hull].fort && !taken.some((t) => t.name === s.name) && outcome === 'won' && beat.includes(s.name)); // (gone down, but her prisoners fished out)
    const freed = [...taken.filter((s) => s.french), ...open].reduce((n, s) => n + heldIn(s), first && !lair ? PLACES[place].held ?? 0 : 0);
    if (first) this.won.push(place);
    const stayed = this.companies.ashore, self = this.men.find((m) => m.admiral), mate = this.men.find((m) => m.mate), cards = this.captains.filter((m) => !m.admiral);
    const still = this.fleet.filter((s) => !lost.includes(s.name)).map((s) => (s.name in hurts ? { ...s, hurt: hurtOf(hurts[s.name]) } : s));
    const behind = narrows && (fled || outcome !== 'won') ? still.filter((s) => !s.hands) : [], theirs = narrows ? [...behind, ...forfeit] : [];
    this.forfeit = [...this.forfeit, ...theirs.map((s) => ({ ...fit(designOf(s.hull, { ...s, crew: fullHands(s) })), name: s.name, hands: 0 }))];
    this.fleet = [...still.filter((s) => !behind.includes(s)), ...[...taken, ...reward, ...relief].map(kept)].map((s) => (s.hurt ? s : sound(s)));
    this.men = [...withMate([...men, ...stayed], mate && { ...mate, battles: (mate.battles ?? 0) + 1 }), ...Array.from({ length: freed + reward.reduce((n, s) => n + s.crew, 0) }, () => ({}))];
    if (!this.men.some((m) => m.admiral)) this.men.unshift({ ...self, battles: (self.battles ?? 0) + 1 }); // (he always comes ashore somewhere)
    const down = cards.filter((m) => !this.men.some((o) => o.key === m.key));
    const { who = null, from = null } = (first && !lair && PLACES[place].joins) || {}, there = this.men.some((m) => m.key === who), aboard = play?.gift?.some((s) => s.name === from); // (`aboard`: they were in the battle, and came through it or didn't)
    const joins = who && !cards.some((m) => m.key === who) && (there || (!aboard && (!from || taken.some((s) => s.name === from) || beat.includes(from)))) ? who : null;
    if (outcome === 'won') this.owed = this.captains.filter((m) => raisable(m).length && (led.includes(m.key) || men.some((o) => o.key === m.key))).map((m) => m.key);
    if (joins && !there) this.men.push(joining(joins));
    if (relief.length) this.men.push( // (captains over and above them)
      ...Array.from({ length: Math.max(0, this.fleet.reduce((n, s) => n + fullHands(s), 0) - this.men.filter((m) => !carded(m)).length) }, () => ({})));
    if (!here) this.turn++;
    if (!here && outcome !== 'lost' && !(outcome === 'away' && place === LAST && this.beaten)) this.log.push(place); // (clear of Toulon with Nelson still in it, he lies where he was)
    this.bound = this.at === place && WAYS.some((w) => beyond(w, place) === to) ? to : null;
    if (met) {
      this.met = this.turn;
      this.sunk = [...this.sunk, ...beat];
      this.beaten = beaten;
    }
    this.news = { place, outcome, met, lair, relief: relief.map((s) => s.name), behind: behind.length, lost: lost.length, taken: taken.filter((s) => !s.gift).map((s) => ({ hull: s.hull, name: s.name })), freed, joined: [...taken.filter((s) => s.gift), ...reward].map((s) => s.name), men: this.men.length - had, joins, down: down.map((m) => m.key) };
    this.#regroup();
  }

  /** Bring a captain who's `owed` it on a level in one of the things he's good at. False if he isn't, or can't be. */
  raise(key, skill) {
    const m = this.captains.find((o) => o.key === key);
    if (!m || !this.owed.includes(key) || !raisable(m).includes(skill)) return false;
    m.skills = { ...m.skills, [skill]: m.skills[skill] + 1 };
    this.owed = this.owed.filter((k) => k !== key);
    return true;
  }

  /** The cards as he laid them, less what's gone; or, with nothing left there, laid afresh. */
  #regroup() {
    this.#tidy();
    if (!this.sailing.length) { this.muster(); return; }
    this.#share(this.sailing);
    this.#tellOff();
  }

  /** The Rock lost, and the war with it. */
  #fall() {
    this.fallen = true;
    this.news = { place: ROCK, outcome: 'fallen' };
  }

  /** A battle broken off: his ships are his still, but the turn is gone; or, at the Rock, the war. Breaking off from the Armament, he's got clear of it, and lies where it was met. */
  breakOff(place) {
    if (place === ROCK) { this.#fall(); return; }
    if (this.opening) { this.news = { place, outcome: 'again' }; return; }
    const met = this.meets(place);
    this.bound = null; // (he's put back)
    if (place !== this.at) {
      this.turn++;
      if (met) this.log.push(place);
    }
    if (met) this.met = this.turn;
    this.news = { place, outcome: 'off', met };
  }
}
