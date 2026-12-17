# Shipshape

A turn-based age-of-sail duel for the browser. It uses simultaneous (WEGO) turns and
drag-to-plot movement, in the style of *Steambirds* by Andy Moore, Daniel Cook and Spry Fox.

## Play

There is no build step. Serve the folder with any static file server and open `index.html`:

```sh
python3 -m http.server 8000
# then visit http://localhost:8000
```

(It has to be served over HTTP, not opened as a `file://` URL, because browsers block ES modules from local files.)

There are no dependencies. The whole battle is drawn flat, top-down, on a plain 2D canvas, in bright, cheerful
pixel art from a palette of 64 colours: honey-coloured decks, cream (or, on the Black Gannet, dark) canvas, grey
squares of smoke and stepped waves. A pixel of art is 4 screen pixels across once the view is still, the ships
turn smoothly while their pixels stay crisp, and the sun stands high in the upper left wherever they sail, so each
hull is lit on that side and throws its shadow down and to the right on the water. It keeps the drawing light so a
phone's battery lasts, and it draws only a few times a second while nothing is moving.

The user interface (buttons, panels, the course you plot, the firing arcs) stays in smooth lines over the pixel
art.

## How it plays

* **Plan.** Drag the glowing ring (the ghost ship) to choose where your ship will be at the end of the turn.
  You can also tap anywhere on the sea to send the ghost toward that point. The ghost snaps to the nearest
  position your ship can reach.
* **Look about.** Pinch with two fingers to zoom in or out (the mouse wheel does it too), and drag the sea to pan.
  Zoom right in and you can watch every man at his work on deck. Tap 🔭 to have the view follow the action again.
* **Speed vs. turning.** A short move is slow and lets you turn more sharply. A long move is fast but can only
  turn gently. Even at normal sailing speed (8) a ship turns at most 55° per turn (28° at full speed), so you can't
  spin away from an enemy who has worked round to your stern.
* **Heaving to.** You can shorten sail all the way down to a complete stop ("Heave to: stopped" under the ghost).
  Below sailing speed she loses steerage fast, and once stopped she can't turn at all. She lies exactly where she
  is, a steady gun platform, until you get her under way again, and she turns only a little until she has picked
  up speed. The pale fan shows everywhere you can reach this turn.
  The faint amber fan shows everywhere the **enemy** can reach.
* **Momentum.** Each turn your speed can rise by at most 6 or fall by at most 7 (on a scale of 0–25). The change is
  spread smoothly over the turn, so building up or shedding speed takes a few turns. A tag under the ghost shows your
  planned speed in knots, with ▲ or ▼ when you're speeding up or slowing down.
* **Set Sail.** Press the button (or Enter/Space). Both ships play out their moves at the same time over 3 seconds.
  The computer chose its move (and its shots) before seeing yours.
* **Squadrons.** With two or three ships a side (see **Battle settings**), you give every ship of yours her orders
  each turn, then one **Set Sail** sails them all at once. One ship at a time is in your hand: hers is the gold
  ring and the pale fan, her firing arcs and markers are shown, and the shot, fire, grapple, board and strike
  buttons, her card and the condition panel all speak for her. Tap one of your other ships (or her ghost, or
  press **N**) to take her in hand instead; each of your ships keeps her plotted course and ghost, drawn with a
  small white ring, and her orders, until you change them. A ship you leave alone holds her speed and her helm.
  The squadrons start in line abreast, facing each other. The enemy's reach and arcs are shown for all his ships.
* **Squadron cards.** With more than one ship a side, each side's card at the top is a row of tabs, one for each
  ship that side commands (a prize it sails included). The ship on show has the wide tab, with her name; the others
  a narrow tab with her initial (✕ once she's sunk, ⚑ once she's struck or carried, but not yet sailed by her
  captor). A thin water bar runs along the foot of each tab. Tap a narrow tab to put that ship on show: one of
  yours, while you plan, is taken in hand, as if you'd tapped her on the map. Tap the wide tab to open (or close)
  that ship's condition panel.
* **Watch speed.** While a turn plays out, the big button shows the watch speed: tap it (or press **T**) to switch
  between ½×, 1× and 2×. The game remembers your choice.
* **It's not over until it's over.** The battle goes on as long as both sides are still in the fight: holding a
  ship afloat, or with boarders still fighting on the enemy's deck. If your ship goes down (or strikes) while your
  boarders are aboard the enemy, they fight on: you have no orders to give, so tap **Fight On** to watch each turn
  (in a two-player game only the other captain plans). If they carry her, you win, and she is your prize; if
  they're killed or yield, you lose.
* **After the battle.** Once only one side (or neither) is left in the fight, the battle is decided, but the report
  waits. The ships heave to, as at the end of every turn, the loser goes down, and you can look over the carnage for as long as you like: pan,
  zoom in on either deck, open either ship's condition panel. Then tap **Results** (or press Enter) for the battle
  report.

### Battle settings

After choosing one player or two, the **Muster for Battle** screen sets up the battle:

* **Admirals.** Each player is an admiral, and fills in his name (Admiral Ashby for the Kestrel and Admiral Thorne
  for the Black Gannet unless you change them, up to 24 letters). The game calls you by it: on the handover screen,
  in the turn box while you plan, and on the result screen with the score. Against the computer, the Black Gannet
  is commanded by the dreaded Admiral Barnacle Bottoms (rename him if you dare), who has the last word on the result
  screen.
