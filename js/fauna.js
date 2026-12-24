// The beasts and birds ashore: three or four kinds to each kind of land, of all sizes, each to the sailor's own scale (he stands
// 8 pixels for his 1.7 metres, so about 4.7 to a metre). Only for the look of it: no rule reads them, and nothing they do touches
// a ship, the land or each other. On trial: the owner has yet to pass the pictures, and then how they move, and no map has them.
//
// Each is drawn by hand, like the crew (crewArt.js), as rows of letters, from the side and facing right; the left is the same
// flipped. They walk across the screen or at a slant to it, never straight up or down, so they need no other view. A bird on
// the wing is drawn from above, heading right, and turned a quarter at a time for the other ways.
//
//   up        its head and body, standing; `legs` goes under it: standing, and the two steps of its walk
//   act       its own business (`does` says what), two pictures or more, whole
//   rest      lying down, or asleep on its feet
//   fly       its wings out, half in and full, from above
//
// Letters are each animal's own (`ink`): a ramp of the palette and a tone.

import { RAMPS, onRelight, word } from './palette.js';

const TAU = Math.PI * 2;

/** Every kind of animal there is. `pace` in world units a second (a man walks at about 6), `flock` how many go together. */
export const BEASTS = {
  // ------------------------------------------------------------ the tropics
  crocodile: {
    name: 'Crocodile', land: 'tropic', size: '3.5 metres long', does: 'basks with its jaws open', pace: 1.1, flock: [1, 2], likes: 'shore', lazy: 0.7,
    ink: { a: ['turf', 1], b: ['jungle', 0], c: ['sap', 3], e: ['gold', 2], w: ['white', 5], m: ['pink', 0] },
    up: ['.....b.b.b.b...ae..', '..caacacacacaacaaaa.', 'aab.aaaaaaaaaaabwbwb'],
    legs: [['.....ab.....ab......'], ['....ab.......b......'], ['......ab....ab......']],
    act: [['..................aa', '.....b.b.b.b...eaa..', '..caacacacacaacamww.', 'aab.aaaaaaaaaaabaaaa', '.....ab.....ab......'], ['................a...', '.....b.b.b.b...eaaa.', '..caacacacacaacamwaa', 'aab.aaaaaaaaaaabaaaa', '.....ab.....ab......']],
    rest: [['.....b.b.b.b...a....', '..caacacacacaacaaaa.', 'aabaabaaaaabaaabbbbb']],
  },
  hog: {
    name: 'Wild pig', land: 'tropic', size: '1.2 metres long', does: 'roots about with its snout', pace: 3, flock: [2, 5], likes: 'ground',
    ink: { a: ['wood', 1], b: ['wood', 0], c: ['wood', 2], w: ['white', 4], n: ['skin', 1] },
    up: ['.bccc..', 'bccaaab', '.aaaaan', '.aaab..'],
    legs: [['.b..b..'], ['b..b...'], ['..bb...']],
    act: [['.bccc..', 'bccaaa.', '.aaaaab', '.aaabaa', '.b..b.n'], ['.bccc..', 'bccaaa.', '.aaaabb', '.aaaba.', '.b..bn.']],
    rest: [['..ccc..', 'bccaaab', 'aaaabbn']],
  },
  tortoise: {
    name: 'Giant tortoise', land: 'tropic', size: '1.2 metres long', does: 'reaches out its neck to graze', pace: 0.45, flock: [1, 3], likes: 'ground', lazy: 0.45,
    ink: { a: ['teak', 2], b: ['teak', 0], c: ['teak', 4], n: ['desert', 1], m: ['desert', 0] },
    up: ['..cc...', '.cacab.', 'cabcabn', 'abaabb.'],
    legs: [['.m..m..'], ['m..m...'], ['.m...m.']],
    act: [['..cc....', '.cacab..', 'cabcab..', 'abaabbnn', '.m..m..n'], ['..cc....', '.cacab.n', 'cabcabn.', 'abaabb..', '.m..m...']],
    rest: [['..cc...', '.cacab.', 'cabcabb', 'abaabbb']],
  },
  macaw: {
    name: 'Scarlet macaw', land: 'tropic', size: '1 metre across the wings', does: 'spreads its wings and struts', pace: 1.6, flock: [2, 4], likes: 'ground', flies: 9, aloft: 0.55,
    ink: { a: ['red', 2], b: ['red', 1], c: ['gold', 2], d: ['blue', 2], w: ['white', 5], k: ['ink', 0] },
    up: ['..aw', '..ak', '.ca.', 'ad..', 'b...'],
    legs: [['..k.'], ['.k..'], ['..k.']],
    act: [['c..aw', 'dc.ak', '.dca.', '.aa..', 'b.k..'], ['...aw', '.ddak', 'dcca.', '.aa..', 'b.k..']],
    rest: [['....', '..aw', '.cak', 'ada.', 'b.k.']],
    fly: [['...d..', '..dc..', '..ca..', 'bbaaaw', '..ca..', '..dc..', '...d..'], ['......', '..dd..', '..ca..', 'bbaaaw', '..ca..', '..dd..', '......'], ['......', '......', '..dc..', 'bbaaaw', '..dc..', '......', '......']],
  },
  // ------------------------------------------------------------ the desert
  camel: {
    name: 'Camel', land: 'desert', size: '2.1 metres at the hump', does: 'browses on the scrub', pace: 2.6, flock: [1, 4], likes: 'ground', lazy: 0.3,
    ink: { a: ['desert', 1], b: ['wood', 1], c: ['desert', 4], k: ['ink', 0] },
    up: ['............cka', '....cc......aaa', '...ccca.....a..', '..ccaaaa...ca..', '.ccaaaaaaaaa...', 'b.aaaaaaaab....', 'b..bbbaaab.....'],
    legs: [['...ab..ab......', '...ab..ab......', '...ab..ab......', '...ab..ab......'], ['..a.b..a.b.....', '..a.b..a.b.....', '.a..b.a..b.....', '.a...ba...b....'], ['...ab..ab......', '...ab..ab......', '...ba..ba......', '..b.a..ba......']],
    act: [['....cc.........', '...ccca........', '..ccaaaa.......', '.ccaaaaaaa.....', 'b.aaaaaaaaca...', 'b..bbbaaab.a...', '...ab..ab..ca..', '...ab..ab..kaa.', '...ab..ab......', '...ab..ab......'], ['....cc.........', '...ccca........', '..ccaaaa.......', '.ccaaaaaaa.....', 'b.aaaaaaaaca...', 'b..bbbaaab.a...', '...ab..ab..a...', '...ab..ab..ca..', '...ab..ab..kaa.', '...ab..ab......']],
    rest: [['............cka', '....cc......aaa', '...ccca.....a..', '..ccaaaa...ca..', '.ccaaaaaaaaa...', 'b.aaaaaaaab....', '.bbabbbbbaaa...']],
  },
  gazelle: {
    name: 'Dama gazelle', land: 'desert', size: '1 metre at the shoulder', does: 'grazes', pace: 5, flock: [2, 6], likes: 'ground',
    ink: { a: ['bed', 2], b: ['stone', 3], c: ['stone', 4], w: ['white', 5], k: ['ink', 0] },
    up: ['.....k..', '......k.', '.....cww', 'wccccw..', 'wwwwwb..'],
    legs: [['w.b.w...', 'w.b.w...'], ['w.b..w..', 'w..b..w.'], ['.wb.w...', '.w.bw...']],
    act: [['.......k', 'wcccccck', 'wwwwwbcc', 'w.b.w..c', 'w.b.w..w'], ['.......k', 'wcccccck', 'wwwwwbcc', 'w.b.w.cw', 'w.b.w.w.']],
    rest: [['.....k..', '......k.', '.....cww', 'wccccw..', 'wwbwwbb.']],
  },
  jackal: {
    name: 'Golden jackal', land: 'desert', size: '80 centimetres long', does: 'sits and howls', pace: 6.5, flock: [1, 2], likes: 'ground', lazy: 0.3,
    ink: { a: ['desert', 1], b: ['desert', 0], c: ['desert', 4], k: ['ink', 0] },
    up: ['.....b..', '.bbbaaak', 'baccc...'],
    legs: [['..a.b...'], ['.a...b..'], ['..ab....']],
    act: [['....bk..', '....aa..', '...bac..', '..bac...', 'bbaab...'], ['.....k..', '....ba..', '...bac..', '..bac...', 'bbaab...']],
    rest: [['...ab...', 'bbaaaak.', 'baccccb.']],
  },
  ostrich: {
    name: 'Ostrich', land: 'desert', size: '2.5 metres tall', does: 'pecks at the ground', pace: 6, flock: [1, 4], likes: 'ground',
    ink: { a: ['skin', 3], b: ['skin', 2], k: ['ink', 0], d: ['iron', 1], w: ['white', 5] },
    up: ['......aa..', '......ab..', '......a...', '......a...', '......a...', '.ddd..a...', 'ddkkdda...', 'wdkkkkk...', 'w.kkkk....'],
    legs: [['...b.a....', '...b.a....', '...b.aa...'], ['...b.a....', '..b...a...', '..bb..aa..'], ['...ba.....', '...ab.....', '..b.aa....']],
    act: [['.ddd......', 'ddkkddaa..', 'wdkkkk.a..', 'w.kkkk.a..', '...b.a..a.', '...b.a..aa', '...b.aa..b'], ['.ddd......', 'ddkkddaa..', 'wdkkkk..a.', 'w.kkkk..a.', '...b.a..aa', '...b.a...b', '...b.aa...']],
    rest: [['......aa..', '......ab..', '......a...', '......a...', '.ddd..a...', 'ddkkdda...', 'wdkkkkk...', 'wkkkkkb...']],
  },
  // ------------------------------------------------------------ limestone and pines
  deer: {
    name: 'Red deer', land: 'limestone', size: '1.2 metres at the shoulder', does: 'throws back its head and bellows', pace: 4, flock: [1, 4], likes: 'ground',
    ink: { a: ['stone', 2], b: ['stone', 0], c: ['stone', 3], w: ['desert', 5], h: ['wood', 1], k: ['ink', 0] },
    up: ['......h..h.h', '......hh.hh.', '.......hhh..', '........caa.', '........cakk', '.ccccccca...', 'wcaaaaaaa...', 'w.aaaaaab...'],
    legs: [['..ab...ab...', '..ab...ab...', '..bb...bb...'], ['..ab...ab...', '.a..b.a..b..', '.b..b.b...b.'], ['..ab...ab...', '...ab..ab...', '..b.b..bb...']],
    act: [['...h..h...kk', '...hh.h..aa.', '....hhhhca..', '........ca..', '.ccccccca...', 'wcaaaaaaa...', 'w.aaaaaab...', '..ab...ab...', '..ab...ab...', '..bb...bb...'], ['....h..h....', '....hh.h..kk', '.....hhhcaak', '........ca..', '.ccccccca...', 'wcaaaaaaa...', 'w.aaaaaab...', '..ab...ab...', '..ab...ab...', '..bb...bb...']],
    rest: [['......h..h.h', '......hh.hh.', '.......hhh..', '........caa.', '........cakk', '.ccccccca...', 'wcaaaaaab...', '.bbaabbbbb..']],
  },
  goat: {
    name: 'Goat', land: 'limestone', size: '1.1 metres long', does: 'nibbles, and looks about', pace: 3.4, flock: [3, 7], likes: 'ground',
    ink: { a: ['canvas', 2], b: ['wood', 1], c: ['canvas', 3], h: ['iron', 1], d: ['canvas', 1] },
    alt: { a: ['wood', 1], b: ['ink', 0], c: ['wood', 2], h: ['iron', 2], d: ['wood', 0] },
    up: ['....hh.', '.....bc', 'dcccc.b', '.aaaa..'],
    legs: [['.d..d..', '.d..d..'], ['.d..d..', 'd..d...'], ['.d.d...', '..d.d..']],
    act: [['dcccchh', '.aaaabc', '.d..d.b', '.d..d..'], ['dcccc..', '.aaaahh', '.d..dbc', '.d..d.b']],
    rest: [['....hh.', '.....bc', 'dcccc.b', 'daaaad.']],
  },
  hare: {
    name: 'Hare', land: 'limestone', size: '60 centimetres long', does: 'sits up to listen', pace: 8, flock: [1, 3], likes: 'ground', hops: true,
    ink: { a: ['wood', 3], b: ['wood', 1], w: ['white', 5], k: ['ink', 0] },
    up: ['..b.', '..ba', '.aak'],
    legs: [['wab.'], ['baab'], ['wbb.']],
    act: [['.bb.', '.ba.', '.ak.', '.aw.', 'wab.'], ['.b.b', '.ba.', '.ak.', '.aw.', 'wab.']],
    rest: [['....', '.aa.', 'waak']],
  },
  vulture: {
    name: 'Griffon vulture', land: 'limestone', size: '2.6 metres across the wings', does: 'opens its wings to the sun', pace: 1.2, flock: [1, 3], likes: 'ground', flies: 8, aloft: 0.8, high: 14,
    ink: { a: ['tufa', 1], b: ['tufa', 0], k: ['wood', 0], w: ['canvas', 3], c: ['tufa', 2] },
    up: ['...ww', '..aw.', '.caa.', 'baa..', 'kb...'],
    legs: [['.k...'], ['..k..'], ['.k...']],
    act: [['k.....k', 'kb.w.bk', 'baawaab', '.caaac.', '..aaa..', '...k...'], ['.......', 'k..w..k', 'kbawabk', 'bcaaacb', '..aaa..', '...k...']],
    rest: [['.....', '..ww.', '.caa.', 'baaa.', 'kbk..']],
    fly: [['..k.k...', '..kkk...', '..kbk...', '..bab...', '..caa...', 'kbcaaaw.', 'kbcaaaww', '..caa...', '..bab...', '..kbk...', '..kkk...', '..k.k...'], ['........', '..k.k...', '..kkk...', '..bab...', '..caa...', 'kbcaaaw.', 'kbcaaaww', '..caa...', '..bab...', '..kkk...', '..k.k...', '........'], ['........', '........', '..k.k...', '..kbk...', '..caa...', 'kbcaaaw.', 'kbcaaaww', '..caa...', '..kbk...', '..k.k...', '........', '........']],
  },
  // ------------------------------------------------------------ the dry Aegean
  donkey: {
    name: 'Donkey', land: 'aegean', size: '1.1 metres at the shoulder', does: 'brays', pace: 2.6, flock: [1, 2], likes: 'ground', lazy: 0.3,
    ink: { a: ['dusk', 2], b: ['dusk', 0], c: ['dusk', 3], w: ['white', 4], k: ['ink', 0] },
    up: ['.......b.b.', '.......ca..', '.......caaw', '.ccccccca.w', 'baaaaaaa...', 'b.aaaaab...'],
    legs: [['..ab..ab...', '..ab..ab...', '..bb..bb...'], ['..ab..ab...', '.a..ba..b..', '.b..bb..b..'], ['..ab..ab...', '...ab.ab...', '..b.b.bb...']],
    act: [['.........ww', '......bbaak', '.......ca.w', '.ccccccca..', 'baaaaaaa...', 'b.aaaaab...', '..ab..ab...', '..ab..ab...', '..bb..bb...'], ['..........w', '......bbaaw', '.......cakk', '.cccccccaw.', 'baaaaaaa...', 'b.aaaaab...', '..ab..ab...', '..ab..ab...', '..bb..bb...']],
    rest: [['.......b.b.', '.......ca..', '.......caaw', '.ccccccca.w', 'baaaaaaa...', 'babbaabbb..']],
  },
  sheep: {
    name: 'Sheep', land: 'aegean', size: '1.1 metres long', does: 'grazes', pace: 2.2, flock: [4, 9], likes: 'ground', lazy: 0.25,
    ink: { a: ['canvas', 2], b: ['canvas', 0], c: ['canvas', 3], k: ['wood', 0] },
    up: ['.ccc...', 'ccaackk', 'aaaaa.k', '.bbbb..'],
    legs: [['.k..k..'], ['k..k...'], ['..kk...']],
    act: [['.ccc...', 'ccaac..', 'aaaaakk', '.bbbb.k', '.k..k..'], ['.ccc...', 'ccaac..', 'aaaaa..', '.bbbbkk', '.k..k.k']],
    rest: [['.ccc...', 'ccaackk', 'aaaaa.k', 'bbbbbk.']],
  },
  ibex: {
    name: 'Cretan ibex', land: 'aegean', size: '85 centimetres at the shoulder', does: 'rears up and tosses its horns', pace: 4.4, flock: [1, 4], likes: 'ground',
    ink: { a: ['wood', 3], b: ['wood', 0], c: ['wood', 4], h: ['ink', 1], w: ['canvas', 3] },
    up: ['...hh...', '..h..h..', '.....ca.', '.cccca.b', 'baaaab..', '.wwwb...'],
    legs: [['.b..b...', '.w..w...'], ['.b..b...', 'w..w....'], ['.b.b....', '..w.w...']],
    act: [['..hh....', '.h..h...', '....ca..', '...ca.b.', '..caaw..', '.caab...', 'baw.....', '.b......', '.w......'], ['...hh...', '..h..h..', '....ca..', '...ca.b.', '..caab..', '.caa.w..', 'baw.....', '.b......', '.w......']],
    rest: [['...hh...', '..h..h..', '.....ca.', '.cccca.b', 'baaaab..', '.bwwbb..']],
  },
  chukar: {
    name: 'Rock partridge', land: 'aegean', size: '35 centimetres long', does: 'pecks and scratches', pace: 4, flock: [4, 8], likes: 'ground',
    ink: { a: ['iron', 3], b: ['iron', 1], w: ['white', 5], r: ['red', 2], c: ['desert', 3] },
    up: ['..wr', 'aab.', 'bcc.'],
    legs: [['.r..'], ['r...'], ['..r.']],
    act: [['aa..', 'bcaw', '.r.r'], ['.a..', 'aaaw', 'br.r']],
    rest: [['..wr', 'aabb']],
  },
  // ------------------------------------------------------------ olives, vines and corn
  ox: {
    name: 'White ox', land: 'olives', size: '1.5 metres at the shoulder', does: 'grazes, and swings its tail', pace: 1.8, flock: [1, 3], likes: 'ground', lazy: 0.35,
    ink: { a: ['white', 4], b: ['white', 2], c: ['white', 5], h: ['ink', 1], k: ['iron', 1], n: ['skin', 2] },
    up: ['.........h..h.', '.........hhhh.', '..........cak.', '.ccccccccccaan', 'bcaaaaaaaaa.n.', 'b.aaaaaaaab...', 'k.baaaaabbb...'],
    legs: [['..ab....ab....', '..ab....ab....', '..kk....kk....'], ['..ab....ab....', '.a..b..a..b...', '.k..k..k..k...'], ['..ab....ab....', '...ab...ab....', '..k.k...kk....']],
    act: [['.cccccccc..h..', 'bcaaaaaaachhhh', 'b.aaaaaaab.ca.', 'k.baaaaabb.cak', '..ab....ab.aan', '..ab....ab..n.', '..kk....kk....'], ['.cccccccc.....', 'bcaaaaaaac.h..', '.baaaaaaabhhhh', '.kbaaaaabb.ca.', '..ab....ab.cak', '..ab....ab.aan', '..kk....kk..n.']],
    rest: [['.........h..h.', '.........hhhh.', '..........cak.', '.ccccccccccaan', 'bcaaaaaaaaa.n.', 'baaaaaaaaab...', 'kbbaabbbbkkb..']],
  },
  blackpig: {
    name: 'Black pig', land: 'olives', size: '1.3 metres long', does: 'roots under the trees', pace: 2.4, flock: [2, 6], likes: 'ground', lazy: 0.35,
    ink: { a: ['dusk', 0], b: ['ink', 0], c: ['dusk', 1], n: ['skin', 1] },
    up: ['.cccc..', 'caaaaab', 'aaaaaaa', '.aaaa.n'],
    legs: [['.b..b..'], ['b..b...'], ['..bb...']],
    act: [['.cccc..', 'caaaaa.', 'aaaaaab', '.aaaaaa', '.b..b.n'], ['.cccc..', 'caaaaa.', 'aaaaabb', '.aaaaa.', '.b..bn.']],
    rest: [['.cccc..', 'caaaaab', 'aaaabbn']],
  },
  goose: {
    name: 'Goose', land: 'olives', size: '80 centimetres tall', does: 'beats its wings and hisses', pace: 2.4, flock: [3, 8], likes: 'ground',
    ink: { a: ['white', 5], b: ['white', 3], o: ['fire', 1] },
    up: ['...ao', '...a.', 'aaaa.', '.ab..'],
    legs: [['.oo..'], ['o.o..'], ['..o..']],
    act: [['b...a.', 'ab..ao', '.aaaa.', '..ab..', '..oo..'], ['....a.', '....ao', 'baaaa.', 'bbab..', '..oo..']],
    rest: [['.....', '..aao', 'aaab.', 'bbbb.']],
  },
  stork: {
    name: 'White stork', land: 'olives', size: '2 metres across the wings', does: 'throws back its head and claps its bill', pace: 2, flock: [1, 3], likes: 'ground', flies: 8, aloft: 0.4, high: 9,
    ink: { a: ['white', 5], b: ['white', 3], k: ['ink', 0], r: ['red', 2] },
    up: ['...arr', '...a..', '.aaa..', 'aabb..', 'kk....'],
    legs: [['..r...', '..r...'], ['.r.r..', 'r...r.'], ['..rr..', '..r.r.']],
    act: [['..rr..', '...a..', '.aaa..', 'aabb..', 'kk....', '..r...', '..r...'], ['.r....', '..ra..', '.aaa..', 'aabb..', 'kk....', '..r...', '..r...']],
    rest: [['......', '...ar.', '.aara.', 'aabb..', 'kk....', '..r...', '..r...']],
    fly: [['...kk....', '...kk....', '...ak....', '...aa....', '..aaa....', 'rbaaaaarr', '..aaa....', '...aa....', '...ak....', '...kk....', '...kk....'], ['.........', '...kk....', '...kk....', '...aa....', '..aaa....', 'rbaaaaarr', '..aaa....', '...aa....', '...kk....', '...kk....', '.........'], ['.........', '.........', '...kk....', '...ak....', '..aaa....', 'rbaaaaarr', '..aaa....', '...ak....', '...kk....', '.........', '.........']],
  },
  // ------------------------------------------------------------ the marsh
  horse: {
    name: 'Marsh horse', land: 'marsh', size: '1.4 metres at the shoulder', does: 'grazes', pace: 4.2, flock: [2, 5], likes: 'ground',
    ink: { a: ['white', 4], b: ['white', 2], c: ['white', 5], m: ['white', 3], k: ['iron', 1] },
    up: ['.........ma.', '........mcaa', '.......mca.k', '.......mca..', '.ccccccca...', 'mcaaaaaaa...', 'm.aaaaaab...'],
    legs: [['m.ab...ab...', '..ab...ab...', '..kk...kk...'], ['m.ab...ab...', '.a..b.a..b..', '.k..k.k...k.'], ['m.ab...ab...', '...ab..ab...', '..k.k..kk...']],
    act: [['.ccccccc....', 'mcaaaaaacm..', 'm.aaaaaabcm.', 'm.ab...ab.cm', '..ab...ab.aa', '..kk...kk..k'], ['.ccccccc....', 'mcaaaaaacm..', 'm.aaaaaabcm.', '.mab...ab.cm', '..ab...ab.ca', '..kk...kk.ka']],
    rest: [['.........m..', '........mca.', '.......mcaak', '.cccccccc..k', 'mcaaaaaaa...', 'm.aaaaaab...', 'm.ab...ab...', '..ab...ab...', '..k....kk...']],
  },
  buffalo: {
    name: 'Water buffalo', land: 'marsh', size: '1.5 metres at the shoulder', does: 'wallows in the mud', pace: 1.6, flock: [1, 4], likes: 'ground', lazy: 0.4,
    ink: { a: ['oldrock', 0], b: ['ink', 0], c: ['oldrock', 2], h: ['silt', 5], m: ['silt', 1], n: ['silt', 0] },
    up: ['.........hh...', '........h..h..', '.ccccccc..caa.', 'caaaaaaaacaaaa', 'aaaaaaaaaaa.ab', 'b.aaaaaaab....', 'b.baaaabbb....'],
    legs: [['..ab...ab.....', '..ab...ab.....', '..bb...bb.....'], ['..ab...ab.....', '.a..b.a..b....', '.b..b.b...b...'], ['..ab...ab.....', '...ab..ab.....', '..b.b..bb.....']],
    act: [['.........hh...', '........h..h..', '..ccccc...caa.', '.caaaaaa.caaaa', 'mmmaaammmmmmab', '.nmmmmnnmmmnm.'], ['..............', '.........hh...', '..ccccc.h..h..', '.caaaaaa..caa.', 'mmaaammmmcaaaa', '.nmmmnnmmmmnm.']],
    rest: [['.........hh...', '........h..h..', '.ccccccc..caa.', 'caaaaaaaacaaaa', 'aaaaaaaaaaa.ab', 'baabbbbbaabb..']],
  },
  flamingo: {
    name: 'Flamingo', land: 'marsh', size: '1.4 metres tall', does: 'sifts the shallows, head under', pace: 1.3, flock: [6, 14], likes: 'water',
    ink: { a: ['pink', 0], b: ['red', 2], c: ['red', 4], w: ['brine', 2], k: ['ink', 0] },
    up: ['...cw.', '...c.k', '...c..', '.cwc..', 'bccc..'],
    legs: [['..a...', '..a...', '..a...'], ['.a.a..', '.a.a..', 'a...a.'], ['..aa..', '..aa..', '..a.a.']],
    act: [['.ccc..', 'bccwc.', '..a.c.', '..a.c.', '..a.kw'], ['.ccc..', 'bccwc.', '..a..c', '..a..c', '..a.kw']],
    rest: [['......', '......', '......', '.cwc..', 'bcwcc.', '..a...', '..a...', '..a...']],
    fly: [['..k.....', '..kb....', '..bb....', '..cc....', 'aawccccw', '..cc....', '..bb....', '..kb....', '..k.....'], ['........', '..kk....', '..bb....', '..cc....', 'aawccccw', '..cc....', '..bb....', '..kk....', '........'], ['........', '........', '..kb....', '..cc....', 'aawccccw', '..cc....', '..kb....', '........', '........']],
    flies: 8, aloft: 0.1, high: 7,
  },
  heron: {
    name: 'Grey heron', land: 'marsh', size: '95 centimetres tall', does: 'stands stock still, then strikes', pace: 1.4, flock: [1, 2], likes: 'water', lazy: 0.3,
    ink: { a: ['white', 3], b: ['white', 1], c: ['white', 5], k: ['ink', 0], o: ['fire', 2] },
    up: ['..kcoo', '...c..', '.aac..', 'baaa..'],
    legs: [['..o...', '..o...'], ['.o.o..', 'o...o.'], ['..oo..', '..o.o.']],
    act: [['......', '...kco', '.aac..', 'baaa..', '..o...', '..o...'], ['.aa...', 'baaac.', '..o.c.', '..o.kc', '..o..o']],
    rest: [['......', '...kc.', '.aaco.', 'baaa..', '..o...', '..o...']],
    fly: [['..kk....', '..bk....', '..aa....', '..aa....', 'ooaaacoo', '..aa....', '..aa....', '..bk....', '..kk....'], ['........', '..kk....', '..ba....', '..aa....', 'ooaaacoo', '..aa....', '..ba....', '..kk....', '........'], ['........', '........', '..kk....', '..ba....', 'ooaaacoo', '..ba....', '..kk....', '........', '........']],
    flies: 6, aloft: 0.12, high: 7,
  },
};
/** Those of each kind of land (the look of it in `LOOKS`; the tropics' two go together), biggest first. */
export const FAUNA = {
  jungle: ['crocodile', 'hog', 'tortoise', 'macaw'],
  desert: ['camel', 'ostrich', 'gazelle', 'jackal'],
  limestone: ['deer', 'vulture', 'goat', 'hare'],
  aegean: ['donkey', 'ibex', 'sheep', 'chukar'],
  olives: ['ox', 'stork', 'blackpig', 'goose'],
  marsh: ['buffalo', 'horse', 'flamingo', 'heron'],
};

