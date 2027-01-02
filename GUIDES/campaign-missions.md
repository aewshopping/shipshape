# Campaign missions: a guide to making one

For an agent asked to make a battle for the campaign, or to change one. **The end of the job is a place on the campaign's map where something happens that happens nowhere else**, told by
Thomas Softy, won by doing a particular thing, and paid for with something the story can account for. Read `CLAUDE.md` first (the ground rules, and *The campaign*), then this.

1. The kinds of mission
2. The principles
3. The questions to answer before you build
4. How each answer is written down
5. Putting ships just where you want them
6. The words
7. Building it, step by step
8. The trials
9. The missions there are
10. Traps, and what's been learnt

---

## 1. The kinds of mission

| Kind | What it is | How often |
| --- | --- | --- |
| **Duel** | One ship against another of about her strength | The most common |
| **The stronger ship** | One powerful ship of his against several weaker ones | Often |
| **Rescue** | Our people are in the hold, or at the oars, of a ship that must be stopped | Often |
| **Cutting out** | A ship at anchor to be boarded and sailed away | Now and then |
| **Fireship** | A ship too strong to fight, and one of ours full of powder | Once or twice |
| **Great battle** | Two fleets | **Very rarely**: Gibraltar and Toulon, and no others |
| **Running the gauntlet** | All he has against far more than he can beat, to get as much of it through as he can | Once: the Alboran Narrows, and no others |

A convoy to be seen clear, a ship to be got away and a raid by night are turns on these. A new kind is welcome if it passes section 3.

## 2. The principles

