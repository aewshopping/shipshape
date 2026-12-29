// The first page of a new campaign: what the player's to be called. Nothing else is asked, and there's no going on without it.

/** Show the page in `root` (the overlay), with `name` there to begin with, of `most` letters at the most. `onBegin(name)` when he's given one, `onBack()` for the page before. */
export function showNaming(root, { name = '', most, onBegin, onBack }) {
  root.innerHTML = `
    <form class="muster naming">
      <header class="muster-head"><h2>Campaign</h2></header>
      <main class="muster-body">
        <label class="row"><span class="row-name">Admiral</span><input type="text" autocomplete="off" autocapitalize="words" spellcheck="false" maxlength="${most}" aria-label="Your name" placeholder="Your name"></label>
      </main>
      <footer class="muster-foot"><button class="key back" type="button">Back</button><button class="key main" type="submit">Begin</button></footer>
    </form>`;
  root.classList.remove('hidden', 'curtain', 'start');
  root.classList.add('page');
  const page = root.querySelector('.naming'), input = page.querySelector('input'), begin = page.querySelector('.main');
  const leave = (then) => { root.classList.remove('page'); then(); };
  const given = () => input.value.replace(/\s+/g, ' ').trim();
  const check = () => { begin.disabled = !given(); };
  input.value = name;
  input.addEventListener('input', check);
  check();
  page.addEventListener('submit', (e) => {
    e.preventDefault();
    if (given()) { input.blur(); leave(() => onBegin(given())); }
  });
  page.querySelector('.back').addEventListener('click', () => leave(onBack), { once: true });
  input.focus();
}
