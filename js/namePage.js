// The first page of a new campaign: the player's own card, made as it will be on the table (`deckPage.js`): what he's to be called, and the one thing he's good at to begin with. There's no going on without a name.

import { SKILLS } from './config.js';
import { YOU } from './captains.js';
import { portrait } from './crewArt.js';
import { SKILL_ICONS } from './icons.js';

/** Show the page in `root` (the overlay), with `name` there to begin with, of `most` letters at the most, and `skill` chosen. `onBegin(name, skill)` when he's given one, `onBack()` for the page before. */
export function showNaming(root, { name = '', skill = 'wind', most, onBegin, onBack }) {
  root.innerHTML = `
    <form class="muster naming">
      <header class="muster-head"><h2>Campaign</h2></header>
      <main class="muster-body">
        <div class="naming-top">
          <div class="playing-card captain" aria-hidden="true"><span class="art"><img alt="" src="${portrait({ team: 'player', captain: true, admiral: true, key: YOU, id: 0 })}"></span><b></b><span class="skills"><i></i></span><em></em></div>
          <div class="naming-words"><label><span class="row-name">Admiral</span><input type="text" autocomplete="off" autocapitalize="words" spellcheck="false" maxlength="${most}" aria-label="Your name" placeholder="Your name"></label><p class="hint" aria-live="polite"></p></div>
        </div>
        <div class="skill-choice" role="radiogroup" aria-label="What you’re good at">${Object.entries(SKILLS).map(([key, s]) => `<button type="button" role="radio" data-skill="${key}"><i aria-hidden="true">${SKILL_ICONS[key]}</i>${s.name}</button>`).join('')}</div>
      </main>
      <footer class="muster-foot"><button class="key back" type="button">Back</button><button class="key main" type="submit">Begin</button></footer>
    </form>`;
  root.classList.remove('hidden', 'curtain', 'start');
  root.classList.add('page');
  const page = root.querySelector('.naming'), input = page.querySelector('input'), begin = page.querySelector('.main'), card = page.querySelector('.playing-card');
  const leave = (then) => { root.classList.remove('page'); then(); };
  const given = () => input.value.replace(/\s+/g, ' ').trim();
  const check = () => { begin.disabled = !given(); card.querySelector('b').textContent = given() || 'You'; };
  const choose = (key) => {
    skill = key;
    for (const b of page.querySelectorAll('[data-skill]')) b.setAttribute('aria-checked', String(b.dataset.skill === key));
    card.querySelector('.skills i').innerHTML = SKILL_ICONS[key];
    card.querySelector('em').textContent = SKILLS[key].name;
    page.querySelector('.hint').textContent = `${SKILLS[key].does}, in the ship you command.`;
  };
  input.value = name;
  input.addEventListener('input', check);
  check();
  choose(SKILLS[skill] ? skill : 'wind');
  page.querySelector('.skill-choice').addEventListener('click', (e) => {
    const b = e.target.closest('[data-skill]');
    if (b) { choose(b.dataset.skill); input.blur(); }
  });
  page.addEventListener('submit', (e) => {
    e.preventDefault();
    if (given()) { input.blur(); leave(() => onBegin(given(), skill)); }
  });
  page.querySelector('.back').addEventListener('click', () => leave(onBack), { once: true });
  if (!name && matchMedia('(pointer: fine)').matches) input.focus(); // (on a phone the keyboard would hide what there is to choose)
}
