// The people of a port's town, about its lanes, its castle yard and its mole, so it doesn't look deserted: drawn as all the folk ashore are (folk.js: the same letters, scale and pictures), and like them
// only for show. But they don't wander over open ground, as those do: each picks somewhere further along the lanes, walks there by the way
// they run, stops about its business, and now and then goes in at a door and comes out again. At the sound of a gun those near it run indoors, dropping what they carry, and their streets are
// empty till it's been quiet a while; then they come out for it. `Ashore` (ashore.js) has them put about the town once it's painted.
import { ART_UNIT as U } from './pixels.js';
import { KINDS, drawBeast, poseOf, shadeBeast, thingsOf } from './fauna.js';
import { CELL, DOOR, LANE, QUAY, RISE, YARD } from './townArt.js';

/**
 * `where` is the ground each keeps to, and `share` how many of a hundred they are. What one carries and drops as he runs is told as it is of the folk ashore (`sheds`, `drop`); `empty` is how he stands without it,
 * if it's not as he stood under it.
 */
export const TOWNSFOLK = {
  merchant: {
    name: 'Merchant', where: [LANE, DOOR, QUAY], share: 24, does: 'haggles with his hands', pace: 1.8, beat: 1.6, plays: [0, 1, 0, 0, 1, 1, 0], mid: 3,
    ink: { r: ['red', 2], t: ['white', 5], f: ['skin', 1], a: ['hair', 0], k: ['blue', 2], K: ['blue', 1], g: ['gold', 3], s: ['red', 1] },
    up: ['..rr...', '.tttt..', '..fff..', '..kaa..', '.Kkgkk.', '.Kkgkf.', '.Kkgk..'],
    legs: [['.Kkgk..', '..ss...'], ['.Kkgkk.', '.s...s.'], ['.Kkgk..', '..s.s..']],
    act: [['..rr...', '.tttt..', '..fff..', '..kaa..', '.Kkgkkf', '.Kkgk..', '.Kkgk..', '.Kkgk..', '..ss...'], ['..rr...', '.tttt..', '..fff.f', '..kaak.', '.Kkgk..', '.Kkgk..', '.Kkgk..', '.Kkgk..', '..ss...']],
    rest: [['..rr...', '.tttt..', '..fff..', '..kaa..', '.Kkgkf.', 'KKkgkks']],
  },
  marketer: {
    name: 'Woman from market', where: [LANE, DOOR], share: 24, does: 'steadies her basket of oranges', pace: 1.7, beat: 0.8, plays: [0, 0, 1, 1, 1], mid: 3, sheds: 'ob', drop: ['.....o.', 'bb..o..', 'bbbo..o'],
    ink: { o: ['fire', 2], b: ['wood', 3], w: ['white', 5], W: ['white', 3], f: ['skin', 1], k: ['red', 1] },
    up: ['..ooo..', '.bbbbb.', '..www..', '.Wwff..', '.Wwww..', '.Wwwww.', '.WwWww.'],
    legs: [['.WwWww.', '..kk...'], ['WWwWww.', '.k...k.'], ['.WwWww.', '..k.k..']],
    act: [['..ooo..', '.bbbbb.', '..www.f', '.Wwffw.', '.Wwww..', '.Wwww..', '.WwWww.', '.WwWww.', '..kk...'], ['..ooo..', '.bbbbb.', '..www..', '.Wwff..', '.Wwwwf.', '.Wwwww.', '.WwWww.', '.WwWww.', '..kk...']],
    rest: [['..www..', '.Wwff..', '.Wwww..', '.WwWwwo', 'WWwWbbb']],
  },
  porter: {
    name: 'Porter', where: [LANE, DOOR, QUAY], share: 16, does: 'puts down his bale and mops his brow', pace: 1.5, beat: 0.7, plays: [0, 1, 1, 0, 0], mid: 5, sheds: 'Bc', drop: ['BcBB', 'BcBB', 'cccc', 'BcBB'],
    ink: { B: ['wheat', 3], c: ['wheat', 1], h: ['red', 2], f: ['skin', 1], s: ['tan', 3], t: ['white', 4], k: ['skin', 0] },
    up: ['.BBcB....', 'BBBcBB...', 'cccccchh.', 'BBBcBBff.', '.BBcsssf.', '...sss...'],
    legs: [['...ttt...', '...kk....'], ['...ttt...', '..k...k..'], ['...ttt...', '...k.k...']],
    empty: ['....hh...', '....fff..', '...sss...', '...sssf..', '...sss...'],
    flee: [['..f.hh.f.', '..f.fffs.', '...ssss..', '....sss..', '...sss...', '...ttt...', '..k...k..'], ['....hh...', '..f.fff.f', '...ssss..', '....sss..', '...sss...', '...ttt...', '...k.k...']],
    act: [['....hh...', '....fff..', '...sss...', '...sssf..', 'BcB.sss..', 'BcBB.tt..', 'cccc.tt..', 'BcBB.kk..'], ['....hhf..', '....fff..', '...sss...', '...sss...', 'BcB.sss..', 'BcBB.tt..', 'cccc.tt..', 'BcBB.kk..']],
    rest: [['....hh...', 'BcB.ff...', 'BcBBsss..', 'ccccssf..', 'BcBBtttk.']],
  },
  waterseller: {
    name: 'Water seller', where: [LANE, DOOR, QUAY, YARD], share: 10, does: 'pours a cup from his goatskin', pace: 1.8, beat: 0.8, mid: 4,
    ink: { h: ['red', 2], f: ['skin', 0], s: ['green', 2], S: ['green', 1], g: ['wood', 1], G: ['wood', 0], b: ['gold', 3], w: ['foam', 2], t: ['white', 4], k: ['skin', 0] },
    up: ['...hh...', '...fff..', '.ggsss..', 'gggGsss.', 'GggGsfb.', '.GGsss..'],
    legs: [['...ttt..', '...kk...'], ['...ttt..', '..k...k.'], ['...ttt..', '...k.k..']],
    act: [['...hh...', '...fff..', '.ggsss..', 'gggGssgf', 'GggGs.w.', '.GGsssb.', '...ttt..', '...kk...'], ['...hh...', '...fff..', '.ggsssfb', 'gggGsss.', 'GggGs...', '.GGsss..', '...ttt..', '...kk...']],
    rest: [['...hh...', '.ggfff..', 'gggsss..', 'GggSsfb.', '.GGtttk.']],
  },
  child: {
    name: 'Child', where: [LANE, DOOR, YARD], share: 16, does: 'throws up a ball and catches it', pace: 4, beat: 3, plays: [0, 1, 2, 1], mid: 2, sheds: 'o', drop: ['o'],
    ink: { h: ['red', 3], f: ['skin', 1], s: ['gold', 3], S: ['gold', 1], k: ['skin', 0], o: ['white', 5] },
    up: ['.hh..', '.ff..', '.sss.', '.sSfo'],
    legs: [['.sS..', '.kk..'], ['.sss.', 'k..k.'], ['.sS..', '.k.k.']],
    act: [['.....', '.....', '.hh..', '.ff..', '.ssfo', '.sSs.', '.sS..', '.kk..'], ['.....', '....o', '.hh..', '.ff.f', '.sss.', '.sSs.', '.sS..', '.kk..'], ['....o', '.....', '.hh..', '.ff.f', '.sss.', '.sSs.', '.sS..', '.kk..']],
    rest: [['.hh...', '.ff...', '.sss..', '.sSkko']],
  },
  'laden donkey': { // (not `donkey`, which is the one on an Aegean hillside: they're all in the one list)
    name: 'Boy and his laden donkey', where: [LANE, QUAY], share: 10, does: 'gets it to go on', pace: 1.6, beat: 1.5, plays: [0, 0, 1, 0, 1, 1], mid: 2,
    ink: { h: ['red', 2], f: ['skin', 1], s: ['white', 4], k: ['skin', 0], d: ['schist', 2], D: ['schist', 1], n: ['white', 5], p: ['tan', 3], P: ['tan', 1], g: ['turf', 4], l: ['schist', 0] },
    up: ['.............D.D', '....gggggg...dd.', '.hh.pPpPpP..dddn', '.ff.PpPpPp.dd...', '.sssdpPpPdddd...', '.ssf.dddddddd...', '.sss.dd...dd....'],
    legs: [['..k..l.l..l.l...'], ['.k.k.l..l.l..l..'], ['..kk..ll...ll...']],
    act: [['.............D.D', '....gggggg...dd.', '.hh.pPpPpP..dddn', '.ff.PpPpPp.dd...', '.sssfpPpPdddd...', '.ss..dddddddd...', '.sss.dd...dd....', '..k..l.l..l.l...'], ['.............DD.', '....gggggg...dd.', '.hhfpPpPpP..dddn', '.ffsPpPpPp.dd...', '.ss.dpPpPdddd...', '.ss..dddddddd...', '.sss.dd...dd....', '..k..l.l..l.l...']],
    // (He hangs on behind with his arms up as it bolts with its ears laid back: at full stretch, then with its legs gathered under it.)
    flee: [['....gggggg......', 'fhhfpPpPpP.DD...', '.ff.PpPpPp..dddd', '.ssspPpPpP.ddddn', '.sssdpPpPdddd...', '.sssddddddddd...', '...kldd....dd...', '..k.l........l..'], ['...........DD...', 'fhhfgggggg..dddd', '.ff.pPpPpP.ddddn', '.sssPpPpPpddd...', '.sssdpPpPddd....', '.sssddddddddd...', '.ss..ddd.ddd....', '..kk..ll.ll.....']],
    rest: [['....gggggg......', '....pPpPpP...D.D', '.hh.PpPpPp...dd.', '.ff.dpPpPd..dddn', '.ssf.dddddddd...', '.sss.dd...dd....', '..k..l.l..l.l...']],
  },
  sentry: {
    name: 'Sentry', where: [YARD, QUAY], share: 100, does: 'shoulders his musket', pace: 1.7, beat: 0.35,
    ink: { t: ['white', 5], T: ['white', 3], f: ['skin', 2], a: ['hair', 0], r: ['red', 2], R: ['red', 1], g: ['gold', 3], b: ['blue', 1], k: ['gold', 2], m: ['iron', 4], w: ['wood', 1] },
    up: ['..tt..m', '.Ttt..m', '.Tfff.m', '..raa.w', '.Rrrrfw', '.Rggg.w', '.Rrrr..'],
    legs: [['..bbb..', '..kk...'], ['..bbb..', '.k...k.'], ['..bbb..', '..k.k..']],
    act: [['..tt...', '.Ttt..m', '.Tfffm.', '..raw..', '.Rrwf..', '.Rggg..', '.Rrrr..', '..bbb..', '..kk...'], ['..tt..m', '.Ttt..m', '.Tfff.m', '..raa.w', '.Rrrrfw', '.Rggg.w', '.Rrrr..', '..bbb..', '..kk...']],
    rest: [['..tt..m', '.Ttt..m', '.Tfff.m', '..raa.w', '.Rrrrfw', '.Rggg.w', '.Rrrr..', '..bbb..', '..kk...']],
  },
};
/** The people of Malta, dressed as Christian Europe was in the 1760s: cocked hats, coats and breeches; a Knight in his black habit with the white cross; and the women in the faldetta, their hooded cloak, black for most and white for a lady. */
export const MALTESE = {
  'maltese gentleman': {
    name: 'Gentleman', where: [LANE, DOOR, QUAY], share: 18, does: 'sweeps off his hat, and stands talking', pace: 1.8, beat: 1.1, plays: [0, 2, 1, 2, 1, 1, 2, 1, 2, 2, 1, 2], mid: 3,
    ink: { h: ['ink', 0], g: ['gold', 2], w: ['white', 4], f: ['skin', 3], c: ['tan', 2], C: ['tan', 1], v: ['canvas', 3], b: ['canvas', 1], s: ['white', 5], k: ['ink', 0] },
    up: ['..hhh..', '.hhghh.', '..wfw..', '..fff..', '.ccvcC.', '.ccvcf.', '.ccvcC.'],
    legs: [['.cbbbC.', '..s.s..', '..k.k..'], ['.cbbbC.', '.s...s.', '.k...k.'], ['.cbbbC.', '..ss...', '..k.k..']],
    act: [['.......', '..www..', '..wfw..', '..fff.h', '.ccvchg', '.ccvcfh', '.ccvcC.', '.cbbbC.', '..s.s..', '..k.k..'], ['..hhh..', '.hhghh.', '..wfw..', '..fff..', '.ccvcCf', '.ccvcc.', '.ccvcC.', '.cbbbC.', '..s.s..', '..k.k..'], ['..hhh..', '.hhghh.', '..wfw..', '..fff..', '.ccvcC.', '.ccvcf.', '.ccvcC.', '.cbbbC.', '..s.s..', '..k.k..']],
    flee: [['..hhhf.', '.hhghhc', '..wfwc.', '..fffc.', '.ccvcC.', 'fccvcC.', '.ccvcC.', '.cbbbC.', '.s...s.', '.k...k.'], ['..hhhf.', '.hhghhc', '..wfwc.', '..fffc.', '.ccvcC.', '.fcvcC.', '.ccvcC.', '.cbbbC.', '..ss...', '..k.k..']], // (a hand to his hat)
    rest: [['..hhh..', '.hhghh.', '..wfw..', '..fff..', '.ccvcC.', '.ccvcf.', '.cbbbss', '......k']],
  },
  'maltese knight': {
    name: 'Knight of the Order', where: [LANE, DOOR, QUAY], share: 10, does: 'leans on his sword to look about him', pace: 1.7, beat: 0.5, plays: [0, 0, 1, 1, 0], mid: 3,
    ink: { h: ['ink', 0], g: ['white', 5], w: ['white', 4], f: ['skin', 3], c: ['ink', 0], C: ['ink', 1], x: ['white', 5], m: ['iron', 4], s: ['white', 4], k: ['ink', 0] },
    up: ['..hhh..', '.hhhhg.', '..wfw..', '..fff..', '.CcxcC.', '.CxxxC.', 'mCcxcC.', 'mCcccC.'],
    legs: [['.CcccC.', '..k.k..'], ['CCcccC.', '.k...k.'], ['.CcccC.', '..kk...']],
    act: [['..hhh..', '.hhhhg.', '..wfw..', '..fff..', '.CcxcC.', '.CxxxCf', '.CcxcCm', '.CcccCm', '.CcccCm', '..k.k.m'], ['..hhh..', '.hhhhg.', '..fff..', '..fff..', '.CcxcC.', '.CxxxCf', '.CcxcCm', '.CcccCm', '.CcccCm', '..k.k.m']],
    rest: [['..hhh..', '.hhhhg.', '..wfw..', '..fff..', '.CcxcC.', '.CxffC.', 'mCcxcC.', 'mCcccC.', '.CcccC.', '..k.k..']],
    flee: [['......m', '..hhh.m', '.hhhhgm', '..wfw.f', '..fffC.', 'CCcxcC.', 'CCxxxC.', 'CCcxcC.', 'C.cccC.', '..ccc..', '.k...k.'], ['......m', '..hhh.m', '.hhhhgm', '..wfw.f', '..fffC.', '.CcxcC.', 'CCxxxC.', 'CCcxcC.', 'CCcccC.', '..ccc..', '..kk...']], // (for the walls, sword in hand and his habit flying)
  },
  'maltese woman': {
    name: 'Woman of the town', where: [LANE, DOOR], share: 18, does: 'shifts her basket to the other arm', pace: 1.7, beat: 0.6, plays: [0, 0, 0, 1, 1, 1, 1], mid: 3, sheds: 'ob', drop: ['.....o.', 'bb..o..', 'bbbo..o'],
    ink: { h: ['ink', 0], H: ['ink', 1], f: ['skin', 2], w: ['white', 5], r: ['blue', 2], R: ['blue', 1], o: ['fire', 2], b: ['wood', 3], k: ['wood', 0] },
    up: ['..hhh..', '.hhfhH.', '.hfffH.', '.hhwhH.', '.hwwfoo', '.hrrHbb', '.hrrrH.'],
    legs: [['.rrRrr.', '..k.k..'], ['.rrRrr.', '.k...k.'], ['.rrRrr.', '..kk...']],
    act: [['..hhh..', '.hhfhH.', '.hfffH.', '.hhwhH.', 'oofwwH.', 'bbrrrH.', '.hrrrH.', '.rrRrr.', '..k.k..'], ['..hhh..', '.hhfhH.', '.hfffH.', '.hhwhH.', '.hwwfoo', '.hrrHbb', '.hrrrH.', '.rrRrr.', '..k.k..']],
    rest: [['..hhh..', '.hhfhH.', '.hfffH.', '.hwwwH.', '.hrrrHo', 'rrRrrbb']],
  },
  'maltese lady': {
    name: 'Lady', where: [LANE, DOOR], share: 10, does: 'opens her fan', pace: 1.4, beat: 3, plays: [1, 1, 0, 1, 0, 1, 1, 1, 1], mid: 3,
    ink: { h: ['white', 5], H: ['white', 3], a: ['hair', 0], f: ['skin', 4], g: ['red', 2], G: ['red', 1], p: ['gold', 2], k: ['ink', 0] },
    up: ['..hhh..', '.hhaaH.', '.hhffH.', '.hhffH.', '.hgggH.', '.hggfH.', '.hgggH.'],
    legs: [['.gGgGg.', 'ggGgGgg'], ['ggGgGg.', 'ggGgGgg'], ['.gGgGgg', 'ggGgGgg']],
    act: [['..hhh..', '.hhaaH.', '.hhffH.', '.hhff.p', '.hgggfp', '.hgggHp', '.hgggH.', '.gGgGg.', 'ggGgGgg'], ['..hhh..', '.hhaaH.', '.hhffHp', '.hhffpp', '.hgggfp', '.hgggH.', '.hgggH.', '.gGgGg.', 'ggGgGgg']],
    rest: [['..hhh..', '.hhaaH.', '.hhffH.', '.hhffH.', '.hgggH.', '.hggfH.', '.hgggH.', '.gGgGg.', 'ggGgGgg']],
    flee: [['..hhh..', 'hhhaaH.', 'h.hffH.', '.hhffH.', '.hgggH.', '.fgggf.', 'gGgGgGg', '.gGgGg.', '.k...k.'], ['..hhh..', '.hhaaH.', 'hhhffH.', 'h.hffH.', '.hgggH.', '.fgggf.', 'gGgGgGg', '.gGgGg.', '..kk...']], // (her skirts caught up in both hands)
  },
  'maltese friar': {
    name: 'Friar', where: [LANE, DOOR], share: 8, does: 'tells his beads', pace: 1.5, beat: 0.8, plays: [0, 1, 1, 0, 0, 1], mid: 3,
    ink: { a: ['hair', 0], t: ['skin', 3], f: ['skin', 3], b: ['wood', 1], B: ['wood', 0], w: ['white', 4], k: ['skin', 2] },
    up: ['..ttt..', '..afa..', '..fff..', '.bbBbb.', '.bbbbB.', '.bfwfB.', '.bbwbB.'],
    legs: [['.bbwbB.', '..k.k..'], ['.bbwbB.', '.k...k.'], ['.bbwbB.', '..kk...']],
    act: [['..ttt..', '..afa..', '..fff..', '.bbBbb.', '.bbbbB.', '.bfwfB.', '.bbwbB.', '.bbwbB.', '..k.k..'], ['..ttt..', '..afa..', '..fff..', '.bbBbb.', '.bbffB.', '.bbwbB.', '.bbwbB.', '.bbwbB.', '..k.k..']],
    rest: [['..ttt..', '..afa..', '..fff..', '.bbBbb.', '.bfwfB.', '.bbwbB.', 'bbbwbBk']],
    flee: [['..ttt..', '..afa..', '..fff..', '.bbBbb.', '.bbbbB.', '.fbwbf.', '.bbwbB.', '..k.k..', '.k...k.'], ['..ttt..', '..afa..', '..fff..', '.bbBbb.', '.bbbbB.', '.fbwbf.', '.bbwbB.', '..kk...', '..k.k..']], // (his habit hitched up to his knees)
  },
  'maltese porter': { ...TOWNSFOLK.porter, ink: { ...TOWNSFOLK.porter.ink, f: ['skin', 2], s: ['white', 4], t: ['blue', 1] } },
  'maltese child': { ...TOWNSFOLK.child, ink: { ...TOWNSFOLK.child.ink, h: ['hair', 0], f: ['skin', 3], s: ['white', 5], S: ['tan', 2] } },
  'maltese donkey': { ...TOWNSFOLK['laden donkey'], name: 'Boy and his donkey, laden with greens', ink: { ...TOWNSFOLK['laden donkey'].ink, h: ['wood', 4], f: ['skin', 2], p: ['wheat', 3], P: ['wheat', 1] } },
  'maltese sentry': {
    name: 'Grenadier', where: [YARD, QUAY], share: 100, does: 'shoulders his musket', pace: 1.7, beat: 0.35,
    ink: { h: ['ink', 0], g: ['white', 5], f: ['skin', 3], c: ['white', 5], C: ['white', 3], r: ['red', 1], b: ['white', 4], k: ['ink', 0], m: ['iron', 4], W: ['wood', 1] },
    up: ['..hhh.m', '.hhghhm', '..fff.m', '.rcccrm', '.ccrcfW', '.ccrcCW', '.rcrcr.'],
    legs: [['..bbb..', '..k.k..'], ['..bbb..', '.k...k.'], ['..bbb..', '..kk...']],
    act: [['..hhh..', '.hhghh.', '..fff.m', '.rcccm.', '.ccWf..', '.cWrcC.', '.rcrcr.', '..bbb..', '..k.k..'], ['..hhh.m', '.hhghhm', '..fff.m', '.rcccrm', '.ccrcfW', '.ccrcCW', '.rcrcr.', '..bbb..', '..k.k..']],
    rest: [['..hhh.m', '.hhghhm', '..fff.m', '.rcccrm', '.ccrcfW', '.ccrcCW', '.rcrcr.', '..bbb..', '..k.k..']],
  },
};
/** The people of Gibraltar about 1798: more soldiers and sailors than anybody else, officers' ladies, Genoese and Spaniards who keep the shops and fetch and carry, and a merchant over from Barbary with cattle to sell. */
export const GARRISON = {
  'garrison soldier': {
    name: 'Soldier off duty', where: [LANE, DOOR, QUAY], share: 24, does: 'lights his pipe and blows a cloud', pace: 1.7, beat: 0.6, plays: [0, 1, 1, 0, 0, 1], mid: 3,
    ink: { h: ['ink', 0], w: ['white', 5], f: ['skin', 3], r: ['red', 2], R: ['red', 1], b: ['white', 4], g: ['white', 3], k: ['ink', 0], p: ['canvas', 3], s: ['white', 2] },
    up: ['.hhhhh.', '..www..', '..fff..', '.rrwrR.', '.rwrwR.', '.rrwrf.', '.Rr.rR.'],
    legs: [['..bbg..', '..k.k..', '..k.k..'], ['..bbg..', '.k...k.', '.k...k.'], ['..bbg..', '..kk...', '..k.k..']],
    act: [['.......', '.hhhhh.', '..www..', '..ffpp.', '.rrwrf.', '.rwrwR.', '.rrwrR.', '.Rr.rR.', '..bbg..', '..k.k..', '..k.k..'], ['.....s.', '.hhhhhs', '..www..', '..fff..', '.rrwrRp', '.rwrwfp', '.rrwrR.', '.Rr.rR.', '..bbg..', '..k.k..', '..k.k..']],
    rest: [['.hhhhh.', '..www..', '..ffpp.', '.rrwrf.', '.rwrwR.', '.rrwrR.', '.bbbbkk']],
  },
  'garrison sailor': {
    name: 'Sailor ashore', where: [LANE, DOOR, QUAY], share: 22, does: 'waves his hat and does a step of a hornpipe', pace: 1.9, beat: 2.2, plays: [0, 1, 0, 1, 2, 2], mid: 3,
    ink: { h: ['ink', 0], a: ['hair', 1], f: ['skin', 3], n: ['red', 2], j: ['blue', 1], J: ['blue', 0], s: ['white', 5], t: ['white', 4], T: ['white', 2], k: ['ink', 0] },
    up: ['..hhh..', '.hhhhh.', '..aff..', '..nnn..', '.jjsjJ.', '.jjsjf.', '.JjsjJ.'],
    legs: [['..ttT..', '.ttTT..', '..k.k..'], ['..ttT..', '.tt.TT.', '.k...k.'], ['..ttT..', '..tTT..', '..kk...']],
    act: [['....hhh', '..aff.f', '..nnnj.', '.jjsj..', '.jjsJ..', 'fJjsJ..', '..ttT..', '.tt.TT.', '.k...k.'], ['....hhh', '..aff.f', '..nnnj.', '.jjsj..', '.jjsJ..', 'fJjsJ..', '..ttT..', '..tTTk.', '..k....'], ['..hhh..', '.hhhhh.', '..aff..', '..nnn..', '.jjsjJ.', 'fjjsjJf', '..ttT..', '.ttTT..', '..k.k..']],
    rest: [['..hhh..', '.hhhhh.', '..aff..', '..nnn..', '.jjsjJ.', '.JjsfJ.', '.tttTkk']],
  },
  'garrison lady': {
    name: 'Officer\'s lady', where: [LANE, DOOR], share: 11, does: 'twirls her parasol', pace: 1.4, beat: 1.6, plays: [0, 1, 0, 1, 0, 0, 0], mid: 3,
    ink: { u: ['rosy', 4], U: ['rosy', 2], v: ['white', 5], a: ['hair', 1], f: ['skin', 4], g: ['white', 5], G: ['white', 3], b: ['blue', 3], m: ['wood', 1], k: ['ink', 0] },
    up: ['..uvu..', '.uuvuU.', 'uuUvUUU', '..aam..', '..ffm..', '..ggf..', '..bbG..', '..ggG..'],
    legs: [['.gggGG.', '.ggGgG.', '..k.k..'], ['.gggGG.', 'gggGgGG', '.k...k.'], ['.gggGG.', '.ggGgG.', '...kk..']],
    act: [['..vuv..', '.vvuvU.', 'vuUuUvU', '..aam..', '..ffm..', '..ggf..', '..bbG..', '..ggG..', '.gggGG.', '.ggGgG.', '..k.k..'], ['..uvu..', '.uuvuU.', 'uuUvUUU', '..aam..', '..ffm..', '..ggf..', '..bbG..', '..ggG..', '.gggGG.', '.ggGgG.', '..k.k..']],
    rest: [['..uvu..', '.uuvuU.', 'uuUvUUU', '..aam..', '..ffm..', '..ggf..', '..bbG..', '..ggG..', '.gggGG.', '.ggGgG.', '..k.k..']],
  },
  'garrison woman': { ...MALTESE['maltese woman'], name: 'Spanish woman with her basket', share: 13, ink: { ...MALTESE['maltese woman'].ink, h: ['ink', 0], H: ['red', 1], r: ['red', 1], R: ['ink', 1] } },
  'garrison porter': { ...TOWNSFOLK.porter, name: 'Genoese porter', share: 11, ink: { ...TOWNSFOLK.porter.ink, f: ['skin', 2], s: ['white', 5], t: ['green', 0] } },
  'garrison child': { ...TOWNSFOLK.child, share: 11, ink: { ...TOWNSFOLK.child.ink, h: ['hair', 1], f: ['skin', 4], s: ['blue', 2], S: ['blue', 1] } },
  'garrison donkey': { ...TOWNSFOLK['laden donkey'], name: 'Boy and his donkey, laden with water casks', share: 5, ink: { ...TOWNSFOLK['laden donkey'].ink, h: ['wood', 4], f: ['skin', 2], p: ['wood', 3], P: ['wood', 1], g: ['wood', 4] } },
  'garrison merchant': { ...TOWNSFOLK.merchant, name: 'Merchant from Barbary', share: 3 },
  'garrison sentry': { ...MALTESE['maltese sentry'], name: 'Redcoat on guard', ink: { ...MALTESE['maltese sentry'].ink, c: ['red', 2], C: ['red', 1], r: ['white', 5] } },
};
/** The people of Toulon in 1798: sailors of the Republic and convicts from the hulks, who built its ships, more than anybody; soldiers in blue; and the Provençaux, the women in their broad black hats over a white cap. */
export const PROVENCAL = {
  'toulon sailor': {
    name: 'Sailor of the Republic', where: [LANE, DOOR, QUAY], share: 24, does: 'dances a step of the farandole', pace: 1.9, beat: 2, plays: [0, 1, 0, 1, 2, 2], mid: 3,
    ink: { h: ['ink', 0], c: ['red', 2], a: ['hair', 0], f: ['skin', 3], j: ['blue', 1], J: ['blue', 0], v: ['red', 2], s: ['white', 5], t: ['white', 5], T: ['blue', 3], k: ['ink', 0] },
    up: ['..hhc..', '.hhhhh.', '..aff..', '..fff..', '.jvsvJ.', '.jsvsf.', '.JvsvJ.'],
    legs: [['..tTt..', '..tTt..', '..k.k..'], ['..tTt..', '.tT.Tt.', '.k...k.'], ['..tTt..', '..tTt..', '..kk...']],
    act: [['f.hhc..', 'jhhhhh.', 'j.aff..', '..fff..', '..vsvJ.', '..svsJf', '..vsvJ.', '..tTt..', '.tT.Tt.', '.k...k.'], ['..hhc.f', '.hhhhhj', '..aff.j', '..fff..', '.jvsv..', 'fjsvs..', '.jvsv..', '..tTt..', '..tTTk.', '..k....'], ['..hhc..', '.hhhhh.', '..aff..', '..fff..', '.jvsvJ.', 'fjsvsJf', '.JvsvJ.', '..tTt..', '..tTt..', '..k.k..']],
    rest: [['..hhc..', '.hhhhh.', '..aff..', '..fff..', '.jvsvJ.', '.JsvfJ.', '.tTtTkk']],
  },
  'toulon convict': {
    name: 'Convict from the hulks', where: [QUAY, LANE], share: 14, does: 'eases the iron on his leg', pace: 1.2, beat: 0.8, plays: [0, 0, 1, 1, 0], mid: 3,
    ink: { h: ['red', 1], H: ['red', 0], f: ['skin', 2], a: ['hair', 0], r: ['red', 1], R: ['red', 0], s: ['canvas', 1], y: ['gold', 1], Y: ['gold', 0], m: ['iron', 2], k: ['wood', 0] },
    up: ['..hh...', '..hhH..', '..aff..', '..fff..', '.rrsrR.', '.rrsrR.', '.frrrRf'],
    legs: [['..yyY..', '..y.Y..', '..k.mm.'], ['..yyY..', '.yy.YY.', '.k...mm'], ['..yyY..', '..yYY..', '..kmm..']],
    act: [['..hh...', '..hhH..', '..aff..', '..fff..', '.rrsrR.', '.rrsrRf', '.frrrR.', '..yyY..', '..y.Y..', '..k.mm.'], ['.......', '..hh...', '..hhH..', '..aff..', '..fff..', '.rrsrR.', '.rrsrrR', '..yyYrf', '..yyYf.', '..k.mm.']],
    rest: [['..hh...', '..hhH..', '..aff..', '..fff..', '.rrsrR.', '.rfsfR.', '.yyYYmm']],
  },
  'toulon soldier': { ...GARRISON['garrison soldier'], name: 'Soldier of the line', share: 14, ink: { ...GARRISON['garrison soldier'].ink, r: ['blue', 1], R: ['blue', 0], b: ['white', 5], g: ['white', 3], w: ['hair', 0] } },
  'toulon woman': {
    name: 'Woman of the town', where: [LANE, DOOR], share: 19, does: 'shifts her basket to the other arm', pace: 1.7, beat: 0.6, plays: [0, 0, 0, 1, 1, 1, 1], mid: 3, sheds: 'ob', drop: ['.....o.', 'bb..o..', 'bbbo..o'],
    ink: { h: ['ink', 1], c: ['white', 5], f: ['skin', 3], w: ['white', 5], b: ['wood', 3], o: ['maquis', 5], j: ['tan', 1], r: ['red', 2], R: ['canvas', 3], k: ['ink', 0] },
    up: ['...h...', 'hhhhhhh', '..cfc..', '..fff..', '.jwwwj.', '.jjwffo', '..jj.bb'],
    legs: [['.rRrRr.', '.rRrRr.', '..k.k..'], ['.rRrRr.', 'rrRrRrr', '.k...k.'], ['.rRrRr.', '.rRrRr.', '..kk...']],
    act: [['...h...', 'hhhhhhh', '..cfc..', '..fff..', '.jwwwj.', 'offwjj.', 'bb.jj..', '.rRrRr.', '.rRrRr.', '..k.k..'], ['...h...', 'hhhhhhh', '..cfc..', '..fff..', '.jwwwj.', '.jjwffo', '..jj.bb', '.rRrRr.', '.rRrRr.', '..k.k..']],
    rest: [['...h...', 'hhhhhhh', '..cfc..', '..fff..', '.jwwwj.', '.jjwfoo', 'rRrRrbb']],
  },
  'toulon fishwife': {
    name: 'Fishwife', where: [LANE, DOOR, QUAY], share: 9, does: 'cries her fish', pace: 1.8, beat: 1.4, plays: [0, 1, 1, 0], mid: 4, sheds: 'bs', drop: ['..s....', 'bbb.s..', 'bbbb..s'],
    ink: { b: ['wood', 4], s: ['iron', 4], c: ['white', 5], f: ['skin', 2], w: ['ochre', 5], j: ['blue', 1], r: ['blue', 2], R: ['blue', 0], a: ['white', 5], k: ['skin', 1] },
    up: ['.sssss.', '.bbbbb.', '..cccf.', '..cffj.', '..fff..', '.jwwwj.', '.fjwjj.'],
    legs: [['..raaR.', '..raaR.', '..k.k..'], ['..raaR.', '.rraaRR', '.k...k.'], ['..raaR.', '..raaR.', '..kk...']],
    act: [['.sssss.', '.bbbbb.', '..cccf.', '..cffj.', 'f.fff..', 'jjwwwj.', '..jwjj.', '..raaR.', '..raaR.', '..k.k..'], ['.sssss.', '.bbbbb.', '..cccf.', '..cffj.', '..fff..', '.jwwwj.', '.fjwjj.', '..raaR.', '..raaR.', '..k.k..']],
    rest: [['..ccc..', '..cff..', '..fff..', '.jwwwj.', '.jfwfjs', 'rraaRbb']],
  },
  'toulon citizen': { ...MALTESE['maltese gentleman'], name: 'Citizen', share: 8, ink: { ...MALTESE['maltese gentleman'].ink, g: ['red', 2], w: ['hair', 1], c: ['fern', 2], C: ['fern', 1], v: ['red', 3], b: ['ochre', 4] } },
  'toulon child': { ...TOWNSFOLK.child, share: 9, ink: { ...TOWNSFOLK.child.ink, h: ['red', 2], f: ['skin', 3], s: ['white', 5], S: ['blue', 1] } },
  'toulon donkey': { ...TOWNSFOLK['laden donkey'], name: 'Boy and his donkey, laden with lavender', share: 3, ink: { ...TOWNSFOLK['laden donkey'].ink, h: ['wood', 4], f: ['skin', 3], p: ['thyme', 1], P: ['thyme', 0], g: ['maquis', 5] } },
  'toulon sentry': { ...MALTESE['maltese sentry'], name: 'Grenadier on guard', ink: { ...MALTESE['maltese sentry'].ink, c: ['blue', 1], C: ['blue', 0], r: ['white', 5], g: ['red', 2] } },
};
/**
 * The people of Constantinople in 1798, by the cut of their hats, as the law had it: Turks in white turbans, Greeks and Armenians in dark ones; janissaries with the tall sleeve of white felt hanging down their backs; ladies wrapped from
 * head to foot; boatmen, porters bent double, and bakers' boys with their rings of bread; and now and then a dervish turning.
 */
