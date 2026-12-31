// After a battle won in the campaign: each captain who was there may be brought on a level in one of the two things he's good at, and the player says which. Everybody's on the one page, his card at the left and the two
// things beside it, with what each would come to. Who's owed it, and what comes of it, are the campaign's rules (`Campaign.owed`, `raise`, campaign.js).

import { SKILLS, skillDoes } from './config.js';
import { raisable } from './captains.js';
import { faceOf, pips } from './deckPage.js';
import { SKILL_ICONS } from './icons.js';

/** Show the page in `root` (the overlay) for `campaign`; `sound()` as one's chosen, and `onDone()` once every one of them has been brought on. */
export function showRaise(root, campaign, { sound = () => {}, onDone }) {
  const owed = campaign.captains.filter((m) => campaign.owed.includes(m.key)), name = campaign.name ?? 'The Admiral', chosen = new Map();
  /** One of a captain's two: what he is at it now, and what he'd be. */
  const choice = (m, key) => {
    const level = m.skills[key], able = raisable(m).includes(key);
    return `<button type="button" role="radio" aria-checked="false" data-skill="${key}"${able ? '' : ' disabled'}><i aria-hidden="true">${SKILL_ICONS[key]}</i><span><b>${SKILLS[key].name}</b>${pips(level, able ? level + 1 : 0)}<br>${able ? skillDoes(key, level + 1) : 'As good as anybody gets'}</span></button>`;
  };
  root.innerHTML = `
    <div class="muster raising">
      <header class="muster-head"><h2>Battle won</h2></header>
      <main class="muster-body"><p class="hint">Choose what each captain gets better at.</p>${owed.map((m) => `
        <section data-key="${m.key}"><div class="playing-card captain" aria-hidden="true"></div><div class="raise-choice" role="radiogroup">${Object.keys(m.skills).map((k) => choice(m, k)).join('')}</div></section>`).join('')}</main>
      <footer class="muster-foot"><span></span><button class="key main" type="button" disabled>Done</button></footer>
    </div>`;
  root.classList.remove('hidden', 'curtain', 'start');
  root.classList.add('page');
  const page = root.querySelector('.raising'), done = page.querySelector('.main');
  for (const m of owed) {
    const row = page.querySelector(`[data-key="${m.key}"]`);
    faceOf(row.querySelector('.playing-card'), m, name);
    row.querySelector('.raise-choice').setAttribute('aria-label', m.admiral ? name : m.name);
  }
  page.addEventListener('click', (e) => {
    const b = e.target.closest('[data-skill]'), key = b?.closest('[data-key]').dataset.key;
    if (!b || chosen.get(key) === b.dataset.skill) return;
    chosen.set(key, b.dataset.skill);
    for (const o of b.parentElement.children) o.setAttribute('aria-checked', String(o === b));
    done.disabled = chosen.size < owed.length;
    sound();
  });
  done.addEventListener('click', () => {
    for (const [key, skill] of chosen) campaign.raise(key, skill);
    root.classList.remove('page');
    onDone();
  }, { once: true });
}
