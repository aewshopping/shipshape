// Real harbours, traced from the pilots' books of the day: how each one's shore, reefs, banks and rocks lie, where its batteries
// stand, where ships ride at anchor in it, and where a fleet comes in to attack it. Nothing about one is left to chance: it's
// the same harbour in every battle, whatever the chart's number (which only strews the scrub on it). A port is a map like any other (`MAPS`,
// atlas.js, its `port`), and its land a `Survey` like any coast's (chart.js), read through its own `PortLie`, so ships, shot, the
// computer's captains and the painter all take it as they take any other. No DOM here.
//
// Each is kept in the pixels of the old plate it was traced from, turned with north up (`plan`: how many units a pixel is, and which
// pixel lies at the middle of the map), so it can be laid over the plate again and put right.

import { AWASH, Chart, SKERRIES, fbm, onStone, rockNear, rockOf } from './chart.js';
import { profile } from './coast.js';
import { CLIMES, MAPS } from './atlas.js';
import { designOf, fit } from './shipyard.js';
import { clamp01, hash } from './util.js';
import { Plinth } from './bluffs.js';
import { Town } from './town.js';

const FRAME = 896;   // units each way from the middle of the map that a port is charted: past its edge, as far as is seen
const FELT = 4;      // units between the points how far inland it lies is worked out at
const ROUGH = { amp: 5, scale: 26 };  // how far its traced lines are roughened, units each way, and over how many
const FALL = 0.009;  // how fast the bottom drops from the edge of a bank, chart depth a unit
const DEEP = -0.62;  // the open sea
const WALL = 2;       // units within the foot of a wall that its ground is as high as it goes
const CLEAR = 88;    // units to seaward of its outermost bank that a port is charted: past that there's nothing but open sea, which needs no chart

/** Which way across a mosque lies at Constantinople, that it may look to Mecca, in degrees on the plate of it. */
const QIBLA = -40.4;
/**
 * The ports. `source` is the plate; `land` the shore, a ring of points with the land inside it; `rock` bare rock standing on it or out of the sea (its middle,
 * half its length and breadth, and the degrees it's turned); `bluffs` ground that stands high (`Bluff`: the points of its edge, each with how high it is there, the low ground on its left hand; `back` in units), or a mountain (`Mountain`: its `foot`, a ring, and its `crest`); `banks` what lies under water, each a ring with its depth (`DRAUGHT`: 0.04 floats
 * a gunboat, 0.1 a brig, 0.18 anything), the deepest first; `awash` and `skerries` single rocks; `palms` clumps of trees, with how many.
 * `isles` are islands lying in it, each a ring as `land` is; and `shelf` how much steeper than a beach's its bottom falls away. `strip` is how far from the water its ground is worked out and planted, units: past it all's plain, as nobody looks there.
 * `town` is its town (`town.js`, `barbary.js`): its `walls`, `castle` and `mole`, each a ring; the middle of its `mosques`, with their length and breadth in units; the middle of the castle's `yard`; `lanes`, the way its lanes lie; `quay`, the way the mole runs out; its `stairs`, flights of steps up from boats, each with the way it goes down to the water, in degrees; its `quays`, each a ring, and the `seawall` that shuts in the outer one; its main `streets`, broader than the lanes, and its `market` square, with its breadth from the middle in units; its `gates`, with the way each looks out; and the `roads` that lead away from them.
 * A harbour with several built moles has `seawalls`, a line of parapet for each; `sheer`, how far the foot of its quays stands out, units, if they rise straight from deep water with no boulders about them; and `dockside`, what stands along them (`DOCKSIDE`, town.js): each a kind, its middle, the way it lies in degrees and, for some, how long it is in units. `bollards` are lines of them along its edges, and `goods` the heaps of cargo and gear set down on it, each a kind (`GOODS`, quayArt.js) and its place.
 * One of several towns together has `wards` instead of `walls` (`knights.js`, Malta's `style`): each its own `walls`, the way its `lanes` lie, in degrees, the `axis` its blocks are laid out from, where its main streets cross, and what `great` building or square fills any of them (counted along the lanes and across, 0 the first beyond the axis, -1 the first before it; `old` if its cross lanes don't meet). It needn't have a castle, a mole or a seawall.
 * A town shut in by a star of ramparts (`provence.js`, Toulon's `style`) has a `moat`, the line of the foot of its walls that the ditch runs before, with `curtains`, where in it each stretch between two bastions begins, and `ravelins`, outworks standing in the ditch, each a ring; its wards say which of their `walls` are `rampart`, and where the `houses` and the parade (`champ`) lie within them. `tower` is a great round one that stands alone: its middle, and how far to its wall, units.
 * A great city (`ottoman.js`, the Porte's `style`) has `sights`, each a building known by name, its middle and the way it lies; `parks`, walled gardens, each a ring, as its `castle` is, with `towers` of its wall besides those that stand along it at every so many units; `groves`, burial grounds; and wards whose `rampart` says which of their `walls` stand, by pairs of their points. `country` is what lies over the water from it, of the same things, with nobody about.
 * `farms` are the farms in the country round it (`farms.js`), each its kind, its middle and how far it's turned from looking due south, in degrees.
 * `posts` are where its batteries stand and the way they face, in degrees clockwise from east, and the fort each is the front of (`Plinth`, bluffs.js: how `high` it's built up, its `shape`, the ramp of its stone (`of`) if it isn't
 * the honey-coloured sort, `sheer` if it's part of a quay's own wall, `floor` that of its yard's paving if it's another, `banded` if it's in the walls of an old city, battlemented and laid with courses of brick as they are, `lodge` for the ramp of its guardhouse's roof, `wings`, lines of parapet that carry the walls of one at ground level on along the quay it's built into, and the `way` out of it, that its people run by); `moorings` where its ships ride at
 * anchor and `traders` where any neutrals do; `road` the middle of the anchorage, which its batteries are there to keep an attacker from, and `inner` the water inside the port, a ring, that none comes to but past their guns (only `lab/port-check.mjs` asks for either); `left` any draught with a way in under no guns, left so on purpose (that check lets it pass), `apart` any battery with no way by land to another, and `bare` any battery with water behind it that no guns bear on, likewise; and `enter` the side of the map an attacker comes in by, with how far along it the middle of where his ships are
 * laid to begin with lies, and its length, units (how far in his zone comes, the reach of its batteries settles: `layHarbour`).
 */
