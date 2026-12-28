// The beasts and birds ashore, with the people among them (folk.js): four or five kinds to each kind of land, of all sizes, each to
// the sailor's own scale (he stands 8 pixels for his 1.7 metres, so about 4.7 to a metre). Only for the look of it: no rule reads
// them, and nothing they do touches a ship, the land or each other. `ashore.js` puts them on a battle's map.
//
// Each is drawn by hand, like the crew (crewArt.js), as rows of letters, from the side and facing right; the left is the same
// flipped. They walk across the screen or at a slant to it, never straight up or down, so they need no other view. A bird on
// the wing is drawn from above, heading right, and turned an eighth at a time for the other ways.
//
//   up        its head and body, standing; `legs` goes under it: standing, and the two steps of its walk
//   act       its own business (`does` says what), two pictures or more, whole, `beat` of them a second, in the order `plays` has them
//   rest      lying down, or asleep on its feet
//   fly       its wings out, half in and full, from above
//
// Every picture of one lies on the same columns as `up`, so nothing jumps as it turns from one thing to another. Letters are each
// animal's own (`ink`): a ramp of the palette and a tone.

import { FOLK, PEOPLE, BATHERS } from './folk.js';
import { RAMPS, onRelight, word } from './palette.js';
import { ART_UNIT, paperOf, wanting } from './pixels.js';

const TAU = Math.PI * 2;

/**
 * Every kind of animal there is. `pace` in world units a second (a man runs the deck at about 6), `flock` how many go together, `lazy` how often it
 * lies down; for a bird, `flies` how fast it flies, `aloft` how often, and `high` how high; `bolts` how fast it runs from a gun (0, it hides where it is).
 */
