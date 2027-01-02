# Shipshape

A turn-based age-of-sail duel for the browser. It uses simultaneous (WEGO) turns and
drag-to-plot movement, in the style of *Steambirds* by Andy Moore, Daniel Cook and Spry Fox.

## Play

There is no build step and there are no dependencies. Serve the folder with any static file server and open `index.html`:

```sh
python3 -m http.server 8000
# then visit http://localhost:8000
```

(It has to be served over HTTP, not opened as a `file://` URL, because browsers block ES modules from local files.)

The battle is drawn top-down in pixel art on a plain 2D canvas, kept light so a phone's battery lasts.

## Controls

Controls work with touch, mouse or pen.

* **Plot your course:** drag the ghost ship, or tap the sea to send it toward that point. You can plot at any zoom.
* **Look about:** pinch (or turn the mouse wheel) to zoom and drag the sea to pan, anywhere on the map; the view then stays where you put
  it. Zoom right out for a chart of the whole map: the land and shallows in plain colours, a triangle for each ship, a square for each
  battery, and the firing arcs. You can place ships there, choose them and plot their courses as on the map: the ghost of the ship in hand is a pale triangle. With two players, each turn opens on your first ship, zoomed as you left it when you last handed over.
* **Telescope** (**V**): closes in on the ship you last chose (tapped, or by her card), or your first ship, and follows
  her as she sails. Zooming keeps it on her; tap another ship to swing it to her. Dragging the sea, or the telescope
  again, lets her go and leaves the view where it is.
* **Watch speed** (**T**): the button beside **Set Sail** shows how fast the turns play out (½×, 1× or 2×); tap to
  change it. Against the computer there's one more place after 2×, **>>**: **Set Sail** becomes **Continuous Sailing**,
  and your ships sail on turn after turn, holding their courses and orders as if you'd touched nothing, at the speed
  shown before. Tap **Turn-based Sailing** to stop for orders again at the end of the turn.
* **Crew orders:** the speaking trumpet beside the guns shows or hides them, and they're put away as the ships sail. For the **fight**:
  **Target** (with more than one enemy, or a neutral, to choose from), **Grapple** and **Board** (while grappled to an enemy). For the **ship** and her people:
  **Tow** (with another ship on your side), **Launch boats**, **Drop anchor** and **Strike**. One that's no use just now is dimmed. A gold dot on the trumpet means an order is given.
* **Heave a gun over the side:** tap the gun on your ship's condition panel while you plan, then **Yes**.
* **Deploy:** before the first turn, drag your ships about your zone, and turn the one in hand by the gold knob
  ahead of her bow (a tap on the sea moves her there). Draw the knob in toward her to start her slower, out along its
  dotted track to start her faster: all the way in she lies stopped, all the way out she's at full speed.
