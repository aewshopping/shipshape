// Every man aboard has a name, for the crew lists: the Kestrel's people are
// British tars, the Black Gannet's French matelots, named as men were in the
// age of sail. Some go by the names they were christened with, long or short,
// some by what their messmates call them, and a few by names that raise a laugh
// on the lower deck. Names are drawn from a shuffled pool for each side, so no
// two men in a battle share one until the pool runs dry; only then do they come
// round again. Pure rules, like ship.js: no DOM.

/** A ship's name cut short for a tab or a chip: the Black Gannet is the Gannet, the Lion Battery the Lion. */
export const shortName = (name) => name.replace(/^Black (?=\w)| Battery$/g, '');

/** Whole names for the British side: English, Welsh, Scots and Irish tars, sailors' nicknames, and a few jokers. */
const BRITISH = [
  // Christened names, as the muster book has them.
  'John Smith', 'William Cooper', 'George Bell', 'Harry Ward', 'Edward Fisher', 'Thomas Price', 'James Hale',
  'Horatio Bramble', 'Jeremiah Thackeray', 'Obadiah Pound', 'Ebenezer Gull', 'Bartholomew Swift', 'Josiah Fairweather',
  'Ezekiel Trelawny', 'Septimus Hart', 'Thaddeus Crump', 'Amos Kettle', 'Hezekiah Rook', 'Silas Marchbank',
  'Tobias Grimshaw', 'Jedediah Locke', 'Nathaniel Quarles', 'Phineas Cobb', 'Elijah Penhaligon', 'Cuthbert Dunn',
  'Erasmus Pike', 'Zachariah Thrum', 'Barnaby Wick', 'Ambrose Tallow', 'Gideon Blackwood', 'Lemuel Stubbs',
  'Mordecai Briggs', 'Enoch Mudge', 'Reuben Clay', 'Benjamin Starling', 'Abel Crisp', 'Noah Pratt', 'Seth Barlow',
  'Jem Platt', 'Ned Ruddock', 'Kit Harker', 'Owen Pugh', 'Dai Evans', 'Rhys Llewellyn', 'Morgan ap Howell',
  'Paddy Doyle', 'Michael Flynn', 'Cormac O\'Shea', 'Jock Reid', 'Angus MacBain', 'Hamish Gow', 'Fergus Muir',
  'Silas Kemp', 'Absalom Trigg', 'Jethro Penny', 'Nehemiah Coombe', 'Matthias Gunn', 'Caleb Fathom',
  // What their messmates call them.
  'Salty Pete', 'Barnacle Bill', 'Lucky Jim', 'Mad Jack', 'Long Tom', 'Old Ned', 'Smiler', 'Gobbo', 'Nobby Clark',
  'Dusty Miller', 'Knocker White', 'Chalky Black', 'Spud Murphy', 'Tiny Tubbs', 'Happy Hal', 'Lofty',
  'One-Eyed Jethro', 'Peg-Leg Percival', 'Toothless Tobias', 'Ginger Bob', 'Black Dick', 'Gentleman Joe',
  // And the jokers of the mess.
  'Seasick Sidney', 'Bilgewater Bob', 'Wobbly Wilfred', 'Horace Hornswoggle', 'Ebenezer Scuttlebutt',
  'Percy Pickles', 'Dandy Dick Daintree', 'Mungo Grogblossom', 'Sir Reginald Soggybottom', 'Lubber Larkin',
  'Admiral Nobody', 'Bartholomew Bumfrey', 'Cuthbert Cutlass-Smythe', 'Ned Noggin', 'Davy Jones', 'Jack Tar',
  'Tom Bowline', 'Sam Scupper', 'Kit Halyard', 'Jim Capstan', 'Joe Grog', 'Hob Hardtack', 'Ollie Oakum',
];
const BRITISH_FIRST = [
  'Tom', 'Jack', 'Will', 'Ned', 'Sam', 'Joe', 'Ben', 'Dan', 'Jem', 'Kit', 'Hal', 'Bob', 'Alf', 'Abe', 'Zeb', 'Nat',
  'Horatio', 'Jeremiah', 'Obadiah', 'Ebenezer', 'Josiah', 'Ezekiel', 'Silas', 'Amos', 'Elijah', 'Thaddeus', 'Barnaby',
  'Septimus', 'Bartholomew', 'Cuthbert', 'Erasmus', 'Jethro', 'Gideon', 'Ambrose', 'Lemuel', 'Tobias',
];
const BRITISH_LAST = [
  'Brown', 'Green', 'Hill', 'Wood', 'Lane', 'Shaw', 'Gale', 'Frost', 'Holt', 'Marsh', 'Cribb', 'Tate', 'Rook', 'Hobbs',
  'Penn', 'Crane', 'Dyer', 'Finch', 'Bunce', 'Thackeray', 'Fairweather', 'Grimshaw', 'Trelawny', 'Quarles',
  'Penhaligon', 'Blackwood', 'Stubbs', 'Tallow', 'Mudge', 'Coombe', 'Wickham', 'Pennyfeather', 'Ashdown', 'Kettlewell',
];
const BRITISH_CAPTAINS = [
  'Harding', 'Crowe', 'Fanshawe', 'Marlowe', 'Thursby', 'Pym', 'Ashcombe', 'Penrose', 'Kettering', 'Blandford',
  'Carrington', 'Hawksworth', 'Montague', 'Rutherford', 'Wolstenholme', 'Pettigrew',
];

