# Interface design

How the game's pages and panels should look and behave. Read it before making or changing a screen. The muster page
(`js/muster.js`, `js/picker.js`, `css/muster.css` and the `css/page-*.css` parts) is the model: copy its parts rather than
inventing new ones.

## The principles

1. **Nothing moves.** Choosing something changes what a thing says, never where anything is. A button stays under the
   finger that pressed it. So:
   * a row that doesn't apply stays in its place, dimmed, or says why in words (*One mortar*, *25, always*);
   * things that come in any number (the ships of a squadron) lie in a row that slides sideways, with its − and +
     fixed at the end of it. They never push the page down;
   * every line of explanation keeps its room, and is short enough for one line on a 360 px screen;
   * text of any length goes last on the page, where growing disturbs nothing.
2. **Every answer on show.** A choice of two to four is a strip of buttons side by side, the chosen one lit. No button
   that has to be tapped round and round to find out what it offers. Only a long list, or one
   that will grow (the kinds of ship, the maps), is a drop-down list, with ‹ and › beside it.
3. **On the page, not in boxes.** No cards, no panels within panels, no shadows or rounded slabs to hold things. Rows
   lie straight on the page with a fine line between them. Space and alignment do the grouping. (Panels are only for
   what must lie over the battle, and then there is one, not a nest.) **Above all, no big cards with a picture on.** The choice of game
   (`js/modes.js`) was three of them, each a painted scene over its name, and the owner didn't like it: where a page offers a few ways on,
   give each a plain button with its name on it and a line of words, no picture. (The one exception, which the owner asked for, is the campaign's cards, `js/deckPage.js`: they're real
   playing cards, to be dragged about a table, not boxes to hold words. Nowhere else.)
4. **One page, few places.** At most two tabs, always at the head. What a row leads to is on the other tab, not on
   another screen to come back from. (The one exception is the map page, `js/mapPage.js`, which the owner asked for: a page of its
   own, with its picture and number held still at the head and **Reset** and **Done** at the foot.) Going on and going back are at the foot, always in the same place, always in reach.
5. **One main button.** Solid gold is for the one thing most people want next (*Start*, *To Battle*). Everything else is a plain outline.
6. **Plain words.** Say what a thing is, then the choice: *Wind: Calm, Blowing*. No instructions unless there's
   something a player couldn't guess, and then one short sentence.
7. **The sea is in the details.** The theme is a sea chart: ink blue, the cream of chart paper for what's chosen, the
   graduated border of a chart under the tabs. That's enough. No planks, rope, parchment, brass or rivets on
   buttons, and no lettering in costume. The pictures (ships, sailors, flags) bring the colour.

## The parts

| Part | Class | Use |
| --- | --- | --- |
| Row | `.row`, `.row-name` | A name at the left, its choice at the right; always 54 px |
| Strip | `.choice` | One of a few answers; the chosen one is `--paper` with dark words |
| Stepper | `.stepper`, `.step` | A number between − and +, which dim at their ends |
| Slider | `.slide` (`slider` in `mapPage.js`) | More or less of something, in five steps: the name, the slider with a gold mark where it began, and the answer in a word of ten letters or so. Only for amounts: things that differ in kind are a strip |
| List | `.listing` (`listing` in `picker.js`) | One of many: a drop-down list between ‹ and ›, which go round from the last to the first |
| Fixed words | `.row-fixed` | In a row's place when there's nothing to choose |
| Hint | `.hint` | One quiet line under a choice |
| Button | `.key`, `.key.main` | Outline, or solid gold for the main one |

## Colours

* `--page` is the page, `--paper` what's chosen, `--gold` the main button, the tab you're on and warnings.
* Red (`--player`) is British, blue (`--enemy`) French, as their flags are, pale grey (`--neutral`) neutral, everywhere and for nothing else.
  Port red (a shade of its own) and starboard green are for the guns.
* Better and worse than the yardstick are green and orange. Never rely on colour alone: there is a mark, a number or a word too.

## Sizes

* Text a player reads is 15 px or more, and anything to tap is 44 px high or more.
* Check 360×640 and 390×664 upright, then a wide window: from 760 px the page's two halves lie side by side. Nothing
  may run off sideways.
* Only the middle of a page scrolls. The row cut short at the foot shows there's more.

## Before calling it done

* Tap every choice and watch the rest of the page: did anything shift, even by a pixel? A script can tell you
  (compare every row's `getBoundingClientRect().top` before and after).
* Try the longest name, the largest squadron (16), no neutral ships at all, and every kind of ship.
* Names are the players' own words: set them with `textContent`.
* Tab through it with the keyboard: what has the focus must be plain to see.
