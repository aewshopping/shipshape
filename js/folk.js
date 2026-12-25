// The people ashore, for the look of it: two of each kind of land at their work, and everywhere a few bathers who have no business
// so near a battle. They're of a piece with the beasts (fauna.js), drawn the same way to the same scale, and as heedless of the
// ships, until a gun goes off near by: then they throw up their arms and run, leaving what they had where they dropped it, and
// come back for it when all's quiet.
//
// What's theirs beyond a beast's (`BEASTS`):
//
//   mid       the column of the picture their body stands on
//   sheds     the letters of what they drop as they run, and `drop` how it lies where it fell
//   by        whose flock they mind, if there's one about: they begin beside it
//   keeps     they keep to the one spot, where their `prop` stands: a parasol and towel, or a sandcastle, `aside` pixels off
//   swim      two pictures or more of making way through the water, whole, for one who's in it; and `flee`, in a hurry

/** Legs that walk, for a man in breeches: standing, and his two steps. `l` pads them out to his picture. */
const legs = (l, t = 't', k = 'k') => [[`..${t}${t}...`, `..${t}${t}...`, `..${k}${k}...`], [`..${t}${t}...`, `.${t}..${t}..`, `.${k}..${k}..`], [`..${t}${t}...`, `..${t}.${t}..`, `..${k}.${k}..`]].map((rows) => rows.map((r) => l + r));

