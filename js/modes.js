// The choice of game, between the start screen and the pages that muster for one: the campaign, a battle of the player's own
// making, and a challenge, which isn't built yet and can't be chosen. A plain button each, with its name on it and a line of what it is
// (GUIDES/interface-design.md: no pictures on it). It only shows them: where they lead is game.js's business.

/** What's offered: its key, its name, and the line under it (the campaign's says how far the player has come). */
const MODES = [
  ['campaign', 'Campaign', ''],
  ['custom', 'Custom battle', 'Your ships, your map, one or two players.'],
  ['challenge', 'Challenge battle', 'Still in the shipyard.'],
];

/**
 * Show the page in `root` (the overlay). `voyage`: the words under Campaign.
 * `onChoose(key)` when one is chosen, `onBack()` for the start screen, and `onAnew()`, if there's a campaign begun, to give it up for a new one (at a second tap).
 */
export function showModes(root, voyage, onChoose, onBack, onAnew = null) {
  root.innerHTML = `
    <div class="muster modes">
      <header class="muster-head"><h2>Choose your battle</h2></header>
      <main class="muster-body modes-body">
        ${MODES.map(([key, name, words]) => `
        <button class="key mode${key === 'campaign' ? ' main' : ''}" type="button" data-mode="${key}"${key === 'challenge' ? ' disabled' : ''}>
          <span class="mode-name">${name}</span><span class="mode-what">${key === 'campaign' ? voyage : words}</span>
        </button>`).join('')}
        ${onAnew ? '<button class="key anew" type="button">Restart campaign</button>' : ''}
      </main>
      <footer class="muster-foot"><button class="key back" type="button">Back</button></footer>
    </div>`;
  root.classList.remove('hidden', 'curtain', 'start');
  root.classList.add('page');
  const leave = (then) => {
    root.classList.remove('page');
    then();
  };
  root.querySelector('.modes-body').addEventListener('click', (e) => {
    const b = e.target.closest('.mode:not(:disabled)');
    if (b) leave(() => onChoose(b.dataset.mode));
  });
  root.querySelector('.back').addEventListener('click', () => leave(onBack), { once: true });
  const anew = root.querySelector('.anew');
  let sure = null;
  anew?.addEventListener('click', () => {
    clearTimeout(sure);
    if (anew.classList.toggle('confirm')) {
      anew.textContent = 'Tap again to restart';
      sure = setTimeout(() => { anew.classList.remove('confirm'); anew.textContent = 'Restart campaign'; }, 3000);
    } else leave(onAnew);
  });
}