/** And for the French: plain names (a good many Bretons and Provençaux), nicknames, and a few jokers. */
const FRENCH = [
  // Christened names, as the rôle d'équipage has them.
  'Jean Martin', 'Pierre Roux', 'Louis Blanc', 'Henri Leroy', 'Jacques Morel', 'Paul Girard', 'Marcel Faure',
  'Jean-Baptiste Lemaire', 'Pierre-Joseph Kervella', 'Honoré Daubenton', 'Anselme Larrieu', 'Barthélemy Cosson',
  'Hyacinthe Le Bihan', 'Fulgence Toullec', 'Sylvestre Guéguen', 'Aristide Boucher', 'Évariste Morvan',
  'Onésime Le Roux', 'Célestin Quéré', 'Narcisse Fournier', 'Isidore Lebrun', 'Toussaint Garnier', 'Prosper Malet',
  'Florentin Abgrall', 'Corentin Le Meur', 'Jean-Marie Le Pape', 'Hippolyte Vasseur', 'Théophile Roussel',
  'Mathurin Le Bris', 'Goulven Riou', 'Yann Le Floch', 'Loïc Kerbrat', 'Erwan Tanguy', 'Marius Olivier',
  'Fortuné Bonifay', 'Césaire Audibert', 'Baptistin Roux', 'Achille Bazin', 'Gustave Lenoir', 'Armand Pons',
  'Lucien Michaud', 'Basile Roy', 'Anatole Fort', 'Félix Caron', 'Émile Picard', 'René Dumas',
  // What their messmates call them.
  'Gros Louis', 'Petit Jean', "P'tit Loup", 'Le Borgne', 'Bouboule', 'Moustache', 'Coco', 'Fifi', 'Le Rat',
  'Croquemort', 'Tonneau', 'Bigorneau', 'La Sardine', 'Le Homard', 'Grand Paul', 'Pépère', 'Ti-Jean', 'Lulu',
  'Le Chauve', 'Jambe-de-Bois', 'La Balafre', 'Sans-Souci', 'Brise-Fer', 'La Tulipe',
  // And the jokers of the gamelle.
  'Gaston Fromage', 'Hercule Cornichon', 'Marius Bouillabaisse', 'Baptiste Baguette', 'Napoléon Petitpois',
  'Philibert Saucisson', 'Gustave Grosventre', 'Désiré Mal-de-Mer', 'Anatole Tirebouchon', 'Jean-Pierre Crêpe',
  'Barnabé Bouchon', 'Maxime Pétoche', 'Théodule Ratatouille', 'Eugène Escargot', 'Valentin Vinaigre',
  'Jean Bart', 'Marin Lamer', 'Yann Écume', 'Jo Hauban', 'Jules Cabestan', 'Hervé Bâbord', 'Tanguy Tribord',
  'Gaspard Vergue', 'Malo Brise', 'Ange Misaine', 'Jojo Grappin',
];
const FRENCH_FIRST = [
  'Jean', 'Paul', 'Luc', 'Marc', 'Yann', 'René', 'Guy', 'Noël', 'Jules', 'Loïc', 'Malo', 'Gilles', 'Rémi', 'Félix',
  'Léon', 'Hervé', 'Yves', 'Honoré', 'Anselme', 'Barthélemy', 'Hyacinthe', 'Sylvestre', 'Aristide', 'Évariste',
  'Célestin', 'Isidore', 'Toussaint', 'Prosper', 'Corentin', 'Hippolyte', 'Théophile', 'Fortuné', 'Jean-Baptiste',
];
const FRENCH_LAST = [
  'Durand', 'Petit', 'Moreau', 'Simon', 'Laurent', 'Garnier', 'Faure', 'Mercier', 'Blanc', 'Guérin', 'Boyer', 'Lucas',
  'Joly', 'Gautier', 'Perrot', 'Riou', 'Le Gall', 'Tanguy', 'Caradec', 'Nédélec', 'Le Bihan', 'Kervella', 'Abgrall',
  'Larrieu', 'Daubenton', 'Toullec', 'Quéré', 'Vasseur', 'Bonifay', 'Audibert', 'Le Goff', 'Kerjean',
];
const FRENCH_CAPTAINS = [
  'Duval', 'Lacroix', 'Rochefort', 'Kergariou', 'Villiers', 'Daubigny', 'Lemaître', 'Saint-Aubin', 'Kervéguen',
  'Montbazon', 'Beaurivage', 'Desrochers', 'La Ferronnière', 'Kerlérec', 'Valmonde', 'Castagnac',
];