export const BEASTS = {
  // ------------------------------------------------------------ the tropics
  crocodile: {
    name: 'Crocodile', land: 'tropic', size: '3.5 metres long', does: 'basks with its jaws open', pace: 1.1, beat: 0.5, flock: [1, 2], likes: 'shore', lazy: 0.7,
    ink: { a: ['turf', 1], b: ['jungle', 0], c: ['sap', 3], e: ['gold', 2], w: ['white', 5], m: ['pink', 0] },
    up: ['.....b.b.b.b...ae...', '..caacacacacaacaaaa.', 'aab.aaaaaaaaaaabwbwb'],
    legs: [['.....ab.....ab......'], ['....ab.......b......'], ['......ab....ab......']],
    act: [['..................aa', '.....b.b.b.b...eaa..', '..caacacacacaacamww.', 'aab.aaaaaaaaaaabaaaa', '.....ab.....ab......'], ['................a...', '.....b.b.b.b...eaaa.', '..caacacacacaacamwaa', 'aab.aaaaaaaaaaabaaaa', '.....ab.....ab......']],
    rest: [['.....b.b.b.b...a....', '..caacacacacaacaaaa.', 'aabaabaaaaabaaabbbbb']],
  },
  hog: {
    name: 'Wild pig', land: 'tropic', size: '1.5 metres long', does: 'roots about with its snout', pace: 3, flock: [2, 5], likes: 'ground', beat: 2.5,
    ink: { a: ['tufa', 0], b: ['wood', 0], c: ['tufa', 1], w: ['white', 5], n: ['skin', 2], k: ['ink', 0] },
    up: ['...bbb.b..', '.ccaaaab..', 'baaaaaaka.', '..aaaaawnn'],
    legs: [['..b...b...'], ['.b...b....'], ['...b.b....']],
    act: [['...bbb....', '.ccaaaab..', 'baaaaaabb.', '..aaaaaka.', '..b...bwnn'], ['...bbb....', '.ccaaab...', 'baaaaaab..', '..aaaaabka', '..b...b.wn']],
    rest: [['...bbb.b..', '.ccaaaab..', 'baaaaaakaa', '..bbaabwnn']],
  },
  tortoise: {
    name: 'Giant tortoise', land: 'tropic', size: '1.2 metres long', does: 'reaches out its neck to graze', pace: 0.45, beat: 0.5, bolts: 0, flock: [1, 3], likes: 'ground', lazy: 0.45,
    ink: { a: ['teak', 2], b: ['teak', 0], c: ['teak', 4], n: ['desert', 1], m: ['desert', 0] },
    up: ['..cc...', '.cacab.', 'cabcabn', 'abaabb.'],
    legs: [['.m..m..'], ['m..m...'], ['.m...m.']],
    act: [['..cc....', '.cacab..', 'cabcab..', 'abaabbnn', '.m..m..n'], ['..cc....', '.cacab.n', 'cabcabn.', 'abaabb..', '.m..m...']],
    rest: [['..cc...', '.cacab.', 'cabcabb', 'abaabbb']],
  },
  macaw: {
    name: 'Scarlet macaw', land: 'tropic', size: '1 metre across the wings', does: 'spreads its wings and struts', pace: 1.6, beat: 2, flock: [2, 4], likes: 'ground', flies: 9, aloft: 0.55,
    ink: { a: ['red', 2], b: ['red', 1], c: ['gold', 2], d: ['blue', 2], w: ['white', 5], k: ['ink', 0] },
    up: ['..aw', '..ak', '.ca.', 'ad..', 'b...'],
    legs: [['..k.'], ['.k..'], ['..k.']],
    act: [['c..aw', 'dc.ak', '.dca.', '.aa..', 'b.k..'], ['...aw', '.ddak', 'dcca.', '.aa..', 'b.k..']],
    rest: [['....', '..aw', '.cak', 'ada.', 'b.k.']],
    fly: [['...d..', '..dc..', '..ca..', 'bbaaaw', '..ca..', '..dc..', '...d..'], ['......', '..dd..', '..ca..', 'bbaaaw', '..ca..', '..dd..', '......'], ['......', '......', '..dc..', 'bbaaaw', '..dc..', '......', '......']],
  },
  // ------------------------------------------------------------ the desert
  camel: {
    name: 'Camel', land: 'desert', size: '2.1 metres at the hump', does: 'browses on the scrub', pace: 2.6, beat: 0.8, flock: [1, 4], likes: 'ground', lazy: 0.3,
    ink: { a: ['desert', 1], b: ['wood', 1], c: ['desert', 4], k: ['ink', 0] },
    up: ['............cka', '....cc......aaa', '...ccca.....a..', '..ccaaaa...ca..', '.ccaaaaaaaaa...', 'b.aaaaaaaab....', 'b..bbbaaab.....'],
    legs: [['...ab..ab......', '...ab..ab......', '...ab..ab......', '...ab..ab......'], ['..a.b..a.b.....', '..a.b..a.b.....', '.a..b.a..b.....', '.a...ba...b....'], ['...ab..ab......', '...ab..ab......', '...ba..ba......', '..b.a..ba......']],
    act: [['....cc.........', '...ccca........', '..ccaaaa.......', '.ccaaaaaaa.....', 'b.aaaaaaaaca...', 'b..bbbaaab.a...', '...ab..ab..ca..', '...ab..ab..kaa.', '...ab..ab......', '...ab..ab......'], ['....cc.........', '...ccca........', '..ccaaaa.......', '.ccaaaaaaa.....', 'b.aaaaaaaaca...', 'b..bbbaaab.a...', '...ab..ab..a...', '...ab..ab..ca..', '...ab..ab..kaa.', '...ab..ab......']],
    rest: [['............cka', '....cc......aaa', '...ccca.....a..', '..ccaaaa...ca..', '.ccaaaaaaaaa...', 'b.aaaaaaaab....', '.bbabbbbbaaa...']],
  },
  gazelle: {
    name: 'Dama gazelle', land: 'desert', size: '1 metre at the shoulder', does: 'grazes', pace: 5, beat: 1, flock: [2, 6], likes: 'ground',
    ink: { a: ['bed', 2], b: ['stone', 3], c: ['stone', 4], w: ['white', 5], k: ['ink', 0] },
    up: ['.....k..', '......k.', '.....cww', 'wccccw..', 'wwwwwb..'],
    legs: [['w.b.w...', 'w.b.w...'], ['w.b..w..', 'w..b..w.'], ['.wb.w...', '.w.bw...']],
    act: [['.......k', 'wcccccck', 'wwwwwbcc', 'w.b.w..c', 'w.b.w..w'], ['.......k', 'wcccccck', 'wwwwwbcc', 'w.b.w.cw', 'w.b.w.w.']],
    rest: [['.....k..', '......k.', '.....cww', 'wccccw..', 'wwbwwbb.']],
  },
  jackal: {
    name: 'Golden jackal', land: 'desert', size: '80 centimetres long', does: 'sits and howls', pace: 6.5, beat: 0.5, flock: [1, 2], likes: 'ground', lazy: 0.3,
    ink: { a: ['desert', 1], b: ['desert', 0], c: ['desert', 4], k: ['ink', 0] },
    up: ['.....b..', '.bbbaaak', 'baccc...'],
    legs: [['..a.b...'], ['.a...b..'], ['..ab....']],
    act: [['....bk..', '....aa..', '...bac..', '..bac...', 'bbaab...'], ['.....k..', '....ba..', '...bac..', '..bac...', 'bbaab...']],
    rest: [['...ab...', 'bbaaaak.', 'baccccb.']],
  },
  ostrich: {
    name: 'Ostrich', land: 'desert', size: '2.5 metres tall', does: 'pecks at the ground', pace: 6, beat: 2, flock: [1, 4], likes: 'ground',
    ink: { a: ['skin', 3], b: ['skin', 2], k: ['ink', 0], d: ['iron', 1], w: ['white', 5] },
    up: ['......aa..', '......ab..', '......a...', '......a...', '......a...', '.ddd..a...', 'ddkkdda...', 'wdkkkkk...', 'w.kkkk....'],
    legs: [['...b.a....', '...b.a....', '...b.aa...'], ['...b.a....', '..b...a...', '..bb..aa..'], ['...ba.....', '...ab.....', '..b.aa....']],
    act: [['.ddd......', 'ddkkddaa..', 'wdkkkk.a..', 'w.kkkk.a..', '...b.a..a.', '...b.a..aa', '...b.aa..b'], ['.ddd......', 'ddkkddaa..', 'wdkkkk..a.', 'w.kkkk..a.', '...b.a..aa', '...b.a...b', '...b.aa...']],
    rest: [['......aa..', '......ab..', '......a...', '......a...', '.ddd..a...', 'ddkkdda...', 'wdkkkkk...', 'wkkkkkb...']],
  },
  falcon: {
    name: 'Lanner falcon', land: 'desert', size: '1 metre across the wings', does: 'spreads its wings to cool', pace: 1.2, flock: [1, 2], likes: 'ground', flies: 10, aloft: 0.7, high: 12, beat: 0.6,
    ink: { a: ['stone', 3], b: ['oldrock', 1], d: ['oldrock', 2], c: ['bed', 2], k: ['ink', 0], o: ['gold', 1] },
    up: ['...aa.', '...ack', '..bdc.', '..bd..', '..b...'],
    legs: [['...o..'], ['...o..'], ['....o.']],
    act: [['...aa.', 'b..ack', 'bdbdc.', '.dbd..', '..b...', '...o..'], ['...aa.', '...ack', '.bbdc.', 'bdbd..', 'b.b...', '...o..']],
    rest: [['...aa.', '..back', '..bdc.', '..bd..', '...o..']],
    fly: [['..b....', '..bb...', '..db...', '...d...', 'bbddcak', '...d...', '..db...', '..bb...', '..b....'], ['.......', '.bb....', '..db...', '...d...', 'bbddcak', '...d...', '..db...', '.bb....', '.......'], ['.......', '.......', '.bbd...', '...d...', 'bbddcak', '...d...', '.bbd...', '.......', '.......']],
  },
  // ------------------------------------------------------------ limestone and pines
  deer: {
    name: 'Red deer', land: 'limestone', size: '1.2 metres at the shoulder', does: 'throws back its head and bellows', pace: 4, beat: 0.6, flock: [1, 4], likes: 'ground',
    ink: { a: ['stone', 2], b: ['stone', 0], c: ['stone', 3], w: ['desert', 5], h: ['wood', 1], k: ['ink', 0] },
    up: ['......h..h.h', '......hh.hh.', '.......hhh..', '........caa.', '........cakk', '.ccccccca...', 'wcaaaaaaa...', 'w.aaaaaab...'],
    legs: [['..ab...ab...', '..ab...ab...', '..bb...bb...'], ['..ab...ab...', '.a..b.a..b..', '.b..b.b...b.'], ['..ab...ab...', '...ab..ab...', '..b.b..bb...']],
    act: [['...h..h...kk', '...hh.h..aa.', '....hhhhca..', '........ca..', '.ccccccca...', 'wcaaaaaaa...', 'w.aaaaaab...', '..ab...ab...', '..ab...ab...', '..bb...bb...'], ['....h..h....', '....hh.h..kk', '.....hhhcaak', '........ca..', '.ccccccca...', 'wcaaaaaaa...', 'w.aaaaaab...', '..ab...ab...', '..ab...ab...', '..bb...bb...']],
    rest: [['......h..h.h', '......hh.hh.', '.......hhh..', '........caa.', '........cakk', '.ccccccca...', 'wcaaaaaab...', '.bbaabbbbb..']],
  },
  goat: {
    name: 'Goat', land: 'limestone', size: '1.1 metres long', does: 'nibbles, and looks about', pace: 3.4, flock: [3, 7], likes: 'ground',
    ink: { a: ['wood', 1], b: ['ink', 0], c: ['wood', 2], h: ['iron', 2], d: ['wood', 0] },
    up: ['....hh.', '.....bc', 'dcccc.b', '.aaaa..'],
    legs: [['.d..d..', '.d..d..'], ['.d..d..', 'd..d...'], ['.d.d...', '..d.d..']],
    act: [['dcccchh', '.aaaabc', '.d..d.b', '.d..d..'], ['dcccc..', '.aaaahh', '.d..dbc', '.d..d.b']],
    rest: [['....hh.', '.....bc', 'dcccc.b', 'daaaad.']],
  },
  hare: {
    name: 'Hare', land: 'limestone', size: '60 centimetres long', does: 'sits up to listen', pace: 8, beat: 0.7, flock: [1, 3], likes: 'ground', hops: true,
    ink: { a: ['wood', 3], b: ['wood', 1], w: ['white', 5], k: ['ink', 0] },
    up: ['..b.', '..ba', '.aak'],
    legs: [['wab.'], ['baab'], ['wbb.']],
    act: [['.bb.', '.ba.', '.ak.', '.aw.', 'wab.'], ['.b.b', '.ba.', '.ak.', '.aw.', 'wab.']],
    rest: [['....', '.aa.', 'waak']],
  },
  vulture: {
    name: 'Griffon vulture', land: 'limestone', size: '2.6 metres across the wings', does: 'opens its wings to the sun', pace: 1.2, beat: 0.4, flock: [1, 3], likes: 'ground', flies: 8, aloft: 0.8, high: 14,
    ink: { a: ['tufa', 1], b: ['tufa', 0], k: ['wood', 0], w: ['canvas', 3], c: ['tufa', 2] },
    up: ['....ww.', '...aw..', '..caa..', '.baa...', '.kb....'],
    legs: [['...k...'], ['....k..'], ['..k....']],
    act: [['k.....k', 'kb.w.bk', 'baawaab', '.caaac.', '..aaa..', '...k...'], ['.......', 'k..w..k', 'kbawabk', 'bcaaacb', '..aaa..', '...k...']],
    rest: [['.......', '...ww..', '..caa..', '.baaa..', '.kbk...']],
    fly: [['..k.k...', '..kkk...', '..kbk...', '..bab...', '..caa...', 'kbcaaaw.', 'kbcaaaww', '..caa...', '..bab...', '..kbk...', '..kkk...', '..k.k...'], ['........', '..k.k...', '..kkk...', '..bab...', '..caa...', 'kbcaaaw.', 'kbcaaaww', '..caa...', '..bab...', '..kkk...', '..k.k...', '........'], ['........', '........', '..k.k...', '..kbk...', '..caa...', 'kbcaaaw.', 'kbcaaaww', '..caa...', '..kbk...', '..k.k...', '........', '........']],
  },
  // ------------------------------------------------------------ the dry Aegean
  donkey: {
    name: 'Donkey', land: 'aegean', size: '1.1 metres at the shoulder', does: 'brays', pace: 2.6, flock: [1, 2], likes: 'ground', lazy: 0.3, beat: 2,
    ink: { a: ['dusk', 2], b: ['dusk', 0], c: ['dusk', 3], w: ['white', 4], k: ['ink', 0] },
    up: ['......b.b..', '......bab..', '.....bcaka.', '.....bcaaaw', '.ccccccc.ww', 'baaaaaaa...', 'b.aaaaab...'],
    legs: [['..ab..ab...', '..ab..ab...', '..bb..bb...'], ['..ab..ab...', '.a..ba..b..', '.b..bb..b..'], ['..ab..ab...', '...ab.ab...', '..b.b.bb...']],
    act: [['.....bb..ww', '......bakaw', '.....bcaa..', '.....bca...', '.ccccccc...', 'baaaaaaa...', 'b.aaaaab...', '..ab..ab...', '..ab..ab...', '..bb..bb...'], ['..........w', '.....bbakaw', '......caak.', '.....bca.ww', '.ccccccc...', 'baaaaaaa...', '.baaaaab...', '.bab..ab...', '..ab..ab...', '..bb..bb...']],
    rest: [['......b.b..', '......bab..', '.....bcaka.', '.....bcaaaw', '.ccccccc.ww', 'baaaaaaa...', 'babbaabbb..']],
  },
  sheep: {
    name: 'Sheep', land: 'aegean', size: '1.1 metres long', does: 'grazes', pace: 2.2, beat: 1, flock: [4, 9], likes: 'ground', lazy: 0.25,
    ink: { a: ['canvas', 2], b: ['canvas', 0], c: ['canvas', 3], k: ['wood', 0] },
    up: ['.ccc...', 'ccaackk', 'aaaaa.k', '.bbbb..'],
    legs: [['.k..k..'], ['k..k...'], ['..kk...']],
    act: [['.ccc...', 'ccaac..', 'aaaaakk', '.bbbb.k', '.k..k..'], ['.ccc...', 'ccaac..', 'aaaaa..', '.bbbbkk', '.k..k.k']],
    rest: [['.ccc...', 'ccaackk', 'aaaaa.k', 'bbbbbk.']],
  },
  ibex: {
    name: 'Cretan ibex', land: 'aegean', size: '85 centimetres at the shoulder', does: 'rears up and tosses its horns', pace: 4.4, flock: [1, 4], likes: 'ground', beat: 1.2,
    ink: { a: ['wood', 3], b: ['wood', 0], c: ['wood', 4], h: ['ink', 1], w: ['canvas', 3] },
    up: ['..hhh....', '.h...h...', 'h....cca.', '.....ca.b', '.cccccb..', 'baaaab...', '.wwwb....'],
    legs: [['.b..b....', '.w..w....'], ['.b..b....', 'w..w.....'], ['.b.b.....', '..w.w....']],
    act: [['..hhh....', '.h...h...', 'h...cca..', '....ca.b.', '...cab...', '..caa.w..', '.caab....', 'baw......', '.b.......', '.w.......'], ['.hhh.....', 'h...hc...', 'h...ccab.', '....ca...', '...cabw..', '..caa....', '.caab....', 'baw......', '.b.......', '.w.......']],
    rest: [['..hhh....', '.h...h...', 'h....cca.', '.....ca.b', '.cccccb..', 'baaaab...', '.bwwbb...']],
  },
  chukar: {
    name: 'Rock partridge', land: 'aegean', size: '35 centimetres long', does: 'pecks and scratches', pace: 4, flock: [4, 8], likes: 'ground', flies: 11, aloft: 0.03, high: 3, beat: 3,
    ink: { a: ['iron', 3], b: ['iron', 1], w: ['white', 5], r: ['red', 2], c: ['desert', 3] },
    up: ['..wr', 'aab.', 'bcc.'],
    legs: [['.r..'], ['r...'], ['..r.']],
    act: [['aa..', 'bcaw', '.r.r'], ['.a..', 'aaaw', 'br.r']],
    rest: [['..wr', 'aabb']],
    fly: [['.ab..', '.aa..', 'raawr', '.aa..', '.ab..'], ['.....', '.ab..', 'raawr', '.ab..', '.....'], ['.....', '..a..', 'raawr', '..a..', '.....']],
  },
  // ------------------------------------------------------------ olives, vines and corn
  ox: {
    name: 'White ox', land: 'olives', size: '1.5 metres at the shoulder', does: 'grazes, and swings its tail', pace: 1.8, beat: 0.6, flock: [1, 3], likes: 'ground', lazy: 0.35,
    ink: { a: ['white', 4], b: ['white', 2], c: ['white', 5], h: ['ink', 1], k: ['iron', 1], n: ['skin', 2] },
    up: ['.........h..h.', '.........hhhh.', '..........cak.', '.ccccccccccaan', 'bcaaaaaaaaa.n.', 'b.aaaaaaaab...', 'k.baaaaabbb...'],
    legs: [['..ab....ab....', '..ab....ab....', '..kk....kk....'], ['..ab....ab....', '.a..b..a..b...', '.k..k..k..k...'], ['..ab....ab....', '...ab...ab....', '..k.k...kk....']],
    act: [['.cccccccc..h..', 'bcaaaaaaachhhh', 'b.aaaaaaab.ca.', 'k.baaaaabb.cak', '..ab....ab.aan', '..ab....ab..n.', '..kk....kk....'], ['.cccccccc.....', 'bcaaaaaaac.h..', '.baaaaaaabhhhh', '.kbaaaaabb.ca.', '..ab....ab.cak', '..ab....ab.aan', '..kk....kk..n.']],
    rest: [['.........h..h.', '.........hhhh.', '..........cak.', '.ccccccccccaan', 'bcaaaaaaaaa.n.', 'baaaaaaaaab...', 'kbbaabbbbkkb..']],
  },
  blackpig: {
    name: 'Black pig', land: 'olives', size: '1.5 metres long', does: 'roots under the trees', pace: 2.4, flock: [2, 6], likes: 'ground', lazy: 0.35, beat: 2.5,
    ink: { a: ['dusk', 0], b: ['ink', 0], c: ['dusk', 2], e: ['dusk', 1], n: ['skin', 2] },
    up: ['.ccccc.b..', 'baaaaaeeb.', '.aaaaaaeen', '.aaaaa....'],
    legs: [['.b...b....'], ['.b..b.....'], ['..b.b.....']],
    act: [['.ccccc....', 'baaaaacb..', '.aaaaaaeb.', '.aaaaa.een', '.b...b....'], ['.ccccc....', 'baaaaacb..', '.aaaaaaeb.', '.aaaaa.ee.', '.b...b..en']],
    rest: [['.ccccc.b..', 'baaaaaeeb.', '.bbaabbeen']],
  },
  goose: {
    name: 'Goose', land: 'olives', size: '80 centimetres tall', does: 'beats its wings and hisses', pace: 2.4, beat: 4, flock: [3, 8], likes: 'ground',
    ink: { a: ['white', 5], b: ['white', 3], o: ['fire', 1] },
    up: ['....ao', '....a.', '.aaaa.', '..ab..'],
    legs: [['..oo..'], ['.o.o..'], ['...o..']],
    act: [['b...a.', 'ab..ao', '.aaaa.', '..ab..', '..oo..'], ['....a.', '....ao', 'baaaa.', 'bbab..', '..oo..']],
    rest: [['...aao', '.aaab.', '.bbbb.']],
  },
  stork: {
    name: 'White stork', land: 'olives', size: '2 metres across the wings', does: 'throws back its head and claps its bill', pace: 2, beat: 5, plays: [0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0], flock: [1, 3], likes: 'ground', flies: 8, aloft: 0.4, high: 9,
    ink: { a: ['white', 5], b: ['white', 3], k: ['ink', 0], r: ['red', 2] },
    up: ['...arr', '...a..', '.aaa..', 'aabb..', 'kk....'],
    legs: [['..r...', '..r...'], ['.r.r..', 'r...r.'], ['..rr..', '..r.r.']],
    act: [['..rr..', '...a..', '.aaa..', 'aabb..', 'kk....', '..r...', '..r...'], ['.r....', '..ra..', '.aaa..', 'aabb..', 'kk....', '..r...', '..r...']],
    rest: [['......', '...ar.', '.aara.', 'aabb..', 'kk....', '..r...', '..r...']],
    fly: [['...kk....', '...kk....', '...ak....', '...aa....', '..aaa....', 'rbaaaaarr', '..aaa....', '...aa....', '...ak....', '...kk....', '...kk....'], ['.........', '...kk....', '...kk....', '...aa....', '..aaa....', 'rbaaaaarr', '..aaa....', '...aa....', '...kk....', '...kk....', '.........'], ['.........', '.........', '...kk....', '...ak....', '..aaa....', 'rbaaaaarr', '..aaa....', '...ak....', '...kk....', '.........', '.........']],
  },
  // ------------------------------------------------------------ the marsh
  horse: {
    name: 'Marsh horse', land: 'marsh', size: '1.4 metres at the shoulder', does: 'grazes', pace: 4.2, beat: 0.8, flock: [2, 5], likes: 'ground',
    ink: { a: ['white', 4], b: ['white', 2], c: ['white', 5], m: ['white', 3], k: ['iron', 1] },
    up: ['.........ma.', '........mcaa', '.......mca.k', '.......mca..', '.ccccccca...', 'mcaaaaaaa...', 'm.aaaaaab...'],
    legs: [['m.ab...ab...', '..ab...ab...', '..kk...kk...'], ['m.ab...ab...', '.a..b.a..b..', '.k..k.k...k.'], ['m.ab...ab...', '...ab..ab...', '..k.k..kk...']],
    act: [['.ccccccc....', 'mcaaaaaacm..', 'm.aaaaaabcm.', 'm.ab...ab.cm', '..ab...ab.aa', '..kk...kk..k'], ['.ccccccc....', 'mcaaaaaacm..', 'm.aaaaaabcm.', '.mab...ab.cm', '..ab...ab.ca', '..kk...kk.ka']],
    rest: [['.........m..', '........mca.', '.......mcaak', '.cccccccc..k', 'mcaaaaaaa...', 'm.aaaaaab...', 'm.ab...ab...', '..ab...ab...', '..k....kk...']],
  },
  buffalo: {
    name: 'Water buffalo', land: 'marsh', size: '1.5 metres at the shoulder', does: 'wallows in the mud', pace: 1.6, flock: [1, 4], likes: 'ground', lazy: 0.4, beat: 0.5,
    ink: { a: ['oldrock', 0], b: ['ink', 0], c: ['oldrock', 2], h: ['silt', 5], m: ['silt', 1], n: ['silt', 0] },
    up: ['.........h...h', '.........hh.hh', '.ccccccc..hhh.', 'caaaaaaaacaaa.', 'aaaaaaaaaaaaan', 'b.aaaaaaab.aa.', 'b.baaaabbb....'],
    legs: [['..ab...ab.....', '..ab...ab.....', '..bb...bb.....'], ['..ab...ab.....', '.a..b.a..b....', '.b..b.b...b...'], ['..ab...ab.....', '...ab..ab.....', '..b.b..bb.....']],
    act: [['.........h...h', '.........hh.hh', '..ccccc...hhh.', '.caaaaaa.caaa.', 'mmmaaammmmmaan', '.nmmmmnnmmmnm.'], ['.........h...h', '..ccccc..hh.hh', '.caaaaaa..hhh.', 'mmaaammmmcaaan', '.nmmmnnmmmmnm.']],
    rest: [['.........h...h', '.........hh.hh', '.ccccccc..hhh.', 'caaaaaaaacaaa.', 'aaaaaaaaaaaaan', 'baabbbbbaabb..']],
  },
  flamingo: {
    name: 'Flamingo', land: 'marsh', size: '1.4 metres tall', does: 'sifts the shallows, head under', pace: 1.3, beat: 1.5, flock: [6, 14], likes: 'water',
    ink: { a: ['pink', 0], b: ['red', 2], c: ['red', 4], w: ['blush', 1], k: ['ink', 0] },
    up: ['...cw.', '...c.k', '...c..', '.cwc..', 'bccc..'],
    legs: [['..a...', '..a...', '..a...'], ['.a.a..', '.a.a..', 'a...a.'], ['..aa..', '..aa..', '..a.a.']],
    act: [['.ccc..', 'bccwc.', '..a.c.', '..a.c.', '..a.kw'], ['.ccc..', 'bccwc.', '..a..c', '..a..c', '..a.kw']],
    rest: [['......', '......', '......', '.cwc..', 'bcwcc.', '..a...', '..a...', '..a...']],
    fly: [['..k.....', '..kb....', '..bb....', '..cc....', 'aawccccw', '..cc....', '..bb....', '..kb....', '..k.....'], ['........', '..kk....', '..bb....', '..cc....', 'aawccccw', '..cc....', '..bb....', '..kk....', '........'], ['........', '........', '..kb....', '..cc....', 'aawccccw', '..cc....', '..kb....', '........', '........']],
    flies: 8, aloft: 0.1, high: 7,
  },
  heron: {
    name: 'Grey heron', land: 'marsh', size: '95 centimetres tall', does: 'stands stock still, then strikes', pace: 1.4, beat: 1.2, plays: [0, 0, 0, 0, 0, 0, 0, 1], flock: [1, 2], likes: 'water', lazy: 0.3,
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
  desert: ['camel', 'ostrich', 'gazelle', 'jackal', 'falcon'],
  limestone: ['deer', 'vulture', 'goat', 'hare'],
  aegean: ['donkey', 'ibex', 'sheep', 'chukar'],
  olives: ['ox', 'stork', 'blackpig', 'goose'],
  marsh: ['buffalo', 'horse', 'flamingo', 'heron'],
};
/** All that go about ashore, beasts and people alike. */
export const KINDS = { ...BEASTS, ...FOLK };
/** All who may be seen on a kind of land: its beasts, its people, and the bathers. */
export const seenOn = (land) => [...FAUNA[land], ...PEOPLE[land], ...BATHERS];

// ---------------------------------------------------------------- the pictures
const pad = (rows) => { const w = Math.max(...rows.map((r) => r.length)); return rows.map((r) => r.padEnd(w, '.')); };
/** A picture with every letter of `sheds` left out of it, and any rows that leaves empty at the top. */
function without(rows, sheds = '') {
  const out = rows.map((r) => [...r].map((c) => (sheds.includes(c) ? '.' : c)).join(''));
  while (out.length && /^\.*$/.test(out[0])) out.shift();
  return out;
}
/** Someone running for it with their arms in the air: `rows` standing, with nothing in their hands, `mid` the column they stand on; `k` which of the two waves of the arms. */
function panic(rows, mid, k) {
  const out = pad(['.........', ...rows]).map((r) => [...r]), face = out.findIndex((r) => r[mid] === 'f' || r[mid - 1] === 'f');
  const put = (j, i) => { if (out[j]?.[i] === '.') out[j][i] = 'f'; };
  for (const s of [-1, 1]) for (const [j, i] of k ? [[-1, 3], [0, 3], [1, 2]] : [[0, 3], [1, 2]]) put(face + j, mid + s * i);
  return out.map((r) => r.join(''));
}
/** Someone up to `n` pixels in the sea, with the water breaking round them. */
function waded(rows, n, mid, k) {
  const out = rows.slice(0, rows.length - n), foam = [...'.'.repeat(rows[0].length)];
  for (let i = -3; i <= 3; i++) if (mid + i >= 0 && mid + i < foam.length) foam[mid + i] = (i + k) % 3 ? 'w' : 'v';
  return [...out, foam.join('')];
}
/** The pictures of a bather out of the sea (`ashore`), by how deep they stand: `feet` on the sand, `shin` and `waist`, each standing, walking and in a fright; and `change`. */
function bather({ ashore: { up, legs, flee }, mid, change }) {
  const on = legs.map((l) => [...up, ...l]), run = flee ?? [panic(on[1], mid, 1), panic(on[2], mid, 0)], out = { change };
  for (const [deep, n] of [['feet', 0], ['shin', 1], ['waist', 4]]) {
    const at = (rows, k) => (n ? waded(pad(rows), n, mid, k) : rows);
    Object.assign(out, { [`${deep}Stand`]: [at(on[0], 0)], [`${deep}Walk`]: [at(on[1], 0), at(on[2], 1)], [`${deep}Flee`]: run.map(at) });
  }
  return out;
}
/** Every picture of a kind, by what it's about: `stand`, `walk`, `act`, `rest`, `fly`, `flee`, and for one who's dropped what they had, `bare`: each a list of rows. */
export function framesOf(kind) {
  const { up, legs, act, rest, fly, swim, flee, mid, sheds, prop, drop, ashore, empty } = KINDS[kind];
  const whole = legs.map((l) => [...up, ...l]), bare = empty ? legs.map((l) => [...empty, ...l]) : whole.map((r) => without(r, sheds));
  const wet = ashore && bather(KINDS[kind]);
  return {
    ...wet, stand: [whole[0]], walk: swim ?? [whole[1], whole[2]], act, rest, ...(fly && { fly }),
    ...(flee ? { flee } : mid && { flee: [panic(bare[1], mid, 1), panic(bare[2], mid, 0)] }),
    ...(sheds && { bare }), ...(prop && { prop: [prop] }), ...(drop && { drop: [drop] }),
  };
}

/** A picture turned a quarter to the right, `n` times. */
const turned = (rows, n) => { let r = rows; for (let k = 0; k < n; k++) r = [...r[0]].map((_, i) => r.map((row) => row[i]).reverse().join('')); return r; };
/** A picture turned an eighth to the right: each pixel the one it came from, or if that's bare the likeliest beside it, so no wing is broken. */
function slanted(rows) {
  const w = rows[0].length, h = rows.length, n = Math.ceil((w + h) * Math.SQRT1_2) + 1, c = Math.SQRT1_2, out = [];
  for (let j = 0; j < n; j++) {
    let r = '';
    for (let i = 0; i < n; i++) {
      const x = i + 0.5 - n / 2, y = j + 0.5 - n / 2, n4 = {};
      for (const [dx, dy] of [[0, 0], [0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]]) {
        const u = Math.floor((x + dx) * c + (y + dy) * c + w / 2), v = Math.floor((y + dy) * c - (x + dx) * c + h / 2), ch = rows[v]?.[u] ?? '.';
        n4[ch] = (n4[ch] ?? 0) + (dx ? 1 : 1.5);
      }
      if ((n4['.'] ?? 0) > 3.6) r += '.';
      else { delete n4['.']; r += Object.entries(n4).sort((a, b) => b[1] - a[1])[0][0]; }
    }
    out.push(r);
  }
  const used = out.filter((r) => !/^\.*$/.test(r));
  return used.length ? out : rows;
}

let sheet = null;
onRelight(() => { sheet = null; });
/** One canvas of every kind's every picture, facing right and left (a bird on the wing, eight ways), and its shadow; and where each lies on it. */
function bakeFauna() {
  if (sheet && !wanting(sheet.cv)) return sheet;
  const at = {}, list = [];
  const add = (key, rows, ink, mid) => list.push((at[key] = { rows, ink, w: rows[0].length, h: rows.length, mid }));
  for (const [kind, b] of Object.entries(KINDS)) for (const [what, frames] of Object.entries(framesOf(kind))) frames.forEach((rows, f) => {
    const full = pad(rows), w = full[0].length;
    if (what === 'fly') {
      const slant = pad(slanted(full));
      for (let k = 0; k < 8; k++) {
        const r = turned(k % 2 ? slant : full, k >> 1);
        add(`${kind} ${what} ${f} ${k}`, r, b.ink, r[0].length / 2);
        add(`${kind} ${what} ${f} ${k} shade`, r, null, r[0].length / 2);
      }
      return;
    }
    // Every picture's middle is the standing one's, but what's no part of it: a towel, or a basket on the ground.
    const mid = what === 'prop' || what === 'drop' ? w / 2 : pad(b.up)[0].length / 2, flip = full.map((r) => [...r].reverse().join(''));
    [[full, mid], [flip, w - mid]].forEach(([r, m], way) => {
      add(`${kind} ${what} ${f} ${way}`, r, b.ink, m);
      if ((b.afloat && !what.startsWith('feet')) || (what === 'prop' && b.flat)) return; // (nothing to cast one, in the water or flat on the sand)
      // Its shadow is its own shape lying on the ground away from the sun: half as tall, and leaning.
      const lies = [];
      for (let j = 0; j < r.length; j += 2) lies.push('.'.repeat(Math.round(j * 0.35)) + r[r.length - 1 - j]);
      add(`${kind} ${what} ${f} ${way} shade`, pad(lies), null, m);
    });
  });
  const W = 512;
  let x = 0, y = 0, tall = 0;
  list.sort((a, b) => b.h - a.h);
  for (const s of list) { if (x + s.w > W) { x = 0; y += tall + 1; tall = 0; } Object.assign(s, { x, y }); x += s.w + 1; tall = Math.max(tall, s.h); }
  const H = y + tall, { cv, g: ctx } = paperOf(W, H), img = ctx.createImageData(W, H), px = new Uint32Array(img.data.buffer), dark = word(RAMPS.shade[0]);
  for (const s of list) s.rows.forEach((r, j) => [...r].forEach((ch, i) => {
    if (ch !== '.') px[(s.y + j) * W + s.x + i] = s.ink ? word(RAMPS[s.ink[ch][0]][s.ink[ch][1]]) : dark;
  }));
  ctx.putImageData(img, 0, 0);
  return (sheet = { cv, at });
}

/** Stamp one with its feet (or, on the wing, its middle) at (x, y), `d` screen pixels to a pixel of art, `hop` pixels of art off the ground. */
export function drawBeast(ctx, { kind, what = 'stand', f = 0, way = 0, hop = 0 }, x, y, d) {
  const { cv, at } = bakeFauna(), s = at[`${kind} ${what} ${f} ${way}`];
  ctx.drawImage(cv, s.x, s.y, s.w, s.h, Math.round(x - s.mid * d), Math.round(y - (what === 'fly' ? (s.h * d) / 2 : (s.h + hop) * d)), s.w * d, s.h * d);
}

/** Its shadow, to be multiplied over the ground: a flying bird's straight below it and off away from the sun by `high`. One in the water has none. */
export function shadeBeast(ctx, { kind, what = 'stand', f = 0, way = 0 }, x, y, d, high = 0) {
  const { cv, at } = bakeFauna(), s = at[`${kind} ${what} ${f} ${way} shade`];
  if (!s) return;
  const [dx, dy] = what === 'fly' ? [high * d, high * 1.4 * d - (s.h * d) / 2] : [0, -d];
  ctx.drawImage(cv, s.x, s.y, s.w, s.h, Math.round(x + dx - s.mid * d), Math.round(y + dy), s.w * d, s.h * d);
}

// ---------------------------------------------------------------- what they do
/** Seconds each spends at a thing, least and most. */
const SPELL = { stand: [1.5, 5], walk: [2.5, 7], act: [4, 11], rest: [9, 24], fly: [6, 16], flee: [3, 5.5] };
const STEP = 0.55;           // how far a leg's length carries it: steps a second for each unit a second, over the root of its size...
const QUICKEST = { walk: 2, flee: 3 }; // ...but never more pairs of steps a second than the eye can follow
/** How many flocks, of all kinds together, there are to a stretch of land 100 units square, by the map's Fauna, none to lots. */
export const FLOCKS = [0, 3, 5, 7.5, 10.5];
const APART = 7;             // places tried for each flock, the one furthest from the rest taken, so they lie all along the shore and not in a heap
const WARY = [14, 26];       // seconds after a fright before one goes back the way it came
const FAST = [6, 13];        // the slowest and the fastest any runs from a gun, units a second...
const PANIC = 2.6;           // ...at this many times its walk
const EAR = 0.7;             // seconds: the longest any takes to start up at the sound
const UNSEEN = 0.4;          // seconds between looks at one nobody can see
const pick = ([a, b], r) => a + (b - a) * r;
const SEAT = { land: ['land', 'shore'], shore: ['shore', 'land'], sand: ['shore'], water: ['water', 'wade', 'swim'], swim: ['swim'], ground: ['land'] };
const BEACH = ['shore', 'wet']; // where a frightened bather runs about
const DEEP = { wade: 'waist', edge: 'shin' }; // how a bather on their feet stands, by the ground
/** Units a second a bather in a fright makes through each kind of water, and over the sand. */
const DASH = { swim: 6, wade: 3.2, edge: 5 };
const LEG = [0.8, 2.2];      // seconds a bather runs one way before they think better of it
const ROAM = 13;             // units they keep within, of where they came out or where their towel is
const CHANGE = 0.55;         // seconds finding their feet, or getting back on the board

/**
 * All that go about on a piece of land, each going its own way. `ground(x, y)` says what lies at a point: 'land', 'shore' (the sand), 'water' (a pool
 * or creek), 'wade' and 'swim' (the sea's shallows, to a bird's knee and to a bather's neck, where no ship can come) or null where none may stand. `box` is the land they keep to and `area` how
 * much of it there is, in stretches 100 units square; `anywhere(likes)` a likely point of it for one who likes that, where the box is mostly sea or back country; `least` the fewest flocks of each kind; `streams(name)` a run of random numbers by its name. They keep near where their flock began, and take no notice of one another.
 */
export class Herd {
  #stocking;

  constructor(kinds, box, ground, much, { rand = Math.random, area = ((box.maxX - box.minX) * (box.maxY - box.minY)) / 1e4, anywhere = null, least = 0, streams = () => rand } = {}) {
    Object.assign(this, { ground, rand, box, anywhere, all: [] });
    this.#stocking = this.#stock(kinds, area, much, least, streams);
  }

  /** Put them ashore, for up to `ms` milliseconds; true once they're all there. */
  stock(ms = Infinity) {
    const t0 = performance.now();
    while (this.#stocking) {
      if (this.#stocking.next().done) this.#stocking = null;
      else if (performance.now() - t0 > ms) return false;
    }
    return true;
  }

  /**
   * Each flock, one at a time, the kinds taking turns (the `rare` ones seldom). Each draws from a run of numbers of its own, and
   * the more Fauna the further down the same list it goes: so a map with fewer has the very same flocks, only not so many.
   */
  *#stock(kinds, area, much, least, streams) {
    if (!much || !kinds.length) return;
    const deal = streams('deal'), homes = [], due = kinds.map((k) => ({ kind: k, rare: KINDS[k].rare ?? 1, owed: deal() * 0.9 })), all = Math.max(1, Math.round(area * FLOCKS[much]));
    const order = Array.from({ length: least }, () => kinds).flat();
    while (order.length < all) {
      for (const d of due) d.owed += d.rare;
      const next = due.reduce((a, b) => (b.owed > a.owed ? b : a));
      next.owed -= due.reduce((n, d) => n + d.rare, 0);
      order.push(next.kind);
    }
    for (const [k, kind] of order.entries()) {
      const b = KINDS[kind], rand = streams(`flock${k}`), herd = b.by && this.all.filter((a) => a.kind === b.by), beside = herd?.length ? herd[Math.floor(rand() * herd.length)].home : null;
      let home = beside && this.#spot({ minX: beside.x - 12, maxX: beside.x + 12, minY: beside.y - 8, maxY: beside.y + 8 }, b.likes, rand), far = -1;
      for (let c = home ? APART : 0; c < APART; c++) {
        const at = this.#spot(this.box, b.likes, rand), off = at ? Math.min(1e9, ...homes.map((h) => (h.x - at.x) ** 2 + (h.y - at.y) ** 2)) : -1;
        if (off > far && (!b.afloat || this.#landfall(at))) { far = off; home = at; } // (bathers only off a beach they can run for)
        yield;
      }
      yield;
      if (!home) continue;
      homes.push(home);
      const n = Math.max(1, Math.round(pick(b.flock, rand()) * (much < 2 ? 0.6 : 1)));
      for (let i = 0; i < n; i++) {
        const wide = 4 + n * 1.4, near = i && this.#spot({ minX: home.x - wide, maxX: home.x + wide, minY: home.y - wide * 0.7, maxY: home.y + wide * 0.7 }, b.likes, rand), p = near && (!b.afloat || this.#landfall(near)) ? near : home;
        const a = { kind, home: b.keeps ? p : home, x: p.x, y: p.y, dir: b.keeps || rand() < 0.5 ? 1 : -1, what: 'stand', t: 0, clock: rand() * 9, high: 0, angle: rand() * TAU, wary: 0, owed: rand() * UNSEEN };
        this.all.push(a);
        this.#next(a);
        a.t *= this.rand();
      }
    }
  }

  /** Whether one may stand at a point. */
  #may(likes, x, y, about = false) { return (about ? BEACH : SEAT[likes]).includes(this.ground(x, y)); }

  /** Somewhere in a box it may stand, in a few tries, on the ground it likes best if it can; or null. */
  #spot(box, likes, rand = this.rand) {
    for (let k = 0; k < 90; k++) {
      const at = box === this.box && this.anywhere?.(likes, rand), x = at ? at.x : pick([box.minX, box.maxX], rand()), y = at ? at.y : pick([box.minY, box.maxY], rand()), g = this.ground(x, y);
      if (k < 60 ? g === SEAT[likes][0] || (likes === 'water' && g === 'wade') : SEAT[likes].includes(g)) return { x, y };
    }
    return null;
  }

  /** What it does next. */
  #next(a) {
    const b = KINDS[a.kind], r = this.rand(), lazy = b.lazy ?? 0.15;
    if (a.left || a.landed || (b.keeps && Math.hypot(a.x - a.home.x, a.y - a.home.y) > 0.5)) { // back for what it dropped, to its towel or into the sea, once all's quiet
      if (a.wary > 0) this.#go(a, 'stand'); else { a.path = a.landed ? [a.landed, a.home] : [a.left ?? a.home]; this.#go(a, 'back'); }
    } else if (b.keeps) this.#go(a, r < lazy ? 'rest' : r < 0.9 ? 'act' : 'stand');
    else if (b.flies && (a.what === 'fly' ? this.rand() < b.aloft : this.rand() < b.aloft * 0.6)) this.#go(a, 'fly');
    else if (a.what === 'fly') this.#go(a, 'land');
    else if (r < lazy && a.what !== 'walk' && !(a.wary > 0)) this.#go(a, 'rest');
    else if (r < 0.55) this.#go(a, 'act');
    else if (r < 0.92) this.#go(a, 'walk');
    else this.#go(a, 'stand');
  }

  #go(a, what) {
    const b = KINDS[a.kind];
    a.what = what;
    if (what === 'act' && b.plays) a.clock = 0;
    a.t = pick(SPELL[what] ?? [30, 30], this.rand());
    if (what === 'fly') { const at = a.wary > 0 && a.away ? a.away : a.home; a.to ??= { x: at.x + (this.rand() - 0.5) * 60, y: at.y + (this.rand() - 0.5) * 44 }; }
    if (what === 'land') a.to = this.#spot({ minX: a.home.x - 14, maxX: a.home.x + 14, minY: a.home.y - 9, maxY: a.home.y + 9 }, b.likes) ?? { ...a.home };
    if (what === 'walk') {
      // Off across the screen, not steeply, back toward its flock's ground if it has strayed (and isn't still afraid to).
      const stray = !(a.wary > 0) && Math.hypot(a.x - a.home.x, a.y - a.home.y) > 13;
      for (let k = 0; k < 8; k++) {
        const right = stray && k < 4 ? a.home.x > a.x : this.rand() < 0.5, slope = stray && k < 4 ? Math.max(-1, Math.min(1, (a.home.y - a.y) / (Math.abs(a.home.x - a.x) + 0.1))) : (this.rand() - 0.5) * 1.1;
        this.#head(a, right ? 1 : -1, slope);
        if (this.#may(b.likes, a.x + a.vx * 3, a.y + a.vy * 3)) return;
      }
      a.what = 'stand';
    }
  }

  /** Face it across the screen by `dir`, going `slope` down it for each unit along. */
  #head(a, dir, slope) { const l = Math.hypot(1, slope); a.dir = dir; a.vx = dir / l; a.vy = slope / l; }

  /** Set one doing something, for as long as it likes. */
  order(a, what) {
    a.to = null;
    if (what === 'flee') this.#bolt(a, { x: a.x + a.dir * 9, y: a.y - 9 });
    else this.#go(a, what);
  }

  /** A gun goes off at (x, y), heard for `reach` units: all that hear it take fright, each in its own time. */
  startle(x, y, reach) {
    for (const a of this.all) {
      if (a.fright || Math.abs(a.x - x) > reach || Math.abs(a.y - y) > reach || Math.hypot(a.x - x, a.y - y) > reach) continue;
      if (a.what === 'ashore' || (a.what === 'flee' && a.t > 1.5)) continue; // (running already)
      a.fright = { x, y, in: this.rand() * EAR };
    }
  }

  /** Away from the sound: a bird takes wing, a tortoise draws in its head, and the rest run. */
  #bolt(a, { x, y }) {
    const b = KINDS[a.kind], far = Math.hypot(a.x - x, a.y - y) || 1, ux = (a.x - x) / far, uy = (a.y - y) / far;
    a.wary = pick(WARY, this.rand());
    a.from = { x, y };
    if (b.about) { // bathers lose their heads: they run about the sand for a while, and those in the sea make for it first
      a.panic = pick(b.about, this.rand());
      a.wary = a.panic + pick([2, 5], this.rand());
      if (b.afloat) {
        const to = BEACH.includes(a.wet) ? null : this.#landfall(a);
        if (to) { a.landed = to; a.path = [to]; this.#go(a, 'ashore'); return; }
        if (a.landed) { this.#scamper(a); return; }
        a.panic = 0; // (nowhere to come out: away through the water)
      }
    }
    if (b.flies) {
      a.away = { x: a.x + ux * 60, y: a.y + uy * 60 };
      if (a.what !== 'fly') a.angle = Math.atan2(uy, ux) + (this.rand() - 0.5);
      a.to = null;
      this.#go(a, 'fly');
      a.t = a.wary;
      return;
    }
    if (b.bolts === 0) { this.#go(a, 'rest'); return; }
    // Straight away from it if the ground lets it, else as near to that as it does; and never steeper than it can be drawn. With no way out, it cowers where it is.
    const straight = Math.atan2(uy, ux) + (this.rand() - 0.5) * 0.5;
    for (const turn of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
      const c = Math.cos(straight + turn), s = Math.sin(straight + turn), dir = c || a.dir;
      this.#head(a, dir > 0 ? 1 : -1, Math.max(-1.3, Math.min(1.3, s / (Math.abs(c) + 0.01))));
      if (!this.#may(b.likes, a.x + a.vx * 2.5, a.y + a.vy * 2.5)) continue;
      if (a.what !== 'flee') { if (b.sheds && !a.left) a.left = { x: a.x, y: a.y }; }
      const { vx, vy, dir: way } = a;
      this.#go(a, 'flee');
      Object.assign(a, { vx, vy, dir: way });
      return;
    }
    this.#go(a, 'stand');
  }

  /** The nearest sand a bather can come out on, straight from where they are; or null. */
  #landfall(a) {
    let best = null, near = 90;
    for (let k = 0; k < 32; k++) {
      const c = Math.cos((k / 32) * TAU), s = Math.sin((k / 32) * TAU);
      for (let r = 1; r < near; r += 1) {
        const g = this.ground(a.x + c * r, a.y + s * r);
        if (!g || g === 'land' || g === 'water') break;
        if (g !== 'shore') continue;
        const up = r + 3, on = this.ground(a.x + c * up, a.y + s * up) === 'shore' ? up : r + 0.5;
        near = r; best = { x: a.x + c * on, y: a.y + s * on };
      }
    }
    return best;
  }

  /** Off across the sand, any way at all, but never far from where they came out or left their things. */
  #scamper(a) {
    const at = a.landed ?? a.home, stray = Math.hypot(a.x - at.x, a.y - at.y) > ROAM;
    for (let k = 0; k < 14; k++) {
      const right = stray && k < 5 ? at.x > a.x : this.rand() < 0.35 ? a.dir > 0 : a.dir < 0, slope = stray && k < 5 ? Math.max(-1.2, Math.min(1.2, (at.y - a.y) / (Math.abs(at.x - a.x) + 0.1))) : (this.rand() - 0.5) * 2.2;
      this.#head(a, right ? 1 : -1, slope);
      if (!BEACH.includes(this.ground(a.x + a.vx * 2.5, a.y + a.vy * 2.5))) continue;
      a.what = 'flee'; a.t = pick(LEG, this.rand());
      return;
    }
    a.what = 'stand'; a.t = 0.4;
  }

  /** On by `dt` seconds. Those out of `sight(a)` are looked at only now and then, and moved on by all the time that's gone. */
  step(dt, sight = null) {
    for (const a of this.all) {
      a.owed += dt;
      if (sight && a.owed < UNSEEN && !sight(a)) continue;
      this.#on(a, a.owed);
      a.owed = 0;
    }
  }

  #on(a, dt) {
    const b = KINDS[a.kind];
    a.clock += dt; a.t -= dt;
    if (a.wary > 0) a.wary -= dt;
    if (a.fright && (a.fright.in -= dt) <= 0) { const f = a.fright; a.fright = null; this.#bolt(a, f); }
    if (a.panic > 0) a.panic -= dt;
    if (b.afloat) {
      const wet = this.ground(a.x, a.y) ?? a.wet ?? 'swim', deep = (g) => g === 'swim';
      if (a.wet && deep(wet) !== deep(a.wet)) a.hold = CHANGE;
      a.wet = wet;
      if (a.hold > 0) { a.hold -= dt; a.t += dt; return; }
    }
    if (a.what === 'walk' || a.what === 'flee' || a.what === 'back' || a.what === 'ashore') {
      const v = this.#speed(a) * dt, about = a.panic > 0;
      if (a.what === 'back' || a.what === 'ashore') {
        const to = a.path[0], dx = to.x - a.x, dy = to.y - a.y, far = Math.hypot(dx, dy);
        a.t = 9;
        if (far > v + 0.2) { if (Math.abs(dx) > 0.3) a.dir = dx > 0 ? 1 : -1; a.x += (dx / far) * v; a.y += (dy / far) * v; } // (by the way it went, near enough)
        else {
          a.x = to.x; a.y = to.y; a.path.shift();
          if (a.what === 'ashore') this.#scamper(a);
          else if (!a.path.length) { a.left = null; a.landed = null; a.t = 0; if (b.keeps) a.dir = 1; }
        }
      } else {
        const x = a.x + a.vx * v, y = a.y + a.vy * v;
        if (this.#may(b.likes, x, y, about) && this.#may(b.likes, x + a.vx * 1.2, y + a.vy * 1.2, about)) { a.x = x; a.y = y; }
        else if (about) this.#scamper(a);
        else if (a.what === 'walk' || a.t < 0.6) a.t = 0;
        else { // Brought up short as it runs: aside, by whichever open way takes it furthest from the sound.
          const was = Math.atan2(a.vy, a.vx);
          let best = null, far = 0;
          for (const q of [0.7, -0.7, 1.4, -1.4, 2.2, -2.2]) {
            this.#head(a, Math.cos(was + q) < 0 ? -1 : 1, Math.max(-1.3, Math.min(1.3, Math.sin(was + q) / (Math.abs(Math.cos(was + q)) + 0.01))));
            const nx = a.x + a.vx * 2, ny = a.y + a.vy * 2, off = Math.hypot(nx - a.from.x, ny - a.from.y);
            if (off > far && this.#may(b.likes, nx, ny)) { far = off; best = [a.vx, a.vy, a.dir]; }
          }
          if (best) [a.vx, a.vy, a.dir] = best; else a.t = 0;
        }
      }
    } else if (a.what === 'fly' || a.what === 'land') {
      // It wheels toward where it's bound, up to its height or down as it comes in.
      const dx = a.to.x - a.x, dy = a.to.y - a.y, far = Math.hypot(dx, dy), aim = Math.atan2(dy, dx), top = b.high ?? 5, hurry = a.wary > 0 ? 1.4 : 1;
      const turn = Math.atan2(Math.sin(aim - a.angle), Math.cos(aim - a.angle)), slow = a.what === 'land' && far < 8 ? 0.35 + far / 12 : hurry;
      a.angle += Math.max(-1.1 * dt, Math.min(1.1 * dt, turn)) * (slow < 1 ? 4 : hurry);
      a.x += Math.cos(a.angle) * b.flies * slow * dt; a.y += Math.sin(a.angle) * b.flies * slow * dt;
      const want = a.what === 'land' ? Math.min(top, far * 0.8) : top;
      a.high += Math.max(-5 * dt, Math.min(4 * hurry * dt, want - a.high));
      if (Math.abs(Math.cos(a.angle)) > 0.2) a.dir = Math.cos(a.angle) > 0 ? 1 : -1;
      if (far < (a.what === 'land' ? 0.7 + b.flies * 0.3 * dt : 6)) { if (a.what === 'land') { a.x = a.to.x; a.y = a.to.y; a.t = 0; a.high = 0; } a.to = null; if (a.what === 'fly' && a.t > 0) { const t = a.t; this.#go(a, 'fly'); a.t = t; } }
      if (a.what === 'land' && a.t > 0) return;
    }
    if (a.t <= 0) { if (a.what !== 'land') a.to = null; if (a.what === 'land' && a.high > 0) { a.t = 30; return; } if (a.what === 'flee' && a.panic > 0) this.#scamper(a); else if (a.what === 'flee') this.#go(a, 'stand'); else this.#next(a); }
  }

  /** How fast it goes on foot, units a second. */
  #speed(a) { return speedOf(a); }
}

/** How fast one goes on foot at what it's about, units a second. */
function speedOf({ kind, what, wet }) {
  const b = KINDS[kind];
  if (b.afloat && DASH[wet] && (what === 'flee' || what === 'ashore')) return DASH[wet];
  return what === 'flee' || what === 'ashore' ? b.bolts ?? Math.max(FAST[0], Math.min(FAST[1], b.pace * PANIC)) : b.pace;
}

const MOVING = new Set(['walk', 'flee', 'back', 'ashore']);
/** Which of its pictures one shows now (`drawBeast`). */
export function poseOf(a) {
  const b = KINDS[a.kind], { kind } = a, way = a.dir > 0 ? 0 : 1;
  if (a.what === 'fly' || a.what === 'land') {
    const q = ((Math.round(a.angle / (TAU / 8)) % 8) + 8) % 8, big = b.high > 8, beat = a.clock * (big ? 5 : 11);
    const flap = !big || a.what === 'land' || a.wary > 0 || a.clock % 7 < 1.6; // (a soarer beats its wings only now and then, unless it's afraid)
    return { kind, what: 'fly', f: flap ? [0, 1, 2, 1][Math.floor(beat) % 4] : 0, way: q };
  }
  if (a.hold > 0) return { kind, what: 'change', f: 0, way };
  const afoot = b.afloat && a.wet && a.wet !== 'swim';
  if (afoot && !MOVING.has(a.what)) return { kind, what: `${DEEP[a.wet] ?? 'feet'}Stand`, f: 0, way };
  if (MOVING.has(a.what)) {
    const fleeing = a.what === 'flee' || a.what === 'ashore', size = 6 / Math.sqrt(b.up[0].length * (b.up.length + 2)), beat = Math.floor(a.clock * Math.min(fleeing ? QUICKEST.flee : QUICKEST.walk, speedOf(a) * STEP * size) * 4);
    if (afoot) return { kind, what: `${DEEP[a.wet] ?? 'feet'}${fleeing ? 'Flee' : 'Walk'}`, f: (beat >> 1) % 2, way };
    if (b.swim) return { kind, what: fleeing ? 'flee' : 'walk', f: (beat >> 1) % 2, way };
    if (fleeing && b.mid) return { kind, what: 'flee', f: (beat >> 1) % 2, way };
    // Each step, and its legs together between; a hare is off the ground at every bound.
    const step = beat % 2 === 0, f = (beat >> 1) % 2;
    if (a.left) return { kind, what: 'bare', f: step ? 1 + f : 0, way };
    return { kind, what: step ? 'walk' : 'stand', f: step ? f : 0, way, hop: b.hops && step ? 1 : 0 };
  }
  if (a.what === 'act') { const n = Math.floor(a.clock * (b.beat ?? 1.4)); return { kind, what: 'act', f: b.plays ? b.plays[n % b.plays.length] : n % b.act.length, way }; }
  return a.left && a.what === 'stand' ? { kind, what: 'bare', f: 0, way } : { kind, what: a.what, f: 0, way };
}

/** What stands or lies by one that's no part of it: { pose, x, y }, a list; its towel or castle, and what it dropped as it ran. */
export function thingsOf(a) {
  const b = KINDS[a.kind], out = [];
  if (b.prop) out.push({ pose: { kind: a.kind, what: 'prop' }, x: a.home.x + b.aside / ART_UNIT, y: a.home.y + (b.aside < 0 ? 1 / ART_UNIT : 0), under: b.aside < 0 });
  if (a.left && b.drop) out.push({ pose: { kind: a.kind, what: 'drop' }, x: a.left.x, y: a.left.y });
  return out;
}
