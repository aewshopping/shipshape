// Every ship has a name that was borne in her own navy by a ship of her kind, or as near as can be found, and every man aboard has one too, for the
// crew lists: the English ships' people are British tars, the French ones' matelots, named as men were in the
// age of sail. Some go by the names they were christened with, long or short,
// some by what their messmates call them, and a good many by names that raise a laugh
// on the lower deck. Names are drawn from a shuffled pool for each side, so no
// two men in a battle share one until the pool runs dry; only then do they come
// round again. Pure rules, like ship.js: no DOM.

import { HULLS } from './config.js';

/** A ship's name cut short for a tab or a chip: the Lion Battery is the Lion, the Charles Galley the Charles. */
export const shortName = (name) => name.replace(/ (Battery|Galley)$/, '');

/**
 * Each side's ships, by their hulls: a name for each place in a squadron, its flagship first, so however it's made up no two ships of it share one (each name is found only once on a side). Nearly all are the
 * names of real ships of that navy and about that kind in the wars of 1778 to 1815: what was a cutter is a sloop here, and what was a sloop of war or a corvette a brig. (Nobody named a rowing boat: they go by what they were.)
 */
const SHIP_NAMES = {
  player: {
    line: ['Victory', 'Bellerophon', 'Agamemnon', 'Goliath', 'Zealous', 'Audacious', 'Theseus', 'Culloden', 'Majestic', 'Orion', 'Defence', 'Minotaur', 'Alexander', 'Captain', 'Temeraire', 'Colossus'],
    frigate: ['Arethusa', 'Euryalus', 'Amazon', 'Phoebe', 'Boadicea', 'Emerald', 'Terpsichore', 'Seahorse', 'Lively', 'Naiad', 'Pallas', 'Southampton', 'Unicorn', 'Sirius', 'Ethalion', 'Amphion'],
    brig: ['Pelican', 'Harpy', 'Curlew', 'Raven', 'Childers', 'Scourge', 'Fairy', 'Weazle', 'Racoon', 'Swallow', 'Despatch', 'Hound', 'Ferret', 'Diligence', 'Busy', 'Espoir'],
    sloop: ['Sprightly', 'Alert', 'Ranger', 'Viper', 'Cockatrice', 'Fox', 'Pigmy', 'Swift', 'Seaflower', 'Trial', 'Rattler', 'Flying Fish', 'Courser', 'Lurcher', 'Griffin', 'Kite'],
    bomb: ['Terror', 'Aetna', 'Thunder', 'Infernal', 'Explosion', 'Sulphur', 'Volcano', 'Hecla', 'Stromboli', 'Zebra', 'Perseus', 'Tartarus', 'Meteor', 'Fury', 'Blast', 'Firedrake'],
    gunboat: ['Haughty', 'Pouncer', 'Growler', 'Spiteful', 'Bruiser', 'Biter', 'Boxer', 'Bouncer', 'Tigress', 'Hasty', 'Attack', 'Steady', 'Conquest', 'Defender', 'Grappler', 'Swinger'],
    galley: ['James Galley', 'Mary Galley', 'Dependence', 'Cornwallis', 'Vindictive', 'Comet', 'Crane', 'Clinton', 'Vaughan', 'Hussar', 'Delaware', 'Arbuthnot', 'Philadelphia', 'Vixen', 'Adder', 'Alligator'],
    rowboat: ['Longboat', 'Pinnace', 'Captain’s Gig', 'Launch', 'Barge', 'Yawl', 'Cutter', 'Skiff', 'Wherry', 'Dinghy', 'Coble', 'Punt', 'Galliot', 'Bumboat', 'Lighter', 'Cockboat'],
    trawler: ['Happy Return', 'Two Brothers', 'Endeavour', 'Providence', 'Hopewell', 'Sarah Ann', 'Mary Jane', 'Industry', 'Friendship', 'Boy Thomas', 'Ceres', 'Prosperous', 'Fortitude', 'Young William', 'Betsy', 'Blessing'],
    whaler: ['Enderby', 'Volunteer', 'Britannia', 'Henrietta', 'Manchester', 'Greenland', 'Royal Bounty', 'Aurora', 'Lively Nancy', 'Cyrus', 'Eliza Swan', 'Baffin', 'Esk', 'Neptune', 'Samuel', 'Phoenix'],
    fluyt: ['Hindostan', 'Halsewell', 'Royal Charlotte', 'Earl Camden', 'Lord Nelson', 'Kent', 'Bounty', 'Mayflower', 'Susan Constant', 'Godspeed', 'Coutts', 'Wexford', 'Ganges', 'Exeter', 'Cumberland', 'Dorsetshire'],
  },
  enemy: {
    line: ['Redoutable', 'Bucentaure', 'Formidable', 'Indomptable', 'Heureux', 'Aquilon', 'Conquérant', 'Spartiate', 'Mercure', 'Timoléon', 'Achille', 'Fougueux', 'Héros', 'Intrépide', 'Guillaume Tell', 'Duguay-Trouin'],
    frigate: ['Belle Poule', 'Pomone', 'Virginie', 'Cornélie', 'Hortense', 'Forte', 'Prudente', 'Vertu', 'Régénérée', 'Incorruptible', 'Immortalité', 'Bellone', 'Romaine', 'Résolue', 'Sibylle', 'Loire'],
    brig: ['Curieux', 'Palinure', 'Éveillé', 'Observateur', 'Épervier', 'Colibri', 'Papillon', 'Requin', 'Abeille', 'Faune', 'Pandour', 'Sylphe', 'Diligent', 'Lynx', 'Voltigeur', 'Entreprenant'],
    sloop: ['Cerf', 'Espion', 'Vautour', 'Malin', 'Serpent', 'Hirondelle', 'Tartare', 'Surveillant', 'Clairvoyant', 'Pilote', 'Éclair', 'Courrier', 'Fouine', 'Moucheron', 'Lézard', 'Écureuil'],
    bomb: ['Salamandre', 'Foudroyante', 'Ardente', 'Tempête', 'Etna', 'Vésuve', 'Fulminante', 'Cruelle', 'Menaçante', 'Brûlante', 'Bombarde', 'Furieuse', 'Terrible', 'Tonnante', 'Belliqueuse', 'Éclatante'],
    gunboat: ['Tapageuse', 'Protectrice', 'Enflammée', 'Méchante', 'Étonnante', 'Turbulente', 'Violente', 'Chiffonne', 'Téméraire', 'Batave', 'Crâne', 'Volage', 'Mordante', 'Dangereuse', 'Importune', 'Mutine'],
    galley: ['Réale', 'Patronne', 'Dauphine', 'Superbe', 'Ferme', 'Favorite', 'Brave', 'Duchesse', 'Hardie', 'Invincible', 'Magnifique', 'Princesse', 'Valeur', 'Couronne', 'Fière', 'Conquérante'],
    rowboat: ['Chaloupe', 'Grand Canot', 'Petit Canot', 'Yole', 'Youyou', 'Baleinière', 'Pinasse', 'Felouque', 'Nacelle', 'Esquif', 'Bachot', 'Doris', 'Barque', 'Pirogue', 'Annexe', 'Batelet'],
    trawler: ['Marie-Jeanne', 'Deux Frères', 'Bonne Mère', 'Sainte-Anne', 'Saint-Pierre', 'Jeune Adèle', 'Petite Louise', 'Notre-Dame', 'Belle Hélène', 'Bon Pasteur', 'Bonne Aventure', 'Saint-Nicolas', 'Jeune Henri', 'Marie-Louise', 'Trois Amis', 'Étoile de Mer'],
    whaler: ['Harponneur', 'Cachalot', 'Canton', 'Penn', 'Necker', 'Océan', 'Lafayette', 'Dauphin', 'Amitié', 'Bon Accord', 'Nouvelle Anne', 'Constance', 'Dunkerquoise', 'Lorientaise', 'Triton', 'Union'],
    fluyt: ['Gros Ventre', 'Normande', 'Dromadaire', 'Boussole', 'Astrolabe', 'Recherche', 'Naturaliste', 'Ménagère', 'Barbue', 'Girafe', 'Nécessaire', 'Bergère', 'Étoile', 'Seine', 'Éléphant', 'Chameau'],
  },
  neutral: ['Goede Hoop', 'Vrouw Maria', 'Zeemeeuw', 'Noordster', 'Halve Maan', 'Jonge Pieter', 'Dolfijn', 'Morgenster',
    'Witte Zwaan', 'Eendracht', 'Twee Gebroeders', 'Zilveren Haring', 'Vliegend Hert', 'Roode Leeuw', 'Zeepaard', 'Vergulde Vis'],
};
/** ...and its gun batteries: the French ones' are those of the siege of Toulon, as the Republic named them. */
const FORT_NAMES = {
  player: ['King’s Battery', 'Queen’s Battery', 'Prince’s Battery', 'Castle Battery', 'Signal Battery', 'Chapel Battery', 'Mill Battery',
    'Lion Battery', 'Anchor Battery', 'Crown Battery', 'Rose Battery', 'Oak Battery', 'Bell Battery', 'Thistle Battery', 'Harp Battery', 'Star Battery'],
  enemy: ['Convention Battery', 'Montagne Battery', 'Jacobins Battery', 'Sablettes Battery', 'Farinière Battery', 'Poudrière Battery', 'Brégaillon Battery',
    'Chasse-Coquins Battery', 'Petite Rade Battery', 'Grande Rade Battery', 'Faron Battery', 'République Battery', 'Liberté Battery', 'Égalité Battery', 'Fraternité Battery', 'Marine Battery'],
};
/** What the `k`th place in a side's squadron is called, with a ship (or a battery) of `hull` in it. */
export const nameFor = (team, k, hull) => (hull in HULLS && HULLS[hull].fort ? FORT_NAMES[team]?.[k] : null) ?? (SHIP_NAMES[team][hull] ?? SHIP_NAMES[team].frigate ?? SHIP_NAMES[team])[k];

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
  'Archibald Bilge', 'Rusty Cutlass', 'Walter Logged', 'Cap’n Nearly', 'Unable Seaman Lunt', 'Billy Bunkmate', 'Ray Ling', 'Bea Calmed', 'Anne Chovy', 'Barney Cull',
  'Spider Webb', 'Cobb Webb', 'Nora Starboard', 'Wilf Sinkwell', 'Not-Me Norris', 'Two-Pints Trevor', 'Half-Mast Harry', 'Overboard Oswald', 'Port-Side Stan', 'Seaweed Steve', 'Roger Jolly',
  'Mal de Mer Malcolm', 'Phil McHammock', 'Gus Ting-Gale', 'Lee Shore', 'Cliff Ahead', 'Eddy Whirlpool', 'Doc Side', 'Sandy Banks', 'Marina Berth', 'Rhoda Boat', 'Hugh Jammock',
  'Nobby Knotts', 'Granny Knott', 'Reef Knott', 'Ivor Plank', 'Hardtack Hettie', 'Weevil Wendell', 'Soggy Biscuit', 'Limey Lime-Juice', 'Scurvy Scott', 'Crispin Mainbrace',
  'Lord Nelson’s Cousin', 'Ferdinand Puddle', 'Mildred Mizzen', 'Mister Fidget', 'Parrotless Pete', 'Wrong-Boot Wally', 'Nine-Toes Nigel', 'Ten-Thumbs Tarquin', 'Gullible Travers',
  'Blind Drunk Duncan', 'Sleepy Hollis', 'Fishcake Fred', 'Turnip Jones', 'Bosun’s Nephew', 'Duckfoot Dudley', 'Plank Walker', 'Cabin Fever Kev', 'The Other John Smith', 'Algernon Webb',
];
const BRITISH_FIRST = [
  'Tom', 'Jack', 'Will', 'Ned', 'Sam', 'Joe', 'Ben', 'Dan', 'Jem', 'Kit', 'Hal', 'Bob', 'Alf', 'Abe', 'Zeb', 'Nat',
  'Horatio', 'Jeremiah', 'Obadiah', 'Ebenezer', 'Josiah', 'Ezekiel', 'Silas', 'Amos', 'Elijah', 'Thaddeus', 'Barnaby',
  'Septimus', 'Bartholomew', 'Cuthbert', 'Erasmus', 'Jethro', 'Gideon', 'Ambrose', 'Lemuel', 'Tobias', 'Salty', 'Soggy', 'Wobbly', 'Lanky', 'Grumpy', 'Lucky', 'Unlucky', 'Mungo', 'Algernon', 'Percy', 'Crusty', 'Squinty',
];
const BRITISH_LAST = [
  'Brown', 'Green', 'Hill', 'Wood', 'Lane', 'Shaw', 'Gale', 'Frost', 'Holt', 'Marsh', 'Cribb', 'Tate', 'Rook', 'Hobbs',
  'Penn', 'Crane', 'Dyer', 'Finch', 'Bunce', 'Thackeray', 'Fairweather', 'Grimshaw', 'Trelawny', 'Quarles',
  'Penhaligon', 'Blackwood', 'Stubbs', 'Tallow', 'Mudge', 'Coombe', 'Wickham', 'Pennyfeather', 'Ashdown', 'Kettlewell', 'Webb', 'Bottomley', 'Scuttle', 'Grogan', 'Puddle', 'Sprat', 'Haddock', 'Winkle', 'Whelk',
  'Bumfrey', 'Crumpet', 'Dumpling', 'Gristle', 'Noggin', 'Barnacle', 'Codswallop', 'Ramsbottom', 'Snodgrass', 'Pickles', 'Wigglesworth',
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
  'Aubin Oignon', 'Camembert Coulant', 'Roquefort le Fort', 'Clovis Cassoulet', 'Firmin Foie-Gras', 'Honoré Haricot', 'Théo Thon', 'Maurice Moule', 'Hubert Huître', 'Gédéon Grenouille',
  'Odilon Omelette', 'Pacôme Pamplemousse', 'Quentin Quiche', 'Séraphin Soufflé', 'Ulysse Ultramarin', 'Victor Vol-au-Vent', 'Wilfrid Waterzooi', 'Zéphirin Zut', 'Pas-Moi Pascal',
  'Triple-Menton', 'Trois-Poils', 'Pied-Presque-Marin', 'Jean Peuplu', 'Jean Némar', 'Alain Térieur', 'Alex Térieur', 'Guy Tare', 'Yves Rogne', 'Sacha Lut', 'Marc Assin', 'Tonton Tangage',
  'Roland Roulis', 'Le Petit Gros', 'Le Grand Petit', 'Sans-Chaussettes', 'Encore Lui', 'L’Autre Jean Martin', 'Monsieur Bof', 'Ventre-à-Terre', 'Dédé la Gaffe',
];
const FRENCH_FIRST = [
  'Jean', 'Paul', 'Luc', 'Marc', 'Yann', 'René', 'Guy', 'Noël', 'Jules', 'Loïc', 'Malo', 'Gilles', 'Rémi', 'Félix',
  'Léon', 'Hervé', 'Yves', 'Honoré', 'Anselme', 'Barthélemy', 'Hyacinthe', 'Sylvestre', 'Aristide', 'Évariste',
  'Célestin', 'Isidore', 'Toussaint', 'Prosper', 'Corentin', 'Hippolyte', 'Théophile', 'Fortuné', 'Jean-Baptiste',
];
const FRENCH_LAST = [
  'Durand', 'Petit', 'Moreau', 'Simon', 'Laurent', 'Garnier', 'Faure', 'Mercier', 'Blanc', 'Guérin', 'Boyer', 'Lucas',
  'Joly', 'Gautier', 'Perrot', 'Riou', 'Le Gall', 'Tanguy', 'Caradec', 'Nédélec', 'Le Bihan', 'Kervella', 'Abgrall',
  'Larrieu', 'Daubenton', 'Toullec', 'Quéré', 'Vasseur', 'Bonifay', 'Audibert', 'Le Goff', 'Kerjean', 'Fromage', 'Cornichon', 'Saucisson', 'Bigorneau', 'Radis', 'Croûton', 'Merluchon', 'Patate', 'Grosbidon', 'Poireau',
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
  'Gijs Garnaal', 'Piet Pannenkoek', 'Klaas Vaak', 'Joris Zonderboot', 'Bram Badwater', 'Dirk Drijfhout', 'Oude Piet', 'Lange Jan', 'Dikke Daan', 'Rode Rutger', 'Stille Willem',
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

/** And the Maltese, who've had enough of the French, and take a battery back from them. */
const MALTESE = ['Ġanni the Baker', 'Karmnu Who Owns the Boat', 'Żeppi Three-Keys', 'Big Wistin', 'Little Wistin', 'Pawlu the Bell-Ringer', 'Salvu Half-a-Goat', 'Toni the Ladder', 'Nenu of the Ovens', 'Ġużè Loud-Voice', 'Mikiel the Priest’s Cousin', 'Censu Lampuki'];
const MALTESE_FIRST = ['Ġanni', 'Pawlu', 'Ġużè', 'Karmnu', 'Salvu', 'Mikiel', 'Toni', 'Wistin', 'Żeppi', 'Nenu'];
const MALTESE_LAST = ['Borg', 'Vella', 'Camilleri', 'Zammit', 'Farrugia', 'Galea', 'Micallef', 'Grech', 'Attard', 'Cassar'];

const SIDES = {
  player: { names: BRITISH, first: BRITISH_FIRST, last: BRITISH_LAST, captains: BRITISH_CAPTAINS, rank: 'Capt.' },
  enemy: { names: FRENCH, first: FRENCH_FIRST, last: FRENCH_LAST, captains: FRENCH_CAPTAINS, rank: 'Capitaine' },
  neutral: { names: NEUTRAL, first: NEUTRAL_FIRST, last: NEUTRAL_LAST, captains: NEUTRAL_CAPTAINS, rank: 'Schipper' },
  sultan: { names: TURKISH, first: TURKISH_FIRST, last: TURKISH_LAST, captains: ['Hasan'], rank: 'Kapudan' },
  malta: { names: MALTESE, first: MALTESE_FIRST, last: MALTESE_LAST, captains: ['Borg'], rank: 'Kaptan' },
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

/** The next name from a pool. */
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
        // Popped from the end: the whole names first, and as many put together mixed in with them, so there's no telling which sort a man will have.
        const made = shuffled(combos), many = side.names.length;
        return [...made.slice(many), ...shuffled([...side.names, ...made.slice(0, many)])];
      });
    }
  }
}

/** Any one of a side's hands, with a name nobody among `taken` (a Set, and his is added to it) goes by already, if there's one to be had. */
export function sailorName(team, taken) {
  const man = {};
  for (let tries = 0; !man.name || (taken.has(man.name) && tries < 400); tries++) nameCrew([man], team);
  taken.add(man.name);
  return man.name;
}

/** A man made captain, by his rank and surname: "Ned Ruddock" is "Capt. Ruddock" from now on. */
export const promoted = (name, team) => `${(SIDES[team] ?? SIDES.player).rank} ${name.split(' ').at(-1)}`;
