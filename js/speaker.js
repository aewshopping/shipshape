// Somebody speaking to the player: a dark box at the head of the screen, his face at one end of it (the first mate's at
// the left, anybody else's at the right) and his words beside it, set down letter by letter in pixel print (`pixelFont.js`).
// A tap on it sets down the rest at once; another goes on to what he says next, or if that was all, closes it. It lies over whatever's on
// the screen, a battle or a page, and gets in the way of nothing but what's under it. What's said is `story.js`'s business.

import { LINE, printable, printed } from './pixelFont.js';
import { DAY } from './palette.js';
import { freshContext } from './pixels.js';
import { FACE, faceOf } from './portraits.js';

/** Letters a second, and the seconds he waits after a stop and after a comma. */
const PACE = 42;
const STOP = 0.32;
const COMMA = 0.13;
/** The CSS pixels a pixel of his face and one of his words are about: each as near this as makes a whole number of the screen's own. */
const FACE_DOT = 2;
const WORD_DOT = 1.5;
/** Lines of print there's room for under his name; more than that is said in two goes. */
const ROWS = 5;
/** Seconds between the beats of his jaw, from one blink to the next (and as much again, at hazard), and that a blink lasts. */
const JAW = 0.11;
const BLINK = 2.4;
const SHUT = 0.14;

/** Everyone who speaks: his name, as it stands over his words. */
export const SPEAKERS = {
  softy: 'Thomas Softy, first mate',
  bouillabaisse: 'Amiral Bouillabaisse',
  nelson: 'Rear-Admiral Nelson',
  hands: 'All hands',
  governor: 'The Governor of Gibraltar',
  bey: 'Selim Bey, of the batteries',
};

