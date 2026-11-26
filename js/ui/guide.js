// First-run guide: an opt-in invitation, then pennon coach marks hung from a
// lance-line leader, spotlighting each target through a cut-out veil. The tour
// spans screens (title → game), waits for targets, traps focus, and speaks
// each step through an aria-live region. Plus the help drawer.
const SEEN_KEY = 'keep.guide.seen';

export function guideSeen() {
  try { return localStorage.getItem(SEEN_KEY) === '1'; } catch { return false; }
}
export function markGuideSeen() {
  try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* private mode: fine */ }
}

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

export class Guide {
  constructor({ steps, onStart, onEnd, canVisit = () => true }) {
    this.steps = steps;
    this.canVisit = canVisit;
    this.onStart = onStart;
    this.onEnd = onEnd;
    this.root = document.getElementById('coach');
    this.card = this.root.querySelector('.coach__card');
    this.hole = this.root.querySelector('.coach__hole');
    this.lance = this.root.querySelector('.coach__lance');
    this.line = this.lance.querySelector('line');
    this.tip = this.lance.querySelector('rect');
    this.pennon = this.root.querySelector('.coach__pennon');
    this.titleEl = document.getElementById('coach-title');
    this.bodyEl = document.getElementById('coach-body');
    this.countEl = document.getElementById('coach-count');
    this.live = document.getElementById('coach-live');
    this.bar = this.root.querySelector('.coach__progress span');
    this.backBtn = this.root.querySelector('[data-coach="back"]');
    this.nextBtn = this.root.querySelector('[data-coach="next"]');
    this.active = false;
    this.list = steps;
    this.i = 0;
    this.root.querySelector('[data-coach="close"]').addEventListener('click', () => this.close());
    this.backBtn.addEventListener('click', () => this.back());
    this.nextBtn.addEventListener('click', () => (this.i >= this.list.length - 1 ? this.close(true) : this.go(this.i + 1)));
    this.onKey = (e) => {
      if (!this.active) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.close(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); this.nextBtn.click(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); this.back(); }
      else if (e.key === 'Tab') this.trap(e);
    };
    window.addEventListener('keydown', this.onKey, true);
    this.reposition = () => { if (this.active) this.place(); };
    window.addEventListener('resize', this.reposition);
    window.addEventListener('scroll', this.reposition, true);