// ---------------------------------------------------------------- the pictures
/** Every picture of an animal, by what it's about: `stand`, `walk`, `act`, `rest`, `fly`, each a list of rows. */
export function framesOf(kind) {
  const { up, legs, act, rest, fly } = BEASTS[kind];
  return { stand: [[...up, ...legs[0]]], walk: [[...up, ...legs[1]], [...up, ...legs[2]]], act, rest, ...(fly && { fly }) };
}

let sheet = null;
onRelight(() => { sheet = null; });
/** One canvas of every animal's every picture, facing right and left (a bird on the wing, all four ways); and where each lies on it. */
function bakeFauna() {
  if (sheet) return sheet;
  const at = {}, list = [];
  const turned = (rows, n) => { let r = rows; for (let k = 0; k < n; k++) r = [...r[0]].map((_, i) => r.map((row) => row[i]).reverse().join('')); return r; };
  for (const kind of Object.keys(BEASTS)) for (const coat of BEASTS[kind].alt ? ['ink', 'alt'] : ['ink']) for (const [what, frames] of Object.entries(framesOf(kind))) frames.forEach((rows, f) => {
    const w = Math.max(...rows.map((r) => r.length)), full = rows.map((r) => r.padEnd(w, '.')), flip = full.map((r) => [...r].reverse().join(''));
    const ways = what === 'fly' ? [full, turned(full, 1), flip, turned(flip, 1)] : [full, flip]; // (right, down, left, up)
    ways.forEach((r, way) => list.push({ key: `${kind} ${coat} ${what} ${f} ${way}`, rows: r, ink: BEASTS[kind][coat], w: r[0].length, h: r.length }));
  });
  const W = 256;
  let x = 0, y = 0, tall = 0;
  list.sort((a, b) => b.h - a.h);
  for (const s of list) { if (x + s.w > W) { x = 0; y += tall + 1; tall = 0; } Object.assign(s, { x, y }); at[s.key] = s; x += s.w + 1; tall = Math.max(tall, s.h); }
  const cv = document.createElement('canvas'), H = y + tall;
  cv.width = W; cv.height = H * 2;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(W, H * 2), px = new Uint32Array(img.data.buffer);
  for (const s of list) s.rows.forEach((r, j) => [...r].forEach((ch, i) => {
    if (ch === '.') return;
    const [ramp, tone] = s.ink[ch];
    px[(s.y + j) * W + s.x + i] = word(RAMPS[ramp][tone]);
    px[(H + s.y + j) * W + s.x + i] = 0xff000000; // (its shape alone, for its shadow)
  }));
  ctx.putImageData(img, 0, 0);
  return (sheet = { cv, at, H });
}

