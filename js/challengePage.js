// The challenge battles' page: a plain list of them, each with what wins it and how many ships he may take. It only shows them: which there are is challenge.js's business, and what comes of
// choosing one game.js's.

import { allSail, battleAt, mostAt } from './campaign.js';
import { CHALLENGES, challengeName, trialOf } from './challenge.js';
import { goalWords } from './staged.js';
import { WayOut } from './wayout.js';

/** What wins one, and how many ships he has room for. */
function wordsOf(challenge) {
  const c = trialOf(challenge, {}, 1), most = mostAt(challenge.place, c), { goal, out } = battleAt(challenge.place, c);
  return `${goalWords(goal, WayOut.words(out)) || 'Take or sink them all'}. ${allSail(challenge.place, c) ? 'Room for every ship' : most === 1 ? 'Room for one ship' : `Room for ${['two', 'three', 'four'][most - 2]} ships`}.`;
}

/** Show the page in `root` (the overlay), scrolled to the one he was last at (`last`, its key). `onChoose(challenge)` when one is chosen, `onBack()` for the choice of game. */
export function showChallenges(root, last, { onChoose, onBack }) {
  root.innerHTML = `
    <div class="muster challenges">
      <header class="muster-head"><h2>Challenge battles</h2></header>
      <main class="muster-body challenge-list">${CHALLENGES.map((c) => `
        <button class="key mode" type="button" data-key="${c.key}"><span class="mode-name">${challengeName(c)}</span><span class="mode-what">${wordsOf(c)}</span></button>`).join('')}
      </main>
      <footer class="muster-foot"><button class="key back" type="button">Back</button></footer>
    </div>`;
  root.classList.remove('hidden', 'curtain', 'start');
  root.classList.add('page');
  const leave = (then) => { root.classList.remove('page'); then(); };
  root.querySelector('.challenge-list').addEventListener('click', (e) => {
    const b = e.target.closest('.mode');
    if (b) leave(() => onChoose(CHALLENGES.find((c) => c.key === b.dataset.key)));
  });
  root.querySelector('.back').addEventListener('click', () => leave(onBack), { once: true });
  root.querySelector(`[data-key="${last}"]`)?.scrollIntoView({ block: 'center' });
}