export const FOLK = {
  // ------------------------------------------------------------ the tropics
  fisher: {
    name: 'Fisherman', land: 'tropic', size: '1.7 metres tall', does: 'casts his net', pace: 2.4, flock: [1, 1], rare: 0.2, likes: 'shore', beat: 1.2, plays: [0, 0, 0, 1, 1], mid: 3,
    ink: { h: ['wheat', 3], a: ['hair', 0], f: ['skin', 1], s: ['skin', 1], t: ['canvas', 2], k: ['skin', 0], n: ['foam', 1], r: ['red', 2] },
    up: ['.hhhhh.', '..aff..', '..sss..', '..sfs..', '..rrr..'],
    legs: legs(''),
    act: [['.hhhhh.....', '..aff......', 'n.sss......', 'nnfss......', 'nnrrr......', '..tt.......', '.t..t......', '.k..k......'], ['.hhhhh..n..', '..aff.n.n.n', '..sssf.n.n.', '..sss.n.n.n', '..rrr..n.n.', '..tt....n..', '.t..t......', '.k..k......']],
    rest: [['.hhhhh.', '..aff..', '..sss..', '..ssf..', '..tttt.', '.....k.']],
  },
  gatherer: {
    name: 'Fruit gatherer', land: 'tropic', size: '1.6 metres tall', does: 'fills her basket', pace: 2, flock: [1, 1], rare: 0.2, likes: 'ground', beat: 1, mid: 3, sheds: 'ogb', drop: ['..o..', 'gbbo.', '.bb.o'],
    ink: { o: ['fire', 1], g: ['turf', 5], b: ['wood', 3], a: ['hair', 0], f: ['skin', 1], s: ['gold', 2], r: ['red', 2], k: ['skin', 0] },
    up: ['..ogo..', '.bbbbb.', '..aff..', '..aff..', '..sss..', '..sfs..', '..rrr..', '..rrr..'],
    legs: [['.rrrr..', '..kk...'], ['.rrrr..', '.k..k..'], ['.rrrr..', '..k.k..']],
    act: [['..aff...', '..aff...', '..sss...', '..ssf...', '..rrr.g.', '..rrrogo', '.rrrrbbb', '..kk.bbb'], ['........', '...aaf..', '..ssff..', '.sss.f..', '.rrr..g.', '.rrr.ogo', '.rrr.bbb', '..kk.bbb']],
    rest: [['..aff...', '..aff...', '..sss...', '..ssf.g.', '.rrrrogo', '.rrrkbbb']],
  },
  // ------------------------------------------------------------ the desert
  cameleer: {
    name: 'Camel herder', land: 'desert', size: '1.7 metres tall', does: 'shades his eyes to look out to sea', pace: 2.2, flock: [1, 1], rare: 0.2, by: 'camel', likes: 'ground', lazy: 0.3, beat: 0.4, mid: 3, sheds: 'p', drop: ['pppppp'],
    ink: { w: ['white', 5], f: ['skin', 1], b: ['blue', 1], c: ['blue', 0], p: ['wood', 1], k: ['wood', 0] },
    up: ['..www..', '.wwff.p', '..bbb.p', '.bbbbfp', '.bbbb.p', '.bbbb.p', '.bbbb.p'],
    legs: [['.bccb.p', '..kk..p'], ['.bccb.p', '.k..k.p'], ['.bccb.p', '..k.k.p']],
    act: [['..www..', '.wwff.p', '..bbb.p', '.bbbbfp', '.bbbb.p', '.bbbb.p', '.bbbb.p', '.bccb.p', '..kk..p'], ['..www..', '.wwfffp', '..bbbbp', '.bbbb.p', '.bbbb.p', '.bbbb.p', '.bbbb.p', '.bccb.p', '..kk..p']],
    rest: [['..www..', '.wwff..', '..bbb..', '.bbbbf.', '.bbbbb.', 'bbbccbk']],
  },
  jarwoman: {
    name: 'Water carrier', land: 'desert', size: '1.6 metres tall', does: 'sets down her jar and rests her arms', pace: 2, flock: [1, 2], rare: 0.18, likes: 'ground', beat: 0.5, mid: 3, sheds: 'jJ', drop: ['..jjv.', 'jjjJvv', '.vvvv.'],
    ink: { j: ['earth', 3], J: ['earth', 1], r: ['red', 1], s: ['red', 2], f: ['skin', 2], d: ['gold', 2], k: ['skin', 0], v: ['shoal', 2] },
    up: ['...j...', '..jjJ..', '..jjJ..', '..sss..', '.ssff..', '..srs..', '.ssrd..', '.srrr..', '.srrr..'],
    legs: [['.srrrr.', '..kk...'], ['.srrrr.', '.k..k..'], ['.srrrr.', '..k.k..']],
    act: [['..sss....', '.ssff....', '..srsf...', '.ssrd....', '.srrr....', '.srrr..j.', '.srrr.jjJ', '..kk..jjJ'], ['..sss.f..', '.ssfff...', '..srs....', '.ssrd....', '.srrr....', '.srrr..j.', '.srrr.jjJ', '..kk..jjJ']],
    rest: [['..sss....', '.ssff....', '..srs....', '.ssrd..j.', '.srrrrjjJ', 'ssrrrkjjJ']],
  },
  // ------------------------------------------------------------ limestone and pines
  goatherd: {
    name: 'Goatherd', land: 'limestone', size: '1.7 metres tall', does: 'plays his pipe', pace: 2.4, flock: [1, 1], rare: 0.2, by: 'goat', likes: 'ground', lazy: 0.3, beat: 2, mid: 3, sheds: 'p', drop: ['pppppp'],
    ink: { h: ['wood', 1], a: ['hair', 0], f: ['skin', 3], s: ['canvas', 3], v: ['wood', 2], r: ['red', 2], t: ['wood', 1], k: ['ink', 0], p: ['wood', 3], w: ['white', 4] },
    up: ['.hhhhhp', '..affpp', '..vsv.p', '..vsvfp', '..rrr.p'],
    legs: [['..tt..p', '..ww..p', '..kk..p'], ['..tt..p', '.w..w.p', '.k..k.p'], ['..tt..p', '..w.w.p', '..k.k.p']],
    act: [['.hhhhh.', '..aff..', '..vsvfp', '..vss..', '..rrr..', '..tt...', '..ww...', '..kk...'], ['.hhhhh.', '..affp.', '..vsvfp', '..vss..', '..rrr..', '..tt...', '.w.w...', '.k.k...']],
    rest: [['.hhhhh.', '..aff..', '..vsv..', '..vsf..', '..tttw.', '.....k.']],
  },
  woodcutter: {
    name: 'Woodcutter', land: 'limestone', size: '1.7 metres tall', does: 'splits a log', pace: 2.4, flock: [1, 1], rare: 0.2, likes: 'ground', beat: 1.6, plays: [0, 0, 1], mid: 4, sheds: 'ip', drop: ['ii....', 'ipppp.'],
    ink: { h: ['green', 0], a: ['hair', 1], f: ['skin', 3], s: ['blue', 3], t: ['wood', 1], k: ['ink', 0], p: ['wood', 4], i: ['iron', 4] },
    up: ['...hhh..', '.i.aff..', '.ipsss..', '...psf..', '...sss..'],
    legs: legs('.'),
    act: [['ii.hhh...', '.p.aff...', '..pfsf...', '...sss...', '...sss...', '...tt..pp', '..t..t.pp', '..k..k.pp'], ['...hhh...', '...aff...', '...sss...', '...ssffp.', '...sss.ii', '...tt..pp', '..t..t.pp', '..k..k.pp']],
    rest: [['...hhh..', '...aff..', '...sss..', '...ssf..', '...tttt.', '......k.']],
  },
  // ------------------------------------------------------------ the dry Aegean
  shepherd: {
    name: 'Shepherd', land: 'aegean', size: '1.7 metres tall', does: 'dances when he thinks nobody sees', pace: 2.4, flock: [1, 1], rare: 0.2, by: 'sheep', likes: 'ground', lazy: 0.3, beat: 2.5, mid: 3, sheds: 'p', drop: ['pppppp'],
    ink: { h: ['red', 2], a: ['hair', 0], f: ['skin', 3], v: ['ink', 1], s: ['white', 5], w: ['white', 4], k: ['red', 1], p: ['wood', 1], r: ['red', 2] },
    up: ['..hh.pp', '..aff.p', '..vsv.p', '..vsvfp', '..rsr.p', '.sssssp'],
    legs: [['..ww..p', '..kk..p'], ['.w..w.p', '.k..k.p'], ['..w.w.p', '..k.k.p']],
    act: [['..hh...', '..aff..', 'f.vsv.f', '.svsvs.', '..rsr..', '.sssss.', '..w..w.', '..k...k'], ['f.hh..f', '.saffs.', '..vsv..', '..vsv..', '..rsr..', '.sssss.', '.w..w..', 'k...k..']],
    rest: [['..hh...', '..aff..', '..vsv..', '..vsf..', '.ssssw.', '.....k.']],
  },
  thorn: {
    name: 'Brushwood gatherer', land: 'aegean', size: '1.5 metres tall', does: 'stoops for another stick', pace: 1.5, flock: [1, 2], rare: 0.18, likes: 'ground', beat: 0.8, mid: 5, sheds: 'eE', drop: ['.EeEe.', 'eEeEeE', 'EeEeEe'],
    ink: { e: ['thorn', 1], E: ['thorn', 3], b: ['ink', 1], c: ['dusk', 0], f: ['skin', 3], k: ['ink', 0] },
    up: ['.EeE.....', 'eEeebbb..', 'EeEebff..', 'eEebbbb..', '.eEebbcf.', '....bbb..', '...bbbb..'],
    legs: [['...bccb..', '....kk...'], ['...bccb..', '...k..k..'], ['...bccb..', '....k.k..']],
    act: [['.........', '.EeE.....', 'eEeebbb..', 'EeEebff..', 'eEebbbbf.', '.eEebbcf.', '...bbb..e', '...bccbEe', '....kk.eE'], ['.........', '.EeE.....', 'eEeebbb..', 'EeEebffe.', 'eEebbbbfe', '.eEebbc..', '...bbbb..', '...bccb..', '....kk..e']],
    rest: [['....bbb..', '....bff..', '....bbb..', '.EeEbbbf.', 'eEeEbbbb.', 'EeEebccbk']],
  },
  // ------------------------------------------------------------ olives, vines and corn
  farmer: {
    name: 'Farmer', land: 'olives', size: '1.7 metres tall', does: 'hoes the ground', pace: 2.4, flock: [1, 2], rare: 0.2, likes: 'ground', beat: 1.4, mid: 4, sheds: 'ip', drop: ['ii....', 'ipppp.'],
    ink: { h: ['wheat', 3], a: ['hair', 1], f: ['skin', 3], s: ['canvas', 3], v: ['green', 0], t: ['blue', 1], k: ['wood', 0], p: ['wood', 1], i: ['iron', 4] },
    up: ['..hhhhh.', '.i.aff..', '.ipsss..', '...psf..', '...vvv..'],
    legs: legs('.'),
    act: [['ii.......', 'iphhhhh..', '..paff...', '..fsfs...', '...sss...', '...vvv...', '...tt....', '..t..t...', '..k..k...'], ['.........', '..hhhhh..', '...aff...', '...sss...', '...ssffp.', '...vvv..p', '...tt...i', '..t..t.ii', '..k..k...']],
    rest: [['..hhhhh.', '...aff..', '...sss..', '...ssf..', '...tttt.', '......k.']],
  },
  picker: {
    name: 'Olive picker', land: 'olives', size: '1.6 metres tall', does: 'beats down the olives with a pole', pace: 2, flock: [1, 2], rare: 0.2, likes: 'ground', beat: 2, mid: 3, sheds: 'bo', drop: ['.o..o', 'obbo.', '.bb.o'],
    ink: { h: ['white', 5], f: ['skin', 3], s: ['white', 4], r: ['red', 2], q: ['red', 1], b: ['wood', 3], o: ['ink', 1], p: ['wood', 3], k: ['wood', 0] },
    up: ['..hhh..', '..hff..', '..sss..', '..ssfo.', '..rrbbb', '..rrrb.'],
    legs: [['.rqrr..', '..kk...'], ['.rqrr..', '.k..k..'], ['.rqrr..', '..k.k..']],
    act: [['......p..', '......p..', '..hhhp...', '..hffp...', '..ssf....', '..sfs....', '..rrr....', '..rrr....', '.rqrr..o.', '..kk..bbb'], ['........p', '.......p.', '..hhh.p..', '..hffp...', '..ssf....', '..sfs....', '..rrr....', '..rrr....', '.rqrr..o.', '..kk..bbb']],
    rest: [['..hhh....', '..hff....', '..sss....', '..ssf..o.', '..rrrrbbb', '.rrqrrkbb']],
  },
  // ------------------------------------------------------------ the marsh
  rider: {
    name: 'Mounted herdsman', land: 'marsh', size: '1.4 metres at the horse’s shoulder', does: 'raises his hat', pace: 4, flock: [1, 1], rare: 0.2, by: 'buffalo', likes: 'ground', beat: 0.7,
    ink: { a: ['white', 4], b: ['white', 2], c: ['white', 5], m: ['white', 3], k: ['iron', 1], h: ['ink', 0], f: ['skin', 3], s: ['blue', 2], t: ['wood', 1], p: ['wood', 4], i: ['iron', 4] },
    up: ['.........i...', '....hhh.p....', '....hff.p....', '....sss.pma..', '....ssffmcaa.', '....sssmca.k.', '.ccctttmca...', 'mcaaatcca....', 'm.aaakab.....'],
    legs: [['m.ab..ab.....', '..ab..ab.....', '..kk..kk.....'], ['m.ab..ab.....', '.a..ba..b....', '.k..kk...k...'], ['m.ab..ab.....', '...ab.ab.....', '..k.k.kk.....']],
    act: [['....hhhf......', '....hff.......', '....sss..ma...', '....sssfmcaa..', '....sssmca.k..', '.ccctttmca....', 'mcaaatcca.....', 'm.aaakab......', 'm.ab..ab......', '..ab..ab......', '..kk..kk......'], ['.......hh.....', '....hhfh......', '....hff.......', '....sss..ma...', '....sssfmcaa..', '....sssmca.k..', '.ccctttmca....', 'mcaaatcca.....', 'm.aaakab......', '.mab..ab......', '..ab..ab......', '..kk..kk......']],
    rest: [['....hhh.p....', '....hff.p....', '....sss.p....', '....ssffp....', '....sss.p.m..', '.ccctttcmcaa.', 'mcaaatccaca.k', 'm.aaakab.....', 'm.ab..ab.....', '..ab..ab.....', '..kk..kk.....']],
  },
  reeder: {
    name: 'Reed cutter', land: 'marsh', size: '1.7 metres tall', does: 'cuts reeds with a sickle', pace: 2, flock: [1, 2], rare: 0.18, likes: 'ground', beat: 1.2, mid: 4, sheds: 'gG', drop: ['gGgGgg.', '.GgGgGg'],
    ink: { h: ['wheat', 2], a: ['hair', 0], f: ['skin', 2], s: ['tan', 2], t: ['silt', 1], k: ['silt', 0], i: ['iron', 4], g: ['reed', 3], G: ['reed', 1] },
    up: ['...gGg...', '.ggGggGg.', '..hhhhh..', '...aff...', '...sss...', '...ssf...', '...sss...'],
    legs: legs('.').map((rows) => rows.map((r) => `${r}.`)),
    act: [['..hhhhh..', '...aff...', '..ssss.gg', '..sssffgG', '..sss..Gg', '..tt.i.gG', '.t..tiiGg', '.k..k..gG'], ['..hhhhh..', '...aff...', '..sssf...', '..sss.ff.', '..sss..iG', '..tt..iig', '.t..t..gG', '.k..k.GgG']],
    rest: [['..hhhhh..', '...aff...', '...sss...', '...ssf...', '...tttt..', '......k..']],
  },
  // ------------------------------------------------------------ the bathers, on any shore
  sunbather: {
    name: 'Sunbather', size: '1.7 metres long', does: 'lies on a towel and waves a foot', pace: 2.4, flock: [1, 1], rare: 0.28, likes: 'sand', lazy: 0.45, beat: 0.8, mid: 5, keeps: true, aside: -1,
    prop: ['...rrwwrr....', '..rwwrrwwr...', '.rwwrrrrwwr..', '......p......', '......p......', '......p......', '......p......', '.bybybybybyb.', 'bybybybybybyb'],
    ink: { h: ['wheat', 4], a: ['hair', 1], f: ['skin', 3], s: ['red', 2], w: ['white', 5], k: ['skin', 2], r: ['red', 2], p: ['wood', 1], b: ['blue', 3], y: ['blue', 4] },
    up: ['....aaa....', '....aff....', '....sss....', '....wwf....', '....sss....'],
    legs: legs('..', 'f').map((rows) => rows.map((r) => `${r}..`)),
    act: [['......f....', '......f....', 'aaswswf.f..', 'afswswwfff.'], ['........f..', '.......f...', 'aaswswff...', 'afswswwffff']],
    rest: [['.hh........', 'hhhhswwffff', 'affswswwffk']],
  },
  castler: {
    name: 'Sandcastle builder', size: '1.7 metres tall', does: 'digs, and pats it into shape', pace: 2.4, flock: [1, 1], rare: 0.2, likes: 'sand', lazy: 0.1, beat: 1.2, mid: 3, keeps: true, aside: 11, sheds: 'pi', drop: ['ppi'],
    prop: ['...rr....', '...r.....', '...p.....', '..ccc....', 'c.cdc.c..', 'cccccccc.', 'cdccdcdc.', 'ccccccccc'],
    ink: { h: ['gold', 2], g: ['fire', 1], a: ['hair', 1], f: ['skin', 3], s: ['blue', 2], w: ['white', 5], k: ['skin', 2], p: ['wood', 1], i: ['red', 2], r: ['red', 2], c: ['beach', 2], d: ['beach', 0] },
    up: ['..hhh..', '.ggggg.', '..aff..', '..sss..', '..wwfp.', '..sss.p'],
    legs: [['..ff..i', '..kk...'], ['.f..f.i', '.k..k..'], ['..f.f.i', '..k.k..']],
    act: [['..hhh......', '.ggggg.....', '..aff......', '..ssss.....', '..wwwfp....', '.fsss..p...', '.kff....i..'], ['..hhh......', '.ggggg.....', '..aff..p...', '..ssssfpi..', '..www......', '.fsss......', '.kff.......']],
    rest: [['..hhh..', '.ggggg.', '..aff..', '..sss..', '..wwf..', '..ssff.', '.....k.']],
  },
  swimmer: {
    name: 'Swimmer', size: '1.7 metres long', does: 'floats and blows like a whale', pace: 2, flock: [1, 3], rare: 0.22, likes: 'swim', lazy: 0.3, beat: 1.4, plays: [0, 1, 0, 0], afloat: true,
    ink: { r: ['red', 2], f: ['skin', 3], w: ['foam', 2], v: ['foam', 0], s: ['red', 2], o: ['gold', 2], y: ['white', 5], k: ['skin', 2] },
    up: ['....rr....', '....ff....', '...fsff...', '..vwwwv...'], legs: [[], [], []],
    swim: [['...f......', '..f..rr...', 'vwfsffff..', '.vwwvwwwv.'], ['.....rr...', '..f.fff...', 'vwfssff...', 'wvwwvwwv..']],
    flee: [['w..f..rr..', '.wf..fff..', 'vwfsffffw.', 'wvwwvwwwvw'], ['.w...rr...', 'w.f.fff.w.', 'wwfssfff.w', 'wvwwvwwwvv']],
    act: [['......w...', '..f...w...', '.vf.srff..', 'vwwssffrv.', '.vwwwwwv..'], ['.....w.w..', '......w...', '..f..rff..', 'vwfssffrv.', '.vwwwwwv..']],
    rest: [['....rr....', '....ff....', '..oyffoyo.', '.oyofsoyof', '..vwwwwwv.']],
  },
  paddler: {
    name: 'Paddle boarder', size: '1.7 metres tall', does: 'nearly falls in', pace: 2.6, flock: [1, 1], rare: 0.25, likes: 'swim', lazy: 0.2, beat: 3, afloat: true,
    ink: { h: ['ink', 0], a: ['hair', 0], f: ['skin', 3], s: ['white', 5], b: ['blue', 2], p: ['wood', 3], o: ['gold', 2], O: ['fire', 1], w: ['foam', 2], v: ['foam', 0] },
    up: ['......p....', '....hhh....', '....aff....', '....sssp...', '....bbfp...', '....sssp...', '....ff.p...', '....ff.p...', '.ooooooOooo', '..vwwvvpvw.'], legs: [[], [], []],
    swim: [['.....pf....', '....hhh....', '....affp...', '....sssp...', '....bbfp...', '....sss.p..', '....ff..p..', '...f..f.pp.', '.ooooooOooo', '..vwwvvwvw.'], ['.....f.....', '....hhp....', '....aff....', '....ssp....', '....bfb....', '....ps.....', '....pf.....', '...pf.f....', '.oopoooOooo', 'vwwwvvwvv..']],
    flee: [['........hh..', '.f.....haf..', '..ffsbsssff.', '.oooooooOoof', 'wvwwvvwvwwvw'], ['w.......hh..', '.w.....haf.w', 'ffffsbssfff.', '.oooooooOooo', 'vwwvwwvvwfwv']],
    act: [['....hhh....', '.f..aff..f.', '..ssssss...', '....bbbpppp', '....sss....', '...ff.f....', '...f...f...', '.ooooooOooo', '..vwwvvwvw.'], ['...f.....f.', '...hhh..s..', '...affss...', '..ssss.....', 'ppppbbb....', '....sss....', '....f.ff...', '...f...f...', '.ooooooOooo', '..wvwvvwv..']],
    rest: [['....hhh....', '....aff....', '....sss....', '....bbf....', '....sfff...', '.ooooooOooo', '..vwwvvwvw.']],
  },
};
/** Those of each kind of land, by its look; and those of any shore. */
export const PEOPLE = {
  jungle: ['fisher', 'gatherer'],
  desert: ['cameleer', 'jarwoman'],
  limestone: ['goatherd', 'woodcutter'],
  aegean: ['shepherd', 'thorn'],
  olives: ['farmer', 'picker'],
  marsh: ['rider', 'reeder'],
};
export const BATHERS = ['sunbather', 'castler', 'swimmer', 'paddler'];