export const PORTS = {
  tripoli: {
    name: 'Tripoli', source: 'Joseph Roux, Recueil des principaux plans des ports et des rades de la Mer Méditerranée, 1764, plate 55',
    plan: { scale: 1.6, x: 580, y: 740 - 580 / 1.6 },
    land: [
      [-200, 478], [25, 477], [45, 472], [70, 474], [86, 462], [102, 460], [112, 465], [121, 446], [136, 433], [175, 431], [200, 437], [245, 434], [268, 426], // the west beach and the town's north wall
      [267, 410], [276, 402], [292, 404], [303, 394], [316, 389], [327, 396], [334, 413], [329, 422], [341, 442], [350, 449], [372, 478], [368, 488], [354, 491], [326, 452], [311, 428], [296, 432], [280, 437], [256, 438], // the mole: its battery, and the arm that shuts in the port
      [248, 456], [258, 480], [266, 490], [262, 505], [276, 522], [300, 534], [314, 541], [331, 552], [333, 566], [321, 576], // the port, and the castle
      [332, 592], [340, 615], [355, 645], [365, 665], [385, 690], [400, 705], [430, 728], [460, 742], [480, 748], [505, 750], [525, 735], [530, 722], [545, 715], [570, 712], // the bay
      [580, 700], [598, 690], [612, 678], [625, 664], [645, 665], [660, 657], [690, 650], [705, 640], [722, 625], [740, 612], [752, 598], [758, 580], [762, 563], [780, 552],
      [805, 546], [820, 555], [840, 558], [865, 562], [878, 573], [905, 573], [920, 580], [950, 583], [975, 590], [1000, 597], [1050, 600], [1068, 586], [1085, 578], // the English fort's point, and the bay east of it
      [1095, 560], [1102, 540], [1100, 515], [1088, 495], [1082, 478], [1085, 460], [1100, 451], [1120, 446], [1400, 446], [1400, 1500], [-200, 1500],
    ],
    rock: [
      [440, 345, 13, 8, -25], [490, 327, 9, 7, 0], [524, 302, 11, 7, -20], [580, 292, 10, 7, 0], [634, 266, 9, 5, 60], // the reef's islets, broken one from the next
      [336, 438, 10, 4, 57], [285, 412, 10, 5, -10], [175, 437, 26, 7, 0], [120, 456, 12, 7, -40], // the mole's arm, and the rock the town stands on
      [640, 676, 22, 9, -10], [600, 740, 18, 9, 0], [900, 640, 24, 11, 0], // a low cliff in the bay, and the hills behind (three of the plate's ten: away from the town there's little to look at, and it all takes time to paint)
    ],
    bluffs: [{ back: 70, seed: 5, rim: [[757, 612, 0], [764, 603, 5], [769, 590, 12], [772, 576, 17], [784, 565, 18], [803, 558, 18], [822, 566, 18.2], [842, 569, 17.5], [862, 574, 15], [882, 584, 11], [904, 584, 9.2], [926, 592, 7], [946, 596, 3], [962, 602, 0]] }], // the English fort's height
    banks: [
      { deep: 0.26, at: [[330, 372], [430, 350], [560, 300], [640, 276], [705, 288], [760, 372], [740, 560], [650, 670], [480, 780], [330, 610], [240, 450]] }, // the road: water for anything
      { deep: 0.14, at: [[240, 430], [312, 440], [344, 486], [370, 560], [420, 625], [520, 640], [590, 605], [640, 570], [660, 610], [640, 680], [480, 780], [320, 640], [250, 530]] }, // the head of the bay and the port, too shoal for a frigate
      { deep: 0.13, at: [[881, 370], [895, 348], [920, 345], [932, 362], [925, 370], [910, 374]] },
      { deep: 0.08, at: [[798, 380], [803, 374], [825, 374], [835, 367], [860, 369], [868, 385], [862, 398], [840, 393], [820, 398]] },
      { deep: 0.06, at: [[632, 420], [640, 404], [668, 400], [676, 410], [665, 430], [636, 440]] },
      { deep: 0.055, at: [[425, 352], [432, 332], [480, 314], [518, 290], [560, 272], [595, 256], [645, 238], [674, 262], [640, 284], [600, 304], [560, 312], [520, 344], [480, 350], [440, 362]] }, // the reef
      { deep: 0.03, at: [[738, 400], [755, 396], [770, 410], [800, 410], [815, 418], [812, 435], [802, 452], [807, 470], [795, 485], [775, 500], [760, 508], [752, 530], [738, 550], [718, 545], [708, 550], [700, 560], [680, 565], [662, 568], [660, 530], [672, 505], [690, 495], [700, 480], [715, 468], [722, 450], [725, 425]] }, // the great shoal
      { deep: 0.02, at: [[-200, 440], [20, 428], [60, 412], [92, 404], [120, 386], [158, 380], [190, 367], [222, 362], [246, 346], [270, 346], [290, 338], [312, 350], [319, 368], [317, 388], [300, 400], [268, 432], [120, 475], [-200, 490]] }, // the broken reef under the town's north wall, that nothing floats over: it keeps the back of the mole's battery
      { deep: 0.05, at: [[395, 695], [430, 715], [470, 725], [500, 728], [540, 710], [570, 690], [600, 657], [645, 650], [645, 640], [636, 620], [636, 595], [650, 588], [660, 600], [665, 612], [690, 620], [715, 605], [730, 590], [745, 575], [750, 550], [770, 528], [800, 527], [830, 538], [860, 540], [890, 550], [950, 548], [1000, 540], [1040, 522], [1075, 490], [1130, 520], [1110, 640], [700, 760], [390, 760]] }, // the flats all along the shore
    ],
    skerries: [[594, 262], [506, 330], [332, 385], [240, 399], [282, 368], [196, 390], [140, 402], [86, 424]],
    awash: [[465, 337], [508, 341], [545, 286], [600, 299], [648, 247], [655, 262],
      [40, 459], [70, 454], [95, 443], [132, 424], [192, 424], [230, 419], [245, 418], [262, 402], [282, 397], [292, 386], [305, 380], [302, 372]],
    palms: [[355, 690, 7], [395, 730, 6], [330, 625, 5], [450, 765, 7], [700, 668, 4], [735, 640, 5], [60, 500, 5], [100, 490, 4], [560, 745, 5], [280, 640, 6], [310, 660, 5]],
    town: {
      walls: [[132, 455], [180, 450], [234, 449], [241, 470], [250, 490], [272, 516], [298, 541], [286, 556], [304, 590], [238, 602], [222, 604], [200, 597], [142, 550], [122, 540], [130, 535]],
      castle: [[301, 540], [312, 539], [326, 552], [329, 565], [318, 573], [316, 588], [303, 586], [291, 562]],
      mole: [[318, 418], [329, 426], [349, 463], [337.5, 468.5], [312, 428]],
      // The harbour front, all one with the town: the quay out to the mole under its sea wall, from the corner of the town to the battery at the mole's head; and the quay from the mole gate along the foot of the wall to the castle.
      quays: [[[234, 448.5], [250, 439.5], [270, 428.5], [290, 419], [311, 405.5], [326, 418], [313, 431], [298, 435], [282, 441], [265, 446], [258, 453], [258, 468], [243, 468]],
        [[242, 455], [257, 455], [265, 478], [273, 494], [286, 511], [309, 533], [302, 541], [297, 544], [270, 519], [247, 492], [238, 471]]],
      seawall: [[234, 449], [250, 440], [270, 429], [290, 419.5], [311, 406]],
      stairs: [[318.4, 438.1, 146], [297.5, 522, -46]], // from boats in the port: up the mole's side by the light, and up the quay by the castle
      mosques: [[252, 520, 24, 17], [196, 480, 20, 15], [226, 568, 20, 14], [168, 520, 17, 13]],
      yard: [315, 562], lanes: 0.62, quay: [37, 56],
      streets: [[[264, 597], [259, 581], [247, 556], [238, 530], [235, 500], [237, 478], [238, 461]], [[238, 461], [252, 452], [268, 441], [290, 430], [309, 422], [326, 432], [339, 450]], [[171, 573], [177, 556], [186, 532], [207, 511], [235, 500]]], // from the south gate through the market to the mole gate, on from there along the mole, and from the oasis gate to the market
      market: [235, 501, 9],
      gates: [[264, 597.3, 80], [171, 573.5, 129], [238, 460.8, -18]], // the south gate, the oasis gate, and the gate to the mole
      roads: [
        [[264, 597], [266, 618], [292, 652], [330, 700], [392, 752], [470, 778], [540, 756], [582, 720], [628, 706], [690, 706], [745, 662], [788, 622], [802, 612], [812, 600], [808, 587], [805, 579]], // round the bay to the English fort
        [[266, 618], [262, 660], [285, 720], [276, 800], [300, 900]], // to the south
        [[171, 573], [158, 592], [124, 612], [70, 628], [0, 632]],
        [[329.5, 590], [326, 599], [314, 606], [303, 620], [292, 652]], // from the battery under the castle
        [[318, 634], [306, 642], [292, 652]], // from the one on the beach
        [[847, 588], [845, 598], [836, 610], [818, 619], [788, 622]], // and from the redoubt by the English fort
      ],
    },
    // Its batteries, one to a post in the same order: whoever holds the port has them, besides any ships. Each has as many guns as the front of its fort has room for, and hands enough to serve them.
    garrison: ['Mole Battery', 'Lantern Battery', 'Castle Battery', 'Beach Battery', 'English Fort', 'English Redoubt'].map((name) => ['bastion', name, { extra: 1, crew: 24 }]),
    // Four down the side of the harbour and two on the English fort's height, each in reach of the next, and all with their backs to the quay, the port, the town or the desert.
    posts: [
      [322, 407, -32, { high: 9, shape: 'point', way: [[303, 424], [290, 430], [268, 441], [252, 452]] }],                      // the mole's head: out along the quay to the town
      [354, 468, -36, { high: 9, shape: 'point', gate: 'left', way: [[341.5, 452.5], [332, 438], [325.4, 428]] }],              // the mole's end: back along the mole
      [337, 562, -8, { high: 9, shape: 'point', of: 'stone', gate: 'right', way: [[329.5, 592], [326, 599], [314, 606], [303, 620]], built: 1 }], // under the castle: by its foot to the road
      [334, 626, -28, { high: 9, shape: 'point', way: [[312, 637], [300, 655]] }],                                              // the beach south of it: straight inland
      [796, 572, -85, { of: 'stone', back: 14, shape: 'point', way: [[800, 592], [802, 612], [788, 622], [768, 641]] }],        // the English fort, and the redoubt beside it: down behind the hill
      [842, 576, -120, { of: 'stone', back: 14, shape: 'point', way: [[847, 594], [838, 610], [822, 622], [800, 634]] }],
    ],
    moorings: [[400, 470, -60], [440, 505, -70], [395, 535, -45], [450, 560, -60], [430, 425, -60], [490, 455, -70], [500, 530, -90], [545, 490, -70]],
    traders: [[384, 590, 80], [560, 590, 20], [600, 560, 200], [470, 600, 100]],
    road: [400, 500],
    inner: [[256, 436], [280, 437], [310, 430], [341, 476], [357, 489], [341, 552], [300, 540], [250, 500]],
    enter: { side: 'north', along: 360, width: 420 },
  },
  // (The plate has the sea at its foot. It was traced upside down, and `turn` then lays true north at the top, by where its forts really stand. The coast past the plate's
  // east edge is ours, by how it truly runs; and the harbour lies to one side of the map, so that more than half of it is the open sea she must be brought in from.)
  malta: {
    name: 'Malta', source: 'Joseph Roux, Recueil des principaux plans des ports et des rades de la Mer Méditerranée, 1764, plate 56, turned upside down',
    plan: { scale: 1.5, x: 909, y: 284, turn: 36 }, shelf: 2.6, strip: 60,
    land: [
      [-100, 272], [-90, 262], [315, 264], [365, 273], [373, 280], [367, 299], [378, 337], [390, 339], [416, 324], [436, 331], [442, 339], [436, 365], [462, 379], [489, 358], [530, 357], [544, 322],
      [535, 301], [543, 289], [613, 311], [658, 300], [725, 303], [734, 324], [718, 344], [718, 366], [678, 370], [650, 409], [609, 423], [587, 462], [586, 501], [562, 535], [577, 567], [634, 562],
      [649, 594], [634, 628], [579, 679], [578, 692], [609, 707], [646, 694], [683, 744], [714, 720], [685, 679], [682, 657], [706, 636], [694, 594], [723, 554], [721, 534], [744, 500], [752, 466],
      [746, 418], [754, 406], [774, 400], [794, 371], [788, 340], [825, 324], [844, 329], [857, 351], [856, 391], [884, 425], [881, 466], [851, 498], [856, 534], [851, 549], [879, 577], [863, 603],
      [888, 634], [858, 671], [862, 694], [844, 714], [851, 753], [828, 769], [802, 811], [834, 846], [850, 818], [884, 807], [901, 811], [903, 856], [941, 884], [974, 859], [1001, 855], [1017, 842],
      [1014, 826], [991, 821], [977, 801], [998, 776], [998, 752], [989, 735], [994, 724], [1060, 727], [1088, 718], [1108, 728], [1125, 764], [1149, 776], [1184, 758], [1160, 712], [1148, 706], [1116, 701],
      [1085, 709], [1060, 698], [988, 700], [968, 690], [958, 667], [973, 654], [978, 629], [1077, 637], [1098, 645], [1129, 634], [1163, 655], [1188, 658], [1212, 643], [1173, 601], [1139, 609], [978, 604],
      [961, 594], [956, 556], [990, 541], [1102, 540], [1156, 554], [1172, 537], [1168, 518], [1141, 500], [1099, 493], [1055, 502], [1016, 492], [1013, 481], [1030, 446], [1088, 440], [1095, 425], [1053, 398],
      [1020, 400], [998, 382], [978, 382], [947, 346], [953, 328], [986, 315], [1024, 327], [1038, 343], [1091, 349], [1124, 342], [1171, 359], [1219, 348], [1242, 317], [1291, 337], [1310, 305], [1325, 298],
      [1344, 305], [1365, 293], [1402, 325], [1469, 319], [1494, 329], [1529, 323], [1554, 335], [1618, 317], [1650, 328], [1690, 323], [1722, 338], [1995, 331], [1999, 1295], [-95, 1299],
    ],
    // Fort Manoel's island, in the middle of Marsamxett.
    isles: [[[617, 504], [626, 510], [664, 496], [688, 495], [691, 463], [684, 450], [657, 449], [644, 459], [620, 462], [615, 473]]],
    rock: [[600, 311, 12, 5, 0], [655, 306, 13, 5, 0], [558, 300, 14, 6, 10], [1062, 350, 16, 5, 0], [1128, 351, 14, 5, 5], [1180, 362, 13, 5, 0], [1245, 327, 13, 6, 10], [1330, 308, 14, 7, 0], [742, 495, 7, 5, 60], [700, 595, 9, 6, 80], [1036, 455, 9, 6, 90], [995, 735, 9, 6, 80]], // the low ledges of the shore, where it isn't walled
    banks: [
      { deep: 0.3, at: [[330, 245], [560, 262], [740, 282], [830, 300], [980, 290], [1250, 290], [1380, 262], [1720, 278], [1720, 420], [900, 380], [330, 420]] }, // a shelf along the coast, that anything floats over
      { deep: 0.14, at: [[600, 500], [640, 520], [700, 560], [720, 600], [700, 760], [560, 720], [540, 560]] }, // the head of Marsamxett, two fathoms and three
      { deep: 0.14, at: [[850, 768], [900, 758], [990, 755], [1040, 800], [1030, 880], [780, 880], [790, 780]] }, // and of the harbour
      { deep: 0.05, at: [[515, 292], [520, 272], [550, 266], [575, 272], [592, 290], [585, 310], [540, 310]] }, // the rocks off St Julian's tower
      { deep: 0.03, at: [[586, 455], [597, 470], [597, 520], [590, 540], [600, 566], [580, 580], [550, 540], [575, 480]] }, // the strands of it all, where the plate has them dotted
      { deep: 0.03, at: [[636, 618], [628, 650], [616, 672], [620, 690], [630, 715], [590, 715], [565, 685], [600, 640]] },
      { deep: 0.03, at: [[686, 712], [706, 704], [720, 715], [715, 740], [685, 755], [668, 738]] },
      { deep: 0.03, at: [[820, 788], [835, 805], [846, 822], [846, 850], [825, 855], [795, 815]] },
      { deep: 0.03, at: [[907, 808], [918, 840], [936, 850], [940, 890], [890, 860], [890, 820]] },
      { deep: 0.03, at: [[952, 890], [955, 850], [985, 838], [1000, 815], [1025, 820], [1025, 860], [960, 880]] },
      { deep: 0.03, at: [[1033, 396], [1050, 416], [1070, 430], [1085, 442], [1110, 435], [1100, 410], [1060, 392]] },
      { deep: 0.03, at: [[1142, 500], [1147, 530], [1140, 555], [1170, 565], [1185, 530], [1165, 500]] },
      { deep: 0.03, at: [[1158, 602], [1180, 622], [1185, 660], [1225, 650], [1210, 620], [1180, 595]] },
      { deep: 0.03, at: [[1155, 708], [1155, 735], [1118, 746], [1130, 780], [1195, 775], [1190, 740], [1170, 705]] },
      // What lies about its mouth, from the pilots of 1826 and 1913, as the plate has none of it: roughly, a few points each.
      { deep: 0.14, at: [[833, 321], [862, 287], [888, 274], [894, 285], [882, 306], [876, 328]] }, // St Elmo's spit, running out east across the way in
      { deep: 0.14, at: [[940, 338], [948, 323], [966, 322], [978, 334], [956, 346]] }, // the reef off Ricasoli, on the other hand
      { deep: 0.08, at: [[713, 303], [742, 292], [763, 308], [764, 328], [725, 331]] }, // and the one about Dragut Point, at the mouth of Marsamxett
    ],
    skerries: [[527, 282], [553, 278], [572, 286]],
    awash: [[390, 261], [540, 283], [562, 283], [640, 306], [612, 306], [1092, 350], [1160, 352], [1285, 329], [1342, 303], [873, 314], [747, 313]],
    palms: [[640, 345, 4], [600, 350, 5], [660, 350, 3], [560, 420, 5], [520, 520, 5], [1080, 470, 4], [1060, 380, 3], [1150, 420, 5], [1230, 480, 5], [1060, 760, 5], [900, 850, 3], [760, 790, 5], [1240, 720, 5]],
    town: {
      style: 'maltese',
      wards: [
        { name: 'Valletta', lanes: 101, axis: [803, 520], walls: [[766, 414], [806, 402], [850, 404], [872, 428], [866, 462], [834, 494], [827, 530], [828, 600], [838, 632], [828, 662], [738, 664], [722, 640], [712, 600], [740, 542], [758, 504], [766, 464]],
          great: { '0,0': 'square', '0,-1': 'palace', '1,-1': 'inn', '2,-1': 'cathedral', '3,-1': 'market', '2,0': 'inn', '-2,-1': 'church', '-1,1': 'church', '4,1': 'church', '3,-2': 'barrakka', '4,-2': 'inn', '5,-2': 'square', '-4,0': 'inn' } },
        { name: 'Birgu', lanes: 1, old: true, axis: [1074, 571.5], walls: [[1024, 550], [1104, 548], [1124, 560], [1124, 584], [1104, 590], [1024, 590]], great: { '0,0': 'church', '-1,-1': 'inn', '0,-1': 'square' } },
        { name: 'Senglea', lanes: 3, old: true, axis: [1070, 670], walls: [[1000, 646], [1050, 650], [1124, 656], [1126, 690], [1050, 687], [1002, 682]], great: { '0,-1': 'church' } },
        { name: 'The Lazaretto', lanes: 0, axis: [656, 480], plain: true, lazaretto: true, walls: [[636, 472], [676, 468], [676, 486], [636, 492]] },
      ],
      quays: [[[830, 498], [850, 501], [856, 534], [852, 546], [824, 544], [824, 530]], [[1030, 588], [1104, 588], [1104, 607], [1030, 604]]], // under Valletta, where the boats come from the ships; and the galleys', under Birgu
      stairs: [[853, 518, -10], [1066, 605.5, 90]],
      market: [792.5, 530.5, 9.5], // the square before the Palace
      streets: [[[831, 403], [824, 418], [803, 520], [776, 664]], [[803, 520], [829, 525]], [[794, 565], [828, 571.8]], [[1024, 571], [1124, 572]], [[1016, 668], [1125, 672]]],
      gates: [[831, 403.1, -88], [776, 663.2, 90], [828, 525, 4], [827.6, 571.8, 0], [1024, 571, 180], [1124, 572, 0], [1125, 672, 0]],
      roads: [
        [[831, 402], [829, 392], [818, 388], [806, 378]], [[829, 392], [840, 380]], // to St Elmo
        [[828, 572], [836, 573], [846, 575]], [[1024, 571], [1010, 576], [990, 573]],
        [[776, 664], [776, 690], [760, 750], [745, 830], [700, 900], [640, 960], [560, 1010]], // out by the land gate to the country
        [[1125, 672], [1200, 685], [1240, 720], [1220, 780], [1130, 810], [1050, 870], [950, 915], [860, 910], [800, 880], [745, 830]], // from Senglea round the head of the harbour
        [[1124, 572], [1190, 575], [1260, 600], [1270, 670], [1240, 720]], [[1190, 575], [1215, 500], [1160, 430], [1110, 385], [1060, 385], [1030, 380]], // to Birgu, and on to Ricasoli
      ],
    },
    // Four pointed at the mouth (the owner's), that sweep wide and see to one another, and two straight, all of whose guns bear at once but only before them, looking across the harbour at each other. Six guns and 24
    // hands in each. (Of timber and earth, the owner's choice: they can be battered down, and burnt.)
    garrison: [['bastion', 'Fort St Elmo'], ['bastion', 'St Elmo Bastion'], ['bastion', 'Ricasoli Point'], ['bastion', 'Fort Ricasoli'], ['battery', 'Fort St Angelo'], ['battery', 'Barrakka Battery']].map(([hull, name]) => [hull, name, { extra: hull === 'bastion' ? 1 : 2, crew: 24, wall: 'wood' }]),
    posts: [
      [804, 350, -98, { high: 9, shape: 'point', of: 'tufa', lodge: 'ridge', way: [[806, 376], [818, 396]] }],
      [844, 353, -86, { high: 9, shape: 'point', of: 'tufa', lodge: 'ridge', way: [[842, 378], [830, 396]] }],
      [966, 345, -95, { high: 9, shape: 'point', of: 'tufa', lodge: 'ridge', way: [[968, 364], [984, 366], [998, 368]] }],
      [1022, 357, -98, { high: 9, shape: 'point', of: 'tufa', lodge: 'ridge', way: [[1026, 378], [1040, 392]] }],
      [968, 566, -165, { high: 9, shape: 'line', of: 'tufa', lodge: 'ridge', way: [[988, 574], [1010, 578]] }],
      [866, 575, 0, { high: 9, shape: 'line', of: 'tufa', lodge: 'ridge', way: [[850, 575], [841, 570], [839, 551]] }],
    ],
    moorings: [[925, 520, -100], [930, 600, -95], [915, 660, -100], [940, 710, -90], [900, 560, -95], [930, 455, -110], [905, 735, -90], [955, 735, -90]],
    traders: [[720, 455, -60], [700, 510, -80], [740, 395, -50], [665, 545, -70]],
    road: [922, 560],
    inner: [[728, 328], [780, 345], [790, 356], [860, 356], [866, 340], [945, 335], [990, 350], [1060, 365], [1130, 420], [1240, 520], [1240, 900], [780, 900], [780, 480], [700, 760], [540, 720], [540, 480], [600, 380], [690, 335]],
    enter: { side: 'north', along: 260, width: 420 },
  },
  // (True north is near enough at the top of this chart, so it needs no turning. The neutral ground, and the beach either side of it, run off the map's north edge; the bay lies open to the west, where
  // the attacker comes from, as the great attack of 1782 did.)
  gibraltar: {
    name: 'Gibraltar', source: 'Vicente Tofiño, Carta esférica (the Strait and the bay of Algeciras), 1786, every fifth pixel; its batteries from William Faden, A Plan of Gibraltar, 1783',
    // (Its three moles aren't in either: they're the harbour as it was finished in the 1900s, at the owner's asking, as it's by them that anyone knows the place.)
    plan: { scale: 1.6, x: 1350, y: 1640 }, shelf: 2.2, strip: 60,
    land: [
      [1290, 960], [1290, 1080], [1340, 1105], [1380, 1125], [1410, 1140], [1440, 1155], [1470, 1180], [1488, 1205], [1500, 1235], [1525, 1245], [1550, 1270], [1565, 1300], [1570, 1340], [1575, 1385], // the shore of the bay, down to the neutral ground
      // (The moles, jetties and quays stand on ground of their own, `quays` below, so none of it's here: laid under them, it would show as a beach about the feet of them.)
      [1566, 1404], [1550, 1418], [1541, 1432], [1526, 1440], [1526, 1594], [1530, 1602], [1533, 1625], [1535, 1650], [1541, 1668], // under the Line Wall, from the Old Mole to Ragged Staff and the beach beyond
      [1541, 1680], [1522, 1702], [1520, 1722], [1535, 1733], [1532, 1743], [1531, 1756], [1535, 1775], // under the dockyard, where the New Mole ran out
      [1540, 1790], [1548, 1802], [1553, 1814], [1565, 1830], [1577, 1850], [1585, 1870], [1572, 1890], [1570, 1915], [1572, 1940], [1571, 1958], [1580, 1972], [1610, 1977], [1625, 1965], // Rosia, Camp Bay and Europa Point
      [1630, 1930], [1645, 1910], [1665, 1890], [1665, 1850], [1683, 1830], [1685, 1760], [1690, 1735], [1698, 1710], [1683, 1690], [1683, 1600], [1690, 1570], [1690, 1520], [1683, 1500], [1690, 1490], [1698, 1470], // the back of the Rock
      [1705, 1440], [1715, 1400], [1725, 1370], [1735, 1310], [1745, 1270], [1752, 1230], [1757, 1120], [1755, 960],
    ],
    rock: [],
    banks: [
      { deep: 0.3, at: [[1290, 1100], [1420, 1200], [1440, 1300], [1404, 1385], [1396, 1430], [1384, 1520], [1410, 1600], [1440, 1665], [1490, 1740], [1530, 1840], [1530, 1960], [1570, 2010], [1640, 2000], [1720, 1880], [1720, 1500], [1780, 1380], [1800, 1100], [1700, 1100], [1650, 1700], [1600, 1700], [1590, 1200], [1400, 1100]] }, // a shelf along it all, that anything floats over
      { deep: 0.14, at: [[1290, 1092], [1430, 1172], [1470, 1220], [1500, 1270], [1530, 1330], [1540, 1400], [1580, 1400], [1580, 1240], [1480, 1160], [1340, 1090]] }, // two fathoms off the neutral ground
      { deep: 0.02, at: [[1500, 1250], [1500, 1300], [1470, 1336], [1424, 1352], [1408, 1376], [1410, 1396], [1420, 1408], [1530, 1425], [1590, 1410], [1590, 1300], [1540, 1240]] }, // and the flats inside that, up to the Old Mole
      { deep: 0.02, at: [[1540, 1430], [1508, 1434], [1503, 1455], [1503, 1590], [1509, 1625], [1522, 1660], [1545, 1670]] }, // the shoal ground under the Line Wall, that the plate has dotted
      { deep: 0.02, at: [[1500, 1716], [1508, 1732], [1518, 1760], [1528, 1784], [1540, 1780], [1534, 1748]] }, // and the rocks at the back of the South Mole
      { deep: 0.02, at: [[1664, 1880], [1672, 1892], [1652, 1922], [1638, 1938], [1632, 1968], [1620, 1968], [1628, 1930], [1645, 1905]] }, // and about Europa, on the Mediterranean side
      // What the pilots of 1826 and 1913 warn of, roughly.
      { deep: 0.05, at: [[1561, 1903], [1522, 1874], [1515, 1856], [1544, 1849], [1570, 1878]] }, // the Seven Sisters, off Rosia and Camp Bay
      { deep: 0.14, at: [[1551, 1940], [1569, 1993], [1600, 2009], [1634, 2001], [1650, 1965], [1619, 1940]] }, // the reef about Europa Point
      { deep: 0.06, at: [[1345, 1623], [1356, 1608], [1375, 1613], [1380, 1629], [1361, 1636]] }, // the Pearl Rock: it lies some 4 km further off, out at the bay's south-west corner, and is brought in here at the owner's asking
      { deep: 0.05, at: [[1341, 1763], [1349, 1770], [1335, 1796], [1340, 1821], [1323, 1855], [1313, 1851], [1321, 1820], [1316, 1793]] }, // and the chain of rocks off Isla Verde, at Algeciras, brought in likewise
    ],
    skerries: [[1529, 1861], [1338, 1774], [1326, 1804], [1321, 1841]], awash: [[1536, 1876], [1601, 1998], [1359, 1620], [1369, 1624], [1330, 1788], [1331, 1821]], palms: [],
    bluffs: [
      // Windmill Hill, over the bay's southern end.
      { seed: 57, back: 44, rim: [[1630, 1880, 0], [1631, 1900, 0], [1625, 1911, 2], [1616, 1905, 9], [1606, 1890, 17], [1601, 1862, 18], [1599, 1836, 17], [1594, 1806, 9], [1586, 1780, 0]] },
      // The Rock: one mass, blunt at the north end, its crest over the sheer east side from the lines to the back of Windmill Hill.
      { seed: 31,
        foot: [[1590, 1474], [1602, 1458], [1619, 1448], [1643, 1450], [1664, 1464], [1674, 1488], [1669, 1520], [1659, 1552], [1653, 1590], [1653, 1630], [1658, 1670], [1665, 1710], [1668, 1750], [1667, 1788], [1663, 1826], [1656, 1858], [1653, 1890], [1647, 1901], [1640, 1892], [1633, 1856], [1623, 1812], [1610, 1778], [1598, 1740], [1590, 1690], [1587, 1640], [1587, 1590], [1586, 1540], [1587, 1500]],
        crest: [[1590, 1474, 0], [1603, 1463, 18], [1620, 1455, 36], [1640, 1459, 42], [1656, 1471, 44], [1662, 1490, 43], [1656, 1520, 43], [1645, 1552, 46], [1639, 1590, 48], [1639, 1630, 48], [1644, 1670, 47], [1651, 1710, 44], [1654, 1750, 39], [1654, 1788, 34], [1650, 1822, 32], [1647, 1852, 30], [1646, 1874, 27], [1646, 1890, 18], [1647, 1901, 0]] },
    ],
    town: {
      style: 'garrison',
      wards: [
        { name: 'Gibraltar', lanes: -3.2, axis: [1552.5, 1511], walls: [[1535, 1450], [1549, 1447], [1562, 1447], [1580, 1450], [1581, 1520], [1579, 1587], [1557, 1591], [1535, 1589]],
          great: { '-1,0': ['market'], '0,-1': ['church'], '-1,2': ['convent', 2], '0,2': ['barracks', 2], '-1,-2': ['stores'], '0,-3': ['stores'], '-1,-4': ['barracks', 2], '1,4': ['stores'] } },
        { name: 'The South Barracks', lanes: 0, axis: [1567.5, 1762], plain: true, barracks: [24, 26], walls: [[1552, 1745], [1583, 1745], [1583, 1779], [1552, 1779]] },
      ],
      castle: [[1563, 1448], [1580, 1450], [1580, 1472], [1564, 1471]], // the Moors' keep, at the head of the town under the Rock
      quays: [
        [[1519, 1433], [1536, 1437], [1536, 1597], [1519, 1597]], // the Line Wall, from the Old Mole to Ragged Staff, with the town's own wall behind
        [[1536, 1423], [1440.5, 1406.3], [1437.8, 1409], [1437.8, 1446], [1448.6, 1446], [1448.6, 1421.8], [1519, 1434.1], [1519.6, 1446], [1536, 1446]], // the North Mole, out to the fort at the head of it
        [[1496, 1484], [1523, 1484], [1523, 1491], [1496, 1491]], [[1496, 1545], [1523, 1545], [1523, 1552], [1496, 1552]], // the jetties
        [[1406.3, 1521], [1410, 1514], [1416, 1513.5], [1417.7, 1517], [1432.2, 1582], [1430.5, 1587], [1424.5, 1588.5], [1420.8, 1586]], // the Detached Mole
        [[1535, 1664], [1549, 1668], [1549, 1739], [1526.5, 1739], [1453.1, 1645.3], [1453.6, 1639], [1458.6, 1635], [1464.1, 1636.7], [1508, 1692.7]], // the South Mole and the dockyard
      ],
      // The parapet along the seaward side of each mole; and the Line Wall's, broken only for the jetties. Each runs into the wall of whatever bastion stands in it, so that they're all one work from end to end.
      seawalls: [
        [[1534.6, 1424.1], [1441, 1407.8], [1439.2, 1409.6], [1439.2, 1443.6]],
        [[1407.7, 1521], [1422.2, 1586]],
        [[1454.5, 1645], [1460.5, 1652.7]], [[1476.2, 1672.7], [1508.5, 1713.9]], [[1524.2, 1734], [1527.1, 1737.7], [1546, 1737.7]], // the South Mole, and round the corner of the dockyard to its gate
        [[1520.3, 1435.6], [1520.3, 1451]], [[1520.3, 1476], [1520.3, 1483.6]], [[1520.3, 1491.4], [1520.3, 1499.5]], [[1520.3, 1524.6], [1520.3, 1544.6]], [[1520.3, 1552.4], [1520.3, 1570.6]], [[1523.6, 1595.7], [1534.8, 1595.7], [1534.8, 1590.4]],
      ],
      stairs: [[1496, 1487.5, 180], [1496, 1548.5, 180], [1457, 1423.3, 100], [1505, 1431.6, 100], [1425, 1550, -12.6], [1497.1, 1678, -38]],
      // What stands along the harbour: on each its middle, the way it lies and how long it is, units.
      sheer: -0.5, // units that a quay's or a mole's foot stands out, as they rise straight from deep water: a little within its edge, so there's no beach to be seen about it
      dockside: [
        ['shed', 1456, 1413.6, 9.7, 17], ['shed', 1472, 1416.3, 9.7, 17], ['shed', 1497, 1420.6, 9.7, 17], ['light', 1443.6, 1412.4, 0], // the North Mole
        ['light', 1411.8, 1518, 0], ['light', 1426.3, 1584.3, 0], ['shed', 1416.5, 1549, 77.4, 14], // the Detached Mole
        ['light', 1458.8, 1640.5, 0], ['shed', 1495.5, 1691.2, 52, 17], ['shed', 1506.5, 1705.3, 52, 17], // the South Mole
        ['ship', 1532.5, 1688.7, 43.3, 36], ['crane', 1514, 1689.6, 180], ['shed', 1544, 1716, 90, 30], // the dockyard, with a brig building
        ['crane', 1501.6, 1488.4, 180], ['crane', 1501.6, 1549.4, 180], // on the jetties
      ],
      // The bollards along the quays, a row to a line; and the goods and gear on them (`GOODS`, quayArt.js), each where there's a use for it: cargo on the jetties and by the storehouses, and guns, anchors and timber in the dockyard.
      bollards: [[[1447.2, 1433], [1447.2, 1420.4], [1453, 1421.4]], [[1461, 1422.9], [1501, 1430]], [[1500, 1485.4], [1516, 1485.4]], [[1500, 1490.2], [1516, 1490.2]], [[1500, 1546.4], [1516, 1546.4]], [[1500, 1551.2], [1516, 1551.2]], [[1416.4, 1518], [1422.2, 1544]], [[1424.6, 1555], [1430.4, 1580]], [[1464, 1638.8], [1493, 1675.8]], [[1500, 1684.8], [1505, 1691.2]]],
      goods: [
        ['casks', 1463.6, 1416], ['cargo', 1484.6, 1419.6], ['sacks', 1505.5, 1422.8], ['coils', 1444.6, 1419], ['barrels', 1515, 1425.6], ['bales', 1489, 1425.6], ['anchor', 1475.6, 1423.4], // the North Mole
        ['cargo', 1507, 1488.8], ['casks', 1512.2, 1488.6], ['sacks', 1507, 1549.6], ['bales', 1512.2, 1549.8], ['barrels', 1532, 1487], ['cargo', 1532, 1541], ['casks', 1532, 1553], ['coils', 1523.8, 1489], ['shot', 1525.4, 1529], ['shot', 1525.4, 1480.6], ['anchor', 1530, 1444], ['guns', 1524.6, 1439.6], // the jetties and the Line Wall
        ['coils', 1416.4, 1529], ['barrels', 1418.2, 1540], ['casks', 1423.4, 1562], ['anchor', 1425.6, 1573], // the Detached Mole
        ['shot', 1482.6, 1673.4], ['barrels', 1487.6, 1676.6], ['cargo', 1500.8, 1694.2], ['coils', 1465.4, 1645],  // the South Mole
        ['logs', 1541.4, 1675.2], ['logs', 1537, 1673.8], ['logs', 1545, 1679], ['planks', 1520.6, 1699.8], ['planks', 1524.4, 1701.6], ['planks', 1521.4, 1702.6], ['boat', 1537.4, 1706.6], ['boat', 1536.6, 1709.8], ['boat', 1537.6, 1713], ['anchors', 1536.4, 1722], ['anchor', 1537.4, 1719], ['guns', 1525.6, 1723.4], ['guns', 1525.8, 1727.4], ['shot', 1529.2, 1723.2], ['shot', 1529.4, 1727.2], ['casks', 1541, 1692], ['cargo', 1545, 1694.6], ['coils', 1517.8, 1694.8], ['barrels', 1536, 1733], ['sacks', 1540.6, 1733.4], // the dockyard
      ],
      market: [1544.7, 1518.2, 7],
      streets: [[[1548.9, 1447], [1552.5, 1511], [1557, 1591]], [[1535, 1512], [1578, 1509.6]], [[1535, 1463.6], [1549.8, 1462.8]], [[1535, 1584], [1556.6, 1582.8]]],
      gates: [[1548.9, 1447, -90], [1557, 1590.8, 90], [1535, 1512, 180], [1535, 1463.6, 180], [1535, 1584, 180], [1549, 1735, 0]],
      roads: [
        [[1548.9, 1445], [1549, 1440], [1553, 1433], [1564, 1422], [1576, 1411], [1588, 1390], [1610, 1330], [1620, 1240], [1622, 1120], [1622, 1060]], // out by the Landport gate, over the neutral ground to Spain
        [[1536, 1438], [1553, 1433]],
        [[1557, 1593], [1556, 1610], [1552, 1650], [1553, 1700], [1551, 1735], [1549, 1775], [1558, 1795], [1572, 1815], [1590, 1845]], // south by the Alameda to the New Mole, Rosia and the hill
        [[1549, 1735], [1551, 1735]],
      ],
    },
    // What guards it from the land, and the Spaniards' works across the isthmus (`outworks.js`), from Barbié du Bocage's plan of 1799: only for show, as none of it looks on the harbour.
    outworks: {
      fosse: { line: [[1534, 1444.2], [1549, 1441.4], [1562, 1441.6], [1580.5, 1444], [1588, 1448.5], [1595, 1458]], bridge: [1548.9, 1441.4] }, // the ditch before the Landport and the Grand Battery
      flood: { ring: [[1567, 1433], [1576, 1425], [1585, 1415], [1594, 1406], [1605, 1403], [1612, 1409], [1611, 1419], [1604, 1428], [1593, 1433], [1579, 1436]] }, // the Inundation
      paling: [[[1560, 1405], [1573, 1406.5]], [[1579.5, 1408.5], [1588, 1410]], [[1613, 1413], [1622, 1420], [1625, 1445.5]]], // the Bayside barrier, across the causeway into the sea, and Forbes', to the foot of the Rock
      guards: [[1586, 1402.5], [1621, 1413]],
      ledges: [[[1580.6, 1476], [1585, 1469], [1596, 1459], [1609, 1450.5], [1624, 1445]], [[1580.6, 1490], [1589, 1482], [1600, 1468], [1613, 1457], [1628, 1449]]], // the King's Lines and the Queen's, with the Prince's above them
      tower: [1691, 1431], // the Devil's Tower
      trenches: [ // the parallels of the great siege
        [[1607, 1217], [1671, 1277], [1701, 1304], [1722, 1322]], [[1714, 1346], [1717, 1338], [1675, 1323], [1653, 1315], [1625, 1306], [1611, 1305]],
        [[1651, 1318], [1628, 1341]], [[1672, 1281], [1645, 1304]], [[1700, 1307], [1678, 1322]], [[1608, 1303], [1576, 1272]], [[1586, 1253], [1572, 1266]], [[1578, 1250], [1548, 1236]],
      ],
      lines: { walls: [[[1518, 1203], [1537, 1203], [1539, 1211], [1550, 1212], [1557, 1223], [1577, 1218], [1598, 1219], [1612, 1207], [1615.5, 1207]], [[1626.5, 1207], [1724, 1208]]], redoubts: [[1656, 1207.2], [1691, 1207.6]] },
      forts: [ // San Felipe on the bay, and Santa Bárbara on the Mediterranean
        { middle: [1510, 1202], ring: [[1499, 1206], [1502, 1193], [1518, 1192], [1522, 1207], [1509, 1213]] },
        { middle: [1731, 1205], ring: [[1720, 1198], [1742, 1198], [1742, 1210], [1731, 1220], [1720, 1210]] },
      ],
    },
    // Each looks out over the bay, and its neighbours look along the shore in front of it. Every one has a furnace, as they all had by the end of the great siege.
    garrison: [
      ['bastion', "Devil's Tongue", { extra: 1, crew: 24, furnace: true }], ['battery', 'Orange Bastion', { extra: 2, crew: 24, furnace: true }], ['bastion', "King's Bastion", { extra: 1, crew: 24, furnace: true }],
      ['bastion', 'South Bastion', { extra: 1, crew: 24, furnace: true }], ['bastion', 'Mole Head Battery', { extra: 1, crew: 24, furnace: true }], ['bastion', 'New Mole Fort', { extra: 1, crew: 24, furnace: true }],
    ],
    posts: [
      // (Each is set where its two faces spring from the line of the wall it stands in, so that wall runs straight on from its sides.)
      [1438, 1449, 180, { high: 9, of: 'lime', shape: 'point', sheer: true, lodge: 'tile', gate: 'right', way: [[1445.5, 1427], [1449, 1416], [1480, 1421.6], [1510, 1426.5], [1530, 1434]] }], // the head of the North Mole: back along it to the quay
      [1514.2, 1463.6, 180, { high: 9, of: 'lime', shape: 'line', sheer: true, lodge: 'tile', way: [[1528, 1463.6], [1528, 1498]] }], // the Line Wall's three, each with a gate in the town's own wall behind it
      [1514.2, 1512, 180, { high: 9, of: 'lime', shape: 'point', sheer: true, lodge: 'tile', way: [[1528, 1512], [1528, 1546]] }],
      [1514.2, 1583, 180, { high: 9, of: 'lime', shape: 'point', sheer: true, lodge: 'tile', way: [[1528, 1583], [1528, 1549]] }],
      [1463, 1665.5, 142, { high: 9, of: 'lime', shape: 'point', sheer: true, lodge: 'tile', way: [[1477, 1655], [1492.4, 1676], [1516, 1706], [1529, 1708]] }], // the South Mole, near the head of it: back along it to the dockyard
      [1511.1, 1726.9, 142, { high: 9, of: 'lime', shape: 'point', sheer: true, lodge: 'tile', way: [[1524.5, 1716.4], [1531, 1705], [1535, 1701.4]] }], // where the New Mole had its fort: in the dockyard's sea wall
    ],
    moorings: [[1478, 1466, 95], [1470, 1518, 95], [1470, 1574, 95], [1492, 1628, 75], [1448, 1470, 95], [1444, 1524, 95], [1450, 1580, 85], [1500, 1660, 50]], traders: [[1484, 1440, 10], [1446, 1440, 95], [1480, 1604, 85], [1462, 1352, 80]], road: [1466, 1535],
    inner: [[1450, 1422], [1519, 1434], [1519, 1597], [1535, 1664], [1508, 1692], [1458, 1635], [1427, 1588], [1412, 1512], [1438, 1464]], // all the water within the moles
    enter: { side: 'west', along: -200, width: 420 },
  },
  // (Toulon: north is at the top of the chart, so it needs no turning.)
  toulon: {
    name: 'Toulon', source: 'William Faden, Geometrical Survey of the Environs of Toulon, 1794; its soundings and shoals from Joseph Roux, Recueil des principaux plans des ports et des rades de la Mer Méditerranée, 1764, plate 23',
    plan: { scale: 0.95, x: 1037, y: 1057 }, shelf: 2.2, strip: 60,
    land: [
      [2400, 740], [2100, 735], [1990, 742], [1950, 738], [1930, 765], [1905, 785], [1893, 755], [1888, 715], [1868, 702], [1848, 710], [1838, 735], [1820, 742], [1795, 715], [1780, 680],
      [1765, 662], [1740, 657], [1717, 674], [1706, 718], [1685, 742], [1660, 737], [1648, 748], [1655, 780], [1649, 808], [1625, 820], [1605, 806], [1603, 780], [1593, 745], [1566, 724],
      [1550, 690], [1525, 664], [1500, 650], [1450, 650], [1400, 655], [1372, 640], [1377, 622], [1398, 610], [1360, 605], [1320, 611], [1280, 600], [1230, 600], [1195, 620], [1160, 638],
      [1153, 652], [1148, 668], [1130, 677], [1113, 669], [1107, 650], [1098, 636], [1074, 630], [1066, 612], [1040, 612], [1022, 622], [1030, 637], [1045, 650], [1034, 682], [1016, 706],
      [1002, 724], [975, 722], [945, 718], [926, 738], [905, 748], [892, 736], [893, 712], [907, 692], [916, 672], [922, 650], [933, 622], [952, 586], [974, 563], [995, 545],
      [1020, 528], [1037, 513], [1062, 508], [1096, 497], [1120, 478], [1136, 455], [1138, 425], [1140, 402], [1132, 384], [1112, 378], [1098, 372], [1088, 376], [1078, 388], [1030, 376],
      [984, 365], [972, 367], [946, 367], [938, 374], [898, 370], [888, 350], [868, 346], [852, 362], [838, 378], [834, 392], [838, 410], [850, 432], [851, 458], [821, 480], [800, 474], [770, 485], [735, 500],
      [700, 512], [660, 526], [620, 541], [580, 556], [552, 568], [547, 590], [548, 612], [522, 626], [505, 631], [486, 627], [480, 606], [494, 590], [499, 574], [489, 558],
      [489, 542], [496, 522], [492, 510], [478, 512], [462, 512], [460, 532], [455, 552], [430, 551], [402, 541], [386, 525], [386, 505], [398, 486], [400, 474], [388, 467],
      [372, 470], [358, 490], [345, 510], [320, 535], [299, 560], [288, 590], [285, 620], [290, 650], [284, 673], [265, 682], [242, 692], [236, 720], [236, 745], [226, 756],
      [225, 780], [229, 810], [242, 830], [265, 845], [300, 849], [318, 856], [334, 874], [355, 888], [372, 876], [395, 884], [415, 884], [440, 886], [456, 905], [475, 921],
      [500, 924], [517, 908], [523, 882], [540, 865], [558, 850], [575, 842], [600, 845], [620, 835], [638, 824], [652, 840], [675, 850], [710, 855], [745, 860], [770, 859],
      [786, 872], [780, 890], [756, 893], [737, 905], [731, 930], [737, 950], [760, 962], [780, 960], [802, 958], [813, 981], [806, 1000], [784, 1015], [770, 1034], [747, 1030],
      [738, 1010], [700, 1000], [650, 995], [612, 993], [595, 1015], [575, 1045], [555, 1080], [540, 1110], [520, 1145], [501, 1175], [492, 1200], [482, 1230], [476, 1262], [482, 1285],
      [500, 1300], [513, 1318], [545, 1330], [575, 1343], [600, 1349], [619, 1343], [626, 1324], [641, 1306], [660, 1303], [674, 1319], [687, 1338], [710, 1339], [729, 1325], [738, 1300],
      [745, 1260], [749, 1226], [765, 1206], [790, 1195], [820, 1184], [845, 1165], [865, 1138], [874, 1107], [892, 1107], [915, 1130], [943, 1150], [946, 1165], [929, 1176], [916, 1196],
      [914, 1240], [919, 1280], [926, 1310], [945, 1331], [967, 1347], [1003, 1349], [1014, 1330], [1012, 1300], [1003, 1260], [996, 1217], [1011, 1196], [1045, 1185], [1080, 1170], [1110, 1153],
      [1165, 1146], [1230, 1151], [1275, 1153], [1295, 1168], [1322, 1185], [1360, 1195], [1394, 1194], [1412, 1167], [1430, 1145], [1437, 1121], [1459, 1120], [1467, 1146], [1490, 1170], [1512, 1186],
      [1505, 1210], [1506, 1236], [1525, 1265], [1539, 1300], [1538, 1335], [1531, 1370], [1534, 1400], [1520, 1435], [1511, 1475], [1505, 1520], [1496, 1550], [1486, 1573], [1467, 1563], [1459, 1530],
      [1445, 1496], [1415, 1467], [1375, 1459], [1340, 1448], [1290, 1431], [1240, 1425], [1193, 1419], [1168, 1403], [1110, 1396], [1060, 1410], [1030, 1435], [1000, 1454], [960, 1466], [930, 1490],
      [890, 1520], [852, 1554], [840, 1579], [821, 1587], [810, 1571], [806, 1552], [788, 1538], [776, 1518], [768, 1490], [740, 1477], [712, 1485], [690, 1499], [665, 1498], [642, 1480],
      [631, 1455], [625, 1420], [611, 1396], [588, 1377], [550, 1370], [510, 1350], [456, 1346], [441, 1365], [439, 1400], [433, 1430], [437, 1460], [423, 1488], [387, 1505], [376, 1535],
      [357, 1566], [343, 1587], [320, 1571], [290, 1557], [271, 1579], [258, 1602], [216, 1602], [200, 1622], [195, 1680], [190, 1740], [185, 1800], [185, 1900], [180, 2300], [-400, 2300],
      [-400, -300], [2400, -300],
    ],
    rock: [],
    banks: [
      { deep: 0.3, at: [[230, 480], [860, 380], [1140, 400], [1200, 600], [1650, 660], [2000, 720], [2000, 850], [1700, 900], [1620, 1150], [1600, 1600], [1400, 1640], [800, 1650], [560, 1500], [400, 1600], [300, 2000], [150, 2000], [150, 1500], [600, 1360], [460, 1300], [560, 1000], [240, 900]] },
      { deep: 0.14, at: [[228, 690], [330, 520], [470, 490], [620, 525], [850, 455], [862, 480], [800, 530], [640, 590], [560, 650], [420, 650], [340, 720], [330, 800], [420, 850], [520, 840], [640, 800], [760, 835], [775, 870], [640, 900], [480, 940], [300, 900], [220, 820]] },
      { deep: 0.14, at: [[960, 560], [905, 650], [870, 720], [880, 765], [910, 775], [960, 755], [1020, 745], [1060, 690], [1080, 660], [1060, 610], [1000, 600]] },
      { deep: 0.14, at: [[560, 1080], [620, 1020], [700, 1030], [720, 1100], [735, 1200], [760, 1210], [745, 1330], [600, 1360], [470, 1290], [480, 1180]] },
      { deep: 0.14, at: [[915, 1200], [1002, 1200], [1015, 1350], [915, 1350]] },
      { deep: 0.14, at: [[1000, 1200], [1060, 1150], [1160, 1115], [1300, 1120], [1420, 1110], [1440, 1095], [1480, 1110], [1500, 1170], [1400, 1210], [1100, 1180]] },
      { deep: 0.05, at: [[285, 560], [350, 480], [480, 480], [495, 560], [470, 640], [400, 620], [330, 640], [290, 720], [280, 800], [300, 850], [228, 830], [225, 690]] },
      { deep: 0.05, at: [[480, 600], [520, 560], [620, 520], [740, 480], [850, 450], [855, 468], [770, 505], [650, 550], [560, 590], [560, 630], [490, 645]] },
      { deep: 0.05, at: [[1095, 365], [1150, 380], [1145, 470], [1095, 505], [1080, 490], [1105, 440]] },
      { deep: 0.05, at: [[476, 1230], [530, 1180], [560, 1250], [640, 1280], [735, 1260], [745, 1340], [600, 1360], [490, 1310]] },
      { deep: 0.05, at: [[916, 1290], [1012, 1290], [1012, 1350], [920, 1350]] },
      { deep: 0.05, at: [[440, 1340], [600, 1370], [640, 1420], [600, 1400], [520, 1385], [445, 1400]] },
      { deep: 0.05, at: [[1160, 640], [1280, 605], [1370, 640], [1500, 655], [1600, 750], [1590, 770], [1480, 672], [1370, 665], [1280, 630]] },
      { deep: 0.03, at: [[890, 705], [880, 735], [900, 762], [925, 750], [950, 735], [1000, 740], [1010, 720], [940, 700]] },
      { deep: 0.03, at: [[1505, 1195], [1535, 1240], [1560, 1300], [1560, 1400], [1540, 1460], [1525, 1560], [1490, 1600], [1455, 1570], [1480, 1500]] },
      { deep: 0.02, at: [[730, 888], [788, 886], [800, 905], [806, 962], [780, 975], [730, 962], [722, 925]] }, // the foul ground between the Eguillette and Balaguier, dotted on Roux's plate
      { deep: 0.02, at: [[585, 1010], [620, 985], [740, 1000], [752, 1040], [735, 1062], [650, 1062], [600, 1090], [560, 1110]] }, // and the strand behind Balaguier
      { deep: 0.08, at: [[905, 700], [852, 706], [850, 726], [876, 748], [908, 776], [935, 765]] }, // the Tasse, that runs a cable out into the narrows from the Grosse Tour
      { deep: 0.03, at: [[780, 858], [806, 858], [826, 870], [814, 888], [785, 890]] }, // the Basse de l'Éguillette, reaching out to meet it
      { deep: 0.08, at: [[838, 624], [851, 614], [866, 624], [858, 640], [842, 639]] }, // the Banc de l'Âne, and one of the lesser shoals by it, both across the straight way up to the town
      { deep: 0.14, at: [[692, 668], [712, 658], [728, 674], [714, 690], [696, 686]] },
      { deep: 0.14, at: [[905, 745], [930, 790], [1010, 793], [1130, 735], [1230, 682], [1500, 735], [1640, 825], [1660, 800], [1500, 680], [1150, 650], [1000, 700]] }, // the bank all along from the Grosse Tour to Cap Brun
    ],
    skerries: [[1520, 1625]],
    awash: [[890, 756], [936, 750], [884, 722], [790, 846], [798, 882], [1500, 1010], [1530, 1030], [1552, 1068], [1848, 738], [1868, 765], [1310, 640], [1080, 676], [822, 868], [866, 730]],
    palms: [],
    // Fort Lamalgue's hill, over Fort Saint-Louis.
    bluffs: [{ back: 60, seed: 23, rim: [[1342, 556, 0], [1332, 567, 7], [1314, 577, 14], [1294, 582, 18], [1270, 584, 18.2], [1246, 582, 18], [1226, 577, 13], [1212, 569, 6], [1204, 558, 0]] }],
    town: {
      style: 'provencal',
      wards: [
        // The town within Vauban's walls (`rampart`, as the plate has them, from the Porte de France round to the jetty), shut off from the arsenal by a plain one; its houses stand well within, and front on the quay.
        { name: 'Toulon', lanes: 13.5, axis: [1040, 383.6], cours: 5,
          walls: [[891, 311], [917.5, 284], [904, 276], [921, 260], [947.5, 265], [939, 277.5], [979, 270], [970, 262], [990, 252.5], [1010, 261], [1002.5, 276], [1040, 276], [1035, 265], [1059, 257.5], [1071, 275], [1059, 280], [1090, 299], [1087.5, 289], [1109, 300], [1110, 319], [1096, 316], [1099, 344], [1110, 336], [1119, 360], [1104, 374], [1094, 364], [1081, 393.6], [980, 369.4], [980, 336], [886, 316]],
          rampart: [0, 25], fence: [[25, 26], [27, 28, 29, 0]], // (the numbers of the corners along each)
          houses: [[902, 306], [917, 295], [965, 285], [1050, 288], [1078, 304], [1083, 335], [1092, 350], [1081.5, 394], [980, 369.6], [983, 350], [985, 313], [943, 306], [938, 316], [899, 311]],
          great: { hall: [-13, -5.8, 7.8, 5.8], cathedral: [-43.6, -27.2, 12, 12.8], place: [18, -20, 12, 5.8] },
          champ: [[943, 307], [984, 314], [979, 334], [939, 325.5]] },
        { name: 'The arsenal bastion', lanes: 0, axis: [872, 330], walls: [[887, 316], [891, 311], [886, 291], [855, 303], [860, 329], [865.5, 351], [875, 351], [874, 318]], rampart: [1, 5] },
        { name: 'La Seyne', lanes: 9, axis: [290, 861], cours: 2.2, plain: true, great: { chapel: [14, 20, 9, 5.8] }, walls: [[247, 856], [300, 860], [328, 888], [334, 924], [290, 938], [245, 918]] },
      ],
      moat: [[862, 350], [860, 329], [855, 303], [886, 291], [891, 311], [917.5, 284], [904, 276], [921, 260], [947.5, 265], [939, 277.5], [979, 270], [970, 262], [990, 252.5], [1010, 261], [1002.5, 276], [1040, 276], [1035, 265], [1059, 257.5], [1071, 275], [1059, 280], [1090, 299], [1087.5, 289], [1109, 300], [1110, 319], [1096, 316], [1099, 344], [1110, 336], [1119, 360]], curtains: [3, 8, 13, 18, 23],
      ravelins: [[[877, 284], [871, 265], [890, 271]], [[1117, 317], [1136, 326.5], [1118, 339]], [[827, 334], [848, 323], [849, 346]]],
      tower: [943, 704, 10], // the Grosse Tour itself, that the battery at the narrows is named for, set back from it
      sheer: -0.5,
      quays: [
        [[974, 366], [1086, 393], [1086, 405], [974, 378]], // the town's quay, along the old basin
        [[872, 314], [882, 313], [982, 334], [982, 374], [963, 378], [946, 377], [942, 384], [893, 380], [887, 357], [866, 354], [866, 348], [872, 348]], // the arsenal
        [[963, 372], [981.2, 372], [981.2, 443.6], [960.9, 460.7], [957, 461.9], [953.1, 460.7], [932.8, 443.6], [932.8, 422], [963, 422]], // the mole between the basins, and the battery its head is
        [[1079, 397], [1092, 369], [1103, 377], [1124, 376], [1124, 386], [1100, 395], [1100, 437.9], [1050.2, 456.2], [1045.7, 456.5], [1042.3, 453.8], [1029.2, 431], [1034.7, 415.9], [1081, 432.7]], // the jetty round the old basin, and the battery at the end of it
        [[866, 348], [882, 354], [868, 372], [854, 388], [873, 398], [889, 432], [877, 450], [888, 447], [888, 458], [862, 468], [855, 452], [871, 432], [856, 402], [834, 390], [846, 366]], // the arsenal's own mole, on the west
        [[262, 837], [306, 843], [306, 852], [262, 849]], // La Seyne's
      ],
      seawalls: [[[864.5, 352], [848, 368], [837, 388.6], [857.6, 400.6], [873, 432], [857.4, 451.6], [863.4, 465.6], [886.4, 456.4]]],
      stairs: [[963, 398, 180], [1081, 414, 180], [1026, 391.2, 103.5], [917, 382, 94], [284, 840, -82]],
      dockside: [
        ['rope', 930, 329.6, 11.8, 88], ['shed', 877.6, 333, 90, 26], ['hall', 967, 357, 90, 22], ['shed', 975, 402, 90, 30],
        ['liner', 903.5, 361.5, -86, 34], ['liner', 925, 363, -86, 34],
        ['crane', 966, 380, 180], ['crane', 1084, 424, 180], ['crane', 944, 425, 180],
      ],
      bollards: [[[985, 379], [1077, 401]], [[965, 384], [965, 418]], [[1083, 406], [1083, 431]], [[943, 424], [958, 424]], [[948, 379], [961, 379.6]], [[266, 838.6], [302, 843.4]]],
      goods: [
        ['casks', 1000, 380.4], ['cargo', 1008, 381.6], ['barrels', 1040, 389.2], ['sacks', 1048, 391.4], ['bales', 1060, 394.4], ['coils', 1070, 397.4], ['cargo', 1106, 386], ['casks', 1112, 382.6], ['coils', 1093, 424], ['anchor', 1102, 381], // the town's quay and the jetty
        ['logs', 940, 345.6], ['logs', 948, 347.4], ['logs', 944, 354], ['planks', 953, 358.4], ['planks', 945, 361.6], ['planks', 954, 363], ['boat', 940, 369.4], ['boat', 949, 371.4], // the arsenal's timber, between the stocks and the store
        ['guns', 886.6, 343], ['guns', 886.6, 349], ['guns', 886.6, 355], ['shot', 889.6, 346.4], ['shot', 889.6, 352.4], ['anchors', 876, 352], ['anchor', 892.6, 362], ['coils', 912.6, 345], ['planks', 914.6, 334.6], ['casks', 914, 378], ['barrels', 896, 379],
        ['cargo', 960, 374.4], ['casks', 978.4, 379], ['coils', 946, 432], ['sacks', 951, 373.4], ['anchor', 942, 430], ['shot', 951, 427.4], ['barrels', 978.4, 382.6], // the mole between the basins
        ['cargo', 270, 844], ['coils', 298, 847.6], // La Seyne
      ],
      market: [1044.3, 366, 5],
      streets: [[[1040, 387], [1050, 342], [1062, 292]], [[1096, 330], [1090, 338], [1087, 348], [1050, 339.4], [986, 324], [962, 316], [936, 302], [906, 299]], [[986, 324], [984, 352], [980, 352]]],
      gates: [[904.2, 297.5, -134], [1097.5, 330, -6], [980, 352, 180]],
      roads: [
        [[904.2, 297.5], [894, 287.5], [884, 277], [868, 258], [840, 250], [780, 258], [700, 300], [640, 380], [540, 440], [430, 440], [350, 475], [290, 545], [262, 610], [238, 670], [214, 710], [206, 780], [222, 838], [246, 858]], // out by the Porte de France, and round the Petite Rade to La Seyne
        [[1097.5, 330], [1116, 328], [1138, 326], [1166, 336], [1190, 390], [1226, 470], [1262, 516]], // out by the Porte d'Italie, and up to Fort Lamalgue
        [[1124, 381], [1144, 368], [1166, 336]],
        [[1190, 390], [1176, 460], [1150, 520], [1118, 600], [1118, 614], [1122, 627]], // to Fort Saint-Louis
        [[1150, 520], [1100, 530], [1050, 545], [1010, 572], [978, 612], [932, 672], [922, 692], [916, 707]], [[978, 612], [970, 632]], // the Grosse Tour and La Croupe
        [[1262, 516], [1380, 548], [1500, 575], [1640, 590], [1760, 560], [1900, 540]], // to Hyères
        [[334, 916], [390, 908], [440, 916], [475, 948], [520, 938], [552, 886], [620, 862], [680, 876], [716, 872]], [[680, 876], [694, 930], [718, 966]], // from La Seyne to the forts of the narrows
      ],
    },
    garrison: [
      ['bastion', 'Fort Saint-Louis', { extra: 1, crew: 24 }], ['bastion', 'La Croupe Battery', { extra: 1, crew: 24 }], ['bastion', 'Grosse Tour', { extra: 1, crew: 24, furnace: true }], ['bastion', "Fort l'Éguillette", { extra: 1, crew: 24, furnace: true }],
      ['bastion', 'New Basin Battery', { extra: 1, crew: 24 }], ['bastion', 'Old Basin Battery', { extra: 1, crew: 24 }], ['battery', 'Fort Lamalgue', { extra: 2, crew: 24 }], ['battery', 'Fort Balaguier', { extra: 2, crew: 24, furnace: true }],
    ],
    posts: [
      [1130, 652, 70, { high: 9, of: 'lime', shape: 'point', sheer: true, lodge: 'tile', way: [[1124, 622], [1118, 600]] }],
      [1004, 672, 45, { high: 9, of: 'lime', shape: 'point', lodge: 'tile', way: [[984, 650], [970, 632]] }],
      [907, 735, 110, { high: 9, of: 'lime', shape: 'point', sheer: true, lodge: 'tile', way: [[918, 704], [930, 676]] }],
      [775, 869, 15, { high: 9, of: 'lime', shape: 'point', sheer: true, lodge: 'tile', way: [[742, 868], [716, 872]] }],
      [957, 452, 90, { of: 'lime', shape: 'point', sheer: true, lodge: 'tile', wings: [[[935, 436], [935, 424.4]], [[979, 436], [979, 424]]], way: [[960, 423.5], [968, 420], [968, 384]] }],
      [1049, 447, 110, { of: 'lime', shape: 'point', sheer: true, lodge: 'tile', wings: [[[1073.4, 445.5], [1098.2, 436.5], [1098.2, 397]], [[1034, 424], [1036.3, 417.7]]], gate: 'left', way: [[1088, 437], [1091, 400]] }],
      [1270, 560, 90, { of: 'lime', shape: 'line', back: 14, lodge: 'tile', way: [[1270, 534], [1262, 512], [1252, 494]] }],
      [814, 962, -12, { high: 9, of: 'lime', shape: 'line', sheer: true, lodge: 'tile', way: [[786, 969], [768, 980], [742, 984], [718, 966]] }],
    ],
    moorings: [[868, 520, 75], [820, 560, 75], [872, 590, 80], [770, 610, 75], [826, 640, 80], [724, 668, 75], [780, 700, 80], [670, 620, 75]], traders: [[1180, 760, 60], [1320, 700, 70], [640, 740, 70], [1100, 1040, 40]], road: [935, 560],
    inner: [[860, 340], [1100, 360], [1150, 440], [1040, 520], [960, 590], [905, 720], [775, 860], [480, 950], [200, 880], [200, 450]],
    // The farms about it, far apart, each looking about south with its back to the mistral.
    farms: [
      ['mas', 750, 352, 8], ['bergerie', 1330, 300, -6], ['pigeonnier', 1240, 380, 4], ['mas', 1450, 452, -10], ['pigeonnier', 500, 330, 12], ['bergerie', 300, 330, 5], ['mas', 1720, 400, 6], ['bergerie', 1590, 330, -12],
      ['mas', 420, 1010, 10], ['pigeonnier', 300, 1100, -5], ['bergerie', 420, 1230, 8], ['mas', 260, 1400, -8], ['pigeonnier', 800, 1290, 6], ['mas', 1230, 1290, -5], ['bergerie', 1420, 1340, 10],
    ],
    bare: ['Fort Balaguier'], // (it looks on the way in to the narrows, where it's wanted, and so not on the mouth of the little bay to the south of it)
    enter: { side: 'east', along: 60, width: 420 },
  },
  porte: {
    name: 'Sublime Porte', source: "F. Kauffer and J.-B. Lechevalier, Plan de Constantinople, surveyed 1776 to 1786, printed at Weimar, 1803; its true north, and the shore beyond its edges, from Helmuth von Moltke's survey of 1836",
    plan: { scale: 1.4, x: 1145, y: 640, turn: 12.4 }, shelf: 2.2, strip: 60,
    // Stamboul, between the Golden Horn and the Marmara: the city, and the Seraglio on the point of it.
    land: [
      [330, 180], [368, 252], [398, 298], [430, 336], [480, 394], [530, 418], [560, 443], [585, 470], [605, 488], [622, 498], [634, 511], [652, 526], [678, 539], [704, 547], [732, 553], [756, 560], [778, 566], [802, 567], [830, 561], [856, 555], [880, 545], [904, 531],
      [918, 523], [929, 519], [939, 526], [950, 543], [960, 562], [967, 582], [972, 605], [974, 632], [973, 655], [969, 678], [961, 698], [950, 717], [937, 732], [920, 748], [895, 763], [866, 774], [838, 781], [808, 787], [778, 792], [748, 796], [718, 799], [688, 802], [660, 806], [634, 813], [612, 824], [588, 832], [555, 834], [520, 834], [480, 842], [430, 856], [340, 890], [0, 950], [0, 180],
    ],
    isles: [
      // Galata, with Pera on the hill behind it, the Arsenal up the Horn to the west, and the villages up the European side of the Bosphorus.
      [[300, 60], [388, 180], [424, 236], [456, 280], [480, 312], [503, 332], [535, 338], [570, 336], [598, 344], [618, 357], [632, 368], [646, 369], [658, 361], [670, 364], [678, 380], [680, 408], [681, 434], [685, 456], [694, 473], [708, 486], [724, 494], [744, 498], [764, 495], [784, 486], [802, 473], [817, 458], [828, 443], [836, 427], [845, 411], [858, 395], [878, 376], [896, 358], [908, 343], [911, 325], [913, 308], [912, 292], [919, 276], [928, 258],
        [940, 238], [952, 219], [965, 200], [982, 186], [1002, 176], [1022, 164], [1042, 151], [1062, 137], [1084, 121], [1108, 106], [1140, 90], [1180, 70], [1230, 44], [1290, 8], [1350, -40], [1400, -110], [1420, -420], [200, -420]],
      // Asia: Scutari on its cape, the Harem shore, the bay of Haidar Pasha, Kadikeui, and the point of Moda.
      [[1640, -120], [1585, -20], [1530, 40], [1480, 84], [1430, 114], [1385, 130], [1356, 141], [1333, 156], [1313, 177], [1298, 201], [1283, 221], [1264, 241], [1248, 262], [1237, 279], [1231, 296], [1221, 311], [1206, 320], [1186, 323], [1170, 332], [1159, 350], [1152, 374], [1149, 396], [1153, 416], [1163, 434], [1173, 451], [1182, 470], [1192, 488], [1206, 502], [1221, 518], [1236, 533], [1250, 546], [1261, 562], [1265, 580], [1259, 598],
        [1257, 614], [1266, 629], [1283, 637], [1300, 641], [1313, 652], [1324, 668], [1340, 682], [1355, 698], [1375, 708], [1400, 711], [1430, 708], [1450, 711], [1458, 728], [1458, 750], [1456, 772], [1450, 793], [1443, 812], [1441, 830], [1445, 850], [1449, 872], [1449, 894], [1447, 916], [1445, 938], [1448, 962], [1452, 986], [1462, 1006], [1476, 1023], [1491, 1034], [1501, 1020], [1510, 1005], [1524, 994], [1537, 978], [1548, 952], [1556, 930], [1558, 910], [1566, 896], [1582, 890], [1604, 902],
        [1636, 922], [1666, 950], [1686, 990], [1690, 1036], [1676, 1080], [1652, 1114], [1636, 1146], [1652, 1168], [1690, 1166], [1760, 1172], [1900, 1210], [2300, 1260], [2300, -120]],
      [[1108, 435], [1111, 428], [1117, 425.4], [1123, 428], [1126.4, 435], [1123, 442], [1117, 444.4], [1111, 442]], // the rock the Maiden's Tower stands on
    ],
    rock: [],
    banks: [
      { deep: 0.3, at: [[560, 380], [900, 350], [1000, 160], [1300, 60], [1330, 150], [1180, 330], [1170, 480], [1290, 660], [1460, 730], [1450, 1050], [1640, 1180], [1300, 1200], [1100, 900], [700, 850], [560, 860], [560, 820], [700, 780], [960, 700], [960, 540], [820, 570], [640, 520], [540, 430]] },
      { deep: 0.14, at: [[480, 330], [600, 345], [640, 372], [676, 372], [679, 430], [640, 470], [600, 480], [540, 425], [470, 385]] }, // the head of the harbour, where only the Sultan's galleys lie
      { deep: 0.14, at: [[1090, 426], [1112, 412], [1150, 400], [1175, 440], [1170, 460], [1130, 452], [1104, 448]] }, // between the Maiden's Tower and Scutari
      { deep: 0.14, at: [[1380, 712], [1450, 716], [1452, 790], [1436, 820], [1410, 800], [1394, 750]] }, { deep: 0.13, at: [[1500, 1020], [1560, 920], [1640, 930], [1680, 1000], [1650, 1100], [1600, 1080]] }, // the bays either side of Kadikeui
      { deep: 0.05, at: [[1446, 1000], [1476, 1026], [1491, 1052], [1512, 1040], [1512, 1002]] }, // off the point of Moda
      // What the pilots of the Bosphorus warn of, roughly, as Kauffer's plan has no soundings.
      { deep: 0.14, at: [[952, 635], [977, 662], [992, 696], [986, 720], [844, 768], [834, 723], [936, 686]] }, // the mud about the Seraglio's point
      { deep: 0.14, at: [[1165, 345], [1125, 390], [1135, 470], [1225, 600], [1290, 650], [1200, 480], [1165, 400]] }, // the flat before Scutari, from the Maiden's Tower down to Haidar Pasha
      { deep: 0.03, at: [[1398, 824], [1439, 814], [1444, 827], [1401, 835]] }, // the ridge of an ancient mole, off Kadikeui
      { deep: 0.14, at: [[1452, 1000], [1478, 1006], [1490, 1149], [1449, 1158], [1438, 1044]] }, // and the Fanar bank, south from Moda
    ],
    skerries: [[1488, 1048], [1496, 1041], [1106, 431], [1127, 441]],
    awash: [[1484, 1056], [1500, 1052], [1108, 446], [1262, 640], [1250, 606], [950, 728], [962, 716], [1404, 829], [1418, 826]],
    palms: [],
    garrison: [
      ['bastion', 'Seraglio Point', { extra: 1, crew: 24, furnace: true }], ['battery', 'Cannon Gate', { extra: 2, crew: 24 }], ['battery', 'Tophana Battery', { extra: 2, crew: 24 }], ['battery', 'Galata Battery', { extra: 2, crew: 24 }], ['bastion', 'Scutari Battery', { extra: 1, crew: 24 }],
    ],
    posts: [
      [924, 531, -62, { high: 9, of: 'schist', floor: 'lime', banded: true, shape: 'point', sheer: true, lodge: 'tile', gate: 'right', way: [[946, 557], [952, 568], [955, 582]] }],
      [962, 612, -5, { of: 'schist', floor: 'lime', banded: true, shape: 'line', sheer: true, lodge: 'tile', gate: 'left', way: [[955, 584], [952, 568], [946, 557]] }],
      [884, 362.6, 46, { of: 'lime', shape: 'line', sheer: true, lodge: 'tile', gate: 'right', way: [[867, 378], [860, 388], [848, 402]] }],
      [815, 448, 38, { high: 9, of: 'lime', shape: 'line', sheer: true, lodge: 'tile', gate: 'right', way: [[787, 463], [788, 477], [774, 490]] }],
      [1158, 398, 176, { of: 'lime', shape: 'point', sheer: true, lodge: 'tile', way: [[1172, 400], [1180, 416], [1196, 436]] }],
    ],
    moorings: [[880, 468, 60], [852, 504, 40], [912, 420, 60], [826, 520, 20], [942, 460, 60], [790, 525, 10], [930, 372, 55], [752, 527, 5]], traders: [[1400, 800, 80], [1330, 760, 60], [1380, 900, 90], [760, 880, 0]], road: [890, 462],
    inner: [[690, 440], [760, 500], [830, 470], [880, 520], [800, 560], [660, 520], [540, 430], [400, 300], [460, 260], [640, 360]],
    // (By the owner's wish it's a place to visit, not to storm: nobody has to come in under its guns, and its batteries needn't cover each other.)
    left: ['shallow', 'middling', 'deep'], bare: ['Seraglio Point', 'Cannon Gate', 'Tophana Battery', 'Galata Battery', 'Scutari Battery'], apart: ['Scutari Battery'],
    // Every mosque in it looks toward Mecca (`QIBLA`, in degrees on the plate: the way each lies across).
    town: {
      style: 'ottoman', sheer: -0.5,
      castle: [[859, 566], [884, 557], [899, 547], [905.6, 535], [931.4, 548.8], [937, 561], [941.5, 577], [947, 594], [948.4, 599], [951, 628], [951.6, 633], [956, 647], [963, 664], [960, 682], [954, 696], [944, 714], [932, 728], [920, 738], [908, 700], [901, 677], [855, 662], [853, 640], [854, 600]], // the Seraglio, in its park, with a strip of beach outside its walls for the batteries
      towers: [[902.4, 540.6], [932.6, 552], [945.4, 589.4], [951.6, 631.6]], // ...the greater towers of its wall, where that runs into the batteries built in it
      parks: [[[628, 640], [664, 636], [672, 672], [640, 682]]], // the Old Palace, where the last Sultan's ladies are sent
      wards: [
        // (`rampart`, the first and last corners of each length of the sea walls.)
        { name: 'Stamboul', lanes: 14, axis: [700, 650], rampart: [[0, 17], [22, 34]], walls: [
          [454, 380], [492, 410], [526, 425], [555, 449], [580, 476], [600, 494], [617, 505], [630, 518], [648, 533], [675, 547], [690, 555], [704, 557], [732, 563], [756, 570], [778, 576], [802, 577], [830, 571], [857, 565],
          [854, 600], [853, 640], [855, 662], [901, 677], [915, 741], [892, 755], [864, 767], [837, 774], [807, 780], [777, 785], [747, 789], [717, 792], [687, 795], [659, 799], [632, 806], [609, 817], [545, 828], [500, 700]] },
        { name: 'Galata', lanes: 28, axis: [752, 450], built: 'stone', green: 0.03, rampart: [[0, 16]], walls: [[694, 438], [696, 452], [704, 466], [714, 477], [727, 484.5], [744, 488], [762, 485.5], [780, 477], [797, 465], [810, 451], [820, 438], [827, 423], [824, 413], [800, 408], [768, 411], [735, 413], [705, 422]] },
        { name: 'Tophana', lanes: -46, axis: [850, 380], plain: true, walls: [[804, 392], [827, 395], [838, 409], [843, 404], [852, 393], [866, 372], [868, 358], [862, 344], [846, 346], [820, 372]] },
      ],
      sights: [
        ['seraglio', 895, 618, 18], ['sophia', 832, 684, QIBLA], ['ahmed', 851, 731, QIBLA], ['suleiman', 669, 598, QIBLA], ['valide', 806, 608, QIBLA], ['bayezid', 700, 694, QIBLA], ['osmania', 775, 665, QIBLA], ['osmania', 652, 728, QIBLA], ['cami', 608, 672, QIBLA], ['cami', 716, 588, QIBLA], ['cami', 847, 368, QIBLA],
        ...[[812, 757], [797, 771], [748, 762], [690, 765], [655, 770], [605, 740], [610, 580], [570, 500], [548, 560], [545, 700], [560, 780], [748, 594], [700, 735], [770, 735], [580, 620], [630, 552], [885, 712], [740, 450], [792, 432]].map(([x, y]) => ['mescit', x, y, QIBLA]),
        ['hippodrome', 813, 724, QIBLA - 90], ['column', 755, 699, 0], ['porte', 812, 654, -50], ['bazaar', 728, 648, -4], ['spices', 767, 590, 50], ['aqueduct', 612, 633, -12], ['fountain', 853, 681, 18], ['yali', 651, 655, 0],
        ...[[738, 683, 0], [741, 620, 14], [700, 622, 8], [690, 575, 14], [640, 700, -10], [725, 463, 20]].map((at) => ['han', ...at]), ...[[839, 704, QIBLA], [776, 700, 0], [800, 645, 10], [660, 748, -8], [600, 540, 40], [765, 460, 0], [580, 730, 0]].map((at) => ['hamam', ...at]),
        ['kiosk', 868, 556, -10], ['kiosk', 891, 549, -34], ['kiosk', 963, 662, 100], ['light', 919, 739, 0],
        ['kule', 768, 411, 0], ['arab', 718, 440, 20], ['foundry', 833, 397, -46], ['sheds', 690, 398, 90], ['yali', 637, 359, 0], ['stocks', 606, 335, 20], ['stocks', 584, 327, 8],
      ],
      quays: [
        [[690, 541], [704, 543.5], [732, 549.5], [756, 556.5], [778, 562.5], [802, 563.5], [830, 557.5], [856, 551.5], [872, 547], [875, 559], [857, 565], [830, 571], [802, 577], [778, 576], [756, 570], [732, 563], [704, 557], [688, 554]], // under the walls of Stamboul, from the wood gate to the Sultan's boathouse
        [[681, 438], [682, 457], [691, 475], [706, 489], [723, 497.5], [744, 501.5], [765, 498.5], [786, 489], [804, 476], [820, 461], [811, 450], [797, 465], [780, 477], [762, 485.5], [744, 488], [727, 484.5], [714, 477], [704, 466], [696, 452], [694, 438]], // Galata's
        [[838, 425], [848, 413], [861, 398], [878, 382], [870, 368], [864, 376], [853, 390], [841, 405], [830, 418]], // Tophana's
        [[560, 340], [571, 340], [598, 348], [617, 361], [631, 372], [646, 373], [657, 365.5], [667, 368], [674, 382], [676, 408], [677, 438], [694, 438], [692, 408], [690, 382], [676, 358], [658, 351], [640, 356], [622, 346], [602, 334], [572, 326], [560, 326]], // the Arsenal's
      ],
      stairs: [[790, 563, -88], [846, 553.8, -103], [716, 546, -78], [755, 500, 82], [712, 492, 117], [854, 405.8, 41], [639, 372.5, 86]],
      gates: [[710, 558.3, -78], [790, 576.5, -88], [846, 567.2, -104], [732, 790.6, 84], [903, 748.3, 58], [744, 488, 90], [788, 471.6, 52], [695, 446, 172], [785, 409.4, -80], [942.8, 581, -18]], // (the last is the Cannon Gate itself, Top Kapi, that the palace is called by, out to the beach between its batteries)
      market: [772, 566.5, 7],
      streets: [
        [[846, 706], [834, 699], [818, 700], [790, 696], [755, 699], [722, 706], [676, 712], [634, 712], [585, 706], [520, 706]], // the Divan Yolu, the street of the councillors, from Saint Sophia out toward the land walls
        [[790, 577], [788, 594], [784, 625], [790, 650], [794, 680], [800, 698]], [[878, 670], [864, 678], [850, 690], [840, 698]], [[710, 558], [714, 572], [736, 584], [728, 604], [724, 634]], [[732, 790], [728, 760], [733, 730], [738, 700]], [[903, 748], [896, 730], [888, 700], [878, 672]], [[846, 567], [842, 600], [840, 640], [846, 662]], [[704, 634], [690, 626], [684, 660], [676, 712]], [[676, 640], [640, 634], [560, 640]],
        [[744, 488], [752, 470], [756, 440], [768, 421]], [[695, 446], [735, 432], [775, 425], [815, 432]], [[785, 410], [784, 424], [784, 452], [788, 471]], [[796, 460], [786, 463]], [[812, 405], [822, 386], [828, 362], [850, 348]],
        [[897, 551], [878, 573], [865, 600], [861, 622]], [[897, 551], [918, 556], [936, 572], [935, 610], [928, 640], [930, 676], [922, 722]], [[929, 650], [944, 654], [960, 662]], [[936, 576], [938, 582.4], [942.8, 581]], [[930, 690], [910, 690]], // the walks in the Seraglio's park
      ],
      roads: [[[942.8, 581], [952, 578]], [[732, 790.6], [732.6, 793.6]], [[903, 748.3], [905, 750.8]], [[785, 409.4], [788, 396], [790, 370], [782, 340], [776, 300], [790, 230], [830, 140], [880, 40], [900, -80]]], // (the last, out by Pera to the villages up the Bosphorus)
      bollards: [[[694, 543.6], [708, 546]], [[724, 549.4], [754, 557.6]], [[800, 565.2], [836, 557.8]], [[692, 473], [705, 486]], [[722, 495.2], [744, 499.8]], [[766, 496.6], [784, 488]], [[660, 367.6], [666, 369]]],
      goods: [
        ['casks', 700, 549], ['sacks', 732, 555], ['bales', 742, 558.6], ['cargo', 752, 562], ['coils', 810, 566], ['sacks', 818, 566.4], ['barrels', 826, 563], ['cargo', 836, 562], ['boat', 858, 556], // Stamboul's
        ['cargo', 734, 494], ['barrels', 740, 494.6], ['bales', 768, 491.6], ['casks', 801, 472], ['coils', 698, 474], ['sacks', 708, 482], ['anchor', 690, 460], ['crane', 728, 495.6],
        ['shot', 851, 403], ['guns', 845, 412], ['shot', 860, 393], // Tophana's, for the fleet
        ['logs', 660, 358], ['planks', 622, 353], ['logs', 614, 350], ['anchors', 652, 364], ['coils', 666, 363], ['crane', 624, 362], ['guns', 683, 424], ['anchor', 684, 432],
      ],
    },
    // The other shores, with nobody about them: Pera and the villages up the Bosphorus, Scutari and its burial grounds, the Maiden's Tower, Kadikeui.
    country: {
      style: 'bosphorus',
      wards: [
        { name: 'Pera', lanes: -30, axis: [780, 360], built: 'stone', green: 0.35, plain: true, walls: [[706, 412], [735, 404], [768, 402], [800, 399], [816, 372], [842, 344], [850, 316], [820, 296], [780, 300], [764, 330], [752, 370], [715, 396]] },
        { name: 'Kassim Pasha', lanes: 20, axis: [650, 330], green: 0.25, plain: true, walls: [[624, 340], [642, 350], [660, 345], [682, 356], [696, 374], [704, 372], [706, 340], [670, 312], [630, 306], [600, 318]] },
        { name: 'Fundukli', lanes: 80, axis: [900, 300], green: 0.25, plain: true, walls: [[888, 352], [900, 340], [904, 308], [904, 290], [912, 270], [933, 234], [957, 196], [977, 180], [962, 166], [936, 196], [906, 236], [882, 276], [872, 310], [866, 338]] },
        { name: 'Beshiktash', lanes: -28, axis: [1120, 80], green: 0.3, plain: true, walls: [[1094, 104], [1110, 95], [1142, 79], [1160, 70], [1146, 40], [1108, 62], [1082, 90]] },
        { name: 'Scutari', lanes: 14, axis: [1230, 380], green: 0.3, plain: true, walls: [[1242, 288], [1231, 312], [1209, 329], [1186, 332], [1174, 340], [1166, 354], [1177, 368], [1183, 384], [1183, 410], [1175, 428], [1180, 448], [1197, 482], [1230, 484], [1270, 474], [1306, 452], [1328, 410], [1318, 360], [1290, 312], [1264, 284]] },
        { name: 'Kadikeui', lanes: -8, axis: [1476, 815], green: 0.3, plain: true, walls: [[1466, 768], [1454, 810], [1451, 830], [1455, 854], [1478, 864], [1504, 848], [1510, 808], [1496, 774]] },
      ],
      sights: [
        ['valide', 1290, 372, QIBLA], ['cami', 1243, 321, QIBLA], ['cami', 1234, 368, QIBLA], ['cami', 1198, 382, QIBLA], ['cami', 895, 316, QIBLA], ['cami', 1116, 82, QIBLA], ...[[1262, 420], [1210, 440], [1290, 430], [1478, 818], [928, 220], [810, 350], [650, 326]].map(([x, y]) => ['mescit', x, y, QIBLA]),
        ['yali', 1036.6, 142.6, -35], ['yali', 1175.6, 61.4, -28], ['yali', 1220.8, 502.8, 47], ['yali', 1276, 588, 90], ['hamam', 1222, 410, 14], ['maiden', 1117, 435, -12.4], ['mill', 1516, 776, 20], ['mill', 1532, 800, -10], ['mill', 1508, 890, 0], ['fountain', 1224, 334, 0],
      ],
      groves: [
        [[1296, 474], [1332, 452], [1372, 456], [1400, 480], [1404, 524], [1384, 560], [1340, 568], [1306, 538]], // the great burial ground of Scutari, under its cypresses: every Turk would lie in Asia
        [[1282, 262], [1310, 246], [1332, 268], [1316, 292]], [[716, 352], [738, 326], [756, 334], [744, 366], [716, 388]], // the little field of the dead, behind Pera
      ],
      streets: [[[790, 400], [792, 370], [784, 340], [778, 300]], [[1172, 400], [1180, 416], [1196, 436], [1222, 452], [1262, 440], [1290, 450]], [[1226, 318], [1226, 350], [1212, 400], [1200, 438]], [[1246, 300], [1262, 340], [1262, 396], [1276, 440]], [[646, 352], [676, 330]], [[1460, 820], [1508, 812]]],
    },
    enter: { side: 'south', along: -60, width: 420 },
  },
};