* **Keys:** **Enter**/**Space** set sail (or ready, while deploying), **F** (or **Q**/**E**) fire as she bears on or off, **A**/**D** change
  port/starboard shot, **O** crew orders, **G** grapple, **W** tow, **B** board or defend (only while grappled), **X** launch boats, **H** drop or weigh anchor, **M** target,
  **N** next of your ships, **S** condition panel, **T** watch speed, **Escape** close the panel.
* **Settings:** the cogwheel opens them: **Sound**, **Firing arcs** (each tap goes on to the next: those of the ships **Chosen**, **All**, or **None**), **Water bars** and **Full screen** (where the browser offers it;
  on a phone **To Battle** turns it on). Under them is what the map has asked of your device: the time to work it out and to
  paint it, and the memory it takes.
* The curled arrow (**R**) abandons the battle for the start screen (in a campaign, for its map): tap it twice, since
  the first tap only asks.

## How it plays

* **Deploy.** Before the first turn each side places its ships anywhere in its own zone (the dashed box in its
  colour), at any heading. On the Shoals map there's nearly always a shoal between the zones, and there may be some in
  them, where no ship can be placed that would lie aground. Neither side sees where the other has placed his until the
  battle begins: against the computer, it deploys before you do; two players each deploy behind the handover screen. But in the campaign, and its challenge battles,
  you're the one sailing in, so you see the French as you place your ships: all but those still to come, and, at Gibraltar or when the Armament comes upon you, none of them.
  At a port the side attacking comes in from the sea, from a zone the whole length of one side of the map and reaching in to a little
  way (100 units) outside the range of the furthest battery; the defenders' ships may
  lie anywhere else, and their batteries, which stay at their posts, are shown to both.
  With more than one ship a side, they start in line ahead. A fleet formed while deploying falls into line astern of
  its flagship at once, the whole line moved to fit in your zone if it must, all at one speed.
* **Plan.** Drag the gold ring (round the ghost ship) to where your ship will be at the end of the turn. It snaps to
  the nearest position she can reach. The pale fan shows everywhere you can reach this turn, the faint amber fan
  everywhere the **enemy** can.
* **Speed vs. turning.** A short move is slow and turns more sharply; a long move is fast but turns gently. At
  normal sailing speed (8) a frigate turns at most 55° a turn (28° at full speed), so you can't spin away from an enemy
  who has worked round to your stern. Smaller ships turn tighter, a ship of the line wider (see **Ships**).
* **Momentum.** Each turn a frigate's speed can rise by at most 6 or fall by at most 7 (on a scale of 0–25), so building up
  or shedding speed takes a few turns. A tag under the ghost shows your planned speed in knots, with ▲ or ▼.
* **Heaving to.** You can shorten sail right down to a stop ("Heave to: stopped"). Below sailing speed she loses
  steerage fast; stopped, she can't turn at all and turns only a little until she picks up speed again.
* **Set Sail.** Both ships play out their moves at the same time over 3 seconds. The computer chose its move (and its
  shots) before seeing yours. While a turn plays out, tap the speed button (or **T**) to switch between ½×, 1× and 2×.
* **Squadrons.** With two ships or more a side, you give every ship her orders each turn, then one **Set Sail** sails
  them all. The ship in hand has the gold ring, the pale fan, her firing arcs, and the buttons, card and
  condition panel speak for her. Tap another of your ships (or her ghost, or press **N**) to take her in hand. A ship
  you leave alone keeps her plotted course and orders. Each side's card becomes a row of tabs, one a ship: the ship
  on show has the wide tab with her name, the others her initial (✕ sunk, ⚑ struck or carried). Tap a narrow tab to
  show that ship, the wide one to open her condition panel. With more than four ships, the card shows only the ship
  on show and a button with their number: tap it for a list of them all, and tap one to show her. On the map, sights in her side's colour (red yours, blue
  the enemy's) ring each card's ship on show, so you can see which ship is which.
* **Fleets.** With two ships or more, the fleets button beside **Crew orders** on a ship's condition panel (a picture of three ships) opens the fleet
  card: drag a ship (or tap her, then her place) into a fleet's **Flagship** place or the line **Following her**.
  A flagship and one more make a fleet; **+ Add a fleet** makes room for another, if you have two more ships. Tap any ship of a fleet and you plot
  the flagship's course with the gold ring; the others follow in line astern of her, a quarter of a ship's length apart,
  putting their helms over where she put hers. A ship not yet in her station sails for it, stops there and swings to
  the line's heading, then follows on; meanwhile you still sail the fleet by the flagship. While any ship is still
  lining up, the flagship holds to the fleet's pace (no faster than 12, the ghost shows it) and the ships making
  for their stations crowd on sail (a fifth more speed, gained a fifth faster). A ship that ends a turn within a few
  units of her station, near its heading, is laid in it at the flagship's speed. The flagship never sails faster
  than the slowest of her fleet can. Each ship keeps her own
  guns, shot and crew orders. **Dissolve the fleet** sends them sailing alone again. If the flagship is lost, the
  next ship astern leads. A fleet's tabs on the card stand side by side, flagship first, outlined in gold.
* **Drop anchor** (**H**) takes all the way off the ship in hand and lets go an anchor at her bow and another at her stern. She stops within the turn
  and lies there, turning neither way, whatever her oars, a tow line or another ship would do to her, and fights as before. The order stands till you tap the button again,
  now **Weigh anchor**, and then she sails as you plot. In a fleet, the ships astern of one at anchor wait behind her.
* **Left to her captain.** The ship's-wheel button beside **Crew orders** on a ship's condition panel leaves her to her
  captain's discretion: the computer sails and fights her for you, deciding as you set sail, once you've given your
  other ships their orders, and knowing only what you know. She has no gold ring and no orders to give ("Captain has
  the wheel"), and her shot buttons lose their red and green. Tap the button again to take her back at any time. It works for
  a lone ship too, and against the computer you can tap it while the ships sail, for the next turn. In
  a fleet he keeps her in the line and fights her guns and crew; she can't be the flagship. A ship's wheel beside
  her flag on the map (from far off) and on her tab or card marks her.
* **The weather gauge.** The dial between the two cards at the top, the turn number at its middle, shows how the battle stands: the needle leans to
  red as the English get the better of it, to blue for the French, and stands upright in an even
  fight. Whatever a side has counts, however it came by it, prizes included: 1 for each man standing,
  2½ for each gun still mounted, and for each ship up to 20 for her hull (less as her hold fills) and 15 for her
  canvas. Prisoners count for nobody, nor does a ship going down or struck with nobody yet to take her.
* **It's not over until it's over.** The battle goes on while both sides are still in the fight: holding a ship
  afloat, or with boarders still fighting on an enemy's deck. If your ship is lost while your boarders fight on, tap
  **Fight On** to watch each turn; if they carry her, you win and she is your prize.
* **After the battle.** Once it's decided, **Victory!** or **Defeat** is written under the gauge (in a two-player
  game, who won), the ships heave to and you can look over the carnage as long as you like.
  Then tap **Results** (or Enter) for the battle report: each side's ships as they ended (the bar under each is the
  hands still aboard), the two sides compared, and the men of either side who did most. Each has the
  **legs** he has left, the sailors he **revived** as a surgeon, his **kills** and his **battles**; a cross marks one who
  died. The men still lying on a deck when the battle ends are tended before it's drawn up, and by the usual odds half
  come round, a leg the fewer; those the sea has are gone.

Every ship has exactly the same speed, turning, guns, crew and range.

### The campaign

**Start** offers a **Campaign**, a **Custom battle** and a **Challenge battle**.

First make your own card: what you're to be called, and the two things you're good at (see **Captains**). The Armament has beaten Nelson at the Nile, taken him prisoner, and is to sail for Gibraltar. You get the news on a beach in
Cyprus from Thomas Softy, your old first mate, who has a good sloop waiting, the Nimble, and a French one close behind her: that's your first battle, to be fought till you win it. He tells you how things stand all through the campaign. Tap what's being said to have it
all at once, and again to go on. The Armament isn't hunting you, but if it's at Gibraltar before you the war is lost: build a fleet
on the way, be there first and hold it, and then sail for Toulon to free Nelson.

Drag the map to look about, and pinch or turn the wheel to zoom; tap a place, and Softy tells you what he's heard of it. He never quite says what's there: sail in and see. There's always a wind, as an arrow under the enemy's card shows. **Set Sail** takes you there to fight.

* **What wins a battle** is told as you lay your cards for it, and under the dial as you give your orders: often one ship to be taken or sunk, or friends to be seen clear, and not every Frenchman there. At most places that's only half of it: then you must **get away** with every ship you have left, past the dashed line marked **Way out**. It lies on one side of the map, the way you'd go next, and no other edge will let you off. Beat every one of them and it's won at once.
* **The water.** Some places are too shallow for a big ship: her card says **Too deep**, and she stays behind.
* **Ships of the line.** The only ones to be had are the Armament's own, and any you can take from it is yours to keep.
* **Help from England.** None comes till the Armament's beaten: until then you've only what you've gathered on the way. Beat it, at Gibraltar or anywhere else, and the *Victory*, a ship of the line, and the *Vesuvius*, a bomb ship, come out to join you, and the Governor finds a full crew for every ship you have.
* **Turns.** To sail to the next place and fight there takes a turn, win or lose. The Armament lies at the Nile for four turns, repairing, and then goes a place
  a turn, as you do. You can see where the Armament lies, but not which way it will go: that differs from one campaign to the next. The page warns you of any
  place it may be at next turn.
* **Repair.** Hulls, decks and sails are made good after every battle. Guns, masts and boats stay lost (a mast is replaced by a shorter one) in your ships and in those you take. **Repair** replaces them all, throughout
  the fleet, and takes a turn. Or sail on as you are.
* **Ships** come to you in more ways than one. Some places have a story to them: a convoy to be seen clear, whose owners pay with a brig; a crew who'll take their ship back from the French if you give them time; a present from the Sultan, if you
  can get her away. Things change as those battles go on, so listen to Softy. Then every ship you hold when a battle is won is yours to keep, and so is every Frenchman that has struck her colours. The
  first of your men on a neutral's deck wins her over, crew and all. A ship you lose is gone for good.
* **Sailors.** All your ships are manned from one company. They're scarce, and never enough for every ship. It grows by the crews of the neutrals you win over and by Nelson's men, held
  prisoner in the French ships you beat, more in some than in others, and in one or two of the ports. Win, and they're freed whether you took the ship or sank her, so there's no need to hold your fire. The dead stay dead, and
  the wounded keep their wooden legs. Win, and any of yours on a raft are picked up. Only you, the admiral, and Thomas Softy always live to fight the next battle. Under each ship you lay stands her crew, every one of them, and at the foot of the
  page the pool, everybody not in a ship: **−** and **+** put them ashore and aboard (hold one down for more). Tap a sailor to send just that one, or for **View details**, their own page: battles, kills, wounds and all. They keep their names and tallies from one battle to the next.
* **Your cards.** Every ship you have is a card, and so is every captain. Before each battle there's a table with room for one to four ships, by the place, and a space for a captain over each. Drag a
  ship to a space and a captain over her, or back to your hand; or tap a card to see it close up and lay it with a button. **View details** there shows all there is to know of a ship: her build, and what each sort of gun she has can do. A ship needs no captain with a card:
  one of her own people will do. Softy says at the top which ships he'd take, and why; **Best hand** lays them for you. Whoever stays behind is safe, whatever comes of the battle. **Fleet**, on the map's page, shows them all at any time.
* **Captains.** Each is good at two things and never more, and it helps only the ship they command, for as long as they're on their feet: the moment they fall it's gone from her, and it comes back only if they're brought round. You begin with
  yourself, and choose your two; others join you where there's a reason for it. Each skill is at level one, two or three. Win a battle, and everybody who led a ship in it goes up a level in one of theirs: you choose which. A captain who dies, and isn't
  brought round in the battle or after it, is lost for good; only you always come back. The skills, by level:

  | Skill | What it does |
  | --- | --- |
  | Wind Master | 20, 35 or 50% faster under sail |
  | The Grappler | Grapples reach that much further |
  | Gunnery Great | Guns reload that much faster |
  | Crazy Cutlass | The crew fight that much harder hand to hand |
  | Sharp Shooter | Muskets reload that much faster |
  | Holy Warrior | Holes are mended that much faster |
  | Sea Fox | Turns that much tighter |
  | Dead Eye | Guns fire that much straighter |
  | Sawbones | Surgeons save that many more of the fallen |
  | Bilge Rat | Pumps throw out that much more |
  | Stroke Master | That much faster under oars |
  | Battering Ram | Rams hit that much harder, and hurt her that much less |
  | Sail Wizard | Sails and masts are mended that much faster |

  Their pictures stand by a ship's name on her condition panel, the enemy's too: the French admiral is a Battering Ram.
* **Unseen.** At most places the French don't know you're there. They go about their own business, cruising, lying at anchor or seeing a prison ship across the map, till you come inside the dashed line drawn round them, which is as far as they can see (about
  half as far by night), or they hear one of your guns, however far off. Then they come for you; but a merchantman or prison ship makes for the edge of the map, and if she gets there she's gone, prisoners and all. The Armament always knows, and so does a port, unless its watch is asleep.
* **Meeting the Armament.** If you go where it lies, or it comes to a place while you're there, you must fight it: seven ships of the line, three frigates and two bomb ships,
  far too much for any fleet of yours at sea. At the Nile it lies at anchor, mending, and only defends itself: there you can cut out a frigate and be gone. You can always run: abandon the battle, or get your ships off the edge of the map, and they lie where you met it, ready to sail next turn. Stay there with it, and it
  fights you again. Lose, and it sails on; but the ships you sank or took are gone from it for good. Beat it and there's no more race.
* **Losing a battle** loses you every ship that sailed, but not those that stayed. You may fight there again or go another way. Get ships clear off the edge of the
  map instead, and you keep those and sail on. The race goes on while you have a ship left; lose the last of them and the campaign is over. Abandon a battle and you lose only the turn.
* **The way** is yours to choose: any line on the map can be sailed, either way. The quickest roads all go by Malta, and every one through the Alboran Narrows. The Sublime Porte, the Black Sea beyond
  it, the Venice Lagoon, Tripoli, the Ligurian Sea, Toulon and the Atlantic lie off them: each has ships to be had, and costs you turns. The further west, the harder the
  fighting. Go back to a place you've been to and there's always a French patrol in it, the stronger the more ships and men you have, so there are ships and sailors to be had anywhere for a turn. A port you've won stays yours, batteries and all.
* **The Alboran Narrows**, just before Gibraltar, are where the French put out everything they have. You may bring every ship you can man, and winning isn't the point: get through to the west with as many as you can. Any that don't get through, or that you leave behind, are lost to you, and the French will have them at Toulon.
* **The Sublime Porte** is the Sultan's, and he's your friend. He gives you a fine galley: get her away, or beat whoever tries to stop you, and she's yours. Go out to the south and you may sail where you like; go north, up the Bosphorus, and it's on to the Black Sea. His five batteries fire on any Frenchman who comes within their reach, but their own officers command them, and if your ships are lost they won't win the day for you.
* **Gibraltar** is where the Armament is best met: you fight it in the harbour under the Rock, and hold the port and all six of its stone batteries, with their red-hot shot, besides your fleet. Come early and there's no battle till it does; **Wait**
  passes the time, and your fleet is repaired meanwhile. Lose there, or abandon the battle, and the campaign is over: nothing is left to stop the invasion of England.
* **Toulon**, behind eight stone batteries, three of them with red-hot shot, is the last battle of all, once the Armament is beaten, wherever that was. Nelson stands on the quay between two soldiers: bring a ship close in, nearly stopped, and he comes aboard. Then you have to get him out again. With him there every ship of yours is a fifth faster, and your boarders hit twice as hard and don't give up till they're outnumbered four to one. Lose it then and you may try again with whatever fleet you have left. You can go there sooner and try your luck, as at any other place, but it's
  stronger than nearly any fleet you'll have by then.
* The land about a battle is what the map shows there, on the same sides, but no two battles have quite the same coast, except at the ports. You come in by the side you sailed from. At Tripoli it's the harbour itself, with six batteries of six heavy guns: two on the mole, one under the
  castle, one on the beach and two on the English Fort's height. At Malta too, by night, with two batteries on each point of its mouth and two on the anchorage, but these are wooden: round shot breaks them down, and they burn. You needn't beat them to win there, only the ship you've come for. A deep ship can't come in without passing under their guns; men in boats can storm any of them.
* The game remembers how far you've come. **Restart**, on the campaign's page or where you choose your battle, begins a new one (tap it twice).

### Challenge battles

Every battle of the campaign, to be fought by itself as often as you like: each place, and the Armament met at sea. What wins it is the same, and so is all that happens in it. You're dealt a ship of every kind you might have by then and nearly every captain, with
a hand laid to begin with, and only sailors enough for that: change it for any other. Afterwards **Fight Again** has you back at your cards. Nothing in it touches your campaign.

### Battle settings

**Custom battle** brings up the page that sets up the battle. **Battle**, at its head, is who fights and where: one player or two,
then what follows. **Ships** is the shipyard. The game remembers it all.

* **Admirals.** Each player names his admiral (up to 24 letters; Admiral Ashby for the British and Amiral Duchesne
  for the French unless you change them). Against the computer, the French are commanded by Amiral Bouillabaisse.
  The admiral sails in the first ship his side chose and commands her himself: her captain goes by his name.
* **Ships.** A line for each side says what it brings; tap it to change that in the shipyard (see **Ships**). Each side
  starts with one frigate of 40 hands (a duel between the Arethusa and the Belle Poule) until you choose otherwise.
  There can be **neutral** ships about too (none to begin with): see **Neutral ships**.
* **Light.** Day, or a moonlit night: the sea and ships lie dark under the moon, each ship's stern lantern
  throws a warm light about her quarterdeck, and the guns' flashes light up the smoke. The rules are the same by
  night.
* **Wind** (calm to begin with). A wind blows from a quarter of its own each battle (with an island, the island's
  chart chooses it), the same all battle; the swell,
  the smoke and the clouds go with it. A square-rigger heading within six points (67°) of it loses speed, up to
  70% heading straight into it; a lateen rig is slowed only within 55° (60% at worst), a fore-and-aft rig within 45°
  (53%). Oars never feel it. An arrow under the enemy's card, at the top right, always points the way it blows. While
  you plot her course, another arrow outside her ring points the same way, and a pale band on the ring marks the
  headings that would slow her.
* **Shoals** (to begin with). Every map but deep sea has **shoals** all over it, broad banks or long, narrow bars of
  sand, all lying much the same way, some with rocks awash, with no land above water: about forty on open sea, half as
  many among islands. A long bar is broken by gaps deep enough for a ship of the line, and there is always deep water
  between the shoals and any land for every ship to pass, though some lie across the edge of the map, with no way
  round that side. Choose **Shoals** (open sea with them), **Islands**, a sea of six to ten tropic islands about the
  battle, clear of where the fleets deploy and with open water between them (each with a reef and shallows, a beach, palms and
  jungle, and the bigger ones granite heights; **Change the map** makes it a single island, or more of them), **Barbary Coast**, a desert shore all along the south of the map, with bays, rocky points and a sand spit or two (no
  escape that way), **Deep sea**, nothing but water, or one of five
  real harbours from old plans, always the same: **Tripoli**, a white town under a red castle, a reef to seaward, shoals within, and a mole; **Malta**, its long deep harbour behind a narrow mouth, forts on both points of it
  and more inside, with wide open sea to come in from; **Gibraltar**, a British garrison town under the great Rock, its harbour shut in by three long moles with a way in between each, and batteries on the moles and all along the front, each with a furnace for red-hot shot; **Toulon**, the great French arsenal, up two roads with a narrow
  way between them, its town and basins at the head of the inner one, and eight batteries, three with a furnace, at the narrows; or the **Sublime Porte**, Constantinople, with the Sultan's palace on its point, the Golden Horn behind it and Scutari over the water, a place to look about in, whose five batteries guard little but the mouth of the Horn. **Port held by** says
  whether the French or the British defend it, and the other side attacks. Its batteries always go with it, so the
  defenders choose only the ships they have besides, or none. The map is made from its **chart**, a number
  shown below it: the same number always gives the same land, shoals, rocks and field (where they lie and the bearing
  the fleets meet on), and, with a wind, the same wind. A new chart is drawn for each battle; type a number (the report names
  each battle's) to fight on it again, whichever map it's of, or tap the die for another. See **The island** below.
* **Change the map** opens a page where any map can be made over to suit you, with a small picture of the whole of it that
  changes as you do. The pad of eight by the picture, lettered **N** to **NW**, lays a mainland along any sides of the map and a shoulder of land in any of its corners, together or alone (with all four sides
  there's no escape). **Land** makes all of it, mainland and islands, **Tropical** (jungle and granite) or **Desert** (dunes, date palms and red rock), or one of four Mediterranean shores: **Limestone** (white rock and pines), **Aegean** (dry hills, thorn and stone walls), **Olives** (groves, vines and corn) or **Marsh** (reeds, creeks and pools). The sliders set how many shoals there are, their shape and how deep they lie; how many rocks stand off the shores; how
  much grows ashore; how many animals, birds and people are about there (**Fauna**: they're only to be looked at, and take fright at gunfire); how much of the shore is beach and how much rock (islands begin all beach); how ragged the coast is; how far off the
  mainland lies; its sand spits; and how many islands there are and how big. A gold mark shows where the map had each to begin
  with, and **Reset** puts them all back. At the head of the page is how long your device took to work the map out. Your changes are kept, and are part of the chart's number, so a friend who types it gets your map.

### Ships

**Ships**, at the head of that page, is the shipyard, where you choose every ship of both sides (in a
two-player game, whoever sets up the battle chooses both). Tap a side's name for its squadron, from one
ship to sixteen, each side its own number, all with the names of real English and French ships of the time, as near her kind as may be, or **Neutral** for up to sixteen civilian ships: trawlers, whalers and fluyts only.
The squadron's ships lie in a row: tap one to see and change her, **+** to add another like her, **−** to take her
away. Choose her kind from the list, or step through them with ‹ and ›.
Her picture, her bars against a frigate's (the mark; the Guns bar is the weight of one broadside and her
bow guns) and what she carries change as you go. **Make every ship like her** copies her, choices and all, to the whole squadron. A bigger squadron gets a bigger deployment zone.

| Hull | As built | Her part |
| --- | --- | --- |
| Sloop | 17 long, one fore-and-aft mast, 4 light guns, 20 hands | the fastest and handiest; points high into the wind |
| Brig | 26 long, two square masts, 8 medium guns, 30 hands | a small frigate |
| Frigate | 34 long, three masts, 10 medium guns, 40 hands | the yardstick |
| Ship of the line | 44 long, 14 heavy guns and two bow chasers, 70 hands, four pumps | slow and ponderous, but she hits hardest and takes the most |
| Gunboat | 12 long, 16 oars, an extra heavy gun in her bow, 23 hands | slow, but ignores the wind and turns on the spot |
| Galley | 24 long, a lateen mast and 32 oars, an extra heavy gun and two heavy ones in her bow, 48 hands | a crowd of boarders under oars and sail |
| Bomb ship | 25 long, two square masts set well back, one mortar (medium or heavy), 24 hands | burns ships from far off (see **Mortar**); slow, and helpless close to |
| Rowing boat | 7½ long, 4 oars, no guns, 6 hands (8 berths; 6 at her shortest) | an open boat: no pump, no helm, and sunk by a single ball |
| Trawler | 19 long, a fore-and-aft ketch, no guns, 8 hands | a fishing boat: bluff and beamy, slow, and slow to gather way |
| Whaler | 25 long, three square masts, no guns, 28 hands | a dead whale on her deck and a big crew: slow and harmless, but a prize for the hands in her |
| Fluyt | 30 long, three short square masts, 4 light guns, 16 hands | a merchantman: the deepest hold for her size, but slow and few to defend her |
| Gun battery | 4 heavy guns behind a parapet (2 to 10), 16 hands | not a ship at all: it never moves, and can't be sunk (see **Batteries**) |
| Bastion battery | 4 heavy guns, half along each of two walls (up to 10), 16 hands | a battery in a triangle, its point to the enemy, open behind |

* **Length.** Build her a gun port a side longer or shorter (a rowing bench, on a galley or gunboat; the bomb ship comes in one length): longer carries
  more guns, hold and berths, but she's slower, gathers way slower and turns wider.
* **Guns and their weight.** Guns go in pairs, filling her ports from the middle. Light guns (6-pounders) load fastest
  and weigh least; heavy ones (24-pounders) open the worst holes but need a broad hull (a frigate's or a ship of the
  line's) and three hands each. Each step up in weight also holes her below the waterline, or dismounts a gun it
  strikes, 10% more often. Every gun in her broadsides is one weight. Each gun's weight slows her and widens her
  turn, the more the further from her middle it stands.
* **Bow guns.** The ship of the line's two chasers and the oared hulls' bow guns fire straight ahead (20° either
  way) when you order her to fire as she bears. The chasers take round shot only. A galley's or gunboat's bow guns
  are all she has, led by an extra heavy slide gun (a 36-pounder, opening the worst hole of any), and take any shot:
  both her shot buttons choose it, in the bow guns' white.
* **Mortar.** The bomb ship's only gun, and nobody else has one. A heavy one lobs a shell about every other turn; a medium one
  lobs one every turn, and strikes as hard where it falls, but its blast reaches only half as far, so it kills fewer men and
  lights far fewer fires. Either throws over ships and land alike, **twice as far as any gun**, at anything ahead of her beam but nothing nearer than about two ship's
  lengths. It's a poor shot at first and gets better in two ways: **the longer she lies still** (four turns to settle
  altogether, soon lost once she gets under way), whatever her target is doing; and shell by shell at one enemy who
  lies still or goes slowly, until he alters his way or her gunners turn to another. The dashed ring round an enemy shows where half her shells would
  fall now. A shell on deck kills the men about it, may smash a gun, a pump or the wheel, and **sets her alight**. In
  the sea it only throws up water. Against a battery there's one place to hit: **the steps down to its magazine**, which her crew aim for.
  If any part of a shell lands on them it doesn't burst, but bounces down the steps, and the whole battery blows up. It hurts whoever it lands on, so her crew hold their fire with a friend close by the mark.
* **Boats.** Each ship carries rowing boats by the size of her deck, from one on the shortest sloop to five on the longest ship of the line (gunboats, rowing boats and batteries carry none).
  Her **Boats** bar says how many. They take her hands to other ships and ashore (see **Sending hands across**).
* **Crew.** Up to her berths. Too few for her guns, sails, pumps and helm and some guns go unmanned; on a galley or
  gunboat the oars get whoever is left.
* **Oars.** A galley, gunboat or rowing boat is rowed by her hands at the oars: the fewer rowers, the slower she goes. With a
  quarter of them pulling she can turn on the spot, even lying still: drag her ring to one side and she swings to
  face it. To keep her from turning at all, drop anchor.
* **The rowing boat** is steered by her oars, so she needs nobody at a helm, and has no pump: as soon as she ships
  water her bailers can bail with buckets, which keeps down a small leak but not a shot hole. The oars come first
  in her crew orders, so put the bailers above them if she's filling. Her crew never strike: they fight on until the last
  of them falls. One of them is enough to grapple a ship, leaving his oar to throw as she comes in reach, and the iron
  then holds with nobody at it until you cast off. A man alone in her sits amidships and pulls two oars, and **Board**,
  on or off, goes for him too, her captain included.
* **Batteries.** A port has its own, fixed at their posts. Anywhere else, for now, a gun battery is chosen and placed like a ship, anywhere in your zone, and turned to face the
  enemy; there it stays. Its heavy guns fire ahead only (45° either way). It has no sails, helm, pumps or hold, and nothing fills or
  shifts it. It has no captain either, so its people fight without the heart one gives (see **Boarding**). It has walls to the front and sides, and its back is open. In a port it stands on the shore. A shot gets in only if its path takes it through one of the
  gaps the guns fire through, or by the back; there it can kill men and dismount guns. **Stone** stops everything that hits the wall itself, and won't burn;
  **wood** lets some smash through. The gaps are splayed as wide as the guns bear, so wherever they can fire on you, you can fire back in at them. Its own shot can't pass its walls
  either: with the guns trained right round, about half of a load of grape strikes the edge of the gap. The walls are in sections, one before each gun
  and two down each side, and every ball they stop wears one down, the sides sooner than the front: a wooden one falls in a few good broadsides, a stone one only to a long pounding by
  the heaviest ships. With its section down a gun has no shelter. Its weak spot is the steps down to its magazine: a bomb ship's shell on them blows the whole battery up (see **Mortar**). It's
  grappled, boarded and carried as a ship is. Ships can send hands to it. Nobody climbs a wall that's standing, nor a cliff: a boat goes round to its open back, or to a section that's down, and if it's ashore her men land where there's a
  way up to it (a beach, or the steps of a quay) and go on foot, however far round that is, by paths, ramps and gates. They go in a huddle, and each man attacks as he gets there. Its people turn and fire their muskets at any coming to storm it.
  Its people can go on foot to another battery, or be fetched by the boats of any ship of yours (see **Sending hands across**).
  It never strikes for want of hands: you may empty it, and it's still yours, but it does nothing, and the first enemy inside has it.
  With its last gun gone it's beaten, but its people have a few turns to get away by **Launch boats**, to another battery or a ship of yours, before it strikes. **Strike** offers **Blow it up** in place
  of burning: its people drop everything and run clear, out by the back, and it goes up in the third turn with anyone still inside, leaving a ruin no ship can sail through. With the enemy already in it they stay and fight. One you've carried you may hold, or spike its guns so they never fire again. Either way your men stay in it, with its people their prisoners, till you send them on.

  A **bastion battery** is a triangle. Its guns stand along two walls that meet at a rounded point, as many on each, and the third side is open, with no wall at all.
  Each wall is a side of its own, with its own shot button and arc: together they cover everything ahead and out to either beam.
  But close under the point neither side's guns can reach: a narrow blind spot about a frigate and a half long, marked off the point with its arcs. Cover it with another battery or a ship.
  All else is as for the straight one.

  **High ground.** In a port a battery may stand on a bluff or a stone platform, and its panel says so: **elevated** or **high**. From there its guns fire over rocks and trees, and round shot, hot or cold, reaches further: a third as far again if elevated, more than half as far
  again if high. Grape and chain carry no further than from low ground. You can fire back at it over the same rocks once it's within your own reach. Close under a cliff a high battery's guns can't reach you, nor yours it: a dotted line across its arc shows how near.
  Nobody can grapple it up there: it must be stormed from the land. One at ground level by the sea can be grappled and boarded from a ship alongside. You can tell them apart on the map: a battery that's built up shows a tall face of wall and throws a long shadow, and one at ground level shows only its parapet and a short shadow.

### One player or two

**One Player** sails the English squadron against the computer's French. **Two Players** share one screen:

* **Secret orders.** Each captain in turn gives his orders behind a handover screen that hides the sea. Nothing he
  changes (course, shot, crew orders, strike, anchors, hands sent across, a boat sent elsewhere, fleets, ships left to their captains) is
  shown to the other before the ships sail, nor where he deploys. The English captain always plans first.
* **Watch together.** Both squadrons sail at once, each plotted course shown. When the turn has played out the ships
  wait while you look over the damage; **Next Turn** (or Enter) brings up the next handover.
* **Whose turn it is.** The screen border and big button are red while the English captain plans, blue
  while the French one does, and grey while the ships sail.
* **Rematches.** The result screen keeps a running score while you play on with the same admirals.

### Gunnery

* **Fire as she bears.** Each ship starts with the order given: every gun fires the moment it is loaded, manned and
  can be trained on the enemy's hull within range of its shot, and her marksmen shoot. Tap **Fire as she bears**
  (**F**) to hold fire, guns and muskets alike, and again to give the order once more. **Orders stand from turn to turn until you change them.**
* **Choose your moment.** The gun crews fire at the first chance, even a long shot at the edge of the arc. A faint arc in
  the side's colour, drawn from a point on your course, shows where the guns would bear if the enemy held his course:
  only a guess.
* **Marking a target.** With more than one enemy in the fight, or a neutral about, tap **Target** (**M**) among the crew orders and then
  a ship: the guns of the ship in hand take her before any other they bear on, and fire at the rest as usual when
  they don't. A gold cross marks her until she's out of the fight, or you tap **Target** again to fire at will. Each
  ship has a target of her own, in a fleet too. It's never needed, but for a neutral: your guns
  only ever fire on one you've marked.
* **Mind your friends.** A gun fires at the nearest enemy it bears on, or the one you've marked, but never with a ship of its own side (or one
  out of the fight) in or near its line of fire.
* **Gun crews.** Each medium gun (a 12-pounder) is served by two hands and reloads in 7 seconds, a little over two
  turns; a light 6-pounder takes 6 seconds, a heavy 24-pounder three hands and 8.4 seconds. A gun loads only while its
  crew is at it; a loaded gun with nobody at it is silent. One man alone loads at a quarter of the speed. The battery
  the enemy could reach within a turn and a half is **active** and manned first; the other is loaded next and then
  manned only by spare hands, so with a thin crew fewer guns are served. Each side's shot button shows its battery:
  a ring sweeps round as the next gun loads, and the badge counts the guns loaded and manned (or the seconds until
  the next; ✕ when all are lost).
* **Firing arcs** show how far and how wide a ship's guns bear, the enemy's in amber, the edge of each drawn solid as its battery loads and dotted
  beyond. You see those of the ship in hand, and of each enemy battery that has her under its guns; fainter, while you plot, those
  that would at the end of her course, if the enemy stayed where he is. Tap an enemy ship to see hers too, and
  which of your batteries bear on her; tap her again to put them away. The settings can show every ship's and battery's arcs at once, or none.
* **Aim.** Each gun captain picks a spot along the enemy's hull the other guns haven't just hit, so a broadside is
  spread along her length (chain shot goes for a standing mast instead). He leads a moving target by her present
  course and speed, so a turn or change of speed can still make him miss. Against a battery he aims at one of its guns
  still standing, through the gap it fires by if he can see in: close to (within about 50 units) that soon silences it, but from
  further off the shot scatters and most of it strikes the wall.
* **Hold steady.** Firing in a hard turn scatters the shot, and shot spreads more at long range. Close shot hits
  lower, smashes further across the deck and kills more men. Balls fall into the sea just past maximum range.
* **Ammunition.** Each side has its own shot button, port on the left (**A**), starboard on the right (**D**) (on a
  galley or gunboat, either changes her bow guns' shot; a mortar throws only shells). Each steps through:
  * **Round shot:** aimed at the hull. A low hit can hole her below the waterline, though about a third of those bury
    themselves in her planking without a leak. Higher hits smash across the deck, killing crew and dismounting guns.
  * **Chain shot:** fired high into the rigging. It shreds sails (nearly six times what round shot does) and brings
    down masts, the more surely the closer you are: a broadside at about a ship's length of open water fells a mast
    about one time in three, closer still most times, at twice that seldom. It barely touches the hull and neither it
    nor grape can dismount a gun (though grape can kill every man who serves one). Shorter range.
  * **Grape shot:** forty small balls a gun, fanning out across 90°. It only kills crew, and it's murderous close in:
    a broadside at point blank cuts down about 33 of 40, at 30 units abeam about 28, at 50 units about 13. Half the
    range of round shot.
  * **Heated shot:** only from a battery built with a **furnace** (two of them from 6 guns up, or 8 in a bastion). It's round shot,
    but a ball that hits a ship has about 1 chance in 5 of setting her deck alight where it strikes. Shot
    carriers (in the crew orders), up to two a gun, run cold balls from the pile to the furnace, and stand by
    each gun with a red-hot one, ready for when it has fired. With 4 hands a gun in all, nearly every shot goes
    hot; with fewer, more go cold. A gun with no hot ball brought to it in time, or with its furnaces knocked
    down, fires a cold one.

  **Before your first move** you can change shot for free. After that the guns must be drawn and reloaded (4.5
  seconds) before they fire the new shot, and that side's button gets a gold border.

### Damage: water, crew, guns and masts

There are no hit points. Every ball is traced across a top-down plan of the ship, and what it hits is damaged.

* **Holes and water.** Water pours in through holes below the waterline: a heavy ball's hole lets in half as much
  again as a medium one's, a light ball's half as much. A frigate's two pumps, each worked by two hands, clear
  about 1.4 units a second between them; while the leaks are less than that she stays afloat. **At 100% water she
  sinks.** A flooding ship sits lower and loses up to 35% of her speed.
* **Pumps** can be smashed by a ball crossing the deck (likeliest down her length) or by a ram. Two carpenters rebuild
  one in about 30 seconds (ten turns).
* **Carpenters** mend whatever is broken, in this order: the wheel, the pumps, the leaks, the masts and sails, then
  burnt deck. A shot hole takes a few turns to plug with two at it, twice as long alone. Every leak gets one
  carpenter before any gets a second.
* **Crew.** A ball crossing the deck kills the men in its path, and splinters those beside it; a shot through the
  **stern** runs the whole length of the deck, so raking is deadly. Jobs are assigned automatically, in this order:
  1. the helm (see below)
  2. the firefighters, with any fire aboard (see **Fire**)
  3. the pumps, when there's water in the hold
  4. the marines: the boarding party when ordered to board, else repelling boarders when grappled or boarded (see **Boarding**)
  5. the active guns
  6. the carpenters (see below)
  7. surgeons (see below)
  8. loading the idle guns
  9. the oars (on a ship with oars)
  10. sharpshooters, with an enemy within musket shot or nearly (about 65 units off), and standing by the idle guns
  11. swabbers (see below)
  12. bailers, while there's water in the hold (see below)
  13. idlers: every hand still left hangs about the deck doing nothing

  Sharpshooters, bailers and idlers each take every hand left when their turn comes, so moving one up the order starves the
  duties below it: sharpshooters above the oars leave nobody rowing, and idlers above the sharpshooters stop your spare hands
  firing (at the very top, nobody does anything at all). Close to the enemy the sharpshooters leave nobody to bail: put the
  bailers above them (or above the guns) when she's filling.

  While grappling an enemy, four hands hold the grapples before all of these. You can change the order, the helm's place
  too, with the **crew orders** on the condition panel. A ship about to founder puts her pumps and leaks first (sails and burnt deck wait),
  unless you've put the helm or the marines above the pumps. Below half her complement there aren't enough hands to work the sails,
  and she slows.
* **The helm.** A ship answers her helm only while a man stands at the wheel. With nobody there she runs straight on,
  whatever was plotted. The captain steers her himself, and shows under the helm in the crew orders with his name
  and fighting strength; when he falls ("Captain killed!", "Helm unmanned!") the nearest hand runs to the wheel,
  which takes a second or two. Put the helm low in the crew orders and, when hands run short, nobody steers her: the
  captain works wherever he's needed, like any hand (but never joins a boarding party). A captain whose own ship is lost
  is a captain still in the ship that takes him in: he works as one of her hands, at any job, boarding too, and if hers is dead, or falls, he takes command and the wheel. A ball or a ram can smash the
  wheel, as it can a pump ("Helm shot away"): she runs straight on until a carpenter mends it, in about a turn once one is free. While it's down as you plan, you
  can choose only her speed.
* **Surgeons.** A spare hand kneels by each of the fallen on her deck and works on him for 6 seconds (two turns).
  Half the time the man comes round (even if there's no berth for him); otherwise the surgeon shoves the body over the side, or in a battery drags it out by the way in and lays it there. A man brought round isn't
  what he was:
  * the first time he has a **wooden leg**, and does everything (walking, loading, pumping, repairs, muskets,
    fighting) at **75%**;
  * the second time he stumps about on **two wooden legs**, at **50%**;
  * a third time, he stays dead.

  Two men at a gun or pump work at their average pace. Enemy dead on her deck are put straight over the side.
* **Sharpshooters** (and those repelling boarders) line the rail facing the enemy, rank behind rank, and
  shoot at his crew within about 50 units, missing more as the range grows. Expect them to kill a few men in a close
  fight. Holding fire, they hold theirs too, but always shoot boarders on their own deck.
* **Guns.** A ball that strikes a gun can dismount it for the rest of the battle.
* **Guns over the side.** While you plan, tap one of your ship's guns on her condition panel and answer **Yes** to
  push it into the sea (tap it again before she sails to keep it after all). As she sails it's cast loose, firing no
  more, and two swabbers leave their posts (only the helm comes first) to shove it out through her side: about 5
  seconds for a medium gun, longer for a heavy one. Mounted or dismounted, every gun gone makes her lighter: she
  gathers way and turns quicker from her next turn, though her top speed stays the same (a frigate with all her guns
  over: about 40% quicker to gather way and 15% quicker on the helm). Use it to run for it, or to keep a gun from
  boarders. The computer does it too, once it has no guns left to fight with.
* **Sails and masts.** Each mast has its own canvas. A ball through the rigging tears the sails of every
  mast it crosses, so a shot down her length does most harm; enough damage brings a mast down over the side, crushing
  anyone under it. Carpenters slowly mend torn canvas. With no masts left she drifts to a stop.
* **Jury masts.** The first time a mast comes down, her carpenters can step a **jury mast** on its stump from the wreck:
  six men take about 12 seconds for a mast of the usual size for her rig (four turns), a big one longer, fewer men longer still. It stands half the height
  and carries less canvas: a sloop under a jury mast makes about half her speed and half her turning. Carpenters can
  mend its canvas, but if the jury mast comes down too, she has lost that mast for good.
* **Swabbers** cut away a fallen jury mast, which hangs over her side until they do: four men take about 6 seconds,
  fewer men longer. It goes over with a splash, and the weight of its spars comes off her (a little quicker to gather
  way and turn, as with guns over the side).
* **Bailers** bail with buckets while there's water in her, each man throwing out a twelfth of what a man at a pump does. It takes
  about 100 men bailing to save a ship of the line from a leak twice what her pumps can clear (more than she
  carries); a frigate needs 50 and a sloop 25, so bailing buys time more often than it saves her. Hands at the oars
  make a galley the best bailer. They come near the foot of the crew orders, so put them higher to bail before
  the sharpshooters, the oars or the guns.
* **Lost canvas costs turning most of all.** Half her canvas gone leaves about 57% of her top speed but only about
  36% of her turning; losing a frigate's foremast alone more than halves it. Oars steer as well as canvas does. The pale fan shows what she can still reach.
* **Striking her colours.** A ship surrenders when the hands standing on her own deck fall to 15% of her type's usual
  crew (as the shipyard first offers her: 6 for a frigate, 11 for a ship of the line, however many she sails with).
  Hands away in a boat or on another deck don't count, except her own men on a ship she's lashed alongside. Grappled to others of her side, they strike
  or fight on together, and grappled to the enemy it's both sides' numbers that decide it, not this (see **Ships grappled together**). That counts
  as a win. With every gun dismounted she fights on: she can still run, ram or board. Her captain can also strike at any time (see **Giving her up**). If the enemy is lashed
  alongside or has boarders on her deck, she is carried as if by boarding (see **Boarding**). A struck ship heaves to
  and answers no helm. Her people keep pumping, plugging leaks, mending and tending the wounded, but nothing else.
  Nobody fires on her, but the enemy can still take her: the first enemy on her deck takes her without a fight, and
  her people go below as prisoners. Until then you can send her people off to another of your ships, every last one of them
  (see **Sending hands across**). Once struck, her colours stay down, even if her surgeons bring men round, and her
  own side may not send hands to her: only after the enemy has taken her can they try to win her back.
* **Giving her up.** **Strike** in the crew orders offers three ways to do it, each needing a second tap, and none
  takes effect until the ships sail. **Strike colours** surrenders her. **Scuttle ship** sinks her with everyone on a
  raft, prisoners too (aground, she only settles, her people still aboard). **Burn ship** sets a fifth of her deck alight, and nobody will
  fight the fires: a ship with guns blows up in the third turn, or soon after. Until then her crew stay at their posts
  and you sail and fight her as usual, or send her hands off to another ship: all but her captain may go, and she
  won't strike for want of them. If she's grappled to an enemy, the irons hold with nobody at them, and neither ship
  can cast off. To save her after all, move **Firefighters** up in her crew orders.
* **Running for it.** Every battle is fought inside the same square of sea, its edge a dashed line marked **Escape**
  and past it the sea and land fade away into the dark (draw the glass back to see it). A ship of either side whose middle sails off any edge
  gets clear away with everyone aboard and leaves the battle; until she may go, she's held at the edge. She can't go
  while grappled, with boarders on her deck, or with any of her people crossing between ships or on another deck. A boat of
  hers already away doesn't hold her: it pulls on where it was sent, and a boat making for her turns back. A side
  whose ships have all sunk, struck, been taken or got away has lost: the side left holding the sea wins.

### Fire

Five things set a ship's deck alight: her own captain's order to burn her, the burning wreckage of a ship blown up
near her, a burning ship alongside, a bomb ship's shell and a battery's heated shot.

* **How it spreads.** Her deck is so many squares. A burning square may set light to those beside it, a little more
  readily down the wind than up it, until in about 8 seconds it has burnt through and is charred. Water in her hold
  slows it: at 70% full it spreads far less, and at 90% or more hardly at all, so it may burn itself out. (A ship
  you've ordered burnt goes up in the third turn all the same: her people light more of her.)
* **From ship to ship.** Two ships lying close alongside, within 2 units, grappled or not, may pass fire from one's
  rail to the other's deck across from it, as if they were one deck. The danger builds the longer they lie together,
  over about a turn; a ship sailing past at more than 2 knots doesn't catch. Keep clear of a burning ship, whoever's
  she is.
* **What it burns.** A pump or wheel on a burning square is destroyed (and can be mended as usual). Guns come through
  a fire, but nobody can work one until the deck about it is sound again. Canvas catches from the deck below it and
  goes very quickly, and the mast after it: a mast burnt down is a mast lost, with one jury mast to replace it, as if
  it had been shot away.
* **Firefighters** drop everything but the helm to fight it: each runs to the side for a bucket of water and flings
  it on the flames, four to a square. They pick their way slowly over charred deck to get at it. Every hand turns to, however small the fire, unless she's about to founder: then
  the pumps and leaks come first. A full crew soon has a few fires out; a small one with several is in trouble,
  and a broad ship has further to run for water.
* **The hands** keep a clear square between them and the flames. Only the firefighters cross charred deck, so a
  man who can't reach his post finds other work until carpenters relay it, a couple of seconds' work a square. They mend
  what's only scorched too, till her deck is whole. One cut off by the fire beats at it where
  he stands, and when his own square catches he leaps into the sea, or burns; either way he's lost for good.
* **The magazine.** With 85% of her deck burning or burnt and any of it still alight, a ship with guns blows up. It's added up square by square: one
  alight or charred through counts in full, and one put out part burnt for as much of it as is burnt, until it's relaid. Nothing is left of her, even in
  the shallows, and only about one in eight of those aboard reach a raft. Ships near by may be set alight, the nearer the
  likelier, and any close alongside are damaged as if she had rammed them. The blast also kills men near her outright, on any
  deck or in a boat: half of those closest, then a quarter, then a tenth, out to about half a frigate's length (less for a smaller ship). A ship with no powder burns out instead,
  and sinks (or settles) once 90% of her deck has gone.
* **Settled** on the bottom, her deck is awash: every fire on it goes out at once, though sails already alight burn on.

### The ship's condition panel

Each ship's card shows her name and the **Water** in her hold: **+** rising, **++** rising fast, **−** the pumps are
winning. A small water bar also floats over each ship, unless you turn them off in the settings. As each turn ends, what a ship suffered in it rises over her
for a few seconds: men killed, guns dismounted, holes opened and the share of her sails lost (only what happened). Tap a card (or **S**) to open her condition panel:

* Her name and what sort of ship she is head the panel, with her speed in knots; bold sights ring her on the map.
  **‹** and **›** turn to the next ship of the same side and take her in hand if she's yours, leaving the view where it is.
* **Hold**: the water in her hold, with a white mark where it stood when she last set sail. Under it her **Leaks**
  (blue, a block each, from the left) push against her **Pumps** (green, a block each, from the right, and one for
  her bailers), so you can see what each leak lets in and each pump clears: whichever is past the middle mark is winning. The **Fire** bar below is her whole deck: charred black, then what's
  alight, then what's sound. The mark on it is where she blows up (or, with no powder, burns through). A battery has no hold: its panel and card show
  its **Walls** instead, a bar for each section of the front and narrower ones at either end for the sides, each falling as its section is worn away and empty once it's down.
* **Crew**: the hands fit to fight on her deck, and a bar of them against her complement; the gold mark is where she
  strikes. Beside it is how many boats she has aboard, and of how many if any are away or lost.
* **Guns**: one for each gun on a plan of a ship, port (red) above starboard (green), bow to the right, and any guns
  in her bow (white) in the bow of it: the shot it's loaded with in a full
  ring, or, while it loads, the shot going in (dim) with the seconds left, its ring filling as it goes (gold while
  the crew draw one shot to load another). A red cross is a dismounted gun; a gold arrow into the sea, one ordered
  over the side (its ring filling as the swabbers shove it); just the sea, one gone. Tap one of yours while you plan
  to push it overboard (see **Guns over the side**).
* **Sails**: a bar for each mast, as big as its share of her sail and filled by what still draws, with the share of her
  whole canvas left. A fallen mast is empty with a red foot; a jury mast fills only part of its bar.
* The figures turn gold when they're getting bad and red when they're dangerous.
* One warning when something is wrong: fire aboard, boarders on her deck, nobody at the helm, her pumps all wrecked, grappled, captain killed, prisoners in her hold, foundering, struck or carried.
* **Crew orders**: the order her hands take up their duties, with how many are at each, or on their way to it (only
  the duties she has the gear for: a rowing boat has no helm, pumps or guns to list). Hands at the grapples or going
  across to another ship are listed above the order while any are, so the list always adds up to her crew. You may look over any
  ship's, the enemy's too, but change only your own's while you plan: drag a duty by the grip at its left, or move it a place at a time with ▲ and ▼; **Reset** restores the usual order (her captain gives them while she's left to him). They stand until you change them. Tap a duty's name to list the
  men at it: each by name, with his legs (2, 1 or 0), his speed and fighting strength now (a wooden leg slows him;
  a man fights harder on his own deck while his captain lives), the battles he's been in, the sailors he's revived as a surgeon and the enemies he's killed (a whole gun crew shares a
  kill, and it counts even if the man is brought round). In a two-player game, while one captain plans, the other
  side's orders show as they stood when the turn began.
* The repairs under way, a picture each (a leak, a pump, a fallen mast to cut away, torn canvas, burnt deck, and every fallen man
  the surgeons can still save) in a ring that fills as the work goes on, with a badge for the seconds of work left at the pace of the
  hands at it; dim, with no badge, while nobody is. A leak dribbles, spouts or gushes by how much of her hold it fills a turn. The panel scrolls when there are many.

A ship that has sunk shows, in red, how many of her people are on a raft; tap the raft to open her panel.
To see another ship, tap **‹** or **›**, or her card. On a big screen the panel opens in the middle. Tap ✕ or press
**Escape** to close it; it closes by itself when a turn ends, but you may open it again while the ships sail.

### On the map

Zoom right in and you can watch every man at his work: serving the guns, pumping, plugging holes, tending the fallen,
firing muskets, grappling and fighting hand to hand. Each crew wears jerseys striped in its ship's colour (red for
the English, blue for the French). Further out each man is a dot of his colours, and from far off each ship flies
a flag in her side's colours over her.

* The ship each admiral commands (the first of his squadron) flies his long gold-edged pennant from her mainmast and a
  gold-edged flag at her stern, until she strikes or is taken.
* A red cross marks a smashed pump or a mast shot away.
* A ship with prisoners in her hold shows it: two or three white flags wave up through her grating.
* A dismounted gun lies on its back. Each strike on the hull leaves a gap in her rail or a ball buried in her side.
* Each open leak throws up a fountain of water. As her hold fills, water spreads over her deck from the waist.
* The paths of recent shots and musket balls streak across her deck for about 3 seconds.

### Ramming

* What counts is the **closing speed**: how fast the hulls drive into each other, not just how fast you're going.
* Your bow square into her side at full speed stoves in planks below the waterline: about four times what her pumps
  can manage, so she founders in about ten turns. At three-quarter speed or less her pumps and carpenters nearly
  always save her. The impact also kills men and can dismount guns. Stern rams do a little more, bow to bow far less,
  and glancing blows and scrapes open only small leaks. Ships side by side only grind together: it takes a blow at an angle
  (about 25° or more) to hole either. That's between ships of the same weight: a heavier rammer
  does more (a ship of the line nearly twice as much to a gunboat) and her bow suffers less, a lighter one does less
  and suffers more.
* **Momentum.** Along the rammer's line, the two come to one speed, set by their weights: between equal ships, head to
  head both stop, and square into her side the rammer keeps half her way and the victim is shoved aside. A heavy ship
  driving into a light one hardly slows and flings her aside; a light one ramming a heavy one is brought up short. The
  more damage the rammer does, and the heavier the hull she strikes, the more of her own way she loses.
* **Locked together.** A hard ram (closing at about 6 units a second or more) fouls the ships together ("Fouled!")
  for the rest of that turn and the next: they drift as one and men can cross as if grappled. A hull carried sideways
  drags them both to a stop, the harder the more she weighs: a ship of the line carries a gunboat on her bows into
  the next turn, while two frigates come to a stop within the turn. Then they work free, unless either ship's
  grapplers have made fast meanwhile.

### The island

Everything here holds for each of a sea of islands, and for the Barbary Coast, alike. Land never hides a ship: you always see every ship
afloat, wherever she lies.

* **The shore holds, the skerries are solid.** A ship that runs up onto the dry sand sticks fast in it; none goes past
  the beach, or through a skerry standing off the reef. While you plot her course, it turns gold from where she'd
  touch, or take the ground (below), with a cross there.
* **The shallows.** The water over the bank is painted in bands that step at three depths, each where a kind of ship
  takes the ground: the outermost line for ships of the line and frigates, the next for sloops, brigs, bomb ships, trawlers,
  whalers and fluyts, the last, by the beach, for galleys, gunboats and rowing boats. A ship always draws her kind's
  water, whatever she carries or has heaved over the side. While you plot a ship's course, a dashed gold line
  marks her own line round every bank and shoal in sight.
* **Aground.** Over sand, wet or dry, she sticks: she's brought up short, strained only if she ran on hard, and lies exactly where
  she is until you order her to turn or make sail. No ship can shove or tow her over it. Over rock (the reef where the coral grows thick, the small rocks awash in the shallows, the rock round a
  skerry's foot, the bare rock of a rocky shore) she stops short and is holed. Aground ("Aground: steer for deeper water" on her condition panel),
  order her round toward deeper water: she swings her head round and creeps off, the more slowly the further she ran
  on, and slower on rock. A ship under oars backs off quicker. She always gets off in the end.
* **Settled on the bottom.** A ship whose hold fills while she's aground (any of her keel inside her own dashed gold
  line) doesn't sink: she settles on the bottom, her hold full ("Settled: pump her out").
  She can't move, but she fights on, every gun firing, and can be boarded or strike like any ship. Pumped out to nine
  tenths full, she floats again. Lying there she's as immovable as the land to any ship that runs into her.
* **Running onto a skerry** is like ramming something that never gives: she takes the whole blow herself, and stops.
  She's holed below the waterline about as badly as if a ship of her own weight had rammed her with that part of her.
  Brushing along it after, she just loses way.
* **Getting off.** Brought up against a skerry, with no way on her to steer by, she can still swing her head round as
  fast as she would at steerage way, but only slowly with her stem in the sand: order her hard over, away from the
  land, then sail off.
* **Shot.** A ball that comes lower than whatever stands there strikes it: the beach (just over a unit high), a
  rock, or the jungle behind the beach (the trees' height). So shot skims over the sand and the shallows but stops in
  the trees and on the skerries, and a gun captain won't fire when the jungle or a skerry stands between his gun and
  the enemy. A limestone or olive country stops shot as the jungle does. Desert, Aegean and marsh are all as low as a beach: only their rock stops shot,
  so ships can fire across a spit or a headland of them. A town's houses and walls stop shot from low guns, but not from guns on high ground. Rock at the water's edge holes a ship that runs onto it.
* The computer's captains keep off the island and out of water too shallow for them, know it stops shot, find their
  way round it to reach you, and work off the bottom when they touch it.

### Boarding

* **Orders.** **Grapple** (**G**) means "haul her alongside when she's in reach"; it starts off. With more than one other
  ship about, they're all outlined, in green if the irons will reach her this turn: tap the one you want, enemy or one of
  your own, or tap the sea to grapple the first enemy or neutral who comes in reach. A dashed line shows whom the irons are for until they hold; if that's any
  ship, it runs to the likeliest one, once she's near. A ship throws her irons at one ship at a time. Once grappled to an enemy (or locked by a
  ram), you may order **Board** (**B**): on, the boarding party goes over; off, your hands stay home and repel boarders. Grapple and Board stand from turn to turn.
* **Grappling.** Four hands take the irons and wait at the rail where the ships will meet. When the gap is down to 20
  units and the ships aren't passing faster than 20 units a second, they throw. The lines haul in at 4 units a second
  and pull only when taut, so a grappled ship can still ram. Once the hulls meet, the two ships make one way between
  them (the heavier having the more say) and lose 2.5 speed a second until they lie still (about two turns from
  sailing speed). Lashed, a ship answers her helm at 40% of her usual rate.
* **Holding on.** The ships stay lashed while any grappler of either ship holds a line with his captain's order to.
  Turn **Grapple** off to cast off (not from a ship her captain is burning); if the enemy's grapplers are still holding, you stay lashed until they cast off or
  are cut down.
* **Grappling one of your own.** One hand throws the irons, the lines then hold with nobody at them, and the two come
  alongside without harm. Tap **Grapple** again, on either, to cast off.
* **Ships grappled together** are one group, whoever lies between them, once they're within 10 units of each other
  (locked by a ram counts too). For as long as the lines hold, each side's ships in it fight as one:
  * Their hands are added together, on whichever deck they stand, fighting or not.
  * One captain living serves for them all.
  * With the enemy grappled too, a side whose hands in all the ships are fewer than half the enemy's (a third with a captain living) for 3 seconds
    together yields, all its ships at once, whether or not anyone has boarded. Nothing else makes it strike. The condition panel shows both numbers, and warns of it.
  * Boarders can pass over one ship to reach the next.

  Cast off, or cut a ship out, and each is judged by who's still grappled to her. If friends part and one of them hasn't
  hands enough to fight on, men go over to her at once from the one with most to spare, whatever they were doing: enough
  to keep her from striking, and up to 3 more. You needn't order it.

  If a ship of the group sinks, her people go of themselves to the nearest friend in it, as many as she has berths for, then
  to the next: across the rail if they can get there in time, else they swim, and go on swimming while you plan. Hers aboard an enemy fight on there, as that
  friend's men. Only those with no berth to go to are left to a raft.
* **Crossing.** Within 2½ units, the boarding party leaps across where the hulls are nearest. Further off, up to 10 units,
  they go to the grappling ropes and climb across, hanging beneath by hands and heels, one behind another. How
  many go is set by where **Marines** stand in the crew orders: every hand not needed above it. Each boarder
  takes on the nearest enemy not already fighting. Turn **Board** off to call them home. A ship with enemies
  on her deck sends her boarding party at them, lashed or not.
* **Repelling boarders.** The repellers stand fast where they are, shoot their muskets whenever none of their own side is in the way, and fight only a boarder who
  comes right up to them.
* **Hand to hand.** Every fight is one man against one and lasts 3 to 4½ seconds. Strength is ×1.1 on a deck of his own side
  while its captain, or one grappled to it, lives, ×0.5 if he was caught at another job, and ×2 for a captain; his chance is his strength
  over the sum of both. The loser is killed. Against an even crew standing to repel, a boarding usually fails; with a
  clear lead in hands it carries her in about seven turns.
* **Carried by boarders.** A ship with boarders on her deck yields by the same odds, grappled or not. Her people are made
  prisoner, and the boarders become her prize crew.
* **Cut off.** Boarders who can't get home (the ships parted, or their own ship sunk) fight on while they number at
  least half of her side's men there and in any ship grappled to her, then surrender. Men left on the deck of a ship of their own side join her crew.
* **Retaking a prize.** A ship of yours the enemy has taken can be boarded and taken back. If she has hands and guns
  enough she fights again under her own colours; otherwise she lies struck. An enemy struck to nobody is taken by
  boarding her, or by sending hands to her (see **Sending hands across**).
* **A prize while the fight goes on.** Take a ship mid-battle and, before the next turn, you're asked what to do with
  her. The two ships are shown side by side with their hands; tap either to see her condition.
  * **Sail her:** she joins your squadron with your boarders as her crew and your colours flying from her. If
    she's still lashed or close alongside, choose how many of your hands go with − and +. She can sail only if she has
    more hands than she'd strike at.
  * **Scuttle her:** your men go home and her people take to a raft.

  The enemy can take her back by boarding her.
* **The prize at the end.** A ship taken as the battle ends is the winner's to keep.
* **Rafts.** When a ship sinks under fire, every man still standing on her deck gets away on a raft; prisoners in her
  hold go down with her (unless she's scuttled). The first ship to come within 3 units picks it up: her own side join her crew, the enemy go
  into her hold. A raft can't be shot. A side with only a raft left has lost.
* **Berths.** A ship takes aboard men of her side from rafts, boats and other ships only while she has berths free
  (shown in the shipyard; her own people always have theirs, and prisoners are crammed into the hold). Castaways
  beyond her berths stay on their raft.
* **The computer** grapples only with half as many hands again as you, boards only with a fifth more, and otherwise
  stands to repel. It strikes when lashed to you and badly outnumbered on its own deck. With every gun gone it runs you
  aboard if it has a tenth more hands, and otherwise runs for the edge of the map. It never grapples its own ships together.
* **The computer's peaceable ships** never seek a fight. Its rowing boats lie quiet, barely making way, and pull
  away from any of your ships or boats that comes near. Its trawlers and whalers work their fishing ground at a crawl, and
  run when you come near. Its fluyts hold their course on passage until you
  come within gunshot, then run. Running, each keeps out of your arcs and leans toward the nearest edge of the map; each still
  fires as she bears if she has guns, stands to repel boarders, and strikes like any other.

### Neutral ships

Civilian trawlers, whalers and fluyts, neither blue nor red, that you can add from the shipyard. They fly a neutral's flag, start in a
zone of their own to one side of the battle and are always sailed by the computer, fishing or on passage across the field. Tap one for a word about her, and again for her condition panel. They play no part in who wins.

* **They never fight.** No guns, no muskets, no repelling boarders. A neutral only runs from a side that has harmed her.
* **Take one** by boarding: **Grapple** (tap her, or leave the irons for any ship in reach), then **Board**, or send hands with **Launch boats**. As soon as one man of
  yours stands on her deck, however many her crew, she gives up, and **her crew join your side**: she's another ship of yours, her
  own people working her. A whaler brings the most hands.
* **In disguise.** She still flies her neutral flag, and the enemy takes her for a neutral and lets her be, until she
  does something hostile: fires a gun or musket at an enemy, throws her irons at one, boards or rams one. Then they
  know her. She starts holding her fire, so you choose the moment. (Another player isn't fooled so easily: his guns pass her by too, unless he marks her with **Target**.)
* **The computer** never attacks a neutral, though a stray ball may hit one.

### Towing

* **Throwing a line.** A tow line keeps two ships of a side at a distance, where the irons haul them together. Tap **Tow**
  (**W**) and your other ships are outlined, in green if it will reach this turn: tap one to throw her a line (tap the sea
  to put it off). A dashed line runs from ship to ship for as long as the order waits. On the ship you have in hand, a label (for
  the irons too) says what will come of it this turn, as your courses stand: whether the line will reach, whether her hand needs another turn to get to the rail, or whether the
  ships are too far apart or passing too fast (20 units and 20 units a second, as for the irons). A ship may be towing one and grappling another.
* **One each way.** A ship may tow one other and be towed by one other, so you can string several together: the first tows
  the second, the second the third.
* **Releasing her.** The order stands until the ship that gave it takes it back: with her in hand the button reads **Release**, and
  asks first, showing both ships and which will be let go. A ship in tow can't release herself.
* **On the line.** It's made fast where the two ships lie nearest, and needs nobody to hold it: one hand throws it and goes back to his duties. The line itself favours neither ship: each sails as you
  order, and the line pulls on both when it comes taut, the lighter giving more. While you plan, white hulls show where it will
  bring them. A ship drawn stern first drags far more than one drawn by the bow.
* **Fending off.** Two ships on a line never ram or harm each other. Towed to the edge of the map, both get away together,
  once both are over it.
* **Fouling the line.** Any other ship that sails into it bends it round her hull, and it drags on all three. It parts
  under enough strain: a ship with some way on her breaks it easily, the heavier and faster the sooner, but a rowing boat
  is stopped by it. A slack line she first pushes along before her: it drags on nobody until it comes taut. The order stands, so a fresh line is thrown as soon as it will reach.
* The computer doesn't tow.

### Sending hands across

* **Launch boats** (**X**), then tap any other ship: one of yours, an enemy that has struck, or an enemy. Not one of yours
  that has struck: she has given her word, and can't be manned again until the enemy takes her. The sheet shows both
  ships' hands as they'd stand; choose how many go with − and +, and tap a ship there to see her condition. Each ship
  keeps at least 5 hands, or one more than she'd strike at if that's more (one you've ordered burnt, only her
  captain; a rowing boat, one man; a battery, nobody). A ship of yours that has struck can send everyone, her captain too, but only to a friend still
  fighting, never to board anyone. A struck ship needs as many aboard to be taken, and your men already aboard her, or held in her hold,
  count. The order is carried out when you set sail; tap the same ship again to change or remove it.
* **Her boats.** As many as are wanted are put in the water alongside, and the hands go to the rail and jump down into them. A boat holds 16, and two of those are
  rowers who stay in her to bring her back, so each takes 14 across, and a ship can send no more at once than her boats will hold. The rowers come out of her crew
  besides: the sheet says how many. The boats row there by themselves, round ships, land and each other, those sent off together keeping in a bunch so they all arrive at about the same time; their rowers then bring them home, climb back aboard, and the boats are hoisted in, ready to go again.
  Within 6 units of her no boats are needed: the hands leap or climb across by ropes.
* **Changing your mind.** Tap a boat on her way out to give an order to all those sent off with her. **New target**, then any ship or battery, sends them there instead;
  **Recall** brings everyone back to their own ship. Another ship of yours has room to keep a boat only in place of one she's lost: the sheet warns you if there
  are too many, and the rest land their people there and row back to their own ship. If the ship she's bound for sinks, is taken by someone else, or is one of
  yours that strikes, she turns back.
* **Landing for a battery.** Tap a battery to send hands to and the way the boats would take to it is shown: dashes
  for the boat, a ring where it lands them, and dots on from there on foot. Any other ways up to it are drawn too, fainter.
  Mind whose guns the boats must pass.
* **From a battery.** Its button is **Launch boats** too. To another battery there's a way to by land its people walk: the sheet says about how many turns it takes, and a dashed line shows the path.
  To any ship of yours that has a boat aboard, and two hands to row it, they're fetched: her boats row in, meet them at the water's edge and take them off, going back and forth till all of them are aboard.
  Lie close in and wait for them (at anchor, say): a boat can't catch a ship that sails away from her.
* **Room aboard.** One of your ships still fighting takes only as many hands as she has berths free.
* **Arriving.** Hands sent to one of your ships join her crew. On an enemy that struck, they take possession of her, and her people go
  below as prisoners however many they are. On an enemy still fighting, or a ship of yours the enemy holds, they
  board her and fight for her, with no further order: each boat throws a grappling iron as she comes in reach, is hauled in bows on to her side, and her men go straight up.
  There may not be room for every boat at once, so all of them count as one ship grappled to her: men still waiting in the boats count with those already on her deck when it's decided which side is outnumbered and gives in.
  It's still a gamble, so Send asks twice: her guns may play on the boats all the way, and with everyone up, your men yield if they're fewer than half the hands on her deck.
* **Boats under fire.** Enemy guns fire at a boat (a gun or two at a time). Chain shot seldom does much; grape kills men in her as on a deck; round shot holes her. Her people plug the hole and bail, and row the slower
  for it, and may save her. If not, those left alive go onto a raft, and **her ship has lost that boat** for the rest of the battle; in the campaign, until you
  **Repair**. An enemy ship that runs into a boat gets her men aboard: they board her and fight. A boat whose own ship is lost makes for the nearest of your others.
* **The computer** sends hands to take a struck enemy, or to help a ship short of
  hands, if it can spare them and no enemy ship is close by. A ship of its own that has struck sends her people to a friend near by.
  It boards an enemy this way only when she's near and
  down to a dozen hands or fewer, and it can send two and a half times as many.

## Code layout

All code is plain ES modules in `js/`:

| File | Purpose |
| --- | --- |
| `main.js` | Entry point and animation loop |
| `game.js` | The battle map and what's drawn on it, one- and two-player modes, turn phases, battle settings, handover, watch speed |
| `config.js` | Tunable constants (the pace, the hulls, gun weights, oars, wind, guns, ammo, ram damage) |
| `shipyard.js` | A ship's design and the stats it gives her, all reckoned against the frigate as built |
| `deckPlan.js` | Each form of ship's deck plan: her lines, guns, masts, pumps, benches, decks and ladders |
| `movement.js` | Turning movement with momentum, the speed of sail and oars, the wind, steering loss, pivoting, drag-to-command search |
| `ship.js` | Ship state (speed, top speed from canvas, flooding and crew), firing-arc checks |
| `shipboard.js` | The deck-plan simulation: guns, crew and their jobs, holes, pumps, water, masts; tracing shot across the deck |
| `fortPlan.js` | The plans of the gun batteries, straight and bastion: walls, platform, stairs, furnace, and who stands where |
| `bluffs.js` | High ground: the shape of a bluff, and what a gun gains by standing on one |
| `hitbox.js` | Hull outline and rigging volumes; hull-to-hull contact and the narrowest gap between hulls |
| `combat.js` | Fire as she bears, cannonball flight, hits, musketry, ramming, collisions (with the island too), grounding, sinking and striking |
| `fire.js` | Fire on a ship's deck, square by square: how it spreads, chars and is put out, and the way round it |
| `atlas.js` | The maps, what may be changed about one, and the number a map goes by |
| `coast.js` | A mainland shore along any side of the map or round a corner of it: the recipe a chart makes for it, and where it lies |
| `afoot.js` | Where men can go on foot ashore, and the way up to a battery for those who come to storm it |
| `chart.js` | The island, or a sea of islands, as the rules know it: heights and depths, rocks and sea room, where each lies, what it stops |
| `boarding.js` | Grappling, boarding and repelling, fights hand to hand, prisoners, prizes, hands sent across and rafts |
| `boats.js` | The boats ships carry: each one in the water, her place alongside, and keeping clear of the others |
| `ai.js` | Enemy captain (and the captain of a ship left to him): scores moves; decides when to fire, grapple, board and send hands across; picks ammo; deploys |
| `fleet.js` | Fleets in line astern (following the flagship's wake, lining up), and the deployment zones |
| `campaign.js` | The campaign: its map of the Mediterranean, the places and the ways between them, the battle at each, and the player's ships and sailors |
| `campaignArt.js`, `campaignPage.js` | The campaign's map painted in square tiles, and the page it's on |
| `deckPage.js`, `cardArt.js`, `crowd.js` | The cards laid before a campaign's battle: which ships sail, who commands them and who's in them; the ships' pictures, and the sailors' |
| `detailsPage.js` | All there is to know of a ship of the campaign's, or of a sailor |
| `advice.js` | Which ships Thomas Softy would take to a battle, and why |
| `captains.js` | The campaign's captains: who they are, and what each is good at |
| `errand.js` | What the French are about in a campaign's battle till they find out you're there |
| `story.js`, `speaker.js`, `portraits.js` | The campaign's story, the box it's told in, and the faces of those who tell it |
| `staged.js` | What's set to happen as a campaign's battle goes on: ships that come over the horizon, or change sides |
| `wayout.js` | The way out of a campaign's battle: which side of the map, and how far |
| `quayside.js` | Nelson on the quay, his guards, and him aboard once he's fetched; and the wrecks at the Nile |
| `raisePage.js` | After a campaign's battle is won: what each captain gets better at |
| `namePage.js`, `beach.js` | How a campaign begins: the player's name and skills, and Thomas Softy rowing in to the beach |
| `modes.js` | The page that offers the campaign, a custom battle or a challenge |
| `challenge.js` | The challenge battles: the campaign's own, each by itself |
| `challengePage.js` | The list of them |
| `sea.js` | The sea: its darker patches, the swell and the pixel wave crests |
| `land.js` | Paints the island from its chart: ground, trees, rocks, granite and surf, in tiles a zoom |
| `desert.js` | The desert's look, mainland and islands: dunes, gullies, red sandstone, date palms, oases |
| `mediterranean.js` | The four Mediterranean looks, mainland and islands: limestone and pines, the dry Aegean, olives and vines, marsh |
| `ashore.js` | Who's ashore in a battle: puts the animals and people on the land, moves and draws them, and frightens them |
| `fauna.js` | The animals and birds ashore: their pictures, and how they go about |
| `folk.js`, `townsfolk.js` | The people ashore: herdsmen, farmers and bathers, and those of a town |
| `ports.js` | The real harbours: each one's trace, its town, batteries, moorings and roads |
| `town.js` | A town as the rules know it: how high it stands, and what shot it stops |
| `barbary.js`, `townArt.js`, `townWorker.js` | A Barbary town's look, and the painter that builds it |
| `masonry.js`, `roads.js` | The platforms batteries stand on, and the roads from a town's gates |
| `granite.js` | A rocky tropic shore's look: ledges, blocks and stacks of granite |
| `jungle.js` | A jungle mainland's look, and the tropics' trees: the roof of leaves, streams, mangroves |
| `clouds.js` | Clouds drifting over the battle, seen only from high up |
| `shipArt.js` | Paints a ship in pixel art, with her shadow, damage and her crew at work |
| `sprites.js` | Paints every picture once at start-up into sheets: decks, rigging, guns, damage, flags, smoke |
| `fortArt.js` | Paints a gun battery, stone or wood |
| `bluffArt.js` | Paints a bluff: its rocky face, its brow and its shadow |
| `crewArt.js` | The crew's pixel art: a sheet of every look, wound, view and attitude, and the fallen |
| `raftArt.js` | The rafts and the castaways on them |
| `shadows.js` | The shadows of everything afloat, laid over sea and land |
| `boatArt.js` | The boat on the beach where the campaign begins |
| `anchorArt.js` | Anchors let go at bow and stern, and their cables running down into the sea |
| `palette.js`, `pixels.js` | The 64-colour palette, and the scale of the art, the zoom steps and the sun |
| `fireArt.js` | Flames, smoke, charring and a magazine blowing up |
| `overboard.js` | Men leaping from a sinking ship and swimming for the raft |
| `shipView.js` | A ship on the map: recoil, shudder, wake and sinking |
| `overlay.js` | Planning visuals: reach fans, course, ghost ship, bearing arcs, firing arcs |
| `effects.js` | Muzzle flashes, smoke, splashes, splinters, cannonballs |
| `camera.js` | The view: auto-framing, the telescope following a ship, pinch-zoom and pan |
| `chartView.js` | The chart shown when the view is zoomed right out |
| `input.js` | Pointer input: dragging the ghost, tapping the sea, panning, pinching and the mouse wheel |
| `titleArt.js`, `pixelFont.js` | The start screen: a ship of the line close to on a fine day, built in the round, and its lettering |
| `icons.js` | The buttons' pixel-art pictures: the speaking trumpet, telescope, settings, restart and the shot |
| `ui.js` | DOM HUD, crew orders, the boats' and prize sheet, floating water bars, pop-ups, handover and result screens |
| `deckView.js` | The ship's condition panel |
| `muster.js` | The page that sets up a battle: who fights, where, and in what weather |
| `mapPage.js`, `sketch.js`, `sketchWorker.js` | The page to change a map, and its little picture |
| `picker.js` | The shipyard, that page's other half: choosing each ship's design |
| `audio.js` | Synthesised sound effects (Web Audio, no files) |
| `awake.js` | Stops everything while the page is out of sight |

Game logic (`shipyard`, `deckPlan`, `movement`, `ship`, `shipboard`, `fire`, `combat`, `boarding`, `fleet`, `ai`, `campaign`, `captains`, `errand`) has no rendering dependencies, so it can run headless in Node.

## Version 1 scope

One to sixteen ships a side (against the computer, or a second player on the same screen) on open sea, in nine kinds of ship, with or without a wind, and with or without an island lying off the battle, a sea of islands about it, or a mainland along any of its sides or in its corners, in six kinds of country (no tides yet).