/** Stamp an animal with its feet (or, on the wing, its middle) at (x, y), `d` screen pixels to a pixel of art. */
export function drawBeast(ctx, { kind, coat = 'ink', what = 'stand', f = 0, way = 0 }, x, y, d) {
  const { cv, at } = bakeFauna(), s = at[`${kind} ${coat} ${what} ${f} ${way}`];
  ctx.drawImage(cv, s.x, s.y, s.w, s.h, Math.round(x - (s.w * d) / 2), Math.round(y - (what === 'fly' ? (s.h * d) / 2 : s.h * d)), s.w * d, s.h * d);
}

/** Its shadow: its own shape lying on the ground away from the sun; a flying bird's, straight below it and off to that side by `high`. */
export function shadeBeast(ctx, { kind, coat = 'ink', what = 'stand', f = 0, way = 0 }, x, y, d, high = 0) {
  const { cv, at, H } = bakeFauna(), s = at[`${kind} ${coat} ${what} ${f} ${way}`];
  if (what === 'fly') ctx.drawImage(cv, s.x, s.y + H, s.w, s.h, Math.round(x + high * d - (s.w * d) / 2), Math.round(y + high * 1.4 * d - (s.h * d) / 2), s.w * d, s.h * d);
  else for (let j = 0; j < s.h; j += 2) ctx.drawImage(cv, s.x, H + s.y + s.h - 1 - j, s.w, 1, Math.round(x - (s.w * d) / 2 + Math.round(j * 0.35) * d), Math.round(y + (j / 2 - 1) * d), s.w * d, d); // (laid over a row at a time)
}