    // Invitation.
    this.invite = document.getElementById('guide-invite');
    this.invite.querySelector('[data-invite="start"]').addEventListener('click', () => { this.hideInvite(); this.start(); });
    this.invite.querySelector('[data-invite="later"]').addEventListener('click', () => { this.hideInvite(); markGuideSeen(); });
  }

  showInvite() {
    if (guideSeen()) return false;
    this.invite.hidden = false;
    return true;
  }
  hideInvite() { this.invite.hidden = true; }

  /** Start the tour. filter: optional predicate to tour only some steps (e.g. "this screen"). */
  async start(filter = null) {
    this.hideInvite();
    markGuideSeen();
    this.list = filter ? this.steps.filter(filter) : this.steps;
    if (!this.list.length) return;
    this.active = true;
    this.lastFocus = document.activeElement;
    this.onStart?.();
    this.root.hidden = false;
    await this.go(0);
  }

  async go(i) {
    if (i < 0 || i >= this.list.length) return;
    this.i = i;
    const step = this.list[i];
    this.card.style.visibility = 'hidden';
    if (step.before) await step.before();
    this.target = await this.waitFor(step.target);
    if (!this.active) return;
    if (this.target) {
      const r = this.target.getBoundingClientRect();
      if (r.top < 0 || r.bottom > innerHeight) this.target.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
    const n = this.list.length;
    this.countEl.textContent = `${i + 1} / ${n}`;
    this.titleEl.textContent = step.title;
    this.bodyEl.innerHTML = step.body;
    this.pennon.dataset.tinct = step.tincture || 'or';
    this.bar.style.transform = `scaleX(${(i + 1) / n})`;
    const canBack = this.prevIndex() >= 0;
    this.backBtn.disabled = !canBack;
    this.backBtn.style.visibility = canBack ? 'visible' : 'hidden';
    this.nextBtn.textContent = i === n - 1 ? 'Finish' : 'Next';
    this.live.textContent = `Step ${i + 1} of ${n}: ${step.title}. ${this.bodyEl.textContent}`;
    this.place();
    this.card.style.visibility = 'visible';
    this.card.style.animation = 'none'; void this.card.offsetWidth; this.card.style.animation = '';
    this.nextBtn.focus({ preventScroll: true });
  }

  /** Previous step that can still be shown (title steps vanish once the game has begun). */
  prevIndex() {
    for (let k = this.i - 1; k >= 0; k--) if (this.canVisit(this.list[k])) return k;
    return -1;
  }

  back() { const k = this.prevIndex(); if (k >= 0) this.go(k); }

  async waitFor(sel) {
    if (!sel) return null;
    for (let k = 0; k < 120; k++) {
      const el = document.querySelector(sel);
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return el;
      }
      await nextFrame();
    }
    return null;
  }

  place() {
    const vw = innerWidth, vh = innerHeight, pad = 8, gap = 26;
    const card = this.card.getBoundingClientRect();
    const cw = card.width, ch = card.height;
    let r;
    if (this.target) {
      const t = this.target.getBoundingClientRect();
      r = { left: t.left - pad, top: t.top - pad, width: t.width + pad * 2, height: t.height + pad * 2 };
      Object.assign(this.hole.style, { display: 'block', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    } else {
      r = { left: vw / 2, top: vh / 2, width: 0, height: 0 };
      this.hole.style.display = 'none';
    }
    const narrow = vw < 600;
    let x, y;
    if (narrow) {
      // Dock the card to whichever edge the target is not near.
      x = 16;
      y = r.top + r.height / 2 > vh / 2 ? 16 : vh - ch - 16;
      this.card.style.width = `${vw - 32}px`;
      this.lance.style.display = 'none';
    } else {
      this.card.style.width = '';
      this.lance.style.display = '';
      const fits = {
        below: r.top + r.height + gap + ch < vh - 8,
        above: r.top - gap - ch > 8,
        right: r.left + r.width + gap + cw < vw - 8,
        left: r.left - gap - cw > 8,
      };
      const side = this.target ? (['right', 'below', 'left', 'above'].find((s) => fits[s]) || 'below') : 'center';
      const cxT = r.left + r.width / 2, cyT = r.top + r.height / 2;
      if (side === 'below') { x = cxT - cw / 2; y = r.top + r.height + gap; }
      else if (side === 'above') { x = cxT - cw / 2; y = r.top - gap - ch; }
      else if (side === 'right') { x = r.left + r.width + gap; y = cyT - ch / 2; }
      else if (side === 'left') { x = r.left - gap - cw; y = cyT - ch / 2; }
      else { x = vw / 2 - cw / 2; y = vh / 2 - ch / 2; }
      x = Math.max(12, Math.min(vw - cw - 12, x));
      y = Math.max(12, Math.min(vh - ch - 12, y));
      // Lance: from the card edge to the target edge.
      if (this.target) {
        const ax = Math.max(x, Math.min(x + cw, cxT)), ay = Math.max(y, Math.min(y + ch, cyT));
        const bx = Math.max(r.left, Math.min(r.left + r.width, ax)), by = Math.max(r.top, Math.min(r.top + r.height, ay));
        this.line.setAttribute('x1', ax); this.line.setAttribute('y1', ay);
        this.line.setAttribute('x2', bx); this.line.setAttribute('y2', by);
        this.tip.setAttribute('transform', `translate(${bx} ${by - 7}) rotate(45)`);
        this.lance.style.visibility = Math.hypot(bx - ax, by - ay) > 4 ? 'visible' : 'hidden';
      } else this.lance.style.visibility = 'hidden';
    }
    this.card.style.left = `${x}px`;
    this.card.style.top = `${y}px`;
  }

  trap(e) {
    const f = [...this.card.querySelectorAll('button:not([disabled])')].filter((b) => b.style.visibility !== 'hidden');
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    else if (!this.card.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  }

  close(finished = false) {
    if (!this.active) return;
    this.active = false;
    this.root.hidden = true;
    markGuideSeen();
    this.onEnd?.(finished);
    if (this.lastFocus && document.contains(this.lastFocus)) this.lastFocus.focus?.({ preventScroll: true });
  }
}

export class HelpDrawer {
  constructor({ onOpen, onClose, onTour, onTourScreen }) {
    this.dialog = document.getElementById('help');
    this.onOpen = onOpen; this.onClose = onClose;
    this.dialog.querySelector('[data-help="close"]').addEventListener('click', () => this.close());
    this.dialog.querySelector('[data-help="tour"]').addEventListener('click', () => { this.close(); onTour(); });
    this.dialog.querySelector('[data-help="tour-screen"]').addEventListener('click', () => { this.close(); onTourScreen(); });
    this.dialog.addEventListener('close', () => this.onClose?.());
    this.dialog.addEventListener('click', (e) => { if (e.target === this.dialog) this.close(); });
  }
  get isOpen() { return this.dialog.open; }
  open() { if (this.dialog.open) return; this.onOpen?.(); this.dialog.showModal(); }
  close() { if (this.dialog.open) this.dialog.close(); }
  toggle() { this.isOpen ? this.close() : this.open(); }
}