/** And for neutrals: Dutchmen to a man, about their own business. */
const NEUTRAL = [
  'Jan de Boer', 'Piet Hein', 'Klaas Visser', 'Dirk van Dam', 'Hendrik Mulder', 'Joost Bakker', 'Maarten Smit', 'Cornelis Kuiper',
  'Willem de Zwijger', 'Gerrit Brouwer', 'Teunis Schaap', 'Pauwels Kaas', 'Adriaen Haring', 'Lubbert Zoutman', 'Krijn Kabeljauw',
  'Evert Stuurman', 'Harmen Poffertjes', 'Jacob Snoek', 'Wobbe Zeeziek', 'Kees Klompen', 'Hans Brinker', 'Barend Botter', 'Sjaak Schol',
  'Gijs Garnaal', 'Oude Piet', 'Lange Jan', 'Dikke Daan', 'Rode Rutger', 'Stille Willem',
];
const NEUTRAL_FIRST = ['Jan', 'Piet', 'Klaas', 'Dirk', 'Joost', 'Maarten', 'Gerrit', 'Teunis', 'Huib', 'Wouter', 'Bram', 'Hendrik', 'Cornelis', 'Pieter', 'Jurriaan'];
const NEUTRAL_LAST = ['de Vries', 'Jansen', 'van Dijk', 'Bakker', 'Visser', 'de Groot', 'Mulder', 'Dekker', 'van Leeuwen', 'Kok', 'van den Berg', 'Meijer', 'Hoekstra', 'Dijkstra'];
const NEUTRAL_CAPTAINS = [
  'van der Meer', 'de Ruijter', 'Bontekoe', 'Tasman', 'van Houten', 'Schouten', 'Barentsz', 'de Witt', 'van Rijn', 'Hooft', 'Kloosterman',
  'Zeeman', 'van Gent', 'Roggeveen', 'van Wassenaer', 'Kortenaer',
];

/** The Sultan's gunners, in the batteries of his own port. */
const TURKISH = ['Hasan the Cannon', 'Black Mehmed', 'Osman One-Ear', 'Ali of Trebizond', 'Long Ibrahim', 'Yusuf the Quiet', 'Mustafa Half-Moustache', 'Kara Bekir', 'Selim Who Naps', 'Ahmed the Coffee', 'Deli Hüseyin', 'Süleyman the Lesser'];
const TURKISH_FIRST = ['Ahmed', 'Mehmed', 'Mustafa', 'Hasan', 'Hüseyin', 'Ali', 'Osman', 'Ömer', 'Yusuf', 'Ibrahim', 'Ismail', 'Bekir', 'Halil', 'Murad', 'Salih'];
const TURKISH_LAST = ['of Bursa', 'of Izmir', 'of Edirne', 'of Trebizond', 'of Sinop', 'of Konya', 'of Üsküdar', 'of Galata', 'of Varna', 'of Candia'];

const SIDES = {
  player: { names: BRITISH, first: BRITISH_FIRST, last: BRITISH_LAST, captains: BRITISH_CAPTAINS, rank: 'Capt.' },
  enemy: { names: FRENCH, first: FRENCH_FIRST, last: FRENCH_LAST, captains: FRENCH_CAPTAINS, rank: 'Capitaine' },
  neutral: { names: NEUTRAL, first: NEUTRAL_FIRST, last: NEUTRAL_LAST, captains: NEUTRAL_CAPTAINS, rank: 'Schipper' },
  sultan: { names: TURKISH, first: TURKISH_FIRST, last: TURKISH_LAST, captains: ['Hasan'], rank: 'Kapudan' },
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

/** A man made captain, by his rank and surname: "Ned Ruddock" is "Capt. Ruddock" from now on. */
export const promoted = (name, team) => `${(SIDES[team] ?? SIDES.player).rank} ${name.split(' ').at(-1)}`;
