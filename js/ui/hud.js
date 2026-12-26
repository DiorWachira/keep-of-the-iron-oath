// HUD controller. Writes only what changed, animates only transform/opacity.
const $ = (s, r = document) => r.querySelector(s);

export class Hud {
  constructor() {
    this.root = $('#hud');
    this.hp = $('#bar-hp'); this.hpFill = $('.fess__fill', this.hp); this.hpGhost = $('.fess__ghost', this.hp);
    this.st = $('#bar-st'); this.stFill = $('.fess__fill', this.st);
    this.oath = $('#bar-oath'); this.oathFill = $('.fess__fill', this.oath);
    this.flasks = $('#flasks'); this.vials = [...this.flasks.querySelectorAll('.vial')];
    this.list = $('#objectives .roll__list');
    this.prompt = $('#prompt'); this.promptText = $('.prompt__text', this.prompt);
    this.boss = $('#boss'); this.bossHp = $('#boss-hp'); this.bossFill = $('.fess__fill', this.bossHp); this.bossGhost = $('.fess__ghost', this.bossHp);
    this.bossPosture = $('#boss-posture'); this.bossPostureFill = $('.posture__fill', this.bossPosture);
    this.target = $('#target'); this.targetName = $('.target__name', this.target);
    this.targetHp = $('.target__hp span', this.target); this.targetPosture = $('.target__posture span', this.target);
    this.reticle = $('#reticle');
    this.crit = $('#crit-prompt');
    this.banner = $('#banner'); this.bannerTitle = $('.banner__title', this.banner); this.bannerSub = $('.banner__sub', this.banner);
    this.toastEl = $('#toast');
    this.veil = $('#damage-veil');
    this.flash = $('#parry-flash');
    this.lockHint = $('#lock-hint');
    this.special = $('#special');
    this.last = {};
    this.veilLevel = 0;
    this.bannerT = 0;
    this.toastT = 0;
  }

  show(v) { this.root.hidden = !v; }

  set(key, value, fn) { if (this.last[key] !== value) { this.last[key] = value; fn(value); } }

  vitals(k) {
    const r = (v) => Math.round(v * 1000) / 1000;
    this.set('hp', r(k.hp.ratio), (v) => {
      this.hpFill.style.transform = `scaleX(${v})`;
      this.hpGhost.style.transform = `scaleX(${v})`;
      this.hp.setAttribute('aria-valuenow', Math.round(v * 100));
    });
    this.set('st', r(k.stamina.ratio), (v) => { this.stFill.style.transform = `scaleX(${v})`; this.st.setAttribute('aria-valuenow', Math.round(v * 100)); });
    this.set('oath', r(k.oath.ratio), (v) => {
      this.oathFill.style.transform = `scaleX(${v})`;
      this.oath.setAttribute('aria-valuenow', Math.round(v * 100));
      this.oath.classList.toggle('is-full', v >= 1);
    });
    this.set('flasks', k.flasks, (n) => {
      this.vials.forEach((el, i) => el.classList.toggle('is-spent', i >= n));
      this.flasks.setAttribute('aria-label', `${n} Oath Flask${n === 1 ? '' : 's'}`);
    });
  }

  objectives(list) {
    const key = list.map((o) => `${o.id}${o.done ? 1 : 0}${o.active ? 1 : 0}${o.text}`).join('|');
    this.set('obj', key, () => {
      const visible = list.filter((o) => o.active || o.done);
      const firstOpen = visible.find((o) => !o.done && !o.optional);
      this.list.replaceChildren(...visible.map((o) => {
        const li = document.createElement('li');
        li.textContent = o.text;
        if (o.done) li.classList.add('is-done');
        if (o === firstOpen) li.classList.add('is-current');
        if (o.optional && !o.done) li.classList.add('is-optional');
        return li;
      }));
    });
  }

  setPrompt(text) {
    this.set('prompt', text || '', (t) => {
      this.prompt.hidden = !t;
      this.promptText.textContent = t;
    });
  }