* **Ships each side.** One, two or three (one to begin with). A single ship each is a duel between the Kestrel and
  the Black Gannet; the Osprey and the Merlin join the Kestrel, and the Black Skua and the Black Petrel the Black
  Gannet, for squadrons of two or three. Both sides always have the same number.
* **Hands aboard each ship.** From 20 to 60 men, in fives (40 to begin with). Every ship always carries the same
  number. A ship needs half her complement to set full sail, and strikes her colours with 15% of it left (6 of 40).
* **Coming soon.** Terrain and weather are shown greyed out, for later.

**To Battle!** sets sail, and **Back** returns to the start screen. The game remembers your settings; **Sail Again**
and a new battle from the start screen keep them.

### One player or two

The start screen shows the Kestrel and the Black Gannet trading broadsides, and offers **One Player** (you sail the
Kestrel against the computer's Black Gannet) or **Two Players** on one screen:

* **Secret orders.** Each captain in turn plots a course and gives orders (fire as she bears, shot, grapple, board,
  strike, crew orders) for each of his ships behind a handover screen that hides the sea. The other captain looks away until it's time to hand over. A captain's change of shot
  isn't shown to the other while he plans: her guns show the shot they held at the start of the turn.
* **Then watch together.** When both have given orders, both ships sail at once. Each captain's plotted course and
  ghost ship are shown, so you see what the other meant to do, and any change of shot is called out over the ship.
* **Look over the damage.** When the turn has played out, the ships heave to and wait. Open either ship's condition panel,
  zoom in and look about, and take your time. Then press **Next Turn** (or Enter) to bring up the Kestrel captain's
  handover screen.
* **Whose turn it is.** The Kestrel's captain always plans first, then the Black Gannet's. The colours tell you the
  stage: a border round the screen, the turn box and the big button are blue while the Kestrel's captain gives
  orders, red while the Black Gannet's does, and grey while the ships sail and the damage is looked over. Each
  captain sees his own firing arcs in port and starboard colours and his opponent's reach and arcs in amber, just as
  in a one-player game. The card of the ship whose orders are being given is outlined in gold.
* **Rematches.** The result screen names the winning admiral, shows both crews' losses, and keeps a running score for
  as long as you keep playing two-player battles with the same admirals. **Menu** goes back to the start screen.

### Gunnery

* **She starts ordered to fire as she bears.** Each gun fires the moment it is loaded, has its crew at it, and can
  be trained on the enemy's hull within range of its shot. Guns that finish reloading later fire when they bear
  too. The order covers both broadsides: tap **Fire as she bears** (the wide button in the middle, **F**) to hold
  fire ("Hold fire"), and again to give the order once more. **Orders stand from turn to turn until you change
  them.**
* **Choose your moment.** The gun crews fire at the first chance they get, even if it is a long-range shot at the
  edge of the arc. Give the order when you expect a close, square shot, and cancel it to hold your fire. A marker
  in the side's colour shows where on your course the guns would bear if the enemy held its course, with the arc
  drawn there. It's only a guess: the enemy moves at the same time as you.
* **Mind your friends.** In a squadron each gun fires at the nearest enemy it bears on, but a gun captain never
  fires with a ship of his own side (or a ship out of the fight, struck or taken) in his line of fire, near it, or
  just beyond the enemy he's aiming at. He waits for a clear shot.
* **Each gun is served by two hands.** Every gun loads on its own. It reloads in 7 seconds, a little over two turns,
  but only while its crew is at it, and it fires only while someone is. A loaded gun with nobody at it is silent.
  When the hands run out, an odd man can serve a gun alone: he loads it at a quarter of the speed (28 seconds) and
  can fire it. Each side loads separately. A battery is **active** if the enemy could come into its arc and range
  within a turn and a half (her turning as hard as she can, and him going anywhere at his speed): its guns are
  manned and loaded first, the loaded ones first of all. That errs on the side of manning a gun that never bears.
  The other battery is **idle**: its guns are loaded next, and once loaded are manned only by spare hands. Crews run
  across the deck when the enemy changes sides. With a full crew both sides are served at once. With a thin crew,
  fewer guns are served. Each side's shot button shows when that battery can fire: a ring round the shot sweeps
  round in the side's colour as its next gun loads, and the badge in its corner is how many of its guns are loaded
  and manned (the button glows while any are), or, while none are, the seconds until the next one is (✕ when a
  side's guns are all lost). The enemy's loaded state is shown by its amber arcs.
* **Aim.** Each gun captain picks a spot along the enemy's hull that the other guns haven't just fired at (a
  spot counts as hit for 2.5 seconds), preferring the part of her opposite his own gun. So a broadside is spread
  along her length, and each gun's shot crosses her deck in its own place. If every part of her he can train his
  gun on has just been hit (say, only her bow bears as she comes up), he holds fire for up to about a second while
  more of her swings into his arc, then fires anyway. Chain shot doesn't spread: it goes for a standing mast,
  sharing its fire among them. He leads a moving target by her present course and speed. If she changes speed or
  turns while the ball is in flight, it can still miss.
* **Hold steady.** Firing in the middle of a hard turn scatters the shot. Shots also spread more at long range.
* **Range matters.** Close shot hits lower, smashes further across the deck and kills more men. Guns can fire right
  up to hull-to-hull. Balls fall into the sea just past maximum range.
* **Ammunition.** Each side has its own shot button either side of **Fire as she bears**: port on the left (red
  border, **A**), starboard on the right (green, **D**). It shows a picture of the shot loaded: a round ball, two
  half-balls on a bar, or a cluster of grape. Each side can carry a different shot. Each button steps through:
  * **Round shot:** aimed at the hull, often between wind and water. A low hit can hole the ship below the
    waterline, but about a third of the balls that strike that low bury themselves in her thick lower planking and let no water
    in. Higher hits smash across the deck, killing crew and dismounting guns.
  * **Chain shot:** two half-balls joined by a chain, fired high into the rigging. They shred sails (each ball
    tears away about two-fifths of a mast's canvas, up to two-thirds at point blank: nearly six times what a round
    shot does) and can bring down masts as round shot can, but barely touch the hull. Shorter range and wider spread.
  * **Grape shot:** a bag of small balls, forty to a gun, that fan out across a 90° arc, swept across the
    enemy's deck. It only kills crew: no holes, no dismounted guns, no damage to the rigging. Each ball is traced
    across her deck, and half the time it goes on through a man it strikes to the next, so a fan of lines sweeps
    her deck. It's murderous close in: a full broadside at point blank cuts down most of her crew (about 33
    of 40), a close rake through her stern or one at 30 units abeam about 28, one as she passes head to head 20
    units off about 26, and one at 50 units about 13. It has half the range of round shot.

  **Before your first move** you can change either side's shot for free. After that, if a side's guns already
  hold the other type, they must be drawn and reloaded (4.5 seconds) before they can fire the new shot, and that
  side's shot button gets a gold border. The other side is not affected. The computer
  chooses its own shot for each side, and a pop-up tells you when it switches.

### Damage: water, crew, guns and masts

There are no hit points. Every ball is traced across a top-down plan of the ship from the direction it came from,
and what it hits is what gets damaged.

* **Holes and water.** About two in three round shot that strike below the waterline make a hole (the rest lodge
  in her thick lower planking), and water pours into the hold. There
  are two pumps, one forward and one aft, each worked by two hands. Together they can clear about 1.4 units a
  second. While the leaks are less than the pumps can manage, the ship stays afloat. When they are more, the water
  rises. **At 100% water she sinks.** A flooding ship also sits lower and loses up to 35% of her speed.
* **Pumps can be wrecked.** A ball crossing the deck can smash a pump, and so can a ram. A shot down the ship's
  length from bow or stern is the likeliest to find one. Two carpenters can rebuild a wrecked pump, but it's a
  longer job than plugging a hole: about 30 seconds (ten turns) of work.
* **Carpenters.** Spare hands plug holes, a slow job: a few turns for a single shot hole with two carpenters at it.
  Each leak takes two; a carpenter working alone takes twice as long. The first carpenter goes to every leak before
  any leak gets a second. Once every hole is plugged, no more water comes in and the pumps can clear the hold.
* **Crew.** Each ship has 40 men unless the battle settings say otherwise. A ball crossing the deck kills the men in its path, and splinters can kill those
  beside it. A shot through the **stern** travels the whole length of the deck, so raking is deadly. Jobs are
  assigned automatically, in this order:
  1. the helm (see below)
  2. the pumps, when there's water in the hold
  3. the boarding party, when she's grappled to the enemy (or has enemies on her deck) and ordered to board (see **Boarding**)
  4. repelling boarders, when she's grappled or has enemies on her deck, and isn't ordered to board
  5. the active guns (see **Gunnery**)
  6. loading the idle guns
  7. plugging leaks
  8. rebuilding wrecked pumps
  9. the rigging
  10. surgeons, one to each of the fallen on her deck (see **Surgeons**)
  11. muskets, and spare hands standing by the idle guns once they're loaded

  While she's grappling the enemy, four hands hold the grapples, straight after the helm. The captain can change
  the order of the rest with the **crew orders** on his ship's condition panel.
  Whatever the order, a ship in danger of foundering puts her pumps, leaks and pump repairs ahead of everything
  else, except boarding and repelling boarders if you've put those above the pumps: then your hands fight first,
  and she may founder.

  Fewer men means fewer guns served, slower repairs and weaker pumping. Below half her complement (20 of 40) there
  aren't enough hands to work the sails, and the ship slows.
* **The helm.** A ship answers her helm only while a man stands at the wheel, on the quarterdeck just forward of
  the after pump. With nobody there she can't alter course at all and runs straight on, whatever was plotted,
  until someone takes the wheel again. Keeping a man at the helm comes before every other job aboard.
* **The captain.** One man of each crew is her captain, in a blue coat and a cocked hat, and he steers her
  himself: he stands at the wheel all battle, putting it over as she turns, and waves his sword over his head with
  his free hand whenever her guns fire. He counts in her complement and can be shot like anyone else. When he
  falls, "Captain killed!" and "Helm unmanned!" go up over his ship, and the nearest hand drops what he's doing and
  runs to the wheel. That usually takes a second or two, and until he gets there she holds her heading. The same
  happens whenever the man at the helm is killed.
* **Surgeons.** Any hand can be told off as a surgeon, low down the crew orders by default (after the rigging,
  before the muskets): one goes to each of the fallen on her deck, as many as there are hands to spare and men
  down. He kneels by one of his own shipmates, his bag beside him, and works on him: pressing on his chest and
  bending to breathe for him, for 6 seconds (two turns). Half the time the man comes round and gets up ("Back from the dead: peg leg!"); otherwise
  the surgeon shoves the body across the deck to the nearest rail and over the side, with a splash. The blood
  stays on the deck. A man brought round isn't what he was:
  * the first time he stands up on a **wooden leg**, and does everything at **75%** of what he could do whole;
  * killed again, he can be brought round once more, now with his **right arm gone** as well, as Lord Nelson's was, its
    empty white sleeve folded sharply back up at the elbow and pinned across his chest; he works left-handed, at **50%**;
  * killed a third time, he stays dead, and the surgeon puts him straight over the side.

  "Everything" means everything: he walks slower, and he loads a gun, pumps, plugs a leak, mends canvas and
  reloads his musket slower, and fights hand to hand at that fraction of his strength. Two men at a gun or a pump
  work at their average pace, so a whole man and one on a wooden leg load a gun at seven eighths of full speed. A
  surgeon on a wooden leg is a slower surgeon too. The captain can be brought round like anyone else, and takes the
  wheel again ("The captain lives!"). Enemy dead on her deck (boarders who fell there) aren't tended: the surgeons
  heave them straight over the side. Both ships have surgeons, and the computer keeps them in the same place in its
  crew orders. In a battle between computer captains about 11 men a battle are brought round, about 1 of them for
  the second time, and the battles last about as long as before.
* **Muskets.** Hands with nothing else to do line the rail facing the enemy and take pot shots at her crew:
  gunners, pumpers, carpenters, anyone (and so do hands standing to repel boarders, at boarders on their own deck
  too, but never into a fight hand to hand). Each musket ball is traced across her deck like a cannonball. It hits the
  first man in its path, if it isn't too high or too low, and harms only the crew, never the ship. Muskets reload
  slowly, reach only at close range (within about 50 units) and miss more as the range grows. Expect them to
  kill a few men in a close fight.
* **Guns.** A ball that strikes a gun can dismount it. It stays out of action for the rest of the battle, so the
  broadside is weaker.
* **Sails and masts.** There are three masts (fore, main and mizzen), each with its own canvas. A ball through
  the rigging tears the sails of every mast it crosses, so a shot along the ship's length (from ahead or astern)
  does the most harm. A ball that strikes a mast damages it, and enough damage brings it down. It falls over the
  side, crushing anyone underneath and taking its sails with it: you'll see the spar lying out across her rail with
  its yard and crumpled, holed canvas in the water, until the wreckage is cut away a few seconds later. Riggers slowly mend torn canvas but can't raise a
  fallen mast. With no masts left a ship drifts to a stop.
* **Lost canvas costs turning most of all.** Less canvas means a lower top speed and slower acceleration. It costs
  her ability to turn much faster still, because a square-rigger is steered as much by her head-sails (foremast)
  and spanker (mizzen) as by her rudder. Half her canvas gone leaves about 57% of her top speed but only about 36%
  of her turning. Losing the foremast alone cuts her turning by more than half. The pale fan shows exactly what
  she can still reach. Sails shot away in the middle of a turn also stop her turning as hard as planned.
* **Striking her colours.** A ship surrenders if she is down to 15% of her complement (6 of 40) or 1 working gun.
  That counts as a win. If she strikes while the enemy is lashed alongside or has boarders on her deck, she is
  carried as if by boarding, and her people are made prisoner (see **Boarding**). A ship that has struck, or been
  taken while the battle goes on, lets fly her sheets and heaves to, losing about 40% of her way each second, and
  answers no helm. Grappled, a captain can strike on his own order (see **Boarding**).

### The ship's condition panel

Each ship's card at the top shows just her name and the **Water** in her hold, to leave the sea in view (in a
squadron, one tab a ship: see **Squadron cards**). A sign at
the end of the water bar says which way it's going: **+** the water is rising, **++** it's rising fast (gaining
more than 3 a second on the pumps), and **−** the pumps are winning. A rising water bar also pulses. A small water
bar also floats over each ship. Tap either card (or press **S**) to open the condition
panel. It shows that ship's figures (to see her men at work, zoom in on her on the map):

