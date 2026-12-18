// Every man aboard has a name, for the crew lists: the Kestrel's people are
// British tars, the Black Gannet's French matelots. Some go by their names,
// some by what their messmates call them, and some by the ship's own gear.
// Names are drawn from a shuffled pool for each side, so no two men in a
// battle share one until the pool runs dry; only then do they come round again.
// Pure rules, like ship.js: no DOM.

/** Whole names for the British side: plain names, sailors' nicknames, and names out of the bosun's locker. */
const BRITISH = [
  'John Smith', 'Will Cooper', 'George Bell', 'Harry Ward', 'Ned Fisher', 'Alf Turner', 'Bert Cole', 'Jack Hale',
  'Tom Price', 'Fred Mason', 'Ike Webb', 'Seth Barlow', 'Abel Crisp', 'Noah Pratt', 'Josh Hood', 'Jem Platt',
  'Dan Ruddock', 'Eli Harker', 'Hal Pruitt', 'Toby Fench', 'Walt Moss', 'Ralph Dunn', 'Owen Pugh', 'Dai Evans',
  'Rhys Lloyd', 'Paddy Doyle', 'Mick Flynn', 'Jock Reid', 'Angus Bain', 'Rab Muir', 'Hamish Gow', 'Silas Kemp',
  'Salty Pete', 'Barnacle Bill', 'Lucky Jim', 'Mad Jack', 'Long Tom', 'Old Ned', 'Smiler', 'Gobbo', 'Nobby Clark',
  'Dusty Miller', 'Knocker White', 'Chalky Black', 'Spud Murphy', 'Tiny Tubbs', 'Happy Hal', 'Sunny Jim', 'Lofty',
  'Davy Jones', 'Jack Tar', 'Ned Bowline', 'Tom Hawser', 'Sam Scupper', 'Kit Halyard', 'Jim Capstan', 'Bob Keel',
  'Jem Spar', 'Tom Bilge', 'Nat Anchor', 'Will Lanyard', 'Ben Bosun', 'Dick Davit', 'Joe Grog', 'Hob Hardtack',
  'Sam Rudd', 'Ben Marlin', 'Joe Pike', 'Will Starling', 'Harry Gunn', 'Nick Fathom', 'Ollie Oakum', 'Matt Mizzen',
];
const BRITISH_FIRST = ['Tom', 'Jack', 'Will', 'Ned', 'Sam', 'Joe', 'Ben', 'Dan', 'Jem', 'Kit', 'Hal', 'Bob', 'Alf', 'Bert', 'Wat', 'Abe', 'Zeb', 'Jos', 'Nat', 'Ike'];
const BRITISH_LAST = ['Brown', 'Green', 'Hill', 'Wood', 'Lane', 'Shaw', 'Gale', 'Frost', 'Holt', 'Marsh', 'Cribb', 'Tate', 'Bligh', 'Rook', 'Hobbs', 'Penn', 'Crane', 'Dyer', 'Finch', 'Bunce'];
const BRITISH_CAPTAINS = ['Harding', 'Crowe', 'Fanshawe', 'Marlowe', 'Thursby', 'Pym', 'Ashcombe', 'Penrose', 'Kettering'];

/** And for the French: plain names (a good many Bretons), nicknames, and names from the rigging. */
const FRENCH = [
  'Jean Martin', 'Pierre Roux', 'Louis Blanc', 'Henri Leroy', 'Jacques Morel', 'Paul Girard', 'Marcel Faure',
  'Luc Bonnet', 'René Dumas', 'Émile Picard', 'Gaston Brun', 'Félix Caron', 'Hugo Marchand', 'Yves Le Goff',
  'Loïc Kerbrat', 'Erwan Tanguy', 'Gilles Perrin', 'Denis Huet', 'Rémi Vidal', 'Max Aubert', 'Théo Collin',
  'Basile Roy', 'Anatole Fort', 'Bastien Gros', 'Fabien Noël', 'Lucien Michaud', 'Armand Pons', 'Achille Bazin',
  'Gustave Lenoir', 'Yann Le Floch', 'Goulven Riou', 'Mathurin Le Bris',
  'Gros Louis', 'Petit Jean', "P'tit Loup", 'Le Borgne', 'Bouboule', 'Moustache', 'Coco', 'Fifi', 'Le Rat',
  'Croquemort', 'Tonneau', 'Bigorneau', 'La Sardine', 'Le Homard', 'Biscotte', 'Grand Paul', 'Pépère', 'Ti-Jean', 'Lulu',
  'Jean Bart', 'Pierre Ancre', 'Paul Mât', 'Louis Voile', 'Marin Lamer', 'Yann Écume', 'Jo Hauban', 'Jules Cabestan',
  'Hervé Bâbord', 'Tanguy Tribord', 'Gaspard Vergue', 'Loïc Hune', 'Malo Brise', 'Noé Galion', 'Félix Corsaire',
  'Ange Misaine', 'Jojo Grappin', 'Didier Drisse',
];
const FRENCH_FIRST = ['Jean', 'Paul', 'Luc', 'Marc', 'Yann', 'René', 'Guy', 'Noël', 'Jules', 'Loïc', 'Malo', 'Gilles', 'Rémi', 'Félix', 'Léon', 'Hervé', 'Alain', 'Denis', 'Yves', 'Max'];
const FRENCH_LAST = ['Durand', 'Petit', 'Moreau', 'Simon', 'Laurent', 'Garnier', 'Faure', 'Mercier', 'Blanc', 'Guérin', 'Boyer', 'Lucas', 'Joly', 'Gautier', 'Perrot', 'Riou', 'Le Gall', 'Tanguy', 'Caradec', 'Nédélec'];
const FRENCH_CAPTAINS = ['Duval', 'Lacroix', 'Rochefort', 'Kergariou', 'Villiers', 'Daubigny', 'Lemaître', 'Saint-Aubin', 'Kervéguen'];

const SIDES = {
  player: { names: BRITISH, first: BRITISH_FIRST, last: BRITISH_LAST, captains: BRITISH_CAPTAINS, rank: 'Capt.' },
  enemy: { names: FRENCH, first: FRENCH_FIRST, last: FRENCH_LAST, captains: FRENCH_CAPTAINS, rank: 'Capitaine' },
};

/** Each side's names still to give out this run (refilled, freshly shuffled, when they're all used). */
const pools = new Map();

/** A shuffled copy of `list`. */
function shuffled(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** The next name from a pool: the whole names first, then first names and surnames put together. */
function draw(key, fill) {
  let pool = pools.get(key);
  if (!pool?.length) {
    pool = fill();
    pools.set(key, pool);
  }
  return pool.pop();
}

/**
 * Name a ship's company of `team`: her captain by his rank and surname, and
 * every other man from his side's pool.
 */
export function nameCrew(crew, team) {
  const side = SIDES[team] ?? SIDES.player;
  for (const c of crew) {
    if (c.captain) {
      c.name = `${side.rank} ${draw(`${team}:captain`, () => shuffled(side.captains))}`;
    } else {
      c.name = draw(team, () => {
        const combos = side.first.flatMap((f) => side.last.map((l) => `${f} ${l}`));
        // Popped from the end: the whole names come first.
        return [...shuffled(combos), ...shuffled(side.names)];
      });
    }
  }
}
