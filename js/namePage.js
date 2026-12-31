// The first page of a new campaign: the player's own card, made as it will be on the table (`deckPage.js`): what he's to be called, and the two things he's good at, which are all he ever will be. There's no going on without a name and both of them.

import { SKILLS, skillDoes } from './config.js';
import { SKILLS_EACH, YOU } from './captains.js';
import { faceOf } from './deckPage.js';
import { SKILL_ICONS } from './icons.js';

/** Show the page in `root` (the overlay), with `name` there to begin with, of `most` letters at the most, and `skills` chosen. `onBegin(name, skills)` when he has them all, `onBack()` for the page before. */
export function showNaming(root, { name = '', skills = [], most, onBegin, onBack }) {
  root.innerHTML = `
    <form class="muster naming">
      <header class="muster-head"><h2>Campaign</h2></header>
      <main class="muster-body">
        <div class="naming-top">
          <div class="playing-card captain" aria-hidden="true"></div>
          <div class="naming-words"><label><span class="row-name">Admiral</span><input type="text" autocomplete="off" autocapitalize="words" spellcheck="false" maxlength="${most}" aria-label="Your name" placeholder="Your name"></label><p class="hint" aria-live="polite"></p></div>
        </div>
        <div class="skill-choice" role="group" aria-label="The two things you’re good at">${Object.entries(SKILLS).map(([key, s]) => `<button type="button" data-skill="${key}"><i aria-hidden="true">${SKILL_ICONS[key]}</i>${s.name}</button>`).join('')}</div>
      </main>
      <footer class="muster-foot"><button class="key back" type="button">Back</button><button class="key main" type="submit">Begin</button></footer>
    </form>`;
  root.classList.remove('hidden', 'curtain', 'start');
  root.classList.add('page');
  const page = root.querySelector('.naming'), input = page.querySelector('input'), begin = page.querySelector('.main'), card = page.querySelector('.playing-card');
  const leave = (then) => { root.classList.remove('page'); then(); };
  const given = () => input.value.replace(/\s+/g, ' ').trim();
  let chosen = skills.filter((k) => SKILLS[k]).slice(0, SKILLS_EACH);
  /** The card, and what the page says of it. */
  const show = () => {
    faceOf(card, { key: YOU, admiral: true, skills: Object.fromEntries(chosen.map((k) => [k, 1])) }, given() || 'You');
    for (const b of page.querySelectorAll('[data-skill]')) b.setAttribute('aria-pressed', String(chosen.includes(b.dataset.skill)));
    const more = SKILLS_EACH - chosen.length;
    page.querySelector('.hint').textContent = more === SKILLS_EACH ? 'Choose two things you’re good at.' : `${chosen.map((k) => skillDoes(k, 1)).join('. ')}.${more ? ' Choose one more.' : ''}`;
    begin.disabled = !given() || more > 0;
  };
  input.value = name;
  input.addEventListener('input', show);
  show();
  page.querySelector('.skill-choice').addEventListener('click', (e) => {
    const key = e.target.closest('[data-skill]')?.dataset.skill;
    if (!key) return;
    // (With both chosen already, a third takes the place of the one he chose first.)
    chosen = chosen.includes(key) ? chosen.filter((k) => k !== key) : [...chosen, key].slice(-SKILLS_EACH);
    input.blur();
    show();
  });
  page.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!begin.disabled) { input.blur(); leave(() => onBegin(given(), chosen)); }
  });
  page.querySelector('.back').addEventListener('click', () => leave(onBack), { once: true });
  if (!name && matchMedia('(pointer: fine)').matches) input.focus(); // (on a phone the keyboard would hide what there is to choose)
}