* **Hold** (how full of water she is, with ▲ while it's rising), **Crew** (hands left of those she sailed with), **Guns** (still mounted, of all she carries)
  and **Sails**: gold when they're getting bad, red when they're dangerous.
* one warning, only when something is wrong: enemy boarders on her deck, nobody at the helm, both pumps wrecked,
  water gaining on the pumps, grappled to the enemy, her captain killed, prisoners in her hold, or that she's
  foundering, has struck or has been carried by boarders.
* the repairs under way, each with a bar that fills as the work goes on and how far it has got: plugging each
  leak (and where it is), rebuilding a wrecked pump, mending each sail. Each shows how many hands are at it, or
  whether they're on the way or still waiting for someone free. Masts lost over the side are listed too (they
  can't be repaired).
* **Crew orders** (on your own ship's tab): the order in which your hands take up their duties, with how many are
  at each now. Move a duty up or down with ▲ and ▼; **Reset** puts back the usual order. The helm always comes
  first. You can change them while you plot your course, and they stand until you change them again. Against the
  computer you can look at them at any time; in a two-player game each captain sees only his own, and only while
  he plans. The computer keeps the usual order.

Tabs switch between your ship and the enemy's. In a squadron each side's card and tab show one of its ships: yours
the one in hand, the enemy's the one you last tapped on the map (tap any ship to put her on show). It stays open while the turn plays out, and the view keeps both ships
in sight beside it. Tap ✕ or press **Escape** to close it.

### On the map

Each ship flies a long pennant from her mainmast and an ensign from the staff over her stern, both fluttering in the wind and both in
her side's colours (hauled down when she strikes); a gilded figurehead looks out from under her bowsprit, which
runs out from her stem, and her two pumps stand on the centreline, each an iron-hooped barrel with a long brake
across it and a handle at each end (the forward pump's brake lies across her, the after one's fore and aft).

Zoom right in on a ship (pinch, the mouse wheel, or 🔭 a few times) and her whole crew is there at work. Each man is
a little pixel-art tar, up to 24 pixels tall: slim, with a small round face, a long jersey striped all the way round, sleeves and back too, in his ship's colour
(blue for the Kestrel, red for the Black Gannet, so you can tell the two crews apart when they're mixed together) and
short legs. Each has his own hat (a bobble cap, a bandana, a straw hat) or his own hair, some of them in a tarred
pigtail tied with a ribbon. A man the surgeons have brought round stumps about on a long dark wooden peg strapped to
what's left of his thigh, and one brought round twice has his empty white right sleeve pinned across his chest as well. He looks the same whatever
his job; only what he's doing changes. Seen side on, his
leading leg is drawn in front and his knees bend as he walks, crouches or runs (kicking up his heels behind him). You'll see men sponging and ramming home a gun, heaving up the next shot, standing by with
a glowing linstock, clapping their hands to their ears as the gun goes off, throwing their weight up and down on a
pump's brake (even while you plan), kneeling to hammer a plank over a hole, kneeling over a fallen shipmate pumping at his chest, shoving a body over
the side, hauling hand over hand on a line, and
aiming, firing and reloading muskets (every musket alike: a short wooden stock and an iron barrel). Grapplers lean back on their lines, the boarding party waits with cutlasses
raised and then charges across, and men locked in a fight hand to hand slash at each other, sparks flying where the
blades meet (further out, a gold star beats over each fight). The men move at an easy pace you can follow, and a
fight lasts a turn or so, so you can watch a boarding develop. Others run to a new post. Men pass through each other
on the move, but standing they each keep a little room: a crowd at the rail or a boarding party standing by spreads
out rather than piling up in one spot. Hands with nothing to do wait in the waist, looking
about, tapping a foot, stretching or dancing a hornpipe. The captain is at the wheel. The fallen lie still on their
backs where they dropped, eyes shut and shirts bloodied, in a pool of blood that spreads over a few seconds. The blood soaks into her bare planking: it runs under
her guns, pumps and wheel, stops at her bulwarks and hatches, and stains her deck for the rest of the battle; further out, each is a red blot on her deck. Her guns are seen a little from the side, as the men are
(though leaning back far less): the barrel stands up on its carriage, and you can see the red cheeks and the wooden
trucks beneath. Her gun crews train their guns round toward
the nearest enemy, as far as the gunports allow (30° either side of the beam), and run them back square when she's
out of reach or abaft them; it's only for show, and never holds up a shot. Each gun leaps back inboard as it fires, with a
yellow-hot flash, tongues of orange and red flame and sparks, then a cloud of smoke, and her crew run it out again.
A marker over each gun shows how it's loaded (a white ball for round shot, green grape, chain), a gold ring fills
round it while it loads, and a red cross marks a smashed pump or a mast shot away. A gun knocked off its carriage
lies thrown back inboard of its port, slewed round to lie along her deck (each its own way, some pointing aft,
some forward), its carriage flung on its back with all four wheels in the air (flat wheels on edge, seen in perspective) and the barrel rolled half under it. Every ball that strikes her leaves its mark: a ragged gap smashed through her rail,
with broken plank ends bent in at its sides and pieces of plank strewn across the deck the way it went (no two quite
alike), or a black ball buried in her side
in a ring of crushed planking. Patches show where her carpenters have stopped a leak, and as her hold fills, water comes up over her deck: first a pool in
her waist, spreading fore and aft and up to her rails the deeper she floods.
Each open leak below the waterline is a small round hole in her deck, and the sea bursts up out of it in a
narrow jet and a fountain of white, pale and deep blue drops, flung up and out and falling away to either side, bigger for a bigger hole, so you can't miss it in any crowd. The paths of recent
shots and musket balls are streaked across her deck, fading away after about 3 seconds (even while you plan). You can zoom in until each sailor is drawn in all his detail
(24 pixels tall, each pixel 4 screen pixels); closer than that would only blow the pixels up. As you pull back the
pixels grow finer, down to 1½ screen pixels with the whole fight in view, so a ship seen whole keeps her sails, guns
and men. When you stop zooming, the view settles on the nearest size where the pixels are exactly square on your
screen. Further out the men are
drawn smaller, then as single pixels of their jerseys, and from very far off each ship becomes a little marker in
her colours.

### Ramming

* Collisions use the true hull outline. What counts is the **closing speed**, meaning how fast the two hulls are
  moving into each other along the line of impact, not just how fast you're going.
* Driving your bow square into the enemy's side at full speed stoves in a plank or two below the waterline. The leak
  is about four times what her pumps can manage, and she founders in about ten turns: time enough for a boarding to
  be fought out first. At three-quarter speed or less her pumps and carpenters nearly always save her. The impact
  also kills men and can dismount guns near the point of impact.
* Stern rams do a little more, and bow-to-bow far less. Glancing blows, brushing bows and side-by-side scrapes open
  only small leaks.
* **Momentum.** Along the line the rammer's bow was driving, the two hulls come to one speed, as two equal ships
  meeting dead would: head to head, both stop; square into her side, the rammer keeps half her way and the victim
  is shoved bodily aside with the other half. Then the rammer's bow crushes in, costing her more of her way the more
  damage she does: a full-power ram into a side stops her dead. Her bow takes some of the damage too. The water
  soon takes a sideways shove off a ship (in a fraction of a second; a shove along her keel she carries further).
* **Locked together.** A hard ram (closing at about 6 units a second or more, head to head as well as into a side)
  fouls the two ships together, "Fouled! Locked together". For the rest of that turn and the whole of the next they
  drift as one, making the way of the two together, and men can cross as if they were grappled. Then they work
  free ("Worked free!"), unless either ship's grapplers have made fast meanwhile ("Made fast!"), when they stay
  grappled. A glancing blow or a scrape doesn't lock them.

### Boarding

* **Three orders.** Over the guns, on the left, is **Grapple** (a grappling iron, key **G**): "grapple her when
  she's in reach"; it starts off. Once she's grappled (or locked by a ram), two more buttons appear beside it, and
  they go again when she's free. **Defend** (a shield, key **B**) to begin with: your hands stay aboard your own
  ship and stand to repel boarders. Tap it and it becomes **Board** (crossed cutlasses, lit gold): send the boarding
  party over. So turning on Grapple alone lashes her alongside and waits for your order to board. Grapple and
  Board are standing orders, given while you plan, like the order to fire. **Strike** (a flag) strikes her colours
  to the enemy alongside: tap it twice, since the first tap only asks ("Sure?"), and it reads **Striking**. Tap
  it again to think better of it. When the ships sail she yields at once, as if carried: her people are made
  prisoner and the enemy with most men on her deck (or lashed to her) takes her as his prize. It lasts only the
  turn it's given.
* **Grappling.** Four hands of a ship ordered to grapple take the irons, straight after the man at the helm. With
  the enemy within 40 units of hull they stand by at the waist on her side. They judge where the ships will meet,
  if they hold their courses, up to 6 seconds ahead, and go to that place on the rail to wait for her; once she's
  within 28 units and isn't coming their way, to the rail nearest her. The irons fly on long lines: when the gap is
  down to 20 units (nearly two beams), the ships aren't passing too fast (closing or passing at under 20 units a
  second: two ships at sailing speed passing head to head can still do it), and a grappler who
  has stood ready a moment is within 4 units of where the hulls are nearest, they throw the irons. Either ship's
  grapplers can do it. A ram that locks the ships together does the grapplers' work for them for a turn (see
  **Ramming**). The irons bite where the two hulls are nearest, so the ships can be
  grappled side to side, bow to side, stern to bow: however they came together. A line holds only in tension, never
  in compression: throwing the irons doesn't change either ship's way. The lines are hauled in at 4 units a second,
  and faster still if the ships are closing, since the slack is taken in as fast as it comes; they pull only when
  taut, drawing the ships together at that point. So a ship that drives into the enemy she has grappled rams her as
  hard as if no line held them (see **Ramming**). Once the hulls have met (or been hauled gently together), the two
  ships come to make one way through the water: the average of where each one's own sails and course would take her
  (lashed head to tail, pulling against each other, they make none). Hulls grinding and lines straining, they also
  lose way steadily, 2.5 a second on the 0–25 speed scale whatever their orders, and soon lie still (from normal
  sailing speed, in about two turns).
  Locked together by a ram, the same. Lashed, a ship answers her helm at 40% of her usual rate, with the other to bring round too, and
  stops turning the moment her helm is centred. The lines pull where the irons bit, but a ship gives to them mostly
  fore and aft: the water holds her side, and a line can swing her round no faster than about 34° a turn. If the
  ships swing until a line would run round a hull, the irons shift to where the hulls meet. The hulls hold each other
  off, and the lines can never drag one through the other. Lashed together, their hulls grind but don't ram, even
  for a moment after they part.
* **Holding on.** The ships stay lashed while a single grappler of either ship is still holding a line, with his
  captain still ordering it. Grapplers hold on through a fight hand to hand (at a disadvantage: it isn't their
  job), until they're killed. Turn **Grapple** off and your grapplers cast off; if the enemy's are still holding,
  you stay lashed until they cast off or are cut down.
* **Crossing.** Once the ships are lashed within 6 units of each other, a ship ordered to board sends her boarding
  party across where the hulls are nearest: each man runs to the rail, takes a line from the rigging and swings over,
  landing about 3 units inboard of her rail in about a second and a half. Nobody can shoot or strike a man in
  mid-swing. How many go is set by where **Boarding party**
  stands in her crew orders: every hand not needed for a duty above it. Each boarder makes for the nearest enemy
  on the deck he's on who isn't already fighting, the captain as much as any man, and takes him on. If every enemy
  there is already fighting, he stands by until one is free. When there's nobody left to fight on that deck,
  he crosses back to fight any boarders on his own. A ship with enemies on her deck sends her boarding party at
  them too, lashed or not. Switch back to **Defend** and your boarders aboard her break off, make for where the
  ships meet and cross home, where they take up places repelling boarders. A man already fighting finishes his
  fight first; boarders cut off on her deck, with the ships apart, have no way home and fight on.
* **Repelling boarders.** A grappled ship that isn't boarding (or has boarders aboard) sets hands, as many as the
  crew orders allow, to repel them. Each stands fast where he already is, so nobody crosses the deck to muster,
  except that anyone within 5 units of where the boarders come over (where the irons bit, while she's lashed) steps
  back out of their landing ground. They hold their ground and shoot their muskets, reloading between shots, and
  never go at a boarder: they fight hand to hand only when one comes right up to them. The captain never boards and never shoots, but fights
  if he's attacked.
* **Hand to hand.** A fight lasts 3 to 4½ seconds, a turn or so, so both captains see a boarding developing and
  can answer it: send more men, call them home, open with grape, cast off. Every fight is one man against one:
  nobody joins a fight already under way, so more men only means more fights at once, never two on one. Each man's
  strength is multiplied by what applies to him: **×1.1** on his own deck while his captain lives, **×0.5** if he was caught at another job (a gun, a pump, the grapples; not repelling
  boarders) and **×2** for a captain. A man's chance is his strength over the sum of both. When it's over the loser
  is killed and the winner is free to fight again. A man fighting can't work his gun or pump, and
  can't be picked out by a marksman. "Hand to hand: 3 killed" goes up over the ship who lost them. Against an even
  crew standing to repel, a boarding usually fails; with a clear lead in hands it carries her in about seven turns.
* **Carried by boarders.** A boarded ship yields when her men number less than half the enemy on her deck, or
  less than a quarter while her captain lives, or strikes with boarders aboard (even if their own ship has gone
  down). While the ships are lashed together all her men count, wherever
  they are; once they drift apart, only those on her own deck. In a squadron, men of her consorts on her deck count
  with her own. Every man of hers still standing is made prisoner: in her own hold, or in the enemy's if he was
  aboard her. The boarders become her prize crew, and any of their own side held in her hold are freed to join them
  (or go back to work, if she was their own ship).
* **Retaking a prize.** In a squadron, a ship of yours the enemy has taken can be taken back: grapple her and board
  her, as you would any enemy. Her prize crew yield when they number less than half your boarders on her deck.
  They are made prisoner, and her own people in her hold are freed. If she has hands enough to fight (more than
  she'd strike with) and more than one gun, she fights again under her own colours; otherwise she lies struck and
  out of the fight. An enemy ship that struck to nobody is taken the same way, by boarding her.
* **Cut off.** If the ships drift apart with boarders on the enemy's deck (their grapplers dead or cast off), or
  their own ship goes down under them, those boarders can't get home. They fight on while they number at least half of her men on that deck, and
  surrender as soon as they don't, to sit out the battle as prisoners in her hold. If the ships grapple again, the
  usual rules apply again.
* **A prize while the fight goes on.** Take a ship while the battle goes on (in a squadron, or with enemy boarders
  still fighting) and she lies hove to until the next turn. Before anyone plans it, the **Prize Taken!** screen asks
  her captor what to do with her (both captains' prizes, in the open, in a two-player game):
  * **Sail her** and she's one of your ships from then on, to plot and fight like any other, with her own guns,
    pumps and carpenters. Her prize crew (your men aboard her, and any of your consorts') sign on as her crew, the
    one nearest her wheel her prize master and captain; her own people stay in her hold as prisoners. She hoists
    your colours on her rail, pennant and ensign (her canvas stays her own) and joins your card's tabs, taken in hand first
    so you can plot her course at once. If the ships are still lashed together you choose her prize crew with − and
    +: at least enough that she won't strike again at once (more than 15% of her complement), and no more than
    leaves your own ship enough to fight. Apart, whoever is aboard her stays. She can only sail if she'd fight:
    with too few hands aboard, or one gun or none left working, the screen says so and offers only scuttling.
  * **Scuttle her** and she goes to the bottom: your men aboard her go back to their own ship (across the rail if
    lashed, else in her boats), and her people take to a raft.

  The enemy can take her back by boarding her, just as you could have taken back one of yours.
* **The prize at the end.** A ship taken as the battle ends is the winner's to keep, with half her captor's hands
  aboard her: the result screen says so, and asks nothing. (Sailing or scuttling a prize is a choice for while the
  fight goes on.) The computer, too, keeps the ships it takes at the end; one it takes while the fight goes on it
  sails if she can fight, and otherwise scuttles.
* **Rafts.** When a ship sinks under fire, half her men on deck reach a raft and the rest drown, and any prisoners
  in her hold go down with her. A raft drifts to a stop and is picked up by the first ship to come alongside it
  (within 3 units of her hull): her own men go back to work, men of another ship of her side join her crew (or her
  prize crew, if she's a prize), and the enemy's go into her hold as prisoners. It's put over the side away from
  the nearest ship. A raft can't be shot. A side with only a raft left has lost. Every man on a raft is drawn, in his own ship's colours: a
  lashed-up platform of timbers under a jury mast stayed to both ends, its torn sail flapping, one man standing on
  a cask waving a rag at the nearest ship, the rest sitting, slumped, lying spent or reaching out toward her,
  whole men with arms and legs however far the glass is pulled back.
* **The computer** grapples only when it has half as many hands again as you (or a fifth more, to make fast while
  locked by a ram), boards only with a fifth more, and otherwise stands to repel boarders. Boarded itself, it keeps
  its people home to repel unless it has twice your hands; its boarding party losing on your deck, it calls it home.
  Lashed to you with at least four of your men aboard and fewer than six of its own for every ten of them, it
  strikes. In a squadron it fights the nearest of your ships while keeping an eye on the rest, keeps its ships
  clear of each other, and comes alongside a ship of its own you've taken to board her and take her back.
* **Her condition panel** warns of enemy boarders on her deck, of being grappled, of being carried, and of the
  prisoners in her hold.

Every ship has exactly the same speed, turning, guns, crew and range.

Controls work with touch, mouse or pen. Pinch (or turn the mouse wheel) to zoom and drag the sea to pan; the view then
stays where you put it. 🔭 brings back a view that follows the action, and each further tap pulls it closer: both ships,
close in on yours, and right down on her deck. You can plot your course at any zoom. **V** does the same as 🔭, **F** (or **Q** or **E**) turns fire as she bears on or off, **G** grapple, **B** board or defend (only while grappled), **N** takes the next of your ships in hand, **A**/**D** swap port/starboard shot, **S** opens the condition panel, and 🔊 turns the sound on or off. ↻ (or **R**) abandons the battle and goes back to
the start screen, to choose one player or two: tap it twice, since the first tap only asks. **T** changes the watch speed.

## Code layout

All code is plain ES modules in `js/`:

| File | Purpose |
| --- | --- |
| `main.js` | Entry point and animation loop |
| `game.js` | The battle map's canvas and what's drawn on it, the frame rate (lower while nothing moves), one- and two-player modes, turn phases (planning → executing → review in two-player games, or ending, where the battle is decided and you look about until the report), battle settings, handover between captains, watch speed |
| `config.js` | Tunable constants shared by both ships (speeds, turn limits, guns, ammo, ram damage) |
| `movement.js` | Turning movement with momentum (speed window per turn), sail speed cap and steering loss, drag-to-command search |
| `ship.js` | Ship state (momentum-driven speed, top speed from canvas, flooding and crew), firing-arc checks |
| `shipboard.js` | The deck-plan simulation: guns, crew and their jobs, holes, pumps, water, masts; tracing shot and musket balls across the deck |
| `hitbox.js` | Hull outline and rigging volumes; which face was struck; hull-to-hull contact and the narrowest gap between hulls |
| `combat.js` | "Fire as she bears" orders (gun by gun), laying the guns, cannonball flight, hull and rigging hits, musketry, ramming, collisions, sinking and striking |
| `boarding.js` | Grappling and the lines hauling the ships together, the boarding party and repelling boarders, fights hand to hand, ships carried and boarders cut off, prisoners, prizes and rafts |
| `ai.js` | Enemy captain: scores moves for broadsides, raking, ramming and safety; decides when to order fire, grapple and board; picks ammo |
| `sea.js` | The sea and its stepped pixel wave crests |
| `shipArt.js` | Paints a ship from above in pixel art, lit by the sun, with her shadow: hull, deck, guns, pumps, masts and sails, holes, water in the hold, the wheel, and her crew at work (dots from far off, figures close to) |
| `crewArt.js` | The crew's pixel art: each man's look, his figure in four views put together from his pose, the smaller pictures, the fallen and their blood |
| `raftArt.js` | The rafts and the castaways on them, in pixel art |
| `palette.js`, `pixels.js` | The 64-colour palette, and the rules every pixel follows: the pixel size, the levels of detail, the sun |
| `shipView.js` | A ship on the map: recoil, shudder, wake, damage smoke and sinking |
| `overlay.js` | Planning visuals: both reach fans, course, ghost ship, predicted bearing markers, firing arcs |
| `effects.js` | Muzzle flashes, smoke, splashes, splinters, cannonballs, all as squares of the palette |
| `camera.js` | The view: auto-framing, the telescope's zoom levels, pinch-zoom and pan |
| `input.js` | Pointer input: dragging the ghost, tapping the sea, panning, pinching and the mouse wheel |
| `titleArt.js` | The start screen's picture: the two ships trading broadsides, painted once by the map's own painters |
| `ui.js` | DOM HUD (ship cards with water; the Fire, shot and boarding buttons), floating water bars, damage pop-ups, battle settings, handover and result screens |
| `deckView.js` | The ship's condition panel: her figures, a warning, the repairs under way, and the crew orders |
| `audio.js` | Synthesised sound effects (Web Audio, no files) |

Game logic (`movement`, `ship`, `shipboard`, `combat`, `boarding`, `ai`) has no rendering dependencies, so it can run headless in Node.

## Version 1 scope

One, two or three ships a side (against the computer, or a second player on the same screen) on open sea. Wind has no effect, and there are no islands or rocks.