// ---------------------------------------------------------------- what they do
/** Seconds each spends at a thing, least and most. */
const SPELL = { stand: [1.5, 5], walk: [2.5, 7], act: [4, 11], rest: [9, 24], fly: [6, 16] };
const STEP = 0.55;           // how far a leg's length carries it: steps a second for each unit a second, over the root of its size
/** How many flocks of each kind there are to a stretch of land 100 units square, by the map's Fauna, none to lots. */
export const FLOCKS = [0, 0.35, 0.7, 1.2, 1.8];
const pick = ([a, b], r) => a + (b - a) * r;

/**
 * All the animals on a piece of land, each going its own way. `ground(x, y)` says what lies at a point: 'land', 'shore', 'water' (shallow,
 * for a wader) or null where none may stand; `box` is the land they keep to. They keep near where their flock began, and take no notice of one another.
 */
export class Herd {
  constructor(kinds, box, ground, much, rand = Math.random) {
    Object.assign(this, { ground, rand, box, all: [] });
    const area = ((box.maxX - box.minX) * (box.maxY - box.minY)) / 1e4;
    for (const kind of kinds) {
      const b = BEASTS[kind], want = area * FLOCKS[much], flocks = Math.floor(want + (much ? Math.max(0, 0.999 - want) + (want % 1 > rand() ? 1 : 0) * (want > 1 ? 1 : 0) : 0));
      for (let k = 0; k < flocks; k++) {
        const home = this.#spot(box, b.likes);
        if (!home) continue;
        const n = Math.max(1, Math.round(pick(b.flock, rand()) * (much < 2 ? 0.6 : 1)));
        for (let i = 0; i < n; i++) {
          const wide = 4 + n * 1.4, p = this.#spot({ minX: home.x - wide, maxX: home.x + wide, minY: home.y - wide * 0.7, maxY: home.y + wide * 0.7 }, b.likes) ?? home;
          const a = { kind, coat: b.alt && rand() < 0.45 ? 'alt' : 'ink', home, x: p.x, y: p.y, dir: rand() < 0.5 ? 1 : -1, what: 'stand', t: rand() * 4, clock: rand() * 9, high: 0, angle: 0 };
          this.all.push(a);
          this.#next(a);
          a.t *= rand();
        }
      }
    }
  }