export const OTTOMANS = {
  effendi: {
    name: 'Effendi', where: [LANE, DOOR], share: 21, does: 'strokes his beard', pace: 1.4, beat: 1.2, plays: [0, 0, 1, 1, 0], mid: 3,
    ink: { t: ['white', 5], T: ['white', 3], r: ['red', 1], f: ['skin', 3], a: ['white', 4], k: ['fern', 2], K: ['fern', 1], g: ['ochre', 4], w: ['tan', 3], s: ['ochre', 3] },
    up: ['..trt..', '.ttttT.', '..fff..', '..aaa..', '.wkgkw.', '.kwgwK.', '.kwgwf.'],
    legs: [['.kwgwK.', '.kwgwK.', '..s.s..'], ['.kwgwK.', 'kkwgwKK', '.s...s.'], ['.kwgwK.', '.kwgwK.', '..ss...']],
    act: [['..trt..', '.ttttT.', '..fff..', '..aaf..', '.wkgkf.', '.kwgwK.', '.kwgwK.', '.kwgwK.', '.kwgwK.', '..s.s..'], ['..trt..', '.ttttT.', '..fff..', '..aaa..', '.wkgfw.', '.kwgwf.', '.kwgwK.', '.kwgwK.', '.kwgwK.', '..s.s..']],
    rest: [['..trt..', '.ttttT.', '..fff..', '..aaa..', '.wkgkw.', '.kwgwf.', 'kkgggkk']],
  },
  janissary: {
    name: 'Janissary', where: [LANE, DOOR, QUAY], share: 14, does: 'draws on his long pipe', pace: 1.7, beat: 0.7, plays: [0, 0, 1, 0, 1], mid: 3,
    ink: { h: ['white', 5], H: ['white', 3], g: ['gold', 3], f: ['skin', 2], a: ['hair', 0], r: ['red', 2], R: ['red', 1], y: ['gold', 2], b: ['blue', 2], B: ['blue', 1], s: ['red', 1], p: ['wood', 3], c: ['white', 3] },
    up: ['..hhh..', '..hhhH.', '..ggHH.', '..fffH.', '..aafH.', '.rryrR.', '.rryrR.', '.fyyyRf'],
    legs: [['.rbbBR.', '..bbB..', '..s.s..'], ['.rbbBR.', '.bb.BB.', '.s...s.'], ['.rbbBR.', '..bBB..', '..ss...']],
    act: [['..hhh..', '..hhhH.', '..ggHH.', '..fffH.', '.paafH.', 'pfryrR.', 'p.ryrR.', 'p.yyyRf', 'p.bbBR.', '..bbB..', '..s.s..'], ['c.hhh..', '.chhhH.', 'c.ggHH.', '..fffH.', '..aafH.', '.frrrR.', 'p.ryrR.', 'p.yyyRf', 'p.bbBR.', '..bbB..', '..s.s..']],
    rest: [['..hhh..', '..hhhH.', '..ggHH.', '..fffH.', 'ppaafH.', '.fryrR.', '.ryyyR.', '.bbBBss']],
  },
  hanim: {
    name: 'Lady in her mantle', where: [LANE, DOOR], share: 17, does: 'draws her veil closer', pace: 1.3, beat: 2.4, plays: [0, 0, 1, 0, 0], mid: 3,
    ink: { w: ['white', 5], W: ['white', 3], f: ['skin', 4], a: ['ink', 0], m: ['judas', 1], M: ['judas', 0], c: ['judas', 2], s: ['gold', 2] },
    up: ['..www..', '.wfafW.', '.wwwwW.', '.mwwwM.', '.mmcmM.', '.mmcmM.', '.mmcmM.'],
    legs: [['.mmcmM.', 'mmmcmMM', '..s.s..'], ['.mmcmM.', 'mmcmmMM', '.s...s.'], ['.mmcmM.', 'mmmcmMM', '...ss..']],
    act: [['..www..', '.wfafW.', '.wwwwW.', '.mwwfM.', '.mmcmM.', '.mmcmM.', '.mmcmM.', '.mmcmM.', 'mmmcmMM', '..s.s..'], ['..www..', '.wfafW.', '.wwfwW.', '.mwwmM.', '.mmcmM.', '.mmcmM.', '.mmcmM.', '.mmcmM.', 'mmmcmMM', '..s.s..']],
    rest: [['..www..', '.wfafW.', '.wwwwW.', '.mwwwM.', '.mmcmM.', '.mmcmM.', 'mmmcmMM', 'mmmcmMM']],
    flee: [['..www..', 'wwfafW.', 'w.wwwW.', '.mwwwM.', '.mmcmM.', '.fmcmf.', 'mmmcmMM', '.mmcmM.', '.s...s.'], ['..www..', '.wfafW.', 'wwwwwW.', 'wmwwwM.', '.mmcmM.', '.fmcmf.', 'mmmcmMM', '.mmcmM.', '..ss...']],
  },
  'hanim in green': null,
  kayikci: {
    name: 'Boatman', where: [QUAY], share: 8, does: 'hails a fare across the Horn', pace: 1.8, beat: 1.5, plays: [0, 1, 0, 1, 0], mid: 3,
    ink: { r: ['red', 2], f: ['skin', 2], a: ['hair', 0], w: ['white', 5], W: ['white', 3], y: ['ochre', 4], t: ['white', 4], T: ['white', 2], k: ['skin', 1] },
    up: ['..rrr..', '..fff..', '..aaa..', '.wwfwW.', '.wwwwW.', '.fyyyf.'],
    legs: [['.ttTT..', '.tt.TT.', '..k.k..'], ['.ttTT..', 'tt..TT.', '.k...k.'], ['.ttTT..', '..tTT..', '..kk...']],
    act: [['..rrr.f', '..fff.f', '..aaaw.', '.wwfwW.', '.wwwW..', '.fyyy..', '.ttTT..', '.tt.TT.', '..k.k..'], ['..rrr..', '..fff..', '..aaf..', '.wwfwW.', '.wwwwW.', '.fyyy..', '.ttTT..', '.tt.TT.', '..k.k..']],
    rest: [['..rrr..', '..fff..', '..aaa..', '.wwfwW.', '.wyyyW.', '.ttfTkk']],
  },
  dervish: {
    name: 'Dervish', where: [LANE], share: 4, does: 'turns, and turns, one palm up and one down', pace: 1.4, beat: 4, plays: [0, 1, 2, 1], mid: 3,
    ink: { h: ['wood', 4], H: ['wood', 3], f: ['skin', 3], a: ['hair', 0], w: ['white', 5], W: ['white', 3], v: ['white', 2], k: ['ink', 0] },
    up: ['..hhH..', '..hhH..', '..fff..', '..aaa..', '.wwwwW.', '.wwkwW.', '.fwkwf.'],
    legs: [['.wwwwW.', '.wwwwW.', '..k.k..'], ['.wwwwW.', 'wwwwwWW', '.k...k.'], ['.wwwwW.', '.wwwwW.', '..kk...']],
    act: [['f.hhH..', 'w.hhH..', '.wfffw.', '..wwwWf', '..kkk..', '.wwwwW.', 'wWwwWwW', 'WwWwwWw', '...k...'], ['f.hhH..', 'w.hhH..', '.wfffw.', '..wwwWf', '..kkk..', '.wWwwW.', 'WwwWwwW', 'wwWwwWw', '...k...'], ['f.hhH..', 'w.hhH..', '.wfffw.', '..wwwWf', '..kkk..', '.wwWwW.', 'wwWwwWw', 'wWwwWww', '...k...']],
    rest: [['..hhH..', '..hhH..', '..fff..', '..aaa..', '.wwwwW.', '.wwfwW.', 'wwwwwWW']],
  },
  simitci: {
    name: "Baker's boy", where: [LANE, DOOR, QUAY], share: 7, does: 'cries his rings of bread', pace: 1.9, beat: 1.4, plays: [0, 1, 1, 0], mid: 4, sheds: 'bo', drop: ['.o...o.', 'bbbb...', '..o..o.'],
    ink: { o: ['ochre', 3], b: ['wood', 4], r: ['red', 2], f: ['skin', 3], w: ['white', 5], v: ['blue', 2], V: ['blue', 1], t: ['ochre', 4], T: ['ochre', 2], k: ['skin', 1] },
    up: ['.ooooo.', 'bbbbbbb', '..rrrf.', '..fffw.', '.wvvvV.', '.fvvvV.'],
    legs: [['..ttT..', '..t.T..', '..k.k..'], ['..ttT..', '.tt.TT.', '.k...k.'], ['..ttT..', '..tTT..', '..kk...']],
    act: [['.ooooo.', 'bbbbbbb', '..rrrf.', '..fffw.', 'ffvvvV.', '..vvvV.', '..ttT..', '..t.T..', '..k.k..'], ['.ooooo.', 'bbbbbbb', '..rrrf.', '..fffw.', '.wvvvV.', '.fvvvV.', '..ttT..', '..t.T..', '..k.k..']],
    rest: [['..rrr..', '..fff..', '..www..', '.wvvvVo', '.fvvfbb', '.ttTkbb']],
  },
  raya: { ...TOWNSFOLK.merchant, name: 'Greek merchant', where: [LANE, DOOR, QUAY], share: 11, ink: { ...TOWNSFOLK.merchant.ink, r: ['blue', 1], t: ['blue', 0], k: ['tan', 2], K: ['tan', 1] } },
  hamal: { ...TOWNSFOLK.porter, share: 9 },
  'ottoman child': { ...TOWNSFOLK.child, share: 7, ink: { ...TOWNSFOLK.child.ink, h: ['red', 2], f: ['skin', 3], s: ['gold', 2], S: ['pond', 2] } },
  'ottoman donkey': { ...TOWNSFOLK['laden donkey'], name: 'Boy and his donkey, laden with melons', share: 3, ink: { ...TOWNSFOLK['laden donkey'].ink, p: ['sap', 4], P: ['sap', 2] } },
  // The Sultan's own gardeners, who guard his palace and row his barge.
  'bostanji sentry': {
    name: "Gardener of the Sultan's guard", where: [YARD, QUAY], share: 100, does: 'shifts his staff to the other hand', pace: 1.7, beat: 0.35,
    ink: { h: ['red', 2], H: ['red', 1], f: ['skin', 3], a: ['hair', 0], c: ['red', 2], C: ['red', 1], y: ['gold', 3], b: ['blue', 1], k: ['gold', 1], m: ['wood', 3], W: ['wood', 1] },
    up: ['..hh..m', '..hhH.m', '..hhHHm', '..fff.m', '.caacCm', '.ccyccf', '.cyyyCm'],
    legs: [['.cbbbCm', '..k.k..'], ['.cbbbCm', '.k...k.'], ['.cbbbCm', '..kk...']],
    act: [['m.hh...', 'm.hhH..', 'm.hhHH.', 'm.fff..', 'mcaacC.', 'fccycC.', 'mcyyyCf', 'mcbbbC.', '..k.k..'], ['..hh..m', '..hhH.m', '..hhHHm', '..fff.m', '.caacCm', '.ccyccf', '.cyyyCm', '.cbbbCm', '..k.k..']],
    rest: [['..hh..m', '..hhH.m', '..hhHHm', '..fff.m', '.caacCm', '.ccyccf', '.cyyyCm', '.cbbbCm', '..k.k..']],
  },
};
OTTOMANS['hanim in green'] = { ...OTTOMANS.hanim, share: 10, ink: { ...OTTOMANS.hanim.ink, m: ['pond', 3], M: ['pond', 2], c: ['pond', 4] } };
const EVERYBODY = { ...TOWNSFOLK, ...MALTESE, ...GARRISON, ...PROVENCAL, ...OTTOMANS };
/** Who lives in a town, by its `style`. */
export const peopleOf = (style) => ({ maltese: MALTESE, garrison: GARRISON, provencal: PROVENCAL, ottoman: OTTOMANS }[style] ?? TOWNSFOLK);
const isGuard = (kind) => kind.endsWith('sentry');
Object.assign(KINDS, EVERYBODY); // (so the painter of the folk ashore has them on his sheet)