/** The batteries of `map`'s port, a design each with its name: whoever holds it has them all, always. None, if it's no port. */
export const garrisonOf = (map, hands = null) => (PORTS[MAPS[map]?.port]?.garrison ?? []).map(([hull, name, changes]) => ({ ...fit(designOf(hull, { ...changes, ...(hands && { crew: hands }) })), name }));

/** A point of a port's plate, in the world's units. */
export function placed({ plan }, x, y) {
  const dx = (x - plan.x) * plan.scale, dy = (y - plan.y) * plan.scale;
  if (!plan.turn) return [dx, dy];
  const { c, s } = turnOf(plan.turn);
  return [dx * c - dy * s, dx * s + dy * c];
}

/** A point of the world, in the pixels of a port's plate: `placed` the other way about. */
export function onPlate({ plan }, x, y) {
  const { c, s } = turnOf(plan.turn ?? 0);
  return [(x * c + y * s) / plan.scale + plan.x, (y * c - x * s) / plan.scale + plan.y];
}

/** A bearing on a port's plate, in degrees, as it lies in the world. */
export const bearingOf = ({ plan }, degrees) => {
  const d = degrees + (plan.turn ?? 0);
  return d > 180 ? d - 360 : d < -180 ? d + 360 : d;
};

/** A turn of so many degrees, as its cosine and sine, worked out with products alone, so it's the same in every browser. */
function turnOf(degrees) {
  // (By the tangent of half of it, and that by its series: a turn past a right angle each way is made of two.)
  const half = (degrees * Math.PI) / 360, h2 = half * half;
  const s = half * (1 - (h2 / 6) * (1 - (h2 / 20) * (1 - h2 / 42))), c = 1 - (h2 / 2) * (1 - (h2 / 12) * (1 - h2 / 30));
  return { c: c * c - s * s, s: 2 * s * c };
}