  /** Whether an animal may stand at a point. */
  #may(likes, x, y) {
    const g = this.ground(x, y);
    return likes === 'water' ? g === 'water' : likes === 'shore' ? g === 'shore' || g === 'land' : g === 'land';
  }

  /** Somewhere in a box it may stand, in a few tries; or null. */
  #spot(box, likes) {
    for (let k = 0; k < 60; k++) {
      const x = pick([box.minX, box.maxX], this.rand()), y = pick([box.minY, box.maxY], this.rand());
      if (likes === 'shore' && k < 40 && this.ground(x, y) !== 'shore') continue;
      if (this.#may(likes, x, y)) return { x, y };
    }
    return null;
  }

  /** What it does next. */
  #next(a) {
    const b = BEASTS[a.kind], r = this.rand(), lazy = b.lazy ?? 0.15;
    if (b.flies && (a.what === 'fly' ? this.rand() < b.aloft : this.rand() < b.aloft * 0.6)) this.#go(a, 'fly');
    else if (a.what === 'fly') this.#go(a, 'land');
    else if (r < lazy && a.what !== 'walk') this.#go(a, 'rest');
    else if (r < 0.55) this.#go(a, 'act');
    else if (r < 0.92) this.#go(a, 'walk');
    else this.#go(a, 'stand');
  }

  #go(a, what) {
    const b = BEASTS[a.kind];
    a.what = what;
    a.t = pick(SPELL[what] ?? [30, 30], this.rand());
    if (what === 'fly') a.to ??= { x: a.home.x + (this.rand() - 0.5) * 60, y: a.home.y + (this.rand() - 0.5) * 44 };
    if (what === 'land') a.to = this.#spot({ minX: a.home.x - 14, maxX: a.home.x + 14, minY: a.home.y - 9, maxY: a.home.y + 9 }, b.likes) ?? { ...a.home };
    if (what === 'walk') {
      // Off across the screen, not steeply, back toward its flock's ground if it has strayed.
      const stray = Math.hypot(a.x - a.home.x, a.y - a.home.y) > 13;
      for (let k = 0; k < 8; k++) {
        const right = stray ? a.home.x > a.x : this.rand() < 0.5, slope = stray ? Math.max(-0.7, Math.min(0.7, (a.home.y - a.y) / (Math.abs(a.home.x - a.x) + 0.1))) : (this.rand() - 0.5) * 1.1, l = Math.hypot(1, slope);
        a.dir = right ? 1 : -1; a.vx = a.dir / l; a.vy = slope / l;
        if (this.#may(b.likes, a.x + a.vx * 3, a.y + a.vy * 3)) return;
      }
      a.what = 'stand';
    }
  }

  /** Set one doing something, for as long as it likes. */
  order(a, what) { a.to = null; this.#go(a, what); }

  /** On by `dt` seconds. */
  step(dt) {
    for (const a of this.all) {
      const b = BEASTS[a.kind];
      a.clock += dt; a.t -= dt;
      if (a.what === 'walk') {
        const x = a.x + a.vx * b.pace * dt, y = a.y + a.vy * b.pace * dt;
        if (this.#may(b.likes, x, y) && this.#may(b.likes, x + a.vx * 1.2, y + a.vy * 1.2)) { a.x = x; a.y = y; } else a.t = 0;
      } else if (a.what === 'fly' || a.what === 'land') {
        // It wheels toward where it's bound, up to its height or down as it comes in.
        const dx = a.to.x - a.x, dy = a.to.y - a.y, far = Math.hypot(dx, dy), aim = Math.atan2(dy, dx), top = b.high ?? 5;
        const turn = Math.atan2(Math.sin(aim - a.angle), Math.cos(aim - a.angle)), slow = a.what === 'land' && far < 8 ? 0.35 + far / 12 : 1;
        a.angle += Math.max(-1.1 * dt, Math.min(1.1 * dt, turn)) * (slow < 1 ? 4 : 1);
        a.x += Math.cos(a.angle) * b.flies * slow * dt; a.y += Math.sin(a.angle) * b.flies * slow * dt;
        const want = a.what === 'land' ? Math.min(top, far * 0.8) : top;
        a.high += Math.max(-5 * dt, Math.min(4 * dt, want - a.high));
        if (Math.abs(Math.cos(a.angle)) > 0.2) a.dir = Math.cos(a.angle) > 0 ? 1 : -1;
        if (far < (a.what === 'land' ? 0.7 : 6)) { if (a.what === 'land') { a.x = a.to.x; a.y = a.to.y; a.t = 0; } a.to = null; if (a.what === 'land') a.high = 0; else if (a.t > 0) this.#go(a, 'fly'); }
        if (a.what === 'land' && a.t > 0) continue;
      }
      if (a.t <= 0) { if (a.what !== 'land') a.to = null; this.#next(a); }
    }
  }
}

/** Which of its pictures an animal shows now (`drawBeast`). */
export function poseOf(a) {
  const b = BEASTS[a.kind], way = a.dir > 0 ? 0 : 1, { kind, coat } = a;
  if (a.what === 'fly' || a.what === 'land') {
    const q = ((Math.round(a.angle / (TAU / 4)) % 4) + 4) % 4, big = b.high > 8, beat = a.clock * (big ? 5 : 11);
    const flap = !big || a.what === 'land' || a.clock % 7 < 1.6; // (a soarer beats its wings only now and then)
    return { kind, coat, what: 'fly', f: flap ? [0, 1, 2, 1][Math.floor(beat) % 4] : 0, way: q };
  }
  if (a.what === 'walk') {
    const beat = a.clock * b.pace * STEP * (6 / Math.sqrt(b.up[0].length * (b.up.length + 2)));
    return { kind, coat, what: ['walk', 'stand'][Math.floor(beat * 2) % 2], f: Math.floor(beat * 2) % 2 ? 0 : Math.floor(beat) % 2, way };
  }
  if (a.what === 'act') return { kind, coat, what: 'act', f: Math.floor(a.clock * (b.beat ?? 1.4)) % b.act.length, way };
  return { kind, coat, what: a.what, f: 0, way };
}