const REACH = 150;            // squares each way that one will look for somewhere to go
const FAR = [500, 7000];      // squares looked over before they've gone far enough, least and most
const LONGEST = 22000;         // ...and when it's one place they're making for
const ABOUT = 13;              // units about a gate that people gather in
const ASTRAY = 0.15;           // the share of the time they're anywhere else than where people gather
const EAR = 0.9;              // seconds before the last of them takes fright
const HIDE = [14, 26], CALL = [4, 16]; // seconds indoors, from a gun, and on an errand
const SPELL = { stand: [1, 4], act: [4, 10], rest: [10, 25] };
const LEAST = 0.45;           // screen pixels a pixel of art below which they're too small to draw
const pick = ([a, b]) => a + (b - a) * Math.random(), any = (list) => list[Math.floor(Math.random() * list.length)];

export class Crowd {
  #from = new Int32Array((2 * REACH + 1) ** 2);
  #line = new Int32Array((2 * REACH + 1) ** 2);
  #due;

  /**
   * `many` people about the streets of a `town` painted (`TownPicture`), and `guards` in the castle and on the mole: put there by `stock`. They gather where a town's people do: about its gates, within and
   * without, in the market and along the main streets (`haunts`, the squares of each); only a few are down the lanes.
   */
  constructor(town, many = 90, guards = 8) {
    Object.assign(this, { town, beyond: new Map(), all: [] }); // (`beyond`, the squares of the roads outside its gates, which are no part of its picture)
    const haunts = this.#haunts();
    const spots = { [LANE]: [], [DOOR]: [], [QUAY]: [], [YARD]: [] }, folk = Object.entries(peopleOf(town.plan.style)), lot = folk.filter(([k]) => !isGuard(k)).flatMap(([k, b]) => Array(b.share).fill(k));
    town.eachPace((k, g) => spots[g].push(k));
    for (const [k, g] of this.beyond) spots[g].push(k);
    this.haunts = haunts.filter((h) => h.length);
    this.#due = { n: 0, many, all: many + guards, spots, lot, sentry: folk.find(([k]) => isGuard(k))[0] };
  }

