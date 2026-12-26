// Keep of the Iron Oath: boot, fixed-timestep loop, hit-stop controller,
// game state machine, combat director, interactions, inspector and HUD glue.
import * as THREE from 'three';
import { readGamepad } from './core/gamepad.js';
import { CollisionWorld } from './core/collision.js';
import { resolveIncoming, HITSTOP_PARRY, HITSTOP_HIT, HITSTOP_CRIT, RIPOSTE_DAMAGE, facingDot } from './core/combat.js';
import { Progress, BrazierGate, RuneLock, shuffledOrder } from './core/puzzles.js';
import { CLASSES, CLASS_IDS, getClass, SPECIAL_COST } from './core/classes.js';
import { buildMaterials } from './world/textures.js';
import { buildCitadel, SANCTUM } from './world/citadelBuilder.js';
import { Storm } from './world/weather.js';
import { FlameField, Particles, Ribbon, Debris, LightPool, ImpactRings, GroundCracks } from './fx/effects.js';
import { Knight, CLASS_ANIM } from './entities/knightPlayer.js';
import { createEnemy, Vaelen, Projectiles, Shockwaves, Glints } from './entities/enemies.js';
import { CombatCamera } from './camera/combatCamera.js';
import { MedievalAudio } from './audio/medievalAudio.js';
import { Hud } from './ui/hud.js';
import { createEscutcheon, wardStates, describeWard, WARDS } from './ui/escutcheon.js';
import { Guide, HelpDrawer, guideSeen } from './ui/guide.js';

const STEP = 1 / 60;
const MAX_STEPS = 6;
const params = new URLSearchParams(location.search);
const LOWFX = params.has('lowfx');
const SEED = params.has('seed') ? Number(params.get('seed')) : (Date.now() % 997);
const RUNES = ['moon', 'tower', 'crown'];
const RUNE_NAMES = { moon: 'the Moon', tower: 'the Tower', crown: 'the Crown' };
const WARD_ORDINAL = { battlements: 'The First Ward', crypt: 'The Second Ward', armory: 'The Third Ward', sanctum: 'The Fourth Ward' };
const WARD_NAME = Object.fromEntries(WARDS.map((w) => [w.id, w.name]));
const FOG = {
  battlements: { color: new THREE.Color(0x161b24), density: 0.022 },
  crypt: { color: new THREE.Color(0x0a1112), density: 0.038 },
  armory: { color: new THREE.Color(0x15100d), density: 0.026 },
  sanctum: { color: new THREE.Color(0x14121c), density: 0.02 },
};

const $ = (s) => document.querySelector(s);
// rAF is paused in background tabs, so fall back to a timer.
const nextFrame = () => new Promise((r) => { requestAnimationFrame(() => r()); setTimeout(r, 60); });
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _camRight = new THREE.Vector3();

class Game {
  constructor() {
    this.mode = 'loading';
    this.paused = false;
    this.pauseReasons = new Set();
    this.time = 0;
    this.timeScale = 1;
    this.hitstop = 0;
    this.slowmo = null;
    this.acc = 0;
    this.keys = new Set();
    this.pad = null;
    this.padEdges = {};
    this.edges = this.freshEdges();
    this.mouseHeld = { l: false, r: false };
    this.lockTarget = null;
    this.zone = null;
    this.timers = [];
    this.kills = 0;
    this.playTime = 0;
    this.deathT = null;
    this.victoryT = null;
    this.god = false;
    this.autopilot = null;
    this.fps = 0;
    this.frames = 0;
    this.fpsT = 0;
    this.overlay = null;
    this.progress = new Progress();
    this.runeOrder = shuffledOrder(SEED, RUNES);
    this.clueLayout = { braziers: shuffledOrder(SEED + 11, RUNES), pillars: shuffledOrder(SEED + 23, RUNES) };
  }

  freshEdges() { return { lmbPressed: false, lmbReleased: false, rmbPressed: false, dodgePressed: false, healPressed: false, interactPressed: false, lockPressed: false, specialPressed: false }; }

  // ================================================================ boot
  async boot() {
    const steps = $('#loading-steps');
    const stage = async (label, fn) => {
      const li = document.createElement('li');
      li.textContent = label;
      steps.append(li);
      await nextFrame();
      const r = await fn();
      li.classList.add('done');
      return r;
    };
    await stage('Lighting the forge', () => this.initRenderer());
    await stage('Quarrying ashlar, forging iron, weaving the cloak', () => { this.mats = buildMaterials(); });
    await stage('Raising the four wards', () => this.initWorld());
    await stage('Summoning the storm', () => this.initStorm());
    await stage('Arming the knight and waking the garrison', () => this.initActors());
    await stage('Hanging the banners', () => this.initUI());
    // Compile shaders before the first visible frame.
    this.renderer.compile(this.scene, this.camera);
    $('#loading').hidden = true;
    this.goTitle();
    this.last = performance.now();
    this.renderer.setAnimationLoop((t) => this.frame(t));
    if (!guideSeen()) setTimeout(() => { if (this.mode === 'title') this.guide.showInvite(); }, 900);
    window.__keep = this.debugApi();
  }