export class Speaker {
  /** `root`: what the box is laid over. */
  constructor(root) {
    this.root = root;
    this.box = null;
    this.left = [];   // what's still to be said after this
    this.then = null; // and what's to be done when it's all been said
    window.addEventListener('resize', () => { if (this.box) this.#lay(); });
    // (Before the battle's own keys.)
    window.addEventListener('keydown', (e) => {
      if (!this.box || !['Enter', ' ', 'Escape'].includes(e.key)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) this.press();
    }, true);
  }

  get speaking() { return !!this.box; }

  /** How far down the screen the box comes, in CSS pixels: 0 with nobody speaking. */
  get reach() { return this.box?.getBoundingClientRect().bottom ?? 0; }

  /** Say `lines`, one after another, each `{ who, says }`, in place of anything now being said; `then`, once the last is closed. */
  say(lines, then = null) {
    this.hush();
    if (!lines?.length) { then?.(); return; }
    this.left = [...lines];
    this.then = then;
    const box = document.createElement('button');
    box.type = 'button';
    box.className = 'speech';
    box.innerHTML = '<span class="speech-said" aria-live="polite"></span><i class="speech-more" aria-hidden="true"></i>';
    this.face = freshContext(FACE, FACE);
    this.page = freshContext(1, 1);
    for (const g of [this.face, this.page]) if (g) { g.canvas.setAttribute('aria-hidden', 'true'); box.append(g.canvas); }
    this.face?.canvas.classList.add('speech-face');
    this.page?.canvas.classList.add('speech-words');
    box.addEventListener('click', () => this.press());
    this.box = box;
    this.root.append(box);
    this.#next();
    this.last = performance.now();
    this.asked = requestAnimationFrame((now) => this.#frame(now));
  }

  /** A tap: set down the rest of what he's saying, or go on to the next, or have done. */
  press() {
    if (!this.box) return;
    if (this.shown < this.dots.length) {
      this.shown = this.dots.length;
      this.#print();
    } else if (this.left.length) this.#next();
    else {
      const { then } = this;
      this.hush();
      then?.();
    }
  }

  /** Have done at once, with nothing to follow. */
  hush() {
    if (!this.box) return;
    cancelAnimationFrame(this.asked);
    this.box.remove();
    for (const g of [this.face, this.page]) if (g) g.canvas.width = g.canvas.height = 0;
    Object.assign(this, { box: null, face: null, page: null, left: [], then: null });
  }

  /** Begin on the next thing to be said. */
  #next() {
    this.now = this.left.shift();
    const { who, says } = this.now;
    this.box.classList.toggle('right', who !== 'softy');
    this.box.querySelector('.speech-said').textContent = `${SPEAKERS[who]}: ${says}`;
    Object.assign(this, { shown: 0, wait: 0.15, jaw: 0, look: null, blink: BLINK * (0.5 + Math.random()) });
    this.#lay();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) this.press();
  }

  /** Lay out what's being said to suit the screen, and set down as much of it as has been said. */
  #lay() {
    if (!this.page) { this.dots = []; return; }
    const pr = window.devicePixelRatio || 1, whole = (css) => Math.max(1, Math.round(css * pr)), dot = whole(WORD_DOT), face = (FACE * whole(FACE_DOT)) / pr;
    this.box.style.setProperty('--face', `${face}px`);
    const cv = this.page.canvas, room = cv.parentElement.clientWidth - face - 34, across = Math.floor((room * pr) / dot);
    // What won't go in the box is left for the next go, broken after a word.
    const fair = (text) => [...text].map((c) => (printable(c) ? c : ' ')).join('');
    const words = fair(this.now.says).split(' ');
    let n = words.length, set = printed(words.join(' '), across);
    while (set.lines > ROWS && n > 1) set = printed(words.slice(0, --n).join(' '), across);
    if (n < words.length) {
      this.left.unshift({ who: this.now.who, says: words.slice(n).join(' ') });
      this.now = { ...this.now, says: words.slice(0, n).join(' ') };
    }
    // (His name in full, if it goes on one line, or without what he is.)
    const named = SPEAKERS[this.now.who], full = printed(named, across);
    this.name = (full.lines > 1 ? printed(named.split(',')[0], across) : full).dots.flat();
    this.text = words.slice(0, n).join(' ');
    this.dots = set.dots;
    this.dot = dot;
    cv.width = across * dot;
    cv.height = ((ROWS + 1) * LINE + 3) * dot;
    cv.style.width = `${cv.width / pr}px`;
    cv.style.height = `${cv.height / pr}px`;
    this.done = 0;
    this.#print(true);
  }

  /** Set down the letters said since the last time, and his name, to `begin` with. */
  #print(begin = false) {
    if (!this.page) return;
    const g = this.page, k = this.dot;
    if (begin) {
      g.fillStyle = DAY.gold[2];
      for (const [x, y] of this.name) g.fillRect(x * k, y * k, k, k);
      g.fillStyle = '#fffdf6';
    }
    for (; this.done < this.shown; this.done++) for (const [x, y] of this.dots[this.done]) g.fillRect(x * k, (y + LINE + 3) * k, k, k);
    this.box.classList.toggle('said', this.shown >= this.dots.length);
  }

  #frame(now) {
    if (!this.box) return;
    this.asked = requestAnimationFrame((t) => this.#frame(t));
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (this.shown < this.dots.length) {
      this.wait -= dt;
      const was = this.shown;
      while (this.wait <= 0 && this.shown < this.dots.length) {
        const said = this.text[this.shown++], after = this.text[this.shown];
        this.wait += 1 / PACE + (after === ' ' && '.!?:–'.includes(said) ? STOP : after === ' ' && ',;'.includes(said) ? COMMA : 0);
      }
      if (this.shown > was) this.#print();
    }
    // His face: his jaw going while he speaks, and a blink now and then.
    this.jaw += dt;
    this.blink -= dt;
    if (this.blink < -SHUT) this.blink = BLINK * (1 + Math.random());
    const talk = this.shown < this.dots.length && this.wait < 0.08 && Math.floor(this.jaw / JAW) % 2 === 0, blink = !talk && this.blink < 0;
    const look = `${this.now.who} ${talk} ${blink}`;
    if (look !== this.look && this.face) {
      this.look = look;
      this.face.drawImage(faceOf(this.now.who, { talk, blink }), 0, 0);
    }
  }
}