/**
 * Where its chart begins on the side he comes in by, as it's the sea that lies there: a little beyond the furthest of its banks, and of its shore as far
 * as the map goes (or the shore would run off the chart, and be painted turned back on itself over open water), on a whole square of the painter's.
 */
function seaward(port) {
  const { side } = port.enter, land = port.land.map(([x, y]) => placed(port, x, y));
  const from = (k) => {
    let least = Math.min(...port.banks.flatMap(({ at }) => at.map(([x, y]) => placed(port, x, y)[k])));
    land.forEach((a, n) => {
      const b = land[(n + 1) % land.length], parts = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8) || 1;
      for (let s = 0; s <= parts; s++) if (Math.abs(a[1 - k] + (b[1 - k] - a[1 - k]) * s / parts) <= FRAME) least = Math.min(least, a[k] + (b[k] - a[k]) * s / parts);
    });
    return Math.max(-FRAME, Math.floor((least - CLEAR) / 8) * 8);
  };
  return { minX: side === 'west' ? from(0) : -FRAME, minY: side === 'north' ? from(1) : -FRAME };
}

/** A port's town, laid in the world: whatever it has of all that a town may have. */
function layTown(port) {
  const { town } = port, ring = (pts) => pts.map(([x, y]) => placed(port, x, y)), out = { ...town };
  const facing = ([x, y, way]) => { const [px, py] = placed(port, x, y); return { x: px, y: py, ...turnOf(bearingOf(port, way)) }; };
  for (const k of ['walls', 'castle', 'mole', 'seawall', 'moat']) if (town[k]) out[k] = ring(town[k]);
  for (const k of ['quays', 'roads', 'streets', 'seawalls', 'ravelins']) if (town[k]) out[k] = town[k].map(ring);
  for (const k of ['stairs', 'gates']) out[k] = town[k].map(facing);
  if (town.towers) out.towers = ring(town.towers);
  if (town.tower) { const [x, y] = placed(port, ...town.tower); out.tower = { x, y, r: town.tower[2] }; }
  if (town.yard) out.yard = placed(port, ...town.yard);
  if (town.bollards) out.bollards = town.bollards.map(ring);
  if (town.goods) out.goods = town.goods.map(([what, x, y]) => { const [px, py] = placed(port, x, y); return { what, x: px, y: py }; });
  if (town.dockside) out.dockside = town.dockside.map(([what, x, y, way, long = 0]) => ({ what, long, ...facing([x, y, way]) }));
  out.market = [...placed(port, town.market[0], town.market[1]), town.market[2]];
  if (town.mosques) out.mosques = town.mosques.map(([x, y, w, h]) => { const [px, py] = placed(port, x, y); return { x: px, y: py, w, h }; });
  return Object.assign(out, layParts(port, town));
}