  setBoss(b) {
    this.set('bossOn', !!b, (on) => { this.boss.hidden = !on; });
    if (!b) return;
    this.set('bossHp', Math.round(b.hp.ratio * 1000) / 1000, (v) => {
      this.bossFill.style.transform = `scaleX(${v})`;
      this.bossGhost.style.transform = `scaleX(${v})`;
      this.bossHp.setAttribute('aria-valuenow', Math.round(v * 100));
    });
    this.set('bossPost', Math.round(b.posture.ratio * 100) / 100, (v) => {
      this.bossPostureFill.style.transform = `scaleX(${v})`;
      this.bossPosture.setAttribute('aria-valuenow', Math.round(v * 100));
    });
    this.set('bossBroken', b.staggered, (v) => this.bossPosture.classList.toggle('is-broken', v));
    this.set('bossPhase', b.phase, (v) => this.boss.classList.toggle('is-corrupt', v === 2));
  }

  setTarget(t, x, y) {
    this.set('tOn', !!t, (on) => { this.target.hidden = !on; this.reticle.hidden = !on; });
    if (!t) return;
    this.reticle.style.transform = `translate(${x}px, ${y}px)`;
    this.set('tBroken', t.staggered, (v) => this.reticle.classList.toggle('is-broken', v));
    const showBars = t.kind !== 'boss';
    this.set('tBars', showBars, (v) => { this.target.style.visibility = v ? 'visible' : 'hidden'; });
    if (showBars) {
      this.target.style.transform = `translate(${x}px, ${y - 30}px) translate(-50%, -100%)`;
      this.set('tName', t.name, (n) => { this.targetName.textContent = n; });
      this.set('tHp', Math.round(t.hp.ratio * 100), (v) => { this.targetHp.style.transform = `scaleX(${v / 100})`; });
      this.set('tPost', Math.round(t.posture.ratio * 100), (v) => { this.targetPosture.style.transform = `scaleX(${v / 100})`; });
    }
  }

  /** Bar lengths follow each class's pools, Souls-style: more life, a longer bar. */
  setPools(cls) {
    this.hp.style.setProperty('--w', `${Math.round(cls.stats.hp * 3)}px`);
    this.st.style.setProperty('--w', `${Math.round(cls.stats.stamina * 2.1)}px`);
    this.last = {};
  }

  setGamepad(on) {
    if (this.gamepad === on) return;
    this.gamepad = on;
    document.body.classList.toggle('using-pad', on);
    $('kbd', this.flasks).textContent = on ? 'X' : 'R';
    $('kbd', this.special).textContent = on ? 'Y' : 'F';
    $('kbd', this.prompt).textContent = on ? 'A' : 'E';
    $('kbd', this.crit).textContent = on ? 'RT' : 'LMB';
    $('#help-key kbd').textContent = on ? 'View' : '?';
  }

  setSpecial(ready) { this.set('special', ready, (v) => { this.special.classList.toggle('is-ready', v); }); }

  setCrit(label) {
    this.set('crit', label || '', (v) => {
      this.crit.hidden = !v;
      if (v) this.crit.firstChild.textContent = `${v} `;
    });
  }
  setLockHint(on) { this.set('lockHint', on, (v) => { this.lockHint.hidden = !v; }); }

  showBanner(sub, title, seconds = 3.4) {
    this.bannerSub.textContent = sub;
    this.bannerTitle.textContent = title;
    this.banner.classList.add('is-shown');
    this.bannerT = seconds;
  }

  toast(text, tone = 'oath', seconds = 3.2) {
    this.toastEl.textContent = text;
    this.toastEl.dataset.tone = tone;
    this.toastEl.classList.add('is-shown');
    this.toastT = seconds;
  }

  damage(amount) { this.veilLevel = Math.min(1, this.veilLevel + amount); }

  parryFlash() {
    this.flash.classList.remove('is-on');
    void this.flash.offsetWidth; // restart the animation
    this.flash.classList.add('is-on');
  }

  update(dt, lowHealth) {
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) this.banner.classList.remove('is-shown'); }
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) this.toastEl.classList.remove('is-shown'); }
    this.veilLevel = Math.max(lowHealth ? 0.35 : 0, this.veilLevel - dt * 1.6);
    this.set('veil', Math.round(this.veilLevel * 50) / 50, (v) => { this.veil.style.opacity = v; });
  }
}