  /** What square `k` is to walk on (`footing` in townArt.js), 0 if nobody can. */
  walk(k) { return this.beyond.get(k) ?? this.town.walk(k); }

  /** Where a square of the town's ground lies, in the frame of its land. */
  #at(k) { return { x: this.town.x + ((k % this.town.wide) + 0.5) * (CELL / U), y: this.town.y + (Math.floor(k / this.town.wide) + 0.5) * (CELL / U) }; }

  /** The squares about each gate and the market, and along the main streets, the roads just outside the gates made ground to walk on too: one list for each. */
  #haunts() {
    const { wide, deep, plan } = this.town, { gates, market: [mx, my, broad], streets, roads } = plan, out = [...gates, null, null].map(() => []);
    const near = (lines, x, y, by) => lines.some((pts) => pts.some(([ax, ay], n) => {
      if (!n) return false;
      const [bx, by_] = pts[n - 1], ex = ax - bx, ey = ay - by_, t = Math.max(0, Math.min(1, ((x - bx) * ex + (y - by_) * ey) / (ex * ex + ey * ey)));
      return (x - bx - ex * t) ** 2 + (y - by_ - ey * t) ** 2 < by * by;
    }));
    const about = (x, y) => gates.findIndex((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < ABOUT * ABOUT), R = Math.ceil((ABOUT * U) / CELL);
    // Outside the gate the road is no part of the town's picture; nobody stands on it where the wall's drawn over him.
    for (const p of gates) {
      const i = Math.floor(((p.x - this.town.x) * U) / CELL), j = Math.floor(((p.y - this.town.y) * U) / CELL);
      for (let b = Math.max(0, j - R); b <= Math.min(deep - 1, j + R); b++) for (let a = Math.max(0, i - R); a <= Math.min(wide - 1, i + R); a++) {
        const k = b * wide + a, { x, y } = this.#at(k);
        if (!this.walk(k) && about(x, y) >= 0 && near(roads, x, y, 3) && !this.town.hides(x, y)) this.beyond.set(k, LANE);
      }
    }
    const sort = (k, what) => {
      if (what !== LANE && what !== QUAY) return;
      const { x, y } = this.#at(k), g = about(x, y);
      if (g >= 0) out[g].push(k); else if ((mx - x) ** 2 + (my - y) ** 2 < broad * broad) out.at(-2).push(k); else if (near(streets, x, y, 2.4)) out.at(-1).push(k);
    };
    this.town.eachPace(sort);
    for (const [k, what] of this.beyond) sort(k, what);
    return out;
  }