/** The parts of a `town`, or of the country about one, that either may have: its wards, whatever great stands in them (`sights`: what, where, and which way across it lies), its parks and burial grounds. */
function layParts(port, town) {
  const ring = (pts) => pts.map(([x, y]) => placed(port, x, y)), out = {};
  if (town.wards) out.wards = town.wards.map((w) => ({ ...w, walls: ring(w.walls), ...(w.houses && { houses: ring(w.houses) }), ...(w.champ && { champ: ring(w.champ) }), ...turnOf(bearingOf(port, w.lanes)), axis: placed(port, ...w.axis) }));
  if (town.sights) out.sights = town.sights.map(([what, x, y, way]) => { const [px, py] = placed(port, x, y); return { what, x: px, y: py, ...turnOf(bearingOf(port, way)) }; });
  for (const k of ['parks', 'groves', 'streets']) if (town[k]) out[k] = town[k].map(ring);
  return out;
}

/** The country over the water from a town, laid out likewise: villages and all that's in them, burial grounds, and nobody about. */
const layCountry = (port) => ({ style: port.country.style, ...layParts(port, port.country) });

/** What stands before its landward side (`outworks.js`), laid in the world: every point of it, and every run of them. */
function layOutworks(port) {
  const lay = (v) => (typeof v[0] === 'number' ? placed(port, ...v) : v.map(lay)), { forts, lines, flood, fosse, ...rest } = port.outworks;
  const all = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, lay(v)]));
  return { style: 'outworks', ...all(rest), lines: all(lines), flood: all(flood), fosse: all(fosse), forts: forts.map(all), road: port.town.roads[0].map((p) => placed(port, ...p)) };
}