* **Few ships to command, but not always one** (the owner's: all at one was too samey). One or two to begin with, three further west, four for the great battles (`spaces`, one unless you say). More than that and he spends the battle giving orders instead of enjoying it. Friends on his side sail themselves (`escort`).
* **Doing the thing is half of it; getting away with it is the rest** (the owner's). Every mission but a plain fight has a way out (`out`), by the one side of the map that leads on to where he's bound, and it's the hard half of any battle under batteries. He must have every ship he has left past the line.
* **Harder as he nears Gibraltar**, in ships and hands to be fought, not in tricks.
* **Sailors are scarce** (the owner's). Count what a mission gives: some 10 to 20 hands freed is plenty, and neutrals are lightly manned.
* **No ship of the line to be taken, but the Armament's** (the owner's). There's no rule about it: there simply aren't any. Where a place wants something big, give it a big frigate (`BIG`). Any he takes from the Armament is his, and beating it, at the Rock or anywhere else, brings him the Victory and a bomb ship from England (`RELIEF`), with a full crew for every ship. Nothing comes from England before that (the owner's).
* **Little ships must be worth having**: shoals all over a place, and a `draught`, keep the big ones out of it.
* **What wins belongs to the mission, and is seldom "beat everybody".** He should often reach the results with Frenchmen still afloat. Say what it is in a few words, and let it be the thing the story is about.
* **Challenging, but not too hard, with a way that makes it easier.** There should be a tactic or a road in that a player who listens to Softy, or looks at the map, can find: the side with no guns, the quiet way past the batteries, the
  end of the line and not the middle. A player who blunders straight in should have a hard time, not a hopeless one.
* **Don't judge how hard it is by simulation.** The computer's captains aren't good enough yet. A headless run shows that a trick *can* work (section 8), that ships float and that nothing breaks. It says nothing of how a person will find it. Judge by
  counting guns and hands on each side, and ask the owner to play it.
* **It's meant to be fun to fire guns.** Never set up a battle where he daren't sink anything for fear of losing the reward. Whoever wins has the prisoners out of every ship he beat, sunk or taken.
* **Only his own zone is shown** while he places his ships. Never the enemy's nor a neutral's: finding them is part of it.
* **He never speaks.** Nobody answers for him, says what he feels, or calls him he or she (section 6).
* **Losing costs, but doesn't end it.** He loses the ships he brought, and any captain who died for good. The campaign goes on while he has another ship. So a mission may be hard, but must not be a trap he couldn't see.

## 3. The questions to answer before you build

Write a line for each, and show them to the owner with a suggestion wherever you had to guess. If you can't answer one, the mission isn't ready.

1. **What French ships are here, and why?** Watering, mending, robbing somebody, on passage, lying in wait. What's the story of the battle?
2. **Do they know he's there?** If not, what gives him away: coming within sight, a gun, a grapple?
3. **What's the tactic?** What does a clever player do that a hasty one doesn't, and which hint of Softy's points to it without spelling it out?
4. **What wins it?**
5. **What's the reward, and what in the story justifies it?** If a ship, who gives her, and why? If sailors, how did they come to be on this map? If a captain, how did they get here? It may also be news: a tip about another place.
6. **What makes it different from every other mission?** Go down the table in section 9. If yours could swap names with one of them, change it.
7. **What makes it fun and rewarding?** Name the moment he'll tell somebody about.
8. **How does it help him grow, and feel more powerful?** A new kind of ship, a captain with a skill he hasn't got, enough hands to man what he has.

**A captain isn't a prize for turning up.** One joins only where the story has a reason. It's right for a mission to have none.

## 4. How each answer is written down

A place is an entry in `PLACES` (`js/campaign.js`; the comment above it says what every field means). Most missions need no new code at all.

| Answer | Where |
| --- | --- |
| The French, and how it stands with each | `enemy: ships(['brig', 'Name', { crew: 20 }, { … }])`: first her design, then her state: `moored`, `held` (prisoners aboard), `hurt: { guns: [ids], masts: [n] }` |
| Neutrals | `neutral`, the same way. Not where they'd only be in the way |
| How many ships he brings | `spaces` |
| What wins | `goal` (below) |
| How he gets away with it | `out: { side: 'west' }`: the line lies 330 inside the edge, or `at` so many units from the middle; off a port he comes in to by that side, in front of his own water. A list, if there's more than one way, and `to` on any that leads only one way on (the Porte's north to the Black Sea) |
| Only small ships can go | `draught: 'shallow'` or `'middling'` |
| People ashore, or at a party aboard another ship, who go back at the alarm | `ashore: [{ from, hands, at }]` (the nearest beach to `at` is found for them), `guests: { of, at, hands }` |
| Somebody to be fetched off the land | `play.fetch: { on, within, slow }`, `on` a point of the port's plan. They must stand on dry land: the check proves it |
| Where ships lie in a real harbour | `berths` for the French, `traders` for the neutrals, in order; `sally: true` and the French come out at once |
| Wrecks, a wind that matters, no masts at all | `wrecks`, `blows`, and `bare` on the ship |
| What they're about, and unaware | `errand` (below), or `asleep` at a port |
| A ship lent or given him for the battle | `play.gift`. `guise: true` and she passes for a neutral till she does something hostile. `packed: 5` and she's a fireship |
| Friends who sail themselves | `play.escort` |
| Something that happens part way | `play.cues`: `{ key, turn, come: ships(…), from: [x, y] }` (over the horizon), `{ key, turn, rise: 'Name' }` (her people take her and change sides), `{ key, after: 'Name', revolt: 'Battery', hands, people }` (once she's done for, the people of the place take a battery), `fetched: true` for when somebody has been, or only words. Each `key` needs its words in `CUES_TOLD` |
| Ships given for winning | `play.reward` |
| Prisoners ashore, freed by winning | `held` on the place itself |
| A captain | `joins: { who, from }`. `from` is the ship they were in: then they join only if she's beaten or taken (or, if she's his `gift`, comes through) |
| By night | `night: true`. They see about half as far |
| A line on the card table | `word`. Only if the goal and the ships don't say enough, and never what's to come as a surprise |
| Straight into it, nothing to place | `play.ready`, and `play.at`, where his ships lie |

**`goal`** is one of these, and is asked at the end of each turn. With an `out`, it's won once that's done *and* he's away. Beating everybody always wins too.

| Goal | Won when |
| --- | --- |
| `{ beat: 'Name' }`, or a list | She's sunk, struck or taken |
| `{ take: 'Name' }` | She's his, and afloat (and got away with, if there's an `out`) |
| `{ away: 'Name' }` | She's got clear off the map, or past the way out |
| `{ safe: ['Name', …] }` | None of them is left on the map, and one at least got clear |
| `{ fetch: 'Nelson' }` | They're aboard a ship of his |
| `{ through: true }` | It's won by any that get past the way out. It's how many he saves that counts |

`goalWords` makes a line of it for the card table, the challenges' page and the head of the battle. `say` on the goal gives other words. If the goal's ship gets away from him, only beating all the rest will win it.

**`errand`** is what they do till they find out: `'cruise'`, `'anchor'`, `{ beside: 'neutral' }` (hove to by her), `{ passage: 'Name' }` (the rest see her across the map, and she's gone if she makes it) or `{ stations }` (section 5). They're warned the moment one of
them has him in sight (`ERRAND.day`, `ERRAND.night`: the dashed line round them on the map), or he does anything hostile. Without one they know from the first turn.
At a port, where they don't sail about, `asleep: 70` is how near he may come before the watch wakes, batteries and all.

## 5. Putting ships just where you want them

The battle's land is read off the campaign's tiles, different every campaign. If the mission hangs on *where* things are, fix it:

* `seed` lays the same map every time, and `comes` (`'north'`…) always brings him in by the same side. You need both, or the land won't be the same. How many ships he brings doesn't alter it.
* `errand: { stations: { 'Name': { at: [x, y, degrees] } } }` puts each ship on it. The map runs from −800 to 800 each way, x to the right and y **down**, and degrees go clockwise from east: 0 heads right, 90 down the screen, 180 left. He begins about 130 units short
  of the middle, on the side he comes in by. A frigate sails 60 to 75 units a turn.
* With no `route` she lies at anchor. `route: [[x, y], …]` and she rounds those points over and over, a holding pattern. Add `out: true` and she sails it once and off the map, so make the last point one on the edge: that's A to B.
* **Her port side is to the left of her bow.** Heading 180, it faces down the screen. That matters when she's `hurt` on one side.
* Try a few seeds and look (`node lab/map-snap.cjs`, or the map page with the number the check prints). Choose one whose shore suits the story, and leave the hulls he may bring water to do it in.

## 6. The words

In `js/story.js`. **Softy tells nearly all of it.** He's dry, fond, and never quite sure it's a good idea. Humour in every speech, and something of use in every speech.

* Softy calls the player by name: write `{you}` for it, once in each telling.
* `HINTS`: what he says of the place as it's tapped on the map, which never says what's there. One or two short sentences (`HINT_MOST` letters), with `{you}` in them: a rumour, a noise, a smell.
* `PLACES_TOLD`: what's said as the battle's laid out. Two to four lines: who's there and why, what we're here to do, and a hint of how. Say the hint sideways (*"Her port guns are gone, so she's turned that side to the shore"*), and leave him to see it.
* `CUES_TOLD`: said as each cue comes.
* `WON_TOLD`: over the chart afterwards: what came of it, and any tip about another place. Give one if you can. News is a reward too.
* `WANTS`, in `js/advice.js`: which ships he'd take, and why, at the head of the card table. What's wanted (`guns`, `hands`, `swift`, `shoal`, `creep`, `shells`) for each ship there's room for, the chief of them first, each with a reason to follow "and". Never anything that's to come as a surprise. The check proves it's there and fits.
* `CAPTAINS_TOLD`: how a captain came to be there. It must agree with `joins` and with their `tale` (`captains.js`).
* A line is at most 135 letters, in letters the pixel font has. The check proves both.
* Another speaker (`SPEAKERS`) only where the story truly needs one: each is heard once or twice in the whole campaign.
* What's said must be so. If Softy says the gunboat is to the west, it's to the west.

## 7. Building it, step by step

1. Answer section 3 and settle it with the owner.
2. Write the entry in `PLACES`, with a one-line comment above it saying what the mission is.
3. If it needs a fixed map, choose the seed and stations.
4. Write the words.
5. If a trick must work (a fire, a stealthy road, a ship changing sides), prove it headless.
6. Give it a line in `CHALLENGES` (`js/challenge.js`), with the ships he'd be likely to have by then, so that the owner can fight it by itself from **Challenge battle**.
7. Run the trials, look at it on a phone, and fight it once through the page.
8. Add it to the table in section 9, and to the owner's list, `PLANS/campaign-location-battles.md`, unticked (a mission changed is unticked again). If players would care about something new, add a line to `README.md`; tell nothing there that gives a surprise away.

Only add code if the mission needs something no field can say. Then make it a field any mission could use, by the same rules for both sides, never a special case with a place's name in it.

## 8. The trials

* `node lab/campaign-check.mjs`: every ship begins afloat, goals, stations, cues and captains name ships that are there, there's something to be won, and every word can be printed.
* `node lab/campaign-check.mjs --errand=<place>`: the French left to their own business, for six campaigns. How near they begin, whether any goes aground, whether one on passage gets across (`out`, the turn).
* `node lab/campaign-check.mjs --fights=6 --at=<place>`: the computer fights it. Only to see that it ends and nothing breaks.
* **A trick**: a short script of your own on the rules, a dozen runs, the way a sensible player would do it *and* the ways he might get it wrong. If the right way fails, change the mission. If a likely mistake always loses, let Softy warn of it.
* **By eye**, at 360×640 and on a desktop: the goal's words, the lookout's dashed line, Softy's box not over anything that matters.
* **As the player**: through the page's own buttons to the results. A trick that works in a script may not work as he'd do it.

## 9. The missions there are

**`PLANS/campaign-location-battles.md` has the owner's notes on each as he's played it.** Read them before you change one, and never tick one yourself.

| Place | Kind | What's particular | Won by | Reward |
| --- | --- | --- | --- | --- |
| Cyprus | Duel | The very first, straight from the beach | Beating her | A sloop |
| The Nile, the Armament there (`lair`) | Cutting out | Twelve ships at their repairs, and one frigate apart from them, short of hands | Diane taken, away west | A frigate; and it's gone from the Armament |
| The Nile, once it's gone | Rescue, at anchor | Her bare side is to the shore: slip inside her | Mutine, away west | 14 of Nelson's men; news of the Généreux |
| Lycian Shore | Convoy | Two Dutchmen who sail themselves | The convoy away west | A brig and her crew; van Dam |
| Crete | Duel, two against him at first | One of them changes sides | Beating them | The Speedy; Pike |
| The Cyclades | Two against three | They're busy robbing a Dutchman | Beating them all | Kanaris; news of the prison ship |
| Sublime Porte | A ship to get away | A present, then two frigates, and the Sultan's batteries a third side to it | Yildiz away, south or north | A galley; Kemal Reis |
| Black Sea | Cutting out | A frigate with no masts, and a side that can't answer | Sérieuse taken, away south | A frigate |
| Cyrenaica | Cutting out, against time | Her people are on the beach, and a brig's coming back | Alouette taken, away west | A sloop |
| Ionian Isles | Rescue, on passage | Stop her before the edge of the map | Espérance, away west | 16 men; Flint |
| Venice Lagoon | Rescue | Our men are at her oars, where only galleys and gunboats can go | Bucentaure, away south | 24 men; Contarini |
| Gulf of Sirte | Fireship, by night | A heavy frigate far too strong to fight, and a fast one to get away from | Généreux, away west | 16 men from ashore |
| Tripoli | Cutting out, by night | A quiet way past six sleeping batteries, and out again past them awake | Leander taken, away north | A frigate and 20 men; al-Masri |
| Malta | Fireship, by night | Ten men aboard her and the rest at a party. Neutrals outside to be taken quietly and sent in alight; then a battery changes sides | Carthage, away west | Fra Matteo; and a frigate, if he fights her |
| Bay of Naples | A ship to stop | She's packed with soldiers: board with plenty, or sink her | Marie-Galante, away west | News of the bomb ship |
| Cape Bon | The stronger ship | Four in a line, to be taken one at a time | Sirène, away north | 16 men |
| Ligurian Sea | A ship to stop | A bomb ship: get in close | Foudre, away west | A bomb ship |
| Alboran Narrows | Running the gauntlet | Every ship he can man against thirteen; what doesn't get through is the enemy's at Toulon | All he can, through to the west | What he saves |
| Gibraltar | Great battle | The whole Armament, with the Rock's batteries on his side | Its ships of the line | The Rock; and, as wherever it's beaten, two ships from England and a full crew for every ship |
| Atlantic | Cutting out, at sea | The biggest of our own frigates, limping home | Swiftsure taken, away south | A heavy frigate; Hawke |
| Toulon | Great battle | Eight batteries; somebody to be fetched off the quay, and then the way out again | Nelson fetched, away east | Nelson |

**Captains still waiting for a story:** Ivan Grekov, Tom Avery, Carmela Esposito, Jack Tarrant, Jordi Puig (`captains.js`). The check lists them.

**Most in need of a turn of their own:** Naples and the Ionian Isles are both a ship to be stopped on passage.

A place he's won always has a small patrol in it if he comes back (`patrolAt`). That's no mission: leave it plain.

## 10. Traps, and what's been learnt

* **A fireship must be alongside before she's lit.** Lit as she closed, she blew up too far off and did nothing. With ten men she was boarded and taken before she could be lit; with twenty she wasn't often enough to matter. An ordinary ship's powder isn't enough either: hence `packed`.
* **A sleeping port needs a way in wider than `asleep`** from every battery. Reckon it over the water her hull can use. Tripoli's is 87 units wide at its narrowest, against 70.
* **A captured ship is a big present.** A ship of the line early on makes every mission after it dull. If he isn't meant to have her, make sure she's too strong to board.
* **Prisoners and a fire don't mix.** Say there's nobody of ours aboard anything he's asked to burn.
* **What's under a cue may never be reached.** A quick player may have won by turn 6. The mission must hold up without it.
* **The Armament** is met at whatever place it's at, with no story but its own, and its goal is always its ships of the line, as many as are left of the seven (but at the Nile, its `lair`, a frigate to be cut out). Don't build on a place being quiet.
* **Two ships never share a name**, over the whole campaign.
* **Everybody moored or mustered at a spot must be looked at on the map.** Nelson first stood in the basin and the party at Cyrenaica in the shallows: a figure in a list of numbers doesn't show it. The check now proves both.
* **After a cue that brings a fight on, see that the fight comes.** The Boudeuse only lay at the bottom of the harbour, fighting the nearest battery, till she was told to chase (`chasing`), and nine rebels couldn't work the guns to hurt her.
* **A way out with a `to`.** One that leads only one way is shown on the map as the only way on: make sure the place it leads to makes sense next.