  initRenderer() {
    const canvas = $('#scene');
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOWFX, powerPreference: 'high-performance' });
    } catch (err) {
      throw new Error('WebGL is not available in this browser, so the citadel cannot be drawn.');
    }
    renderer.setPixelRatio(LOWFX ? 0.5 : Math.min(window.devicePixelRatio, 1.75));
    renderer.setSize(innerWidth, innerHeight);
    renderer.shadowMap.enabled = !LOWFX;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07080b);
    this.scene.fog = new THREE.FogExp2(FOG.battlements.color.clone(), FOG.battlements.density);
    this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 700);
    this.scene.environment = this.buildEnvironment();
    this.scene.environmentIntensity = 0.55;
    window.addEventListener('resize', () => this.resize());
  }

  /**
   * A procedural night environment for metal reflections: a dark storm dome,
   * a cool moon panel and a ring of warm torch panels, prefiltered with PMREM.
   */
  buildEnvironment() {
    const env = new THREE.Scene();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vD; void main(){ float h = vD.y; vec3 c = mix(vec3(0.05, 0.045, 0.04), vec3(0.12, 0.14, 0.18), smoothstep(-0.3, 0.6, h)); gl_FragColor = vec4(c, 1.0); }',
    }));
    env.add(dome);
    const panel = (color, intensity, x, y, z, w, h) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
    };
    panel(0x9fb4d8, 2.2, -4, 6, 5, 5, 3);       // moon, high in the south-west
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      panel(0xff9a4a, 3.0, Math.cos(a) * 8, 0.5 + (i % 2), Math.sin(a) * 8, 1.0, 1.6); // torches
    }
    panel(0x2a2520, 1, 0, -6, 0, 12, 12);        // wet stone below
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const rt = pmrem.fromScene(env, 0.02);
    pmrem.dispose();
    return rt.texture;
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight);
  }

  initWorld() {
    this.world = new CollisionWorld();
    this.flames = new FlameField(this.scene, 200);
    this.lights = new LightPool(this.scene, LOWFX ? 4 : 8);
    this.citadel = buildCitadel({
      scene: this.scene, world: this.world, mats: this.mats, flames: this.flames, lights: this.lights,
      runeOrder: this.runeOrder, clueLayout: this.clueLayout,
    });
    this.beaconGate = new BrazierGate(['west', 'east']);
    this.runeLock = new RuneLock(this.runeOrder);
    this.citadel.portcullis.onRaised = () => { this.audio.gateThud(); this.camCtl.shake(0.25); };
    this.citadel.drawbridge.onLanded = () => {
      this.audio.bridge();
      this.camCtl.shake(0.4, 0, -1);
      this.fx.dust.burst(-26.7, 0.3, 37, 30, 4, { life: 1.2, size: 0.5, r: 0.5, g: 0.48, b: 0.45, a: 0.5, gravity: 0.3, drag: 2.5 });
    };
  }

  initStorm() {
    this.storm = new Storm(this.scene, { onThunder: (i) => { this.audio.thunder(i); if (i > 0.7 && this.mode === 'playing') this.camCtl.shake(0.12 * i); } });
  }

  initActors() {
    const s = this.scene;
    this.fx = {
      glow: new Particles(s, LOWFX ? 600 : 1600, { additive: true }),
      dust: new Particles(s, LOWFX ? 300 : 700, { additive: false }),
    };
    this.ribbon = new Ribbon(s, 28);
    this.ribbons = [this.ribbon, new Ribbon(s, 28)];
    this.rings = new ImpactRings(s, 10);
    this.cracks = new GroundCracks(s, 48);
    this.debris = new Debris(s, this.mats.stone, 140);
    this.gearDebris = new Debris(s, this.mats.brass, 80);
    this.glints = new Glints(s);
    this.projectiles = new Projectiles(s);
    this.shockwaves = new Shockwaves(s);
    let saved = 'knight';
    try { saved = localStorage.getItem('keep.class') || 'knight'; } catch { /* ignore */ }
    this.classId = getClass(params.get('class') || saved).id;
    this.knight = new Knight(s, this.mats, this.classId);
    this.applyClassFx();
    // A faint warm light carried with the knight keeps nearby foes readable in the dark.
    this.playerLight = new THREE.PointLight(0xffc48a, 7, 10, 1.6);
    s.add(this.playerLight);
    this.camCtl = new CombatCamera(this.camera, this.world);
    this.camCtl.reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.audio = new MedievalAudio();
    try { this.audio.muted = localStorage.getItem('keep.muted') === '1'; } catch { /* ignore */ }
    this.enemies = [];
    this.spawnEnemies();
    this.spawnBoss();
    this.buildContexts();
    this.buildInteractables();
    const w = this.citadel.warps.battlements;
    this.knight.spawn(w.pos, w.yaw);
  }

  spawnEnemies() {
    for (const e of this.enemies) e.dispose();
    this.enemies = this.citadel.enemySpawns.map((sp) => createEnemy(sp, this.scene, this.mats));
    this.projectiles?.clear();
  }

  spawnBoss() {
    if (this.boss) this.boss.dispose();
    const sp = this.citadel.sanctum.bossSpawn;
    this.boss = new Vaelen(this.scene, { pos: [sp.x, sp.y, sp.z], yaw: 0 }, this.mats);
    if (this.progress.flags.bossDefeated) { this.boss.dead = true; this.boss.root.visible = false; this.boss.mantle.visible = false; this.boss.lanternLight.intensity = 0; }
  }

  // ================================================================ contexts
  buildContexts() {
    const g = this;
    this.ectx = {
      player: this.knight, world: this.world, time: 0, glints: this.glints, fx: this.fx, water: this.citadel.water,
      wind: new THREE.Vector3(), pillars: this.citadel.pillars, enemies: [], cracks: this.cracks,
      projectiles: { fire: (from, target, shooter) => { g.projectiles.fire(from, target, shooter); g.audio.boltCast(g.panOf(shooter.pos)); } },
      strikePlayer: (att, atk) => g.strikePlayer(att, atk),
      onTelegraph: (e, atk) => { if (e.distTo(g.knight.pos) < 14) g.audio.telegraph(); },
      onEnemyStep: (e) => g.enemyStep(e),
      onPostureBreak: (e) => g.postureBreak(e),
      onEnemyDeath: (e) => g.enemyDeath(e),
      onBossPhase: (b) => g.bossPhase(b),
      onBossIgnite: (b) => g.bossIgnite(b),
      onBossSwing: (b, a) => g.audio.bossSwing(a.name === 's3' || a.name === 'sweep'),
      onSlamImpact: (e, tip) => g.slamImpact(e, tip),
      spawnShockwave: (b, p) => g.shockwave(b, p),
      onPillarHit: (pl) => g.pillarHit(pl),
      onBoltHitEnemy: (e, b) => g.boltHit(e, b),
    };
    this.kctx = {
      world: this.world, camYaw: 0, target: null, enemies: [], time: 0, ribbon: this.ribbon, ribbons: this.ribbons,
      findRiposte: (k) => g.findRiposte(k),
      onRiposteStart: (e) => { g.slowmo = { t: 0.6, scale: 0.35 }; g.camCtl.punch(-7); g.camCtl.shake(0.15); g.audio.telegraph(); },
      onSwing: (k, a) => g.audio.swing({ heavy: !!a.move.heavy, flame: !!a.move.flame, speed: a.stats.lunge / 1.5 }),
      onDeflect: (k) => g.audio.shieldBash(),
      onChargeStart: (k) => g.audio.chargeStart(),
      onChargeFull: (k) => { g.audio.chargeFull(); g.glints.spawn(k.bladeTip, _orGlint, 1.1); },
      onSlamLand: (k, a) => g.slamLand(k, a),
      onSpecial: (k) => g.special(k),
      onDashTrail: (k) => g.dashTrail(k),
      onSwingHit: (k, e, a) => g.swingHit(k, e, a),
      onDodge: (k) => g.dodgeFx(k),
      onHeal: (k) => { g.audio.drink(); g.fx.glow.burst(k.pos.x, k.pos.y + 1.2, k.pos.z, 24, 1.5, { life: 0.9, size: 0.1, r: 0.9, g: 0.25, b: 0.25, gravity: 1.5, drag: 1 }); },
      onFootstep: (k, surface) => g.footstep(k, surface),
      onFlameTrail: (tip, ember) => g.fx.glow.emit(tip.x, tip.y, tip.z, (Math.random() - 0.5), 1, (Math.random() - 0.5), { life: 0.4, size: ember ? 0.16 : 0.22, r: 1, g: ember ? 0.42 : 0.55, b: 0.15, gravity: 2, drag: 1.5 }),
    };
  }

  // ================================================================ interactables
  buildInteractables() {
    const c = this.citadel, g = this;
    const list = [];
    const near = (pos, r, dy = 1.4) => ({ pos, radius: r, dy });
    for (const id of ['west', 'east']) {
      const b = c.beacons[id];
      list.push({
        ...near(b.pos, 2.6), anim: true,
        available: () => !b.lit,
        prompt: () => `Kindle the ${id === 'west' ? 'West' : 'East'} Oath Beacon`,
        use: () => g.kindleBeacon(id),
      });
    }
    for (const sh of c.shrines) {
      list.push({
        ...near(sh.pos, 2.4), anim: true,
        available: () => true,
        prompt: () => (sh.brazier.lit ? `Rest at the ${sh.name}` : `Kindle the ${sh.name}`),
        use: () => g.restAt(sh),
      });
    }
    list.push({
      ...near(c.key.pos, 2.7), anim: false,
      available: () => !c.key.taken,
      prompt: () => "Take the Warden's Gate Key",
      use: () => {
        if (!c.key.take()) return;
        g.progress.set('key');
        g.audio.key();
        g.hud.toast("The Warden's Gate Key is yours. The gate lies east of the gatehouse.");
        g.fx.glow.burst(c.key.pos.x, c.key.pos.y + 1.4, c.key.pos.z, 30, 2, { life: 1, size: 0.08, r: 1, g: 0.8, b: 0.4, gravity: 0.5 });
      },
    });
    list.push({
      ...near(c.drawbridge.kickPos, 2.6), anim: false,
      available: () => !c.drawbridge.down && !c.drawbridge.falling && g.knight.pos.x < -29.1,
      prompt: () => 'Kick down the drawbridge',
      use: () => {
        if (!c.drawbridge.kick()) return;
        g.progress.set('bridge');
        g.knight.vel.set(-1.5, 0, 0);
        g.audio.hitMetal(0, true);
        g.hud.toast('The drawbridge falls. A road back to the Ramparts shrine.');
      },
    });
    list.push({
      ...near(new THREE.Vector3(-23.6, 0, 37), 2.4), anim: false,
      available: () => !c.drawbridge.down && !c.drawbridge.falling && g.knight.pos.x > -24.6,
      prompt: () => 'Examine the raised drawbridge',
      use: () => g.hud.toast('It is chained from the far side. Someone must kick it down from there.'),
    });
    list.push({
      ...near(c.wardenGate.pos, 2.8), anim: false,
      available: () => !c.wardenGate.open && !c.wardenGate.opening,
      prompt: () => (g.progress.flags.key ? "Unlock the Warden's Gate" : "Try the Warden's Gate"),
      use: () => {
        if (!g.progress.flags.key) { g.audio.lock(); g.hud.toast("Locked. The lock wants the Warden's own key: search the Flooded Crypts, west."); return; }
        c.wardenGate.unlock();
        g.progress.set('wardenGate');
        g.audio.lock(); g.audio.door();
        g.hud.toast("The Warden's Gate swings open onto the Armory.");
      },
    });
    for (const b of c.runeBraziers) {
      list.push({
        ...near(b.pos, 2.4), anim: true,
        available: () => !g.runeLock.solved && !b.lit,
        prompt: () => `Kindle the rune of ${RUNE_NAMES[b.rune]}`,
        use: () => g.kindleRune(b),
      });
    }
    for (const p of c.cluePillars) {
      list.push({
        ...near(p.pos, 1.9), anim: false,
        available: () => true,
        prompt: () => 'Read the carving',
        use: () => g.hud.toast(`${RUNE_NAMES[p.rune][0].toUpperCase()}${RUNE_NAMES[p.rune].slice(1)}, carved with ${['one notch', 'two notches', 'three notches'][p.count - 1]}.`),
      });
    }
    this.interactables = list;
  }

  kindleBeacon(id) {
    const b = this.citadel.beacons[id];
    if (!b.ignite()) return;
    this.audio.ignite(true);
    this.camCtl.shake(0.15);
    this.fx.glow.burst(b.top.x, b.top.y + 0.4, b.top.z, 50, 4, { life: 1.2, size: 0.12, r: 1, g: 0.6, b: 0.2, gravity: 2, drag: 1 });
    this.progress.set(id === 'west' ? 'westBeacon' : 'eastBeacon');
    const r = this.beaconGate.light(id);
    if (r.opened) {
      this.progress.set('portcullis');
      this.citadel.portcullis.raise();
      this.audio.winch(3.6);
      this.hud.toast('Both beacons burn. Chains groan: the iron portcullis rises.');
      this.refreshShield();
    } else this.hud.toast(`The ${id === 'west' ? 'West' : 'East'} Beacon burns. One more, on the far watchtower.`);
  }

  kindleRune(b) {
    const res = this.runeLock.light(b.rune);
    if (res === 'ignored') return;
    b.ignite();
    this.audio.ignite(false);
    if (res === 'progress') { this.audio.runeRight(this.runeLock.lit.length); this.hud.toast(`The rune of ${RUNE_NAMES[b.rune]} accepts the flame.`); }
    else if (res === 'wrong') {
      this.audio.runeWrong();
      this.hud.toast('The runes reject the order. Every flame gutters out. Read the notches on the pillars.', 'corrupt');
      this.timers.push({ t: 0.7, fn: () => { for (const rb of this.citadel.runeBraziers) rb.snuff(); } });
    } else if (res === 'solved') {
      this.audio.solved();
      this.audio.winch(2.5);
      this.citadel.stairBarrier.lower();
      this.progress.set('runes');
      this.hud.toast('The three runes burn in order. The stair barrier sinks into the floor.');
      this.refreshShield();
    }
  }

  restAt(sh) {
    const k = this.knight;
    if (!sh.brazier.lit) { sh.brazier.ignite(); this.progress.shrines.add(sh.id); }
    this.audio.shrine();
    k.hp.fill(); k.flasks = k.maxFlasks; k.stamina.fill();
    this.progress.checkpoint = sh.id;
    this.spawnEnemies();
    this.lockTarget = null;
    this.fx.glow.burst(sh.pos.x, sh.pos.y + 1.4, sh.pos.z, 40, 1.8, { life: 1.4, size: 0.09, r: 1, g: 0.8, b: 0.45, gravity: 1.2, drag: 1 });
    this.hud.toast(`Rested at the ${sh.name}. Life and flasks restored; foes return, opened gates stay open.`);
  }

  // ================================================================ combat director
  panOf(p) {
    _camRight.set(-Math.cos(this.camCtl.yaw), 0, Math.sin(this.camCtl.yaw));
    _v.subVectors(p, this.knight.pos);
    return Math.max(-0.8, Math.min(0.8, -_v.dot(_camRight) / 8));
  }

  screenDir(p) {
    _camRight.set(-Math.cos(this.camCtl.yaw), 0, Math.sin(this.camCtl.yaw));
    _v.subVectors(p, this.knight.pos).normalize();
    return -_v.dot(_camRight);
  }

  strikePlayer(att, atk) {
    const k = this.knight;
    if (!k.alive) return 'none';
    if (this.god) return 'dodged';
    const def = { iframes: k.iframes, sinceParry: k.sinceParry, guarding: k.guarding, stamina: k.stamina.value, fx: k.facing.x, fz: k.facing.z, x: k.pos.x, z: k.pos.z, parryWindow: k.def.stats.parryWindow, blockCost: k.def.stats.blockCost };
    const res = resolveIncoming(def, { fromX: att.pos.x, fromZ: att.pos.z, damage: atk.damage, guardCost: atk.guardCost, parryable: atk.parryable, unblockable: atk.unblockable });
    const sx = this.screenDir(att.pos);
    const pan = this.panOf(att.pos);
    k.handL.getWorldPosition(_v2);
    const isBoss = att.kind === 'boss';
    switch (res.result) {
      case 'parried':
        this.hitstop = Math.max(this.hitstop, 0.08);
        this.audio.parry(pan);
        this.rings.spawn(_v2, 0xd8a640, { r0: 0.1, r1: isBoss ? 1.6 : 1.2, life: 0.28 });
        this.rings.spawn(_v.set(k.pos.x, k.pos.y + 0.05, k.pos.z), 0xd8a640, { r0: 0.3, r1: 2.3, life: 0.4, flat: true });
        this.fx.glow.burst(_v2.x, _v2.y, _v2.z, isBoss ? 60 : 42, 8, { life: 0.5, size: 0.075, r: 1, g: 0.76, b: 0.3, gravity: -12, drag: 1.4 });
        this.fx.glow.burst(_v2.x, _v2.y, _v2.z, 6, 1, { life: 0.18, size: 0.6, r: 1, g: 0.85, b: 0.5, gravity: 0, drag: 6 });
        this.camCtl.shake(isBoss ? 0.45 : 0.32, sx, 0.4);
        this.camCtl.punch(3);
        this.hud.parryFlash();
        if (att.bolt) this.audio.boltReflect();
        else if (att.onParried) att.onParried(this.ectx, atk.posture ?? (att.kind === 'sentinel' ? 45 : 36));
        break;
      case 'blocked':
        this.audio.block(pan);
        this.fx.glow.burst(_v2.x, _v2.y, _v2.z, 14, 4, { life: 0.35, size: 0.06, r: 1, g: 0.6, b: 0.25, gravity: -10, drag: 1.5 });
        this.camCtl.shake(isBoss ? 0.3 : 0.18, sx * 0.6, 0.2);
        break;
      case 'guardbreak':
        this.audio.block(pan); this.audio.hurt();
        this.camCtl.shake(0.5, sx, 0.5);
        this.hud.damage(0.5);
        this.hud.toast('Guard broken. Roll, or time the parry.', 'life', 2);
        break;
      case 'hit':
        this.hitstop = Math.max(this.hitstop, HITSTOP_HIT);
        this.audio.hurt();
        if (att.kind === 'wraith' || att.kind === 'bolt') this.audio.hitSpectral(pan);
        this.camCtl.shake(isBoss || att.kind === 'shockwave' ? 0.6 : 0.42, sx, 0.6);
        this.hud.damage(0.65);
        this.fx.dust.burst(k.pos.x, k.pos.y + 1.1, k.pos.z, 10, 2, { life: 0.5, size: 0.12, r: 0.5, g: 0.1, b: 0.12, a: 0.8, gravity: -6, drag: 2 });
        break;
      default: break;
    }
    k.receive(res, att.pos, att);
    return res.result;
  }

  swingHit(k, e, a) {
    const m = a.move;
    const crit = !!m.crit;
    const heavy = !!m.heavy;
    const dir = new THREE.Vector3(e.pos.x - k.pos.x, 0, e.pos.z - k.pos.z).normalize();
    const hit = { damage: a.stats.damage, posture: a.stats.posture, heavy: heavy || crit, critical: crit ? RIPOSTE_DAMAGE[e.kind] : 0, dir };
    const r = e.takeHit(hit, this.ectx);
    // Directional sparks along the blade's travel.
    k.bladeTipWorld(_v);
    _v2.subVectors(_v, k.prevTip).normalize();
    if (e.kind !== 'wraith') for (let i = 0; i < (heavy ? 26 : 16); i++) {
      const s = 4 + Math.random() * 6;
      this.fx.glow.emit(_v.x, _v.y, _v.z, _v2.x * s + (Math.random() - 0.5) * 3, _v2.y * s + Math.random() * 3, _v2.z * s + (Math.random() - 0.5) * 3, { life: 0.35, size: 0.05, r: 1, g: 0.82, b: 0.5, gravity: -12, drag: 1.5 });
    }
    if (heavy || crit) this.rings.spawn(_v, 0xffd28a, { r0: 0.1, r1: crit ? 2.4 : 1.4, life: crit ? 0.4 : 0.25 });
    if (!r.damage && !r.killed) return;
    k.bladeTipWorld(_v);
    _v.lerp(_v2.set(e.pos.x, e.pos.y + (e.lockHeight ?? 1.2), e.pos.z), 0.5);
    const pan = this.panOf(e.pos);
    if (e.kind === 'wraith') {
      this.audio.hitSpectral(pan);
      this.fx.glow.burst(_v.x, _v.y, _v.z, 20, 3, { life: 0.6, size: 0.18, r: 0.35, g: 0.55, b: 0.95, gravity: 0.5, drag: 2 });
    } else {
      this.audio.hitMetal(pan, heavy || crit);
      this.fx.glow.burst(_v.x, _v.y, _v.z, crit ? 50 : 18, crit ? 8 : 5, { life: 0.4, size: 0.06, r: 1, g: 0.85, b: 0.6, gravity: -10, drag: 1.2 });
      if (e.kind === 'boss') this.fx.glow.burst(_v.x, _v.y, _v.z, 12, 2.5, { life: 0.7, size: 0.16, r: 0.55, g: 0.2, b: 0.8, gravity: -3, drag: 2 });
    }
    if (a.name === 'flame') this.fx.glow.burst(_v.x, _v.y, _v.z, 40, 5, { life: 0.7, size: 0.2, r: 1, g: 0.5, b: 0.15, gravity: 3, drag: 1.5 });
    this.hitstop = Math.max(this.hitstop, m.hitstop || HITSTOP_HIT);
    // Camera kicks the way the blade travelled.
    this.camCtl.shake(crit ? 0.5 : heavy ? 0.24 : 0.13, (m.swing || 0) * -0.8, m.swing ? 0.1 : -0.6);
    this.audio.impactThud(heavy || crit, this.panOf(e.pos));
    if (crit) { this.audio.crit(); this.camCtl.punch(6); }
    if (!crit) k.oath.add(6);
  }

  findRiposte(k) {
    let best = null, bd = 3.4;
    for (const e of this.allTargets()) {
      if (!e.alive || !e.staggered) continue;
      const d = Math.hypot(e.pos.x - k.pos.x, e.pos.z - k.pos.z) - e.radius * 0.5;
      if (d > bd || Math.abs(e.pos.y - k.pos.y) > 1.5) continue;
      if (facingDot(k.pos.x, k.pos.z, k.facing.x, k.facing.z, e.pos.x, e.pos.z) < 0.1 && this.lockTarget !== e) continue;
      best = e; bd = d;
    }
    return best;
  }

  postureBreak(e) {
    this.audio.posture();
    this.fx.glow.burst(e.pos.x, e.pos.y + (e.lockHeight ?? 1.4), e.pos.z, 36, 4, { life: 0.8, size: 0.1, r: 1, g: 0.72, b: 0.3, gravity: -2, drag: 1.4 });
    if (e.kind === 'boss') this.hud.toast("Vaelen's posture breaks. Strike now.", 'oath', 2.5);
  }

  enemyDeath(e) {
    this.kills++;
    this.audio.enemyDeath(e.kind);
    if (this.lockTarget === e) this.lockTarget = null;
    if (e.kind === 'sentinel') {
      for (let i = 0; i < 14; i++) this.gearDebris.spawn(e.pos.x, e.pos.y + 1.4, e.pos.z, (Math.random() - 0.5) * 6, 3 + Math.random() * 4, (Math.random() - 0.5) * 6, 0.08 + Math.random() * 0.12, e.pos.y, 6);
      this.fx.glow.burst(e.pos.x, e.pos.y + 1.4, e.pos.z, 30, 5, { life: 0.6, size: 0.06, r: 1, g: 0.75, b: 0.35, gravity: -9, drag: 1 });
    }
    if (e.kind === 'boss') this.bossDefeated();
  }

  enemyStep(e) {
    const d = e.distTo(this.knight.pos);
    if (d > 22) return;
    const loud = Math.max(0, 1 - d / 22);
    if (e.kind === 'boss') { this.audio.heavyStep(this.panOf(e.pos)); if (d < 8) this.camCtl.shake(0.05); }
    else if (e.kind === 'sentinel') this.audio.step('stone', loud * 0.9, this.panOf(e.pos));
    if (this.citadel.water.contains(e.pos.x, e.pos.z, e.pos.y)) { this.citadel.water.addRipple(e.pos.x, e.pos.z, 1.2); this.audio.step('water', loud, this.panOf(e.pos)); }
  }

  slamImpact(e, tip) {
    tip.getWorldPosition(_v);
    this.fx.dust.burst(_v.x, e.pos.y + 0.2, _v.z, 16, 3, { life: 0.9, size: 0.35, r: 0.45, g: 0.43, b: 0.4, a: 0.5, gravity: 0.5, drag: 2.5 });
    this.fx.glow.burst(_v.x, e.pos.y + 0.2, _v.z, 10, 4, { life: 0.3, size: 0.05, r: 1, g: 0.8, b: 0.5, gravity: -9 });
    if (e.distTo(this.knight.pos) < 6) this.camCtl.shake(0.15, 0, -0.5);
    if (this.citadel.water.contains(_v.x, _v.z, e.pos.y)) this.citadel.water.addRipple(_v.x, _v.z, 2.5);
  }

  slamLand(k, a) {
    if (a && a.move.quake) this.quake(k, a.move.quake);
    k.bladeTipWorld(_v);
    this.fx.dust.burst(_v.x, k.pos.y + 0.2, _v.z, 26, 4, { life: 1.0, size: 0.4, r: 0.45, g: 0.43, b: 0.4, a: 0.5, gravity: 0.5, drag: 2.5 });
    this.rings.spawn(_v2.set(_v.x, k.pos.y + 0.05, _v.z), 0xcfc6b4, { r0: 0.2, r1: 2.2, life: 0.35, flat: true });
    this.camCtl.shake(0.28, 0, -1);
    this.audio.heavyStep(0);
    if (k.surface === 'water') this.citadel.water.addRipple(_v.x, _v.z, 3);
  }

  /** Class special fired: flash, sound, and the oath spent. */
  special(k) {
    this.audio.chargeFull();
    this.camCtl.punch(4);
    this.hud.toast(`${k.def.special.name}`, 'oath', 1.4);
    k.bladeTipWorld(_v);
    this.glints.spawn(k.bladeTip, _orGlint, 1.6);
  }

  /** Earthsplitter: a radial quake that strikes every foe in range, and cracks pillars. */
  quake(k, q) {
    const c = _v.set(k.pos.x + k.facing.x * 1.2, k.pos.y, k.pos.z + k.facing.z * 1.2);
    this.rings.spawn(_v2.set(c.x, c.y + 0.06, c.z), 0xd8a640, { r0: 0.4, r1: q.radius, life: 0.55, flat: true });
    this.rings.spawn(_v2.set(c.x, c.y + 0.08, c.z), 0xcfc6b4, { r0: 0.2, r1: q.radius * 0.6, life: 0.4, flat: true });
    this.fx.dust.burst(c.x, c.y + 0.3, c.z, 60, 7, { life: 1.6, size: 0.6, r: 0.45, g: 0.42, b: 0.38, a: 0.5, gravity: 0.6, drag: 2.2 });
    for (let i = 0; i < 16; i++) this.debris.spawn(c.x + (Math.random() - 0.5) * 2, c.y + 0.2, c.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 6, 3 + Math.random() * 4, (Math.random() - 0.5) * 6, 0.12 + Math.random() * 0.2, c.y, 4);
    this.audio.shockwave();
    this.camCtl.shake(0.65, 0, -1);
    this.hitstop = Math.max(this.hitstop, 0.09);
    for (const e of this.allTargets()) {
      if (!e.alive || Math.abs(e.pos.y - c.y) > 2.5) continue;
      const d = Math.hypot(e.pos.x - c.x, e.pos.z - c.z);
      if (d > q.radius + e.radius) continue;
      const dir = new THREE.Vector3(e.pos.x - c.x, 0, e.pos.z - c.z).normalize();
      const fall = 1 - Math.min(1, d / (q.radius + e.radius)) * 0.5;
      e.takeHit({ damage: Math.round(q.damage * fall), posture: Math.round(q.posture * fall), heavy: true, dir }, this.ectx);
    }
    for (const pl of this.citadel.pillars) if (pl.alive && Math.hypot(pl.pos.x - c.x, pl.pos.z - c.z) < q.radius && Math.abs(pl.pos.y - c.y) < 2) this.pillarHit(pl);
  }

  /** Ember Step: a wake of embers and fading after-rings along the dash. */
  dashTrail(k) {
    for (let i = 0; i < 4; i++) this.fx.glow.emit(k.pos.x + (Math.random() - 0.5) * 0.6, k.pos.y + 0.3 + Math.random() * 1.4, k.pos.z + (Math.random() - 0.5) * 0.6, -k.facing.x * 2, 0.6, -k.facing.z * 2, { life: 0.7, size: 0.2, r: 1, g: 0.42, b: 0.12, gravity: 1, drag: 2 });
    if (Math.random() < 0.3) this.rings.spawn(_v.set(k.pos.x, k.pos.y + 1, k.pos.z), 0xff7a2a, { r0: 0.2, r1: 0.9, life: 0.25 });
  }

  /** Ribbon colours and HUD proportions follow the class. */
  applyClassFx() {
    const rb = CLASS_ANIM[this.classId].ribbon;
    for (const r of this.ribbons) r.setColors(new THREE.Color(...rb.tip), new THREE.Color(...rb.inner));
  }

  shockwave(b, p) {
    this.shockwaves.spawn(_v.set(p.x, b.pos.y, p.z), b);
    this.audio.shockwave();
    this.camCtl.shake(0.7, 0, -1);
    this.camCtl.punch(4);
    this.fx.dust.burst(p.x, b.pos.y + 0.3, p.z, 40, 6, { life: 1.4, size: 0.6, r: 0.35, g: 0.3, b: 0.4, a: 0.45, gravity: 0.6, drag: 2.5 });
  }

  pillarHit(pl) {
    if (!pl.destroy()) return;
    this.audio.pillar();
    this.camCtl.shake(0.35);
    for (let i = 0; i < 22; i++) this.debris.spawn(pl.pos.x + (Math.random() - 0.5), pl.pos.y + 1 + Math.random() * 10, pl.pos.z + (Math.random() - 0.5), (Math.random() - 0.5) * 5, Math.random() * 2, (Math.random() - 0.5) * 5, 0.3 + Math.random() * 0.5, pl.pos.y, 10);
    this.fx.dust.burst(pl.pos.x, pl.pos.y + 2, pl.pos.z, 50, 4, { life: 2, size: 0.9, r: 0.42, g: 0.4, b: 0.38, a: 0.45, gravity: 0.2, drag: 1.8 });
  }

  boltHit(e, b) {
    e.takeHit({ damage: 55, posture: 50, heavy: true }, this.ectx);
    this.audio.hitSpectral(this.panOf(e.pos));
  }

  bossPhase(b) {
    this.audio.setMusic('boss2');
    this.audio.bossRoar();
    this.hud.toast('Abyssal Ignition. His blade burns. A crimson glint cannot be parried or blocked: roll through it.', 'corrupt', 4.5);
    this.camCtl.shake(0.4);
  }

  bossIgnite(b) {
    this.fx.glow.burst(b.pos.x, b.pos.y + 2.5, b.pos.z, 80, 7, { life: 1.2, size: 0.25, r: 0.75, g: 0.25, b: 0.95, gravity: 1, drag: 1.5 });
    const k = this.knight;
    const d = b.distTo(k.pos);
    if (d < 6) { _v.set(k.pos.x - b.pos.x, 0, k.pos.z - b.pos.z).normalize(); k.vel.addScaledVector(_v, 9); }
    this.camCtl.shake(0.5);
  }

  bossDefeated() {
    this.progress.set('bossDefeated');
    this.audio.setMusic('none');
    this.citadel.fogGate.drop();
    this.victoryT = 0;
    this.hud.toast('Vaelen falls. The lantern gutters out.', 'oath', 4);
    this.refreshShield();
  }

  startBoss() {
    this.boss.awaken();
    this.progress.set('bossAwake');
    this.citadel.fogGate.raise();
    this.audio.bossRoar();
    this.audio.setMusic('boss1');
    this.hud.showBanner('The High Sanctum', 'Vaelen, the Corrupted Warden', 3.6);
    this.camCtl.shake(0.25);
  }

  dodgeFx(k) {
    this.audio.dodge();
    this.camCtl.punch(2);
    if (k.surface === 'water') {
      this.citadel.water.addRipple(k.pos.x, k.pos.z, 2);
      this.fx.dust.burst(k.pos.x, k.pos.y + 0.2, k.pos.z, 18, 3, { life: 0.6, size: 0.08, r: 0.6, g: 0.7, b: 0.75, a: 0.6, gravity: -9, drag: 1 });
    } else {
      this.fx.dust.burst(k.pos.x, k.pos.y + 0.1, k.pos.z, 10, 1.5, { life: 0.9, size: 0.3, r: 0.4, g: 0.38, b: 0.36, a: 0.35, gravity: 0.2, drag: 2.5 });
    }
  }

  footstep(k, surface) {
    if (surface === 'water') {
      this.audio.step('water', 1);
      this.citadel.water.addRipple(k.pos.x, k.pos.z, 1);
      if (Math.random() < 0.5) this.fx.dust.burst(k.pos.x, k.pos.y + 0.1, k.pos.z, 4, 1.5, { life: 0.4, size: 0.05, r: 0.6, g: 0.7, b: 0.75, a: 0.5, gravity: -9, drag: 1 });
    } else this.audio.step(surface, 1);
  }

  // ================================================================ flow
  goTitle() {
    this.mode = 'title';
    this.setPaused('pause', false);
    this.hud.show(false);
    $('#inspector').hidden = true;
    $('#title').hidden = false;
    $('#victory').hidden = true;
    $('#death').hidden = true;
    document.exitPointerLock?.();
    this.camCtl.orbit = { cx: 8, cz: 8, r: 58, y: 24, ly: 8, a: 1.25 };
    this.audio.setMusic('none');
    this.refreshShield();
  }

  // ---------------------------------------------------------------- class select
  goSelect() {
    this.guide.hideInvite();
    this.audio.init();
    this.audio.setMuted(this.audio.muted);
    this.mode = 'select';
    $('#title').hidden = true;
    $('#select').hidden = false;
    this.camCtl.orbit = null;
    if (!this.preSelect) this.preSelect = { pos: this.knight.pos.clone(), yaw: this.knight.yaw };
    this.previewT = 0;
    this.renderCards();
    this.selectClass(this.classId, false);
    $(`.oath-card[data-class="${this.classId}"]`)?.focus();
  }

  renderCards() {
    const wrap = $('#select-cards');
    if (wrap.childElementCount) return;
    const SIGIL = {
      knight: '<path d="M22 6v34M14 14h16M22 40l-3 5h6z" stroke="#dcd8cf" stroke-width="3.2" fill="none"/>',
      vanguard: '<path d="M22 14v30" stroke="#dcd8cf" stroke-width="3.2"/><rect x="11" y="7" width="22" height="10" fill="#dcd8cf"/>',
      duelist: '<path d="M12 40C18 28 22 18 32 8M32 40C26 28 22 18 12 8" stroke="#dcd8cf" stroke-width="2.6" fill="none"/>',
    };
    for (const id of CLASS_IDS) {
      const c = CLASSES[id];
      const pips = (k, n) => `<dt>${k}</dt><dd>${[1, 2, 3, 4, 5].map((i) => `<span class="pip ${i <= n ? 'on ' + k.toLowerCase() : ''}"></span>`).join('')}</dd>`;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'oath-card';
      b.dataset.class = id;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', 'false');
      // Static class data from core/classes.js only (no user input).
      b.innerHTML = `
        <svg class="oath-card__sigil" viewBox="0 0 44 50" aria-hidden="true"><path d="M2 2h40v20c0 13-10 22-20 26C12 44 2 35 2 22z" fill="#16141b" stroke="#6d6672" stroke-width="2"/>${SIGIL[id]}</svg>
        <p class="oath-card__name">${c.name}</p>
        <p class="oath-card__epithet">${c.weapon}</p>
        <p class="oath-card__blurb">${c.blurb}</p>
        <dl class="oath-card__stats">${pips('Life', c.rating.life)}${pips('Stamina', c.rating.stamina)}${pips('Might', c.rating.might)}${pips('Speed', c.rating.speed)}</dl>
        <p class="oath-card__special"><strong>${c.special.name}</strong>${c.special.desc}</p>
        <span class="oath-card__deflect">Deflect window ${Math.round(c.stats.parryWindow * 1000)} ms</span>`;
      b.addEventListener('click', () => this.selectClass(id));
      b.addEventListener('dblclick', () => this.startGame());
      wrap.append(b);
    }
  }

  /** Swap the hero to a class (rebuilding the rig) and mark its card. */
  selectClass(id, announce = true) {
    const c = getClass(id);
    if (c.id !== this.knight.classId) {
      this.knight.setClass(c.id);
      this.applyClassFx();
      if (this.mode === 'select') this.placePreview();
      if (announce) this.audio.ui();
    }
    this.classId = c.id;
    try { localStorage.setItem('keep.class', c.id); } catch { /* ignore */ }
    document.querySelectorAll('.oath-card').forEach((el) => el.setAttribute('aria-checked', String(el.dataset.class === c.id)));
    this.hud.setPools(c);
    $('#special .special__name').textContent = c.special.name;
  }

  placePreview() {
    this.knight.teleport(new THREE.Vector3(3, 0, 31.5), Math.PI * 0.12);
    this.knight.setState('move');
  }

  updatePreview(dt) {
    const k = this.knight;
    if (this.previewT === 0) this.placePreview();
    this.previewT += dt;
    // A slow sway rather than a full turntable keeps the front of the armour in view.
    k.yaw = Math.PI * 0.12 + Math.sin(this.previewT * 0.45) * 0.55;
    k.facing.set(Math.sin(k.yaw), 0, Math.cos(k.yaw));
    k.guarding = false; k.sprinting = false; k.locoAmp = 0; k.ctxTime = this.previewT;
    k.animate(dt, { time: this.previewT });
    k.updateCloak(dt, this.storm.wind, this.storm.gust);
    const cam = this.camera;
    cam.position.set(k.pos.x + 0.9, k.pos.y + 1.5, k.pos.z + 3.9);
    cam.lookAt(k.pos.x + 1.15, k.pos.y + 1.05, k.pos.z);
    if (Math.abs(cam.fov - 42) > 0.01) { cam.fov = 42; cam.updateProjectionMatrix(); }
  }

  startGame(warpTo = null) {
    if (this.mode === 'victory') this.newGame();
    const fromSelect = this.mode === 'select';
    $('#select').hidden = true;
    if (fromSelect) {
      this.mode = 'title';
      if (this.preSelect && this.zone !== null) this.knight.teleport(this.preSelect.pos, this.preSelect.yaw);
    }
    this.preSelect = null;
    this.camera.fov = 62; this.camera.updateProjectionMatrix();
    this.audio.init();
    this.audio.setMuted(this.audio.muted);
    this.guide.hideInvite();
    const fromTitle = this.mode === 'title';
    this.resetPad();
    this.mode = 'playing';
    $('#title').hidden = true;
    $('#victory').hidden = true;
    this.hud.show(true);
    $('#inspector').hidden = false;
    this.camCtl.orbit = null;
    if (fromTitle && !warpTo) {
      const sh = this.citadel.shrines.find((s) => s.id === this.progress.checkpoint) || this.citadel.shrines[0];
      if (this.zone === null) { this.knight.spawn(sh.spawn, Math.atan2(12 - sh.spawn.x, 8 - sh.spawn.z)); }
      this.camCtl.snapBehind(this.knight.yaw);
    }
    if (warpTo) this.warp(warpTo);
    $('#scene').focus({ preventScroll: true });
  }

  newGame() {
    this.progress.reset();
    this.citadel.resetForNewGame();
    this.beaconGate = new BrazierGate(['west', 'east']);
    this.runeLock = new RuneLock(this.runeOrder);
    this.buildInteractables();
    this.knight.stats = { parries: 0, deaths: 0, hits: 0 };
    this.knight.oath.value = 0;
    this.kills = 0;
    this.playTime = 0;
    this.victoryT = null;
    this.zone = null;
    this.spawnEnemies();
    this.spawnBoss();
    this.shockwaves.clear();
    const w = this.citadel.warps.battlements;
    this.knight.spawn(w.pos, w.yaw);
    this.mode = 'title';
  }

  respawn() {
    const sh = this.citadel.shrines.find((s) => s.id === this.progress.checkpoint) || this.citadel.shrines[0];
    this.knight.spawn(sh.spawn, sh.yaw);
    this.knight.teleport(sh.spawn, sh.yaw);
    this.camCtl.snapBehind(sh.yaw);
    this.spawnEnemies();
    if (!this.progress.flags.bossDefeated) {
      this.spawnBoss();
      this.progress.set('bossAwake', false);
      this.citadel.fogGate.drop();
      for (const p of this.citadel.pillars) p.reset();
      this.shockwaves.clear();
      this.audio.setMusic('none');
    }
    this.lockTarget = null;
    this.deathT = null;
    $('#death').hidden = true;
    for (const r of this.ribbons) r.clear();
  }

  showVictory() {
    this.mode = 'victory';
    document.exitPointerLock?.();
    this.hud.show(false);
    $('#inspector').hidden = true;
    const s = this.knight.stats;
    const t = Math.floor(this.playTime);
    $('#stat-time').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    $('#stat-parries').textContent = s.parries;
    $('#stat-deaths').textContent = s.deaths;
    $('#stat-kills').textContent = this.kills;
    $('#victory-class').textContent = `Sworn as ${this.knight.def.name}.`;
    this.victoryShield.update({ battlements: 'fulfilled', crypt: 'fulfilled', armory: 'fulfilled', sanctum: 'fulfilled' }, null);
    $('#victory').hidden = false;
    this.audio.victory();
    $('#again-btn').focus();
  }

  warp(zone) {
    const w = this.citadel.warps[zone];
    if (!w) return;
    if (this.mode !== 'playing') { this.startGame(); }
    this.knight.teleport(w.pos, w.yaw);
    this.knight.state = 'move';
    this.camCtl.snapBehind(w.yaw);
    this.lockTarget = null;
  }

  setPaused(reason, on) {
    if (on) this.pauseReasons.add(reason); else this.pauseReasons.delete(reason);
    this.paused = this.pauseReasons.size > 0;
    this.resetPad();
  }

  openPause() {
    if (this.mode !== 'playing' || this.pauseDlg.open) return;
    this.setPaused('pause', true);
    document.exitPointerLock?.();
    this.pauseDlg.showModal();
  }

  // ================================================================ UI
  initUI() {
    this.hud = new Hud();
    this.pauseDlg = $('#pause');
    this.titleShield = createEscutcheon($('#title-shield'), {
      interactive: true,
      onHover: (w) => { $('#shield-readout').innerHTML = describeWard(w, wardStates(this.progress), this.zone); },
      onSelect: (w) => {
        const states = wardStates(this.progress);
        if (w.id === 'battlements' && this.zone === null) this.startGame();
        else if (states[w.id] !== 'sealed') this.startGame(w.id === this.zone ? null : w.id);
        else $('#shield-readout').innerHTML = describeWard(w, states, this.zone);
      },
    });
    this.miniShield = createEscutcheon($('#mini-shield'));
    this.hud.setPools(this.knight.def);
    $('#special .special__name').textContent = this.knight.def.special.name;
    this.victoryShield = createEscutcheon($('#victory-shield'));
    this.refreshShield();

    $('#start-btn').addEventListener('click', () => this.goSelect());
    $('#swear-btn').addEventListener('click', () => this.startGame());
    $('#select-back').addEventListener('click', () => {
      $('#select').hidden = true;
      if (this.preSelect) { this.knight.teleport(this.preSelect.pos, this.preSelect.yaw); this.preSelect = null; }
      this.camera.fov = 62; this.camera.updateProjectionMatrix();
      this.goTitle();
    });
    $('#again-btn').addEventListener('click', () => { this.newGame(); this.startGame(); });
    $('#title-help').addEventListener('click', () => this.help.open());
    $('#help-key').addEventListener('click', () => this.help.open());
    this.pauseDlg.addEventListener('close', () => this.setPaused('pause', false));
    this.pauseDlg.addEventListener('click', (e) => {
      const act = e.target.closest('[data-pause]')?.dataset.pause;
      if (!act) return;
      if (act === 'resume') this.pauseDlg.close();
      if (act === 'help') { this.pauseDlg.close(); this.help.open(); }
      if (act === 'shrine') { this.pauseDlg.close(); this.respawn(); }
      if (act === 'title') { this.pauseDlg.close(); this.goTitle(); }
    });

    this.help = new HelpDrawer({
      onOpen: () => { if (this.mode === 'playing') { this.setPaused('help', true); document.exitPointerLock?.(); } },
      onClose: () => this.setPaused('help', false),
      onTour: () => this.guide.start(),
      onTourScreen: () => this.guide.start((s) => s.screen === (this.mode === 'playing' ? 'game' : 'title')),
    });

    const inGame = async () => {
      if (this.mode !== 'playing') this.startGame();
      this.setPaused('tour', true);
      await nextFrame();
    };
    this.guide = new Guide({
      onStart: () => { if (this.mode === 'playing') this.setPaused('tour', true); document.exitPointerLock?.(); },
      onEnd: () => this.setPaused('tour', false),
      canVisit: (s) => s.screen !== 'title' || this.mode === 'title',
      steps: [
        { screen: 'title', target: '#title-shield', tincture: 'or', title: 'The Four Wards', body: 'This quartered shield is your map. Each quarter is a ward of the Keep, and it turns gold when you fulfil its oath. Hover a ward to read its blazon.' },
        { screen: 'title', target: '#start-btn', tincture: 'argent', title: 'Take the Oath', body: 'You begin at the Shrine of the Ramparts, under the storm. <strong>Next</strong> takes you there; the tour carries on in the game.' },
        { screen: 'game', before: inGame, target: '#bar-hp', tincture: 'gules', title: 'Life', body: 'Red only ever means life: yours, your flasks, the damage you take. Its vertical hatching marks it without colour.' },
        { screen: 'game', before: inGame, target: '#bar-st', tincture: 'vert', title: 'Stamina', body: 'Swings, rolls and blocked blows spend it. It refills when you stop, and slowly while you guard.' },
        { screen: 'game', before: inGame, target: '#bar-oath', tincture: 'or', title: 'The Oath', body: 'Gold means the Oath. Deflects fill it, and so do your blows. When full, the visor burns and a charged thrust becomes a Flame-Strike.' },
        { screen: 'game', before: inGame, target: '#flasks', tincture: 'gules', title: 'Oath Flasks', body: 'Press <kbd>R</kbd> to drink one for 45 life. The vials on your belt count them too. Resting at a shrine refills them.' },
        { screen: 'game', before: inGame, target: '#objectives', tincture: 'argent', title: 'Oaths sworn', body: 'Your objectives, in order. The current one carries a gold lozenge. Shortcuts are marked.' },
        { screen: 'game', before: inGame, target: '#mini-shield', tincture: 'or', title: 'Where you stand', body: 'The same shield, small. The ward you stand in is outlined; each one you fulfil is emblazoned in gold.' },
        { screen: 'game', before: inGame, target: '#centre-anchor', tincture: 'or', title: 'Parry the glint', body: 'When a weapon flashes <strong>gold</strong>, tap <kbd>RMB</kbd> as it lands to snap the shield out: a 180 ms window. Then <kbd>LMB</kbd> ripostes. A <strong>crimson</strong> flash cannot be deflected; roll through it.' },
        { screen: 'game', before: inGame, target: '#centre-anchor', tincture: 'argent', title: 'Lock on', body: '<kbd>Q</kbd> or the middle button locks the camera to the nearest foe, marked by a lozenge. Break a foe\'s gold posture bar and strike for a critical.' },
        { screen: 'game', before: inGame, target: '#inspector-toggle', tincture: 'azure', title: 'Citadel Inspector', body: 'Slow time to 0.25×, show colliders, warp between wards or mute the storm.' },
        { screen: 'game', before: inGame, target: '#help-key', tincture: 'argent', title: 'The guide stays with you', body: 'Press <kbd>?</kbd> at any time for controls, a glossary and this tour. Click the game to take the mouse, and begin.' },
      ],
    });

    // Inspector.
    const insToggle = $('#inspector-toggle'), insPanel = $('#inspector-panel');
    insToggle.addEventListener('click', () => {
      const open = insPanel.hidden;
      insPanel.hidden = !open;
      insToggle.setAttribute('aria-expanded', String(open));
      if (open) document.exitPointerLock?.();
    });
    document.querySelectorAll('input[name="timescale"]').forEach((r) => r.addEventListener('change', () => { this.timeScale = Number(r.value); }));
    $('#opt-hitbox').addEventListener('change', (e) => this.setOverlay(e.target.checked));
    const mute = $('#opt-mute');
    mute.checked = this.audio.muted;
    mute.addEventListener('change', () => {
      this.audio.setMuted(mute.checked);
      try { localStorage.setItem('keep.muted', mute.checked ? '1' : '0'); } catch { /* ignore */ }
    });
    document.querySelectorAll('[data-warp]').forEach((b) => b.addEventListener('click', () => { this.warp(b.dataset.warp); b.blur(); }));
    this.insFps = $('#ins-fps'); this.insZone = $('#ins-zone'); this.insPos = $('#ins-pos');

    this.bindInput();
  }

  setOverlay(on) {
    if (this.overlay) { this.scene.remove(this.overlay); this.overlay.geometry.dispose(); this.overlay = null; }
    if (on) { this.overlay = this.citadel.debugOverlay(); this.scene.add(this.overlay); }
  }

  refreshShield() {
    if (!this.titleShield) return;
    const states = wardStates(this.progress);
    this.titleShield.update(states, this.zone);
    this.miniShield.update(states, this.zone);
  }

  cycleClass(direction) {
    const i = CLASS_IDS.indexOf(this.classId);
    this.selectClass(CLASS_IDS[(i + direction + CLASS_IDS.length) % CLASS_IDS.length]);
    $(`.oath-card[data-class="${this.classId}"]`)?.focus();
  }

  resetPad() {
    if (!this.mouseHeld.l && (this.pad?.attack || this.pad?.edges?.lmbReleased || this.padEdges.lmbReleased)) {
      this.knight.cancelAttackInput();
    }
    this.pad = null;
    this.padEdges = {};
  }

  pollGamepad() {
    if (this.blurred || document.hidden) return;
    let pads;
    try { pads = navigator.getGamepads?.(); } catch { /* Gamepad access can be denied. */ }
    const p = readGamepad(pads, this.pad);
    if (this.pad && this.pad.index !== p?.index) this.resetPad();
    this.pad = p;
    if (!p) { this.hud.setGamepad(false); return; }
    if (p.waiting || p.active) this.hud.setGamepad(true);
    if (p.waiting || (!p.active && !p.edges.lmbReleased)) return;

    if (this.guide.active) {
      if (p.back) this.guide.close();
      else if (p.confirm || p.direction > 0) this.guide.nextBtn.click();
      else if (p.direction < 0) this.guide.back();
    } else if (this.help.isOpen) {
      if (p.guide || p.back) this.help.close();
      else if (p.direction) this.help.dialog.scrollBy(0, p.direction * 180);
    } else if (this.pauseDlg.open) {
      const items = [...this.pauseDlg.querySelectorAll('[data-pause]')];
      const i = items.indexOf(document.activeElement);
      if (p.pause || p.back) this.pauseDlg.close();
      else if (p.direction) items[(i + p.direction + items.length) % items.length].focus();
      else if (p.confirm) items[i]?.click();
    } else if (p.guide) {
      this.help.open();
      this.help.dialog.scrollTop = 0;
    } else if (this.mode === 'title') {
      if (p.confirm) this.goSelect();
    } else if (this.mode === 'select') {
      if (p.back) $('#select-back').click();
      else if (p.direction) this.cycleClass(p.direction);
      else if (p.confirm) this.startGame();
    } else if (this.mode === 'victory') {
      if (p.confirm) $('#again-btn').click();
    } else if (this.mode === 'playing' && !this.paused) {
      if (p.pause) this.openPause();
      // A short tap may span two frames without a physics tick (hit-stop).
      else Object.assign(this.padEdges, p.edges);
    }
  }

  bindInput() {
    const canvas = $('#scene');
    const gameKey = (code) => ['KeyF', 'ShiftLeft', 'ShiftRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyE', 'KeyR', 'KeyQ', 'KeyJ', 'KeyK', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(code);
    window.addEventListener('keydown', (e) => {
      this.hud.setGamepad(false);
      if (e.key === '?') { e.preventDefault(); this.help.toggle(); return; }
      if (this.mode === 'select' && !this.help.isOpen) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); this.cycleClass(1); }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); this.cycleClass(-1); }
        if (e.key === 'Enter' && !e.target.closest?.('#select-back')) { e.preventDefault(); this.startGame(); }
        if (e.key === 'Escape') { e.preventDefault(); $('#select-back').click(); }
        return;
      }
      if (e.key === 'Escape') {
        if (this.help.isOpen || this.pauseDlg.open || this.guide.active) return;
        if (this.mode === 'playing') { e.preventDefault(); this.openPause(); }
        return;
      }
      if (this.mode !== 'playing' || this.paused) return;
      if (gameKey(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      const E = this.edges;
      if (e.code === 'Space') E.dodgePressed = true;
      if (e.code === 'KeyE') E.interactPressed = true;
      if (e.code === 'KeyR') E.healPressed = true;
      if (e.code === 'KeyQ') E.lockPressed = true;
      if (e.code === 'KeyF') E.specialPressed = true;
      if (e.code === 'KeyJ') { E.lmbPressed = true; this.mouseHeld.l = true; }
      if (e.code === 'KeyK') { E.rmbPressed = true; }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyJ') { this.edges.lmbReleased = true; this.mouseHeld.l = false; }
    });
    window.addEventListener('gamepaddisconnected', (e) => {
      if (e.gamepad.index === this.pad?.index) this.resetPad();
    });
    window.addEventListener('blur', () => {
      this.blurred = true;
      this.keys.clear(); this.mouseHeld.l = this.mouseHeld.r = false;
      this.edges = this.freshEdges();
      this.resetPad();
      this.knight.cancelAttackInput();
    });
    window.addEventListener('focus', () => { this.blurred = false; });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { this.resetPad(); this.openPause(); }
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
      this.hud.setGamepad(false);
      if (this.mode !== 'playing' || this.paused) return;
      if (!document.pointerLockElement && !this.lockUnavailable) {
        const p = canvas.requestPointerLock?.();
        if (p && p.catch) p.catch(() => { this.lockUnavailable = true; });
        if (e.button === 0) return; // the capturing click does not swing
      }
      if (e.button === 0) { this.edges.lmbPressed = true; this.mouseHeld.l = true; }
      if (e.button === 2) { this.edges.rmbPressed = true; this.mouseHeld.r = true; }
      if (e.button === 1) { e.preventDefault(); this.edges.lockPressed = true; }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0 && this.mouseHeld.l) { this.edges.lmbReleased = true; this.mouseHeld.l = false; }
      if (e.button === 2) this.mouseHeld.r = false;
    });
    document.addEventListener('pointerlockerror', () => { this.lockUnavailable = true; });
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement) this.wasLocked = true;
      else if (this.wasLocked && this.mode === 'playing' && !this.paused && !this.guide.active && !this.help.isOpen) { this.wasLocked = false; this.openPause(); }
    });
    window.addEventListener('mousemove', (e) => {
      if (this.mode !== 'playing' || this.paused || !document.pointerLockElement) return;
      this.hud.setGamepad(false);
      this.camCtl.addMouse(e.movementX, e.movementY, !!this.lockTarget);
    });
  }

  collectInput() {
    const K = this.keys, p = this.pad;
    const inp = {
      x: (p?.x || 0) + (K.has('KeyD') ? 1 : 0) - (K.has('KeyA') ? 1 : 0),
      y: (p?.y || 0) + (K.has('KeyW') ? 1 : 0) - (K.has('KeyS') ? 1 : 0),
      ...this.edges, ...this.padEdges,
      rmbHeld: this.mouseHeld.r || K.has('KeyK') || !!p?.guard,
      lmbHeld: this.mouseHeld.l || !!p?.attack,
      sprint: K.has('ShiftLeft') || K.has('ShiftRight') || !!p?.sprint,
    };
    // Releasing one device must not fire a charge still held on the other.
    if ((this.mouseHeld.l && this.padEdges.lmbReleased) || p?.attack) inp.lmbReleased = false;
    this.padEdges = {};
    if (this.autopilot) this.drive(inp);
    this.edges = this.freshEdges();
    return inp;
  }

  drive(inp) {
    const ap = this.autopilot;
    const k = this.knight;
    const p = ap.points[ap.i];
    if (!p) { ap.done = true; this.autopilot = null; return; }
    const dx = p.x - k.pos.x, dz = p.z - k.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.55) { ap.i++; ap.stuckT = 0; ap.best = Infinity; return; }
    if (d < ap.best - 0.05) { ap.best = d; ap.stuckT = 0; } else ap.stuckT += STEP;
    if (ap.stuckT > 2.5) { ap.stuck = true; this.autopilot = null; return; }
    const yaw = this.camCtl.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
    const nx = dx / d, nz = dz / d;
    inp.y = nx * fx + nz * fz;
    inp.x = nx * -fz + nz * fx;
    Object.assign(inp, ap.extra || {});
  }

  allTargets() {
    const t = this.enemies;
    const b = this.boss;
    if (b && !b.dead && b.state !== 'dormant') return [...t, b];
    return t;
  }

  findLockTarget() {
    const k = this.knight;
    const yaw = this.camCtl.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
    let best = null, score = Infinity;
    for (const e of this.allTargets()) {
      if (!e.alive) continue;
      const dx = e.pos.x - k.pos.x, dz = e.pos.z - k.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 20 || Math.abs(e.pos.y - k.pos.y) > 4) continue;
      const dot = d > 0.01 ? (dx * fx + dz * fz) / d : 1;
      if (dot < 0.15) continue;
      const s = d * (2.2 - dot);
      if (s < score) { score = s; best = e; }
    }
    return best;
  }

  // ================================================================ simulation
  simulate(dt) {
    const k = this.knight;
    this.time += dt;
    this.playTime += dt;
    const inp = this.collectInput();
    // Lock-on.
    if (inp.lockPressed) {
      if (this.lockTarget) this.lockTarget = null;
      else { this.lockTarget = this.findLockTarget(); if (this.lockTarget) this.audio.lockOn(); }
    }
    const lt = this.lockTarget;
    if (lt && (!lt.alive || lt.distTo(k.pos) > 24)) this.lockTarget = null;

    const kc = this.kctx;
    kc.camYaw = this.camCtl.yaw;
    kc.target = this.lockTarget;
    kc.enemies = this.allTargets();
    kc.time = this.time;
    const ec = this.ectx;
    ec.time = this.time;
    ec.wind.copy(this.storm.wind).multiplyScalar(this.citadel.outdoorAt(k.pos) * 0.8 + 0.2);
    ec.enemies = kc.enemies;

    // Interaction prompt and use.
    let best = null, bd = Infinity;
    if (k.alive) {
      for (const it of this.interactables) {
        const dy = Math.abs(it.pos.y - k.pos.y);
        if (dy > it.dy + 0.6) continue;
        const d = Math.hypot(it.pos.x - k.pos.x, it.pos.z - k.pos.z);
        if (d < it.radius && d < bd && it.available()) { best = it; bd = d; }
      }
    }
    this.promptItem = best;
    if (inp.interactPressed && best && k.state === 'move') {
      if (best.anim) k.beginInteract(() => best.use());
      else best.use();
    }

    k.update(dt, inp, kc);
    k.animate(dt, kc);
    k.hitTest(kc);
    k.updateCloak(dt, ec.wind, this.storm.gust);

    for (const e of this.enemies) {
      if (e.dead && e.root.visible === false) continue;
      if (!e.aggro && e.distTo(k.pos) > 40) continue;
      e.update(dt, ec);
    }
    const b = this.boss;
    if (b && (b.state !== 'dormant' || this.zone === 'sanctum') && b.root.visible) b.update(dt, ec);

    // Keep bodies apart.
    // An Ember Step passes through bodies.
    const bodies = k.dashing ? this.enemies.filter((e) => e.alive) : [k, ...this.enemies.filter((e) => e.alive)];
    if (b && b.alive && b.state !== 'dormant') bodies.push(b);
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
      const A = bodies[i], B = bodies[j];
      if (Math.abs(A.pos.y - B.pos.y) > 2) continue;
      const dx = B.pos.x - A.pos.x, dz = B.pos.z - A.pos.z;
      const d = Math.hypot(dx, dz), min = A.radius + B.radius;
      if (d < min && d > 1e-4) {
        const push = (min - d) / d;
        const wa = A === b ? 0.1 : B === b ? 0.9 : 0.5;
        A.pos.x -= dx * push * wa; A.pos.z -= dz * push * wa;
        B.pos.x += dx * push * (1 - wa); B.pos.z += dz * push * (1 - wa);
      }
    }
    for (const body of bodies) this.world.resolve(body.pos, body.radius, body.height ?? 1.8, 1);

    this.projectiles.update(dt, ec);
    this.shockwaves.update(dt, ec);
    this.citadel.update(dt, this.time);
    this.fx.glow.update(dt, this.scene.fog.density);
    this.fx.dust.update(dt, this.scene.fog.density);
    this.debris.update(dt);
    this.gearDebris.update(dt);
    this.glints.update(dt);
    this.rings.update(dt, this.camera);
    this.cracks.update(dt);
    for (let i = this.timers.length - 1; i >= 0; i--) { const t = this.timers[i]; t.t -= dt; if (t.t <= 0) { this.timers.splice(i, 1); t.fn(); } }

    // Ward tracking.
    const z = this.citadel.zoneAt(k.pos);
    if (z !== this.zone) {
      const first = !this.progress.visited.has(z) || this.zone === null;
      this.zone = z;
      this.progress.visited.add(z);
      if (first || this.zone !== this.lastBannerZone) this.hud.showBanner(WARD_ORDINAL[z], WARD_NAME[z]);
      this.lastBannerZone = z;
      this.refreshShield();
    }
    // Boss threshold.
    if (z === 'sanctum' && b.state === 'dormant' && !this.progress.flags.bossDefeated && k.alive) {
      if (Math.hypot(k.pos.x - SANCTUM.cx, k.pos.z - SANCTUM.cz) < this.citadel.sanctum.threshold) this.startBoss();
    }
    // Falling out of the world (should not happen; recover gracefully).
    if (k.pos.y < -30) { k.hp.value = 0; k.die(); }
    // Death and victory sequencing.
    if (!k.alive) {
      if (this.deathT === null) { this.deathT = 0; this.audio.death(); this.audio.setMusic('none'); this.lockTarget = null; }
      this.deathT += dt;
      if (this.deathT > 1.5 && $('#death').hidden) {
        const sh = this.citadel.shrines.find((s) => s.id === this.progress.checkpoint);
        $('#death-shrine').textContent = sh ? sh.name : 'Shrine of the Ramparts';
        $('#death').hidden = false;
      }
      if (this.deathT > 4.6) this.respawn();
    }
    if (this.victoryT !== null && this.mode === 'playing') {
      this.victoryT += dt;
      if (this.victoryT > 4.2) { this.victoryT = null; this.showVictory(); }
    }
  }

  // ================================================================ frame
  frame(now) {
    const realDt = Math.min(0.1, (now - this.last) / 1000 || 0);
    this.last = now;
    this.pollGamepad();
    if (this.mode === 'playing' && !this.paused) {
      let scale = this.timeScale;
      if (this.slowmo) { this.slowmo.t -= realDt; scale *= this.slowmo.scale; if (this.slowmo.t <= 0) this.slowmo = null; }
      if (this.hitstop > 0) { this.hitstop -= realDt; scale = 0; }
      const step = STEP * Math.min(1, Math.max(0.2, scale));
      this.acc += realDt * scale;
      let n = 0;
      while (this.acc >= step && n < MAX_STEPS) { this.simulate(step); this.acc -= step; n++; }
      if (n === MAX_STEPS) this.acc = 0;
    }
    const playing = this.mode === 'playing';
    const k = this.knight;
    this.camCtl.lungeFov = playing ? k.lungeNow : 0;
    if (this.mode === 'select') this.updatePreview(realDt);
    else this.camCtl.update(realDt, k, playing ? this.lockTarget : null);
    if (playing && !this.paused) {
      const r = (this.pad?.lookX || 0) + (this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('ArrowLeft') ? 1 : 0);
      const u = (this.pad?.lookY || 0) + (this.keys.has('ArrowDown') ? 1 : 0) - (this.keys.has('ArrowUp') ? 1 : 0);
      if (r || u) this.camCtl.addMouse(r * realDt * 900, u * realDt * 500, !!this.lockTarget);
    }

    // Environment.
    const camPos = this.camera.position;
    const zone = playing ? this.citadel.zoneAt(k.pos) : 'battlements';
    const outdoorCam = this.citadel.outdoorAt(camPos);
    this.storm.outdoor += (outdoorCam - this.storm.outdoor) * Math.min(1, realDt * 3);
    const envDt = playing && this.paused ? 0 : realDt;
    this.storm.update(envDt, camPos, playing ? k.pos : this.citadel.sanctum.bossSpawn);
    const fog = FOG[zone];
    const f = this.scene.fog;
    f.color.lerp(this.boss?.phase === 2 && zone === 'sanctum' ? _tmpColor.set(0x120a18) : fog.color, Math.min(1, realDt * 2));
    f.density += ((playing ? fog.density : 0.012) - f.density) * Math.min(1, realDt * 2);
    this.scene.background.copy(f.color);
    const t = playing ? this.time : now / 1000;
    if (!playing) this.citadel.update(realDt, t);
    this.flames.update(t, f.density);
    this.lights.update(realDt, playing ? k.pos : camPos, t);
    this.playerLight.position.set(k.pos.x + k.facing.x * 0.5, k.pos.y + 3.1, k.pos.z + k.facing.z * 0.5);
    this.playerLight.intensity = playing ? 7 : 0;
    this.citadel.water.update(t, camPos, this.lights, f);
    this.citadel.beamMat.uniforms.uFlash.value = this.storm.flash;

    // Audio environment.
    if (this.audio.ready) {
      let nearFire = 0;
      for (const l of this.lights.lights) if (l.intensity > 2) nearFire += Math.max(0, 1 - l.position.distanceTo(k.pos) / 7);
      this.audio.tick(realDt, { gust: this.storm.gust, outdoor: playing ? this.citadel.outdoorAt(k.pos) : 1, crypt: zone === 'crypt' ? 1 : 0, nearFire: Math.min(1.5, nearFire), time: t });
    }

    // Ribbon fade.
    for (const r of this.ribbons) r.update(this.time);

    // HUD.
    if (playing) this.updateHud(realDt);
    this.renderer.render(this.scene, this.camera);

    // Inspector readouts.
    this.frames++; this.fpsT += realDt;
    if (this.fpsT >= 0.5) {
      this.fps = Math.round(this.frames / this.fpsT); this.frames = 0; this.fpsT = 0;
      if (playing && !$('#inspector-panel').hidden) {
        this.insFps.textContent = `${this.fps} fps`;
        this.insZone.textContent = WARD_NAME[zone];
        this.insPos.textContent = `${k.pos.x.toFixed(1)}, ${k.pos.y.toFixed(1)}, ${k.pos.z.toFixed(1)}`;
      }
    }
  }

  updateHud(dt) {
    const k = this.knight, h = this.hud;
    h.vitals(k);
    h.setSpecial(k.specialReady);
    h.objectives(this.progress.objectives());
    const it = this.promptItem;
    h.setPrompt(it && k.state === 'move' ? it.prompt() : null);
    const b = this.boss;
    h.setBoss(b && b.state !== 'dormant' && !(b.dead && b.stateT > 2) ? b : null);
    const t = this.lockTarget;
    if (t) {
      _proj.set(t.pos.x, t.pos.y + (t.lockHeight ?? 1.4), t.pos.z).project(this.camera);
      if (_proj.z < 1) h.setTarget(t, (_proj.x * 0.5 + 0.5) * innerWidth, (-_proj.y * 0.5 + 0.5) * innerHeight);
      else h.setTarget(null);
    } else h.setTarget(null);
    h.setCrit(this.findRiposte(k) ? 'Critical strike' : k.riposteWindow > 0 && k.riposteTarget?.alive ? 'Riposte' : null);
    h.setLockHint(!h.gamepad && !document.pointerLockElement && !this.lockUnavailable && !this.paused);
    h.update(dt, k.hp.ratio < 0.3 && k.alive);
  }

  // ================================================================ test & inspector API
  debugApi() {
    const g = this;
    return {
      state: () => ({
        mode: g.mode, cls: g.knight.classId, hpMax: g.knight.hp.max, paused: g.paused, pauseReasons: [...g.pauseReasons], zone: g.zone, pos: g.knight.pos.toArray(), hp: g.knight.hp.value, flasks: g.knight.flasks,
        stamina: g.knight.stamina.value, oath: g.knight.oath.value, knightState: g.knight.state,
        flags: { ...g.progress.flags }, checkpoint: g.progress.checkpoint,
        portcullisLift: g.citadel.portcullis.lift, portcullisOpen: g.citadel.portcullis.open,
        boss: g.boss ? { state: g.boss.state, hp: g.boss.hp.value, phase: g.boss.phase, dead: g.boss.dead } : null,
        enemies: g.enemies.map((e) => ({ kind: e.kind, state: e.state, alive: e.alive, hp: e.hp.value, posture: e.posture.value, pos: e.pos.toArray(), t: e.stateT, windup: e.attack ? e.attack.windup : null })),
        action: g.knight.action ? g.knight.action.name : null, charge: g.knight.charge, riposteWindow: g.knight.riposteWindow,
        stats: { ...g.knight.stats, kills: g.kills }, runeOrder: g.runeOrder.slice(), fps: g.fps,
        prompt: g.promptItem ? g.promptItem.prompt() : null,
      }),
      start: (cls) => { if (cls) g.selectClass(cls, false); g.startGame(); },
      select: () => g.goSelect(),
      setClass: (cls) => g.selectClass(cls, false),
      warp: (z) => g.warp(z),
      teleport: (x, y, z, yaw) => { g.knight.teleport(new THREE.Vector3(x, y, z), yaw); g.camCtl.snapBehind(yaw ?? g.knight.yaw); },
      advance: (seconds) => { const n = Math.round(seconds / STEP); for (let i = 0; i < n; i++) g.simulate(STEP); return n; },
      press: (name) => { if (name in g.edges) g.edges[name] = true; },
      walk: (points, maxSeconds = 30, extra = null) => {
        g.autopilot = { points: points.map((p) => new THREE.Vector3(p[0], 0, p[1])), i: 0, stuckT: 0, best: Infinity, extra };
        const ap = g.autopilot;
        const n = Math.round(maxSeconds / STEP);
        for (let i = 0; i < n && g.autopilot; i++) g.simulate(STEP);
        const res = { reached: !!ap.done, stuck: !!ap.stuck, index: ap.i, pos: g.knight.pos.toArray() };
        g.autopilot = null;
        return res;
      },
      ground: (x, z, y) => g.world.groundHeight(x, z, y),
      god: (on = true) => { g.god = on; },
      clearEnemies: () => { for (const e of g.enemies) e.dispose(); g.enemies = []; },
      damageBoss: (n) => { const b = g.boss; if (b.state === 'dormant') g.startBoss(); b.state = 'chase'; return b.takeHit({ damage: n, posture: 0 }, g.ectx); },
      timeScale: (v) => { g.timeScale = v; },
      // Held inputs for tests: { lmb, rmb, keys: ['KeyW', 'ShiftLeft', ...] } replaces what is held.
      hold: ({ lmb = false, rmb = false, keys = [] } = {}) => { g.mouseHeld.l = lmb; g.mouseHeld.r = rmb; g.keys = new Set(keys); },
      act: (name, charge = 0) => g.knight.startAction(name, { charge }),
      // Freeze the run cycle at a phase for review: amp 1 = run, sprint widens the stride.
      gait: (phase, amp = 1, sprint = false, side = 0) => {
        const k = g.knight;
        k.setState('move'); k.action = null; k.guarding = false; k.sprinting = sprint;
        k.locoAmp = amp; k.moveFwd = side ? 0 : 1; k.moveSide = side; k.walkPhase = phase;
        k.animate(1, g.kctx); k.updateCloak(1 / 60, g.storm.wind, 0);
        g.paused = true; g.pauseReasons.add('pose');
      },
      respawnEnemies: () => g.spawnEnemies(),
      _game: g,
      // Freeze the knight at a move and normalised time (for pose review and screenshots).
      pose: (name, u, guard = false) => {
        const k = g.knight;
        k.setState('move'); k.action = null; k.stamina.fill();
        if (name === 'guard') { k.guarding = true; for (let i = 0; i < 40; i++) { k.animate(1 / 60, g.kctx); } g.paused = true; g.pauseReasons.add('pose'); return; }
        k.guarding = guard;
        for (let i = 0; i < 30; i++) k.animate(1 / 60, g.kctx);
        k.startAction(name, { charge: 1 });
        k.stateT = u * k.action.move.dur;
        k.animate(0, g.kctx);
        g.paused = true; g.pauseReasons.add('pose');
      },
      camera: (yaw, pitch, dist) => { g.camCtl.yaw = yaw; if (pitch !== undefined) g.camCtl.pitch = pitch; if (dist !== undefined) { g.camCtl.dist = dist; g.camCtl.curDist = dist; } },
    };
  }

  fault(err) {
    console.error(err);
    $('#loading').hidden = true;
    $('#fault').hidden = false;
    $('#fault-msg').textContent = err?.message || String(err);
  }
}

const _tmpColor = new THREE.Color();
const _orGlint = new THREE.Color(1.0, 0.72, 0.28);
const game = new Game();
game.boot().catch((err) => game.fault(err));