  /** Somewhere people go, on the ground in `where`: a gate, the market or a main street, each as likely as another; from `a`, if he's given, not too far to walk to. -1 if there's none to be found. */
  #haunt(where, a = null) {
    for (let n = 0; n < 12; n++) {
      const k = any(any(this.haunts));
      if (!where.includes(this.walk(k))) continue;
      const p = this.#at(k), off = a ? Math.max(Math.abs(p.x - a.x), Math.abs(p.y - a.y)) : 0;
      if (off < (REACH * CELL * 0.85) / U) return k;
    }
    return -1;
  }

  /** Put them about the town, for as many milliseconds as are given. */
  stock(ms = Infinity) {
    const { many, all, spots, lot, sentry } = this.#due, t0 = performance.now();
    while (this.#due.n < all && performance.now() - t0 < ms) {
      const n = this.#due.n++, guard = n >= many, kind = guard ? sentry : any(lot);
      // (Of those anywhere, a few on the mole, if it's no place they never go.)
      const ground = guard ? (n % 2 ? YARD : QUAY) : EVERYBODY[kind].where.includes(QUAY) && Math.random() < 0.18 ? QUAY : LANE;
      if (!spots[ground].length) continue;
      const a = { kind, dir: Math.random() < 0.5 ? 1 : -1, clock: Math.random() * 9, path: [], what: 'stand', t: Math.random() * 2, k: 0 };
      // Where people gather, most of them; else anywhere. A few places tried, for one with somewhere to go from there and nobody on the very spot.
      for (let c = 0; c < 12 && a.x == null; c++) {
        const at = !guard && this.haunts.length && Math.random() > ASTRAY ? this.#haunt(EVERYBODY[kind].where) : -1, k = at < 0 ? any(spots[ground]) : at, p = this.#at(k);
        if (!this.all.some((o) => (o.x - p.x) ** 2 + (o.y - p.y) ** 2 < 3) && this.#way(k, EVERYBODY[kind].where, () => false).seen > 60) Object.assign(a, p, { k });
      }
      if (a.x != null) this.all.push(a);
    }
  }

  /** Look out along the ways from square `k` over the ground in `where`, nearest first, till `is(ground, square)` or it's gone far enough (`most` squares): `path`, the squares to there, and how many were `seen`. */
  #way(k, where, is, most = pick(FAR)) {
    const side = 2 * REACH + 1, from = this.#from, line = this.#line, x0 = (k % this.town.wide) - REACH, y0 = Math.floor(k / this.town.wide) - REACH;
    from.fill(-1);
    let n = 0, end = -1;
    line[n++] = REACH * side + REACH;
    from[line[0]] = line[0];
    for (let q = 0; q < n && q < most; q++) {
      const c = line[q], i = c % side, j = (c - i) / side;
      if (is(this.walk((y0 + j) * this.town.wide + x0 + i), (y0 + j) * this.town.wide + x0 + i)) { end = c; break; }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const a = i + di, b = j + dj, x = x0 + a, y = y0 + b, m = b * side + a;
        if (a < 0 || b < 0 || a >= side || b >= side || x < 0 || y < 0 || x >= this.town.wide || y >= this.town.deep || from[m] >= 0 || !where.includes(this.walk(y * this.town.wide + x))) continue;
        from[m] = c;
        line[n++] = m;
      }
      end = c;
    }
    const path = [];
    for (let c = end; from[c] !== c; c = from[c]) path.push((y0 + Math.floor(c / side)) * this.town.wide + x0 + (c % side));
    return { path: path.reverse(), seen: n };
  }

  /** What one does next. */
  #next(a) {
    const b = EVERYBODY[a.kind], r = Math.random(), was = a.what;
    const go = (what, t) => { a.what = what; a.t = t; };
    if (a.left) {
      // Before anything else, back for what he dropped.
      a.path = a.k === a.left.k ? [] : this.#way(a.k, b.where, (_, m) => m === a.left.k, LONGEST).path;
      if (a.path.at(-1) !== a.left.k) { a.left = null; return go('stand', pick(SPELL.stand)); } // (he has it; or there's no way to it, and he does without)
      a.enters = false;
      return go('walk', 99);
    }
    if (was !== 'walk' && r < 0.72) {
      const errand = !isGuard(a.kind) && Math.random() < 0.2;
      // On an errand, in at some door; else, as often as not, off to a gate or the market or along a street, if there's a way to it that's not too long.
      const to = !errand && !isGuard(a.kind) && this.haunts.length && Math.random() > ASTRAY ? this.#haunt(b.where, a) : -1, way = this.#way(a.k, b.where, errand ? (g) => g === DOOR && Math.random() < 0.02 : (_, m) => m === to, to < 0 ? undefined : LONGEST);
      if (to >= 0 && way.path.at(-1) !== to) return go('stand', pick(SPELL.stand)); // (no way to it from here: he thinks again)
      a.path = way.path;
      a.enters = errand && this.walk(a.path.at(-1)) === DOOR;
      return go('walk', 99);
    }
    if (r < 0.2) go('stand', pick(SPELL.stand)); else if (r < 0.93) { a.clock = 0; go('act', pick(SPELL.act)); } else go('rest', pick(SPELL.rest));
  }

  /** On by `dt` seconds. */
  step(dt) {
    for (const a of this.all) {
      a.clock += dt; a.t -= dt;
      if (a.fright != null && (a.fright -= dt) <= 0) this.#bolt(a);
      if (a.what === 'walk' || a.what === 'flee') this.#walk(a, dt);
      else if (a.t <= 0) this.#next(a);
    }
  }

  #walk(a, dt) {
    let left = EVERYBODY[a.kind].pace * (a.what === 'flee' ? 2.4 : 1) * dt;
    while (left > 0 && a.path.length) {
      const to = this.#at(a.path[0]), dx = to.x - a.x, dy = to.y - a.y, far = Math.hypot(dx, dy);
      if (far > left) { a.x += (dx / far) * left; a.y += (dy / far) * left; break; }
      a.x = to.x; a.y = to.y; a.k = a.path.shift(); left -= far;
    }
    // Which way they face goes by where they'll be a little further on, not by every crook in the lane.
    const on = a.path[Math.min(8, a.path.length - 1)];
    if (on != null) { const dx = this.#at(on).x - a.x; if (Math.abs(dx) > 0.6) a.dir = dx > 0 ? 1 : -1; }
    if (a.path.length) return;
    if (a.enters) { a.what = 'indoors'; a.t = pick(a.what === 'flee' || a.hiding ? HIDE : CALL); a.enters = a.hiding = false; } else { a.what = 'stand'; a.t = a.hiding ? pick(HIDE) : 0.3; a.hiding = false; }
  }

  /** In at a door, not always the nearest; a sentry stands to where he is. */
  #bolt(a) {
    a.fright = null;
    if (a.what === 'indoors') { a.t = Math.max(a.t, pick(HIDE)); return; }
    if (isGuard(a.kind)) { a.what = 'act'; a.t = pick(HIDE); return; }
    if (EVERYBODY[a.kind].sheds && !a.left) a.left = { x: a.x, y: a.y, k: a.k };
    const { where } = EVERYBODY[a.kind], door = () => this.walk(a.path.at(-1) ?? a.k) === DOOR;
    a.path = this.#way(a.k, where, (g) => g === DOOR && Math.random() < 0.012).path;
    if (!door() && where.includes(DOOR)) a.path = this.#way(a.k, where, (g) => g === DOOR).path; // (he's passed them all by: the nearest, then)
    a.enters = door();
    a.hiding = true;
    a.what = 'flee';
  }

  /** Something goes off at a point: all within `reach` run for a door. */
  startle(x, y, reach) { for (const a of this.all) if ((a.x - x) ** 2 + (a.y - y) ** 2 < reach * reach) a.fright = Math.random() * EAR; }

  /** Draw those in sight on a canvas of `dpr` pixels to one of the screen's, over the town, whose land lies `dx`, `dy` off. */
  draw(ctx, cam, dpr, dx, dy) {
    const d = (cam.scale / U) * dpr;
    if (d < LEAST) return;
    const seen = [], show = (pose, { x, y, k }) => {
      if (!cam.inSight(x + dx, y + dy, 5)) return;
      const s = cam.toScreen(x + dx, y + dy), up = Math.round(RISE[this.walk(k)] * 0.35 * U);
      seen.push({ pose, x: s.x * dpr, y: s.y * dpr - up * d, by: y });
    };
    for (const a of this.all) {
      if (a.left) for (const { pose } of thingsOf(a)) show(pose, a.left);
      if (a.what !== 'indoors') show(poseOf(a), a);
    }
    seen.sort((a, b) => a.by - b.by);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = d < 1;
    ctx.globalCompositeOperation = 'multiply';
    for (const { pose, x, y } of seen) shadeBeast(ctx, pose, x, y, d);
    ctx.globalCompositeOperation = 'source-over';
    for (const { pose, x, y } of seen) drawBeast(ctx, pose, x, y, d);
    ctx.restore();
  }
}