/** The farms in the country round it (`farms.js`), laid in the world. */
const layFarms = (port) => ({ style: 'farms', farms: port.farms.map(([what, x, y, way]) => { const [px, py] = placed(port, x, y); return { what, x: px, y: py, ...turnOf(bearingOf(port, way)) }; }) });

/**
 * The recipe of a port, for a `Survey`: what's kept of it above, laid in the world, with what any mainland has besides (`coast.js`). `seed` only varies the
 * noise its ground is painted with, and `make` has the kind of land it's on (`clime`) and how green it is.
 */
export function portRecipe(name, seed, make) {
  const port = PORTS[name], { scale } = port.plan, ring = (pts) => pts.map(([x, y]) => placed(port, x, y));
  const { look, stone, soil } = CLIMES[make.clime], seedOf = (k) => 1 + Math.floor(hash(seed, k, 71) * 90000);
  return {
    code: seed, make, coast: true, port: name, look, stone, soil, strip: port.strip, grown: make.green, scrub: [0, 0.4, 1, 2.2, 4][make.green],
    land: ring(port.land), isles: (port.isles ?? []).map(ring), shelf: port.shelf ?? 1, banks: port.banks.map(({ deep, at }) => ({ deep, at: ring(at) })),
    outcrops: port.rock.map(([x, y, long, broad, turn]) => { const [px, py] = placed(port, x, y); return { x: px, y: py, rx: long * scale, ry: broad * scale, ...turnOf(bearingOf(port, turn)) }; }),
    clumps: port.palms.map(([x, y, palms], k) => { const [px, py] = placed(port, x, y); return { x: px, y: py, palms: Math.round(palms * [0, 0.4, 1, 1.6, 2.2][make.green]), wide: 9 + palms, seed: seedOf(k) }; }).filter((c) => c.palms),
    bluffs: (port.bluffs ?? []).map((b) => ({ ...b, ...Object.fromEntries(['rim', 'foot', 'crest'].filter((k) => b[k]).map((k) => [k, b[k].map(([x, y, h]) => [...placed(port, x, y), h])])) })),
    plinths: port.posts.map(([x, y, turn, fort]) => { const [px, py] = placed(port, x, y); return { x: px, y: py, ...turnOf(bearingOf(port, turn)), ...fort, way: ring(fort.way), ...(fort.wings && { wings: fort.wings.map(ring) }) }; }),
    town: port.town && layTown(port), outworks: port.outworks ? layOutworks(port) : port.country ? layCountry(port) : port.farms && layFarms(port),
    gullies: [], spits: [], stacks: [],
    // (The noise that shapes the shore itself is always the same.)
    dunes: 4177, rough: 612, coral: 9341, awash: { seed: 77, coral: 0.72 }, paint: { wet: seedOf(90), ripples: seedOf(91), scrub: seedOf(92) },
    bounds: { ...seaward(port), maxX: FRAME, maxY: FRAME },
  };
}

/** How far within a ring of points every point of a box about it lies (below 0, outside it), as a chart every few units, `pad` units beyond it and no further. */
function within(ring, pad, frame = null) {
  const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]), clip = (v) => (frame ? Math.max(-frame, Math.min(frame, v)) : v);
  const x0 = clip(Math.min(...xs) - pad), y0 = clip(Math.min(...ys) - pad), x1 = clip(Math.max(...xs) + pad), y1 = clip(Math.max(...ys) + pad);
  const F = new Chart(x0, y0, x1 - x0, y1 - y0, FELT);
  const sides = ring.map(([ax, ay], k) => { const [bx, by] = ring[(k + 1) % ring.length], ex = bx - ax, ey = by - ay; return { ax, ay, by, ex, ey, l: ex * ex + ey * ey || 1, x0: Math.min(ax, bx), x1: Math.max(ax, bx), y0: Math.min(ay, by), y1: Math.max(ay, by) }; });
  // (There are a couple of hundred sides, and a couple of hundred thousand points. So a side whose box lies further off than the nearest found so far is passed over, and each point begins with the side that was nearest to the last.)
  let last = sides[0];
  for (let j = 0; j < F.ny; j++) {
    const y = y0 + j * FELT, cuts = sides.filter((s) => (s.ay > y) !== (s.by > y)).map((s) => s.ax + (s.ex * (y - s.ay)) / s.ey); // (where the row crosses it)
    for (let i = 0; i < F.nx; i++) {
      const x = x0 + i * FELT;
      let near = Infinity, inside = false;
      const ask = (s) => { const t = clamp01(((x - s.ax) * s.ex + (y - s.ay) * s.ey) / s.l), dx = x - s.ax - s.ex * t, dy = y - s.ay - s.ey * t, d = dx * dx + dy * dy; if (d < near) { near = d; last = s; } };
      ask(last);
      for (const s of sides) { const dx = Math.max(s.x0 - x, x - s.x1, 0), dy = Math.max(s.y0 - y, y - s.y1, 0); if (dx * dx + dy * dy < near * 1.000001) ask(s); }
      for (const cut of cuts) if (x < cut) inside = !inside;
      F.v[j * F.nx + i] = (inside ? 1 : -1) * Math.sqrt(near);
    }
  }
  return Object.assign(F, { x1, y1 });
}

/** How a port lies at every point of the world, from its recipe: what a `Survey` charts, as `Lie` is for a coast the chart code makes. */
export class PortLie {
  #far = null;
  #banks = null;

  constructor(recipe) {
    this.recipe = recipe;
    this.works = [...recipe.plinths.filter((p) => p.high).map((p) => new Plinth(p)), ...(recipe.town ? [new Town(recipe.town)] : [])];
  }

  /** How far within anything built there a point lies: walls and platforms stand on ground of their own, so what's drawn and what a hull strikes are always one. */
  #built(x, y) {
    let d = -Infinity;
    for (const w of this.works) d = Math.max(d, w.under(x, y));
    return d;
  }

  /** How far inland of the waterline each square of it lies (below 0, out to sea). */
  get far() {
    if (this.#far) return this.#far;
    const { land, isles } = this.recipe, far = within(land, Infinity, FRAME);
    // (An island in it is land as the shore is: whichever a point is the further within, or the nearer to.)
    for (const isle of isles) { const F = within(isle, Infinity, FRAME); for (let j = 0, k = 0; j < far.ny; j++) for (let i = 0; i < far.nx; i++, k++) far.v[k] = Math.max(far.v[k], F.at(far.x0 + i * FELT, far.y0 + j * FELT)); }
    return (this.#far = far);
  }

  /** Its banks, each with how far within it a point lies. */
  get banks() {
    return (this.#banks ??= this.recipe.banks.map(({ deep, at }) => ({ deep, in: within(at, 40, FRAME) })));
  }

  height(x, y) {
    const { rough, dunes, shelf } = this.recipe, off = this.far.at(x, y);
    const wander = Math.abs(off) < 120 || off < 0 ? ROUGH.amp * 2 * (fbm(x / ROUGH.scale, y / ROUGH.scale, rough, 3) - 0.5) : 0;
    let h = off > -90 ? profile(off + wander < 0 ? (off + wander) * shelf : off + wander) : DEEP;
    if (h < 0) for (const { deep, in: b } of this.banks) {
      if (x < b.x0 || y < b.y0 || x > b.x1 || y > b.y1) continue;
      const d = b.at(x, y) + wander, floor = -deep + 0.05 * deep * (fbm(x / 30, y / 30, rough + 5, 2) - 0.5);
      h = Math.max(h, d > 0 ? floor : floor + d * FALL);
    }
    if (h > 0.1) h = Math.max(0.1, h + 0.16 * (fbm(x / 34, y / 22, dunes, 2) - 0.5));
    const k = this.#built(x, y);
    return onStone(onStone(h, this.rocky(x, y)), Math.min(1, k / WALL));
  }

  /** (The foot of anything built, all round, is as hard as rock.) */
  rocky(x, y) {
    const k = this.#built(x, y), stone = rockOf(this.recipe.outcrops, this.recipe.dunes + 3, x, y);
    return k < WALL * 2 ? Math.max(stone, k / WALL) : stone;
  }

  rockyNear(x, y, reach) { return rockNear(this.recipe.outcrops, this.recipe.dunes + 3, x, y, reach); }

  // No stream runs out in any of them yet, nor is any part of one a lagoon to the painter.
  gully() { return -99; }
  outflow() { return null; }
  sheltered() { return false; }

  /** The rocks in the sea: those on the plate, every one, wherever there's water to stand in. */
  rocks(survey) {
    const port = PORTS[this.recipe.port], wet = (x, y) => survey.chart.at(x, y) < -0.01;
    const of = (list, sizes, kind) => list.map(([x, y], k) => { const [px, py] = placed(port, x, y), n = (k * 7 + 3) % sizes.length; return { x: px, y: py, ...sizes[n], kind, n }; });
    return [...of(port.skerries, SKERRIES, 'skerry'), ...of(port.awash, AWASH, 'awash')].filter((r) => wet(r.x, r.y));
  }
}
