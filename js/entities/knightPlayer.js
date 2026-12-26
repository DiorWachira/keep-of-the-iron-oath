// The player hero. One controller drives every class: the class module
// (js/entities/classes/*) supplies the look, poses and timelines; core/classes.js
// supplies stats, dodge, deflect window and the moveset.
//
// Motion: every move is a keyframed timeline in four phases (core/moves.js). Joints sample it
// with a kinetic-chain lag (hips → spine → chest → weapon arm). Root-motion lunges respect
// walls; each weapon's swept segment (or the body, for charges and dashes) is tested against
// enemy capsules every step. Locomotion is a procedural run cycle: stride-locked phase, knee
// flexion on the swing leg, pelvis/shoulder counter-rotation, vertical bob, lean and strafing.
import * as THREE from 'three';
import { VerletCloth } from '../core/verlet.js';
import { Stamina, Gauge, PARRY_COOLDOWN, segmentDistance } from '../core/combat.js';
import {
  phaseOf, canChain, canDodgeCancel, lungeSpeed, attackStats,
  HEAVY_HOLD, CHARGE_FULL, CHARGE_MAX, RIPOSTE_WINDOW, RISING_WINDOW,
} from '../core/moves.js';
import { getClass, SPECIAL_COST } from '../core/classes.js';
import { EASE, FIELDS, LAGS, LAG, lerpPose, sampleTimeline, makeKit, buildSkeleton } from './rig.js';
import knight from './classes/knight.js';
import vanguard from './classes/vanguard.js';
import duelist from './classes/duelist.js';

export const CLASS_ANIM = { knight, vanguard, duelist };

const RADIUS = 0.42;
const HEIGHT = 1.85;
const CHARGE_WALK = 1.1;
const BACKSTEP_TIME = 0.42;
const HEAL_AMOUNT = 45;
const GRAVITY = 26;

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _pin = new THREE.Vector3();
const _base = new THREE.Vector3(), _tip = new THREE.Vector3(), _mid = new THREE.Vector3();
const A3 = () => [0, 0, 0];
const _p1 = A3(), _q1 = A3(), _p2 = A3(), _q2 = A3();

export class Knight {
  constructor(scene, mats, classId = 'knight') {
    this.scene = scene;
    this.mats = mats;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.vy = 0;
    this.yaw = 0;
    this.facing = new THREE.Vector3(0, 0, 1);
    this.radius = RADIUS;
    this.height = HEIGHT;
    this.oath = new Gauge(100, { value: 0 });
    this.maxFlasks = 3;
    this.flasks = 3;
    this.state = 'move';
    this.stateT = 0;
    this.action = null;
    this.queued = null;
    this.guarding = false;
    this.sprinting = false;
    this.sinceParry = Infinity;
    this.lastParryPress = -10;
    this.iframes = false;
    this.lmbDown = false;
    this.lmbT = 0;
    this.charge = 0;
    this.chargeGlinted = false;
    this.riposteWindow = 0;
    this.riposteTarget = null;
    this.sinceDodge = 10;
    this.grounded = true;
    this.surface = 'stone';
    this.walkPhase = 0;
    this.lastStepSign = 0;
    this.locoAmp = 0;
    this.moveFwd = 1;
    this.moveSide = 0;
    this.dodgeDir = new THREE.Vector3();
    this.hurtSide = 1;
    this.armorFlinch = 0;
    this.lift = 0;
    this.lungeNow = 0;
    this.flashBlade = 0;
    this.prevTips = [new THREE.Vector3(), new THREE.Vector3()];
    this.prevMids = [new THREE.Vector3(), new THREE.Vector3()];
    this.prevBases = [new THREE.Vector3(), new THREE.Vector3()];
    this.havePrev = false;
    this.stats = { parries: 0, deaths: 0, hits: 0 };
    this.setClass(classId);
  }

  // ================================================================ class
  setClass(id) {
    if (this.root) {
      this.scene.remove(this.root);
      this.root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    }
    if (this.cloak) { this.scene.remove(this.cloak); this.cloak.geometry.dispose(); }
    this.def = getClass(id);
    this.classId = this.def.id;
    this.anim = CLASS_ANIM[this.classId];
    const st = this.def.stats;
    const hpRatio = this.hp ? this.hp.ratio : 1;
    this.hp = new Gauge(st.hp, { value: st.hp * hpRatio });
    this.stamina = new Stamina(st.stamina);
    this.stamina.regen = st.staminaRegen;
    this.poses = this.anim.poses;
    this.cur = { ...this.poses.READY };
    this.target = { ...this.poses.READY };
    this.snap = { ...this.poses.READY };
    this.kit = makeKit();
    buildSkeleton(this, this.anim.skeleton);
    this.vials = [];
    this.vialMat = new THREE.MeshStandardMaterial({ color: 0x5a0c12, emissive: 0xb8323a, emissiveIntensity: 0.9, roughness: 0.2 });
    this.anim.build(this, this.mats, this.kit);
    this.scene.add(this.root);
    this.buildCloak(this.anim.cape);
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.root.updateMatrixWorld(true);
    this.state = 'move'; this.action = null; this.queued = null; this.charge = 0;
  }

  /** Compatibility for systems that think in one sword. */
  get bladeTip() { return this.blades[0].tip; }
  get prevTip() { return this.prevTips[0]; }
  get dashing() { return this.state === 'action' && !!this.action.move.dash && this.stateT / this.action.move.dur < this.action.move.b + 0.05; }

  // ---------------------------------------------------------------- shared mesh helpers
  addVials(parent, rx, rz) {
    for (let i = 0; i < 3; i++) {
      const a = 0.9 + i * 0.33;
      this.vials.push(this.kit.add(parent, new THREE.CapsuleGeometry(0.024, 0.055, 4, 8), this.vialMat, Math.cos(a) * rx, 0, Math.sin(a) * rz));
    }
  }

  gauntlet(hand, dark, plate, s = 1) {
    const { add } = this.kit;
    add(hand, new THREE.CylinderGeometry(0.075 * s, 0.058 * s, 0.07, 12, 1, true), dark, 0, 0.03, 0);
    add(hand, new THREE.BoxGeometry(0.085 * s, 0.085 * s, 0.09 * s), dark, 0, -0.04, 0.005);
    for (let k = 0; k < 3; k++) add(hand, new THREE.BoxGeometry(0.088 * s, 0.02, 0.095 * s), plate, 0, -0.085 - k * 0.022, 0.01 + k * 0.006);
  }

  /** Fullered, double-bevelled blade with a point, along -y. */
  bladeGeometry(w, l, point) {
    const t = 0.009, f = 0.004;
    const v = [
      -w, 0, 0, -w * 0.35, 0, t, 0, 0, f, w * 0.35, 0, t, w, 0, 0, w * 0.35, 0, -t, 0, 0, -f, -w * 0.35, 0, -t,
      -w * 0.72, -l, 0, -w * 0.25, -l, t, 0, -l, f, w * 0.25, -l, t, w * 0.72, -l, 0, w * 0.25, -l, -t, 0, -l, -f, -w * 0.25, -l, -t,
      0, -l - point, 0,
    ];
    const idx = [];
    for (let i = 0; i < 8; i++) { const a = i, b = (i + 1) % 8, c = i + 8, d = ((i + 1) % 8) + 8; idx.push(a, c, b, b, c, d); }
    for (let i = 0; i < 8; i++) idx.push(8 + i, 16, 8 + ((i + 1) % 8));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  /** Legs: mail or leather, cuisses, poleyns, greaves, sabatons or boots, optional tassets. */
  legs(outer, dark, mail, { tassets = true, heavy = false, light = false } = {}) {
    const { add, G, shell, ring } = this.kit;
    const w = heavy ? 1.15 : light ? 0.9 : 1;
    for (const [th, kn, s] of [[this.thL, this.knL, 1], [this.thR, this.knR, -1]]) {
      add(th, ring(0.088 * w, 0.075 * w, 0.42, false), light ? outer : mail, 0, -0.21, 0);
      if (!light) add(th, new THREE.CylinderGeometry(0.094 * w, 0.08 * w, 0.36, 14, 1, true, -Math.PI * 0.62, Math.PI * 1.24), outer, 0, -0.2, 0.004);
      if (tassets) add(th, new THREE.CylinderGeometry(0.15 * w, 0.12 * w, 0.17, 12, 1, true, -Math.PI * 0.45, Math.PI * 0.9), dark, 0.02 * s, -0.02, 0, 0.12, 0, 0);
      add(kn, shell(0.07 * w, 0, Math.PI * 0.75), light ? dark : outer, 0, 0, 0.03, Math.PI / 2, 0, 0);
      if (!light) add(kn, new THREE.CylinderGeometry(0.065 * w, 0.065 * w, 0.012, 14), dark, 0.06 * s, 0, 0.02, 0, 0, Math.PI / 2);
      add(kn, new THREE.CylinderGeometry(0.074 * w, 0.058 * w, 0.4, 14), outer, 0, -0.21, 0);
      if (light) for (let k = 0; k < 4; k++) add(kn, new THREE.TorusGeometry(0.068 - k * 0.003, 0.006, 4, 12), dark, 0, -0.08 - k * 0.08, 0, Math.PI / 2);
      else for (let k = 0; k < 3; k++) add(kn, new THREE.BoxGeometry(0.1 * w, 0.035, (0.12 - k * 0.012) * w), k === 2 ? dark : outer, 0, -0.43 - k * 0.012, 0.04 + k * 0.04, 0.25 * k, 0, 0);
      add(kn, new THREE.BoxGeometry(0.1 * w, 0.05, 0.2 * w), dark, 0, -0.455, 0.02);
    }
    void G;
  }

  buildCloak(cfg) {
    const C = cfg.cols, R = cfg.rows;
    this.capeCfg = cfg;
    this.cloth = new VerletCloth(C, R, cfg.spacing);
    for (let i = 0; i < C; i++) this.cloth.pinned[i] = 1;
    const g = new THREE.BufferGeometry();
    this.clothPos = new THREE.BufferAttribute(this.cloth.pos, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.clothPos);
    const uv = [];
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) uv.push(c / (C - 1), 1 - r / (R - 1));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const idx = [];
    for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) { const a = r * C + c; idx.push(a, a + C, a + 1, a + 1, a + C, a + C + 1); }
    g.setIndex(idx);
    g.computeVertexNormals();
    const tex = this.capeTexture;
    this.cloak = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, color: cfg.color, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95 }));
    this.cloak.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
    this.cloak.castShadow = true;
    this.cloak.frustumCulled = false;
    this.scene.add(this.cloak);
    this.clothReady = false;
  }

  // ================================================================ state
  spawn(p, yaw) {
    this.pos.copy(p); this.vel.set(0, 0, 0); this.vy = 0; this.yaw = yaw;
    this.hp.fill(); this.stamina.fill(); this.flasks = this.maxFlasks;
    this.setState('move');
    this.action = null; this.queued = null; this.guarding = false; this.sprinting = false;
    this.sinceParry = Infinity; this.iframes = false; this.lmbDown = false; this.charge = 0;
    this.riposteWindow = 0; this.riposteTarget = null; this.locoAmp = 0;
    this.body.rotation.set(0, 0, 0);
    this.root.position.copy(this.pos); this.root.rotation.y = this.yaw;
    this.root.updateMatrixWorld(true);
    this.clothReady = false;
  }

  get alive() { return this.state !== 'dead'; }
  get busy() { return this.state !== 'move'; }
  get attack() { return this.state === 'action' && this.action.move.kind === 'attack' ? this.action.move : null; }
  get specialReady() { return this.oath.value >= SPECIAL_COST; }

  setState(s) { this.state = s; this.stateT = 0; }

  inRecovery() { return this.state === 'action' && canDodgeCancel(this.action.move, this.stateT); }

  startAction(name, opts = {}) {
    const move = this.def.moves[name];
    if (!move) return false;
    if (move.stamina > 0 && !this.stamina.spend(move.stamina)) return false;
    this.snap = { ...this.cur };
    const stats = attackStats(move, opts.charge || 0);
    this.action = { name, move, stats, charge: opts.charge || 0, target: opts.target || null, hitSet: new Set(), fired: false, swung: false, impacted: false };
    this.setState('action');
    this.queued = null;
    this.havePrev = false;
    if (move.flame) this.flashBlade = 1;
    if (name === 'parry') {
      if (this.ctxTime - this.lastParryPress >= PARRY_COOLDOWN) this.sinceParry = 0;
      this.lastParryPress = this.ctxTime;
    }
    return true;
  }

  /** Result of an incoming strike, already resolved by the combat rules. */
  receive(res, from, attacker) {
    if (!this.alive) return;
    const away = _v.set(this.pos.x - from.x, 0, this.pos.z - from.z);
    if (away.lengthSq() < 1e-6) away.set(-this.facing.x, 0, -this.facing.z);
    away.normalize();
    this.hurtSide = Math.sign(this.facing.x * -away.z + this.facing.z * away.x) || 1;
    // Hyper-armour: armoured swings shrug off the hit and keep going.
    const armored = this.def.hyperArmor && this.state === 'action' && this.action.move.armor && this.stateT / this.action.move.dur < this.action.move.b;
    switch (res.result) {
      case 'parried':
        this.stats.parries++;
        this.oath.add(22);
        this.riposteWindow = RIPOSTE_WINDOW;
        this.riposteTarget = attacker && attacker.alive !== undefined ? attacker : null;
        this.vel.addScaledVector(away, 1.2);
        break;
      case 'blocked':
        this.stamina.sub(res.stamina);
        if (res.damage) this.hp.sub(res.damage);
        this.setState('blockstun'); this.action = null;
        this.vel.addScaledVector(away, 3.2);
        break;
      case 'guardbreak':
        this.stamina.value = 0;
        this.hp.sub(res.damage);
        this.setState('guardbreak'); this.action = null;
        this.vel.addScaledVector(away, 4.5);
        break;
      case 'hit':
        if (armored) { this.hp.sub(res.damage * this.def.hyperArmor); this.armorFlinch = 0.25; break; }
        this.hp.sub(res.damage);
        this.setState('hurt'); this.action = null; this.charge = 0;
        this.vel.addScaledVector(away, 5.5);
        break;
      default: break;
    }
    if (this.hp.value <= 0 && this.state !== 'dead') this.die();
  }

  die() {
    this.setState('dead');
    this.stats.deaths++;
    this.guarding = false; this.iframes = false; this.action = null; this.charge = 0;
  }

  beginInteract(cb) {
    if (this.state !== 'move') return false;
    this.startAction('kindle');
    this.action.cb = cb;
    this.vel.set(0, 0, 0);
    return true;
  }

  // ================================================================ update
  update(dt, input, ctx) {
    this.ctxTime = ctx.time;
    this.stateT += dt;
    this.sinceParry += dt;
    this.sinceDodge += dt;
    this.armorFlinch = Math.max(0, this.armorFlinch - dt);
    this.riposteWindow = Math.max(0, this.riposteWindow - dt);
    const st = this.def.stats, dg = this.def.dodge;
    const camYaw = ctx.camYaw;
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    let mx = -fz * input.x + fx * input.y;
    let mz = fx * input.x + fz * input.y;
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    const moving = ml > 0.1;
    const target = ctx.target;

    this.sprinting = this.alive && this.state === 'move' && input.sprint && moving && !input.rmbHeld && this.stamina.canAct();
    if (this.sprinting) this.stamina.sub(13 * dt);
    const busyRegen = this.state === 'dodge' || this.state === 'backstep' || (this.state === 'action' && this.action.move.kind === 'attack') || this.sprinting;
    this.stamina.update(dt, input.rmbHeld && this.state === 'move' ? 0.35 : busyRegen ? 0 : 1);

    if (this.alive) this.handleInput(input, ctx, moving, mx, mz, dt);

    this.guarding = this.alive && input.rmbHeld && (this.state === 'move' || this.state === 'blockstun' || (this.state === 'action' && this.action.name === 'parry'));
    const dashI = this.state === 'action' && this.action.move.dash && this.stateT / this.action.move.dur > this.action.move.a * 0.5 && this.stateT / this.action.move.dur < this.action.move.b + 0.05;
    this.iframes = (this.state === 'dodge' && this.stateT >= dg.iStart && this.stateT <= dg.iEnd) || (this.state === 'backstep' && this.stateT >= 0.04 && this.stateT <= 0.24) || dashI;

    let speed = 0, wantYaw = null, rate = 12;
    const lockYaw = target ? Math.atan2(target.pos.x - this.pos.x, target.pos.z - this.pos.z) : null;
    this.lungeNow = 0;
    switch (this.state) {
      case 'move': {
        speed = this.guarding ? st.guardWalk : this.sprinting ? st.sprint : st.run;
        if (lockYaw !== null && !this.sprinting) wantYaw = lockYaw;
        else if (moving) wantYaw = Math.atan2(mx, mz);
        break;
      }
      case 'charge': {
        speed = CHARGE_WALK;
        wantYaw = lockYaw ?? (moving ? Math.atan2(mx, mz) : null);
        this.charge = Math.min(1, this.stateT / CHARGE_FULL);
        if (this.charge >= 1 && !this.chargeGlinted) { this.chargeGlinted = true; ctx.onChargeFull?.(this); }
        if (this.stateT >= CHARGE_MAX) this.releaseCharge();
        break;
      }
      case 'action': this.runAction(dt, ctx, lockYaw, moving, mx, mz); wantYaw = this.actionYaw; rate = this.actionRate; break;
      case 'dodge': {
        const t = this.stateT / dg.time;
        const v = dg.speed * Math.pow(Math.max(0, 1 - t), 1.25) + 0.6;
        this.vel.set(this.dodgeDir.x * v, 0, this.dodgeDir.z * v);
        wantYaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z); rate = 30;
        if (this.stateT >= dg.time) { this.setState('move'); this.sinceDodge = 0; }
        break;
      }
      case 'backstep': {
        const t = this.stateT / BACKSTEP_TIME;
        const v = 8 * Math.pow(Math.max(0, 1 - t), 1.6);
        this.vel.set(-this.facing.x * v, 0, -this.facing.z * v);
        if (this.stateT >= BACKSTEP_TIME) { this.setState('move'); this.sinceDodge = 0; }
        break;
      }
      case 'blockstun': if (this.stateT >= 0.26) this.setState('move'); break;
      case 'hurt': if (this.stateT >= 0.45) this.setState('move'); break;
      case 'guardbreak': if (this.stateT >= 1.05) this.setState('move'); break;
      default: break;
    }

    if (wantYaw !== null) {
      const d = Math.atan2(Math.sin(wantYaw - this.yaw), Math.cos(wantYaw - this.yaw));
      this.yaw += d * Math.min(1, dt * rate);
    }
    this.facing.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));

    if (this.state !== 'dodge' && this.state !== 'backstep') {
      let tx = 0, tz = 0;
      if (this.state === 'action') { tx = this.facing.x * this.lungeNow; tz = this.facing.z * this.lungeNow; }
      else if (moving && speed > 0) { tx = mx * speed; tz = mz * speed; }
      // Heavier classes accelerate more slowly: weight you can feel.
      const accel = this.state === 'move' ? 12 * (st.run / 5) : this.state === 'action' ? 20 : 7;
      const k = Math.min(1, dt * accel);
      this.vel.x += (tx - this.vel.x) * k;
      this.vel.z += (tz - this.vel.z) * k;
    }

    const ox = this.pos.x, oz = this.pos.z;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    ctx.world.resolve(this.pos, RADIUS, HEIGHT);
    this.integrateVertical(dt, ctx.world);
    const dxm = this.pos.x - ox, dzm = this.pos.z - oz;
    this.planarSpeed = Math.hypot(dxm, dzm) / Math.max(dt, 1e-4);

    // Gait: amplitude and direction (relative to facing) ease in, so starts and stops are smooth.
    const locoTarget = (this.state === 'move' || this.state === 'charge') ? Math.min(1.5, this.planarSpeed / st.run) : 0;
    this.locoAmp += (locoTarget - this.locoAmp) * Math.min(1, dt * 7);
    if (this.planarSpeed > 0.3) {
      const nx = dxm / (this.planarSpeed * dt), nz = dzm / (this.planarSpeed * dt);
      const fwd = nx * this.facing.x + nz * this.facing.z;
      const side = nx * this.facing.z - nz * this.facing.x;
      this.moveFwd += (fwd - this.moveFwd) * Math.min(1, dt * 8);
      this.moveSide += (side - this.moveSide) * Math.min(1, dt * 8);
    }
    if (this.grounded && this.state === 'move' && this.planarSpeed > 0.4) {
      // Phase is locked to distance travelled: one stride ≈ 0.9 m walking, ~1.5 m sprinting.
      const strideLen = (0.85 + 0.45 * Math.min(1.4, this.locoAmp)) * this.anim.locomotion.stride;
      this.walkPhase += (this.planarSpeed * dt / strideLen) * Math.PI;
      const s = Math.sign(Math.sin(this.walkPhase));
      if (s !== this.lastStepSign) { this.lastStepSign = s; ctx.onFootstep?.(this, this.surface); }
    } else if (this.state === 'move') {
      this.walkPhase += (Math.round(this.walkPhase / Math.PI) * Math.PI - this.walkPhase) * Math.min(1, dt * 6);
    }
    this.flashBlade = Math.max(0, this.flashBlade - dt * 1.2);
  }

  handleInput(input, ctx, moving, mx, mz, dt) {
    const st = this.state;
    const canStart = st === 'move' || st === 'blockstun';
    const act = this.action;
    if (input.rmbPressed && (canStart || (st === 'action' && (act.name === 'parry' ? this.stateT > 0.2 : this.inRecovery())) || st === 'charge')) {
      this.charge = 0;
      this.startAction('parry');
      ctx.onDeflect?.(this);
    }
    const dg = this.def.dodge;
    if (input.dodgePressed && (canStart || this.inRecovery() || st === 'charge') && this.stamina.spend(moving ? dg.cost : dg.cost * 0.6)) {
      this.action = null; this.queued = null; this.charge = 0;
      if (moving) { this.dodgeDir.set(mx, 0, mz).normalize(); this.setState('dodge'); }
      else this.setState('backstep');
      ctx.onDodge?.(this);
      return;
    }
    const free = canStart || (st === 'action' && this.inRecovery()) || (st === 'action' && act.name === 'parry');
    if (input.specialPressed && (free || st === 'charge') && this.specialReady) {
      this.oath.value -= SPECIAL_COST;
      this.charge = 0;
      this.startAction(this.def.special.move);
      ctx.onSpecial?.(this);
      return;
    }
    if (input.lmbPressed) {
      const rip = this.riposteWindow > 0 && this.riposteTarget && this.riposteTarget.alive && this.riposteTarget.distTo?.(this.pos) < 3.8 ? this.riposteTarget : ctx.findRiposte?.(this);
      const lateRoll = (st === 'dodge' && this.stateT > dg.time * 0.55) || (st === 'backstep' && this.stateT > BACKSTEP_TIME * 0.5);
      if (rip && free) {
        this.riposteWindow = 0;
        if (this.startAction('riposte', { target: rip })) ctx.onRiposteStart?.(rip);
        this.lmbDown = false;
      } else if ((free && (this.sinceDodge < RISING_WINDOW || this.sprinting)) || lateRoll) {
        this.action = null;
        this.setState('move');
        this.startAction('rising');
        this.lmbDown = false;
      } else if (free && input.sprint) {
        this.startAction(this.def.quick.move, { charge: this.def.quick.charge });
        this.lmbDown = false;
      } else {
        this.lmbDown = true; this.lmbT = 0;
      }
    }
    if (this.lmbDown) {
      this.lmbT += dt;
      if (input.lmbHeld === false && !input.lmbReleased && this.lmbT > 0.03) input.lmbReleased = true;
      if (this.lmbT >= HEAVY_HOLD && (this.state === 'move' || this.inRecovery())) {
        this.lmbDown = false;
        this.action = null;
        this.setState('charge');
        this.charge = 0; this.chargeGlinted = false;
        this.snap = { ...this.cur };
        ctx.onChargeStart?.(this);
      }
    }
    if (input.lmbReleased) {
      if (this.state === 'charge') this.releaseCharge();
      else if (this.lmbDown) {
        this.lmbDown = false;
        if (this.state === 'move' || this.state === 'blockstun') this.startAction('light1');
        // A deflect on this same tick may have replaced the previous action.
        else if (this.attack) this.queued = this.attack.chain || 'light1';
      }
    }
    if (input.healPressed && this.state === 'move' && this.flasks > 0 && this.hp.value < this.hp.max) this.startAction('heal');
  }

  // Losing the input device is not a deliberate trigger release.
  cancelAttackInput() {
    this.lmbDown = false;
    if (this.state === 'charge') { this.charge = 0; this.setState('move'); }
  }

  releaseCharge() {
    const c = this.charge;
    this.charge = 0;
    this.setState('move');
    this.startAction('thrust', { charge: c });
  }

  runAction(dt, ctx, lockYaw, moving, mx, mz) {
    const a = this.action, m = a.move;
    const { phase, u } = phaseOf(m, this.stateT);
    this.actionYaw = null; this.actionRate = 14;
    const tgt = a.target || ctx.target;
    const tYaw = tgt ? Math.atan2(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z) : lockYaw;
    if (phase === 'anticipation') this.actionYaw = tYaw ?? (moving ? Math.atan2(mx, mz) : null);
    else if (phase === 'strike' && tYaw !== null && !m.dash) { this.actionYaw = tYaw; this.actionRate = 6; }
    let lunge = lungeSpeed(m, this.stateT, a.stats.lunge);
    if (tgt && tgt.pos && !m.dash) {
      const d = Math.hypot(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z) - (tgt.radius || 0.5);
      if (d < 0.9) lunge = 0;
    }
    this.lungeNow = lunge;
    if (m.dash && phase === 'strike') ctx.onDashTrail?.(this);
    this.lift = 0;
    if (m.leap) {
      const s = m.a * 0.8, e = m.b;
      if (u > s && u < e) this.lift = Math.sin(((u - s) / (e - s)) * Math.PI) * m.leap;
    }
    if (m.kind === 'attack' && phase === 'strike' && !a.swung) { a.swung = true; ctx.onSwing?.(this, a); }
    if (m.slam && u >= m.b && !a.impacted) { a.impacted = true; ctx.onSlamLand?.(this, a); }
    if (m.fireAt && !a.fired && u >= m.fireAt) {
      a.fired = true;
      if (a.name === 'heal') { this.flasks--; this.hp.add(HEAL_AMOUNT); ctx.onHeal?.(this); }
      if (a.cb) { a.cb(); this.flashBlade = 1; }
    }
    if (this.queued && canChain(m, this.stateT)) {
      const q = this.queued; this.queued = null;
      if (this.startAction(q)) return;
    }
    if (u >= 1) { this.setState('move'); this.action = null; }
  }

  integrateVertical(dt, world) {
    const g = world.ground(this.pos.x, this.pos.z, this.pos.y);
    this.vy -= GRAVITY * dt;
    let ny = this.pos.y + this.vy * dt;
    if (g) {
      if (ny <= g.y || (this.grounded && this.pos.y - g.y < 0.65 && this.vy <= 0)) {
        ny = g.y; this.vy = 0; this.grounded = true; this.surface = g.surface;
      } else this.grounded = false;
    } else this.grounded = false;
    this.pos.y = ny;
  }

  // ================================================================ animation
  computePose(out, t) {
    const st = this.state, Pz = this.poses;
    if (st === 'action') {
      const keys = this.anim.timelines[this.action.name] || this.anim.timelines.light1;
      sampleTimeline(out, this.snap, keys, t / this.action.move.dur);
      return out;
    }
    lerpPose(out, Pz.READY, Pz.READY, 0);
    switch (st) {
      case 'charge': {
        const coil = this.anim.timelines.thrust[0][1];
        lerpPose(out, this.snap, coil, EASE.out(Math.min(1, t / 0.28)));
        if (this.charge >= 1) out.shRz += Math.sin(this.ctxTime * 60) * 0.012;
        break;
      }
      case 'dodge': lerpPose(out, Pz.READY, Pz.ROLL, Math.min(1, Math.sin(Math.min(1, t / this.def.dodge.time) * Math.PI) * 1.6)); break;
      case 'backstep': lerpPose(out, Pz.READY, Pz.BACKSTEP, Math.sin(Math.min(1, t / BACKSTEP_TIME) * Math.PI)); break;
      case 'blockstun': lerpPose(out, Pz.GUARD, Pz.GUARD, 0); out.spinePitch -= 0.18 * (1 - t / 0.26); break;
      case 'hurt': lerpPose(out, Pz.HURT, Pz.READY, EASE.inOut(Math.min(1, t / 0.45))); out.spineYaw += this.hurtSide * 0.55 * (1 - Math.min(1, t / 0.45)); break;
      case 'guardbreak': lerpPose(out, Pz.BREAK, Pz.READY, EASE.in(Math.min(1, t / 1.05))); break;
      case 'dead': lerpPose(out, Pz.DEAD, Pz.DEAD, 0); break;
      default:
        if (this.guarding) lerpPose(out, Pz.READY, Pz.GUARD, 1);
        else if (this.sprinting) lerpPose(out, Pz.READY, Pz.SPRINT, 1);
        break;
    }
    return out;
  }

  /**
   * Apply a pose plus the procedural run cycle.
   *  - thighs swing along the travel direction (forward, back, or sideways for a strafe)
   *  - the swing leg's knee folds through mid-swing; the stance knee absorbs a little
   *  - hips dip at mid-stance and rise in flight; pelvis yaws with the lead leg while the
   *    shoulders counter-rotate; arms swing opposite the legs; the torso leans into speed
   */
  applyPose(C) {
    const L = this.anim.locomotion;
    const amp = Math.min(1.4, this.locoAmp);
    const sprint = this.sprinting ? 1 : 0;
    const guard = this.guarding ? 1 : 0;
    const ph = this.walkPhase;
    const s = Math.sin(ph), c = Math.cos(ph);
    const dir = this.moveFwd >= -0.25 ? 1 : -1;
    const fwd = Math.abs(this.moveFwd) > 0.2 ? Math.sign(this.moveFwd) * Math.max(0.35, Math.abs(this.moveFwd)) : 0;
    const side = this.moveSide;
    const legA = (0.42 + 0.22 * sprint) * amp * (guard ? 0.55 : 1);
    const crouch = C.crouch + amp * 0.06 + guard * 0.05;
    const bob = (Math.abs(s) - 0.5) * (0.045 + 0.04 * sprint) * amp;

    this.body.position.y = 0.55;
    this.hips.position.y = 0.43 - crouch * 0.24 + bob + this.lift;
    this.legRoot.position.y = this.hips.position.y;
    this.hips.rotation.set(C.hipsPitch, C.hipsYaw + s * 0.14 * amp * fwd, C.hipsRoll + c * 0.05 * amp);
    this.legRoot.rotation.set(0, C.hipsYaw * 0.35 + s * 0.1 * amp * fwd, 0);
    const lean = (L.lean + 0.14 * sprint) * amp * Math.max(0, fwd) - 0.06 * amp * Math.max(0, -fwd);
    this.spine.rotation.set(C.spinePitch + lean, C.spineYaw - C.hipsYaw * 0.3 - s * 0.2 * amp * fwd, C.spineRoll - c * 0.04 * amp);
    this.chest.rotation.set(0, C.chestYaw - s * 0.06 * amp * fwd, 0);
    // The head stays level with the horizon: counter the spine's yaw and lean.
    this.head.rotation.set(C.headX - lean * 0.6, C.headY - C.spineYaw * 0.45 + s * 0.22 * amp * fwd, 0);
    const armL = L.armSwing * amp * (guard ? 0.2 : 1), armR = L.weaponArm * amp * (guard ? 0.2 : 1);
    const elBend = 0.35 * amp * (1 - guard);
    this.shR.rotation.set(C.shRx + s * armR * dir, C.shRy, C.shRz);
    this.elR.rotation.set(C.elR - elBend * (1 + 0.5 * sprint) * (0.6 + 0.4 * Math.max(0, -s)), 0, 0);
    this.handR.rotation.set(C.wrRx, 0, C.wrRz);
    this.shL.rotation.set(C.shLx - s * armL * dir, C.shLy, C.shLz);
    this.elL.rotation.set(C.elL - elBend * (0.6 + 0.4 * Math.max(0, s)), 0, 0);
    this.handL.rotation.set(C.wrLx, 0, C.wrLz);
    // Legs: thigh swing along travel, sideways for strafing; knee folds on the swing leg.
    const sw = legA * s;
    this.thL.rotation.set(C.legL + sw * fwd - crouch * 0.95, 0, 0.05 + sw * side * 0.55);
    this.thR.rotation.set(C.legR - sw * fwd - crouch * 0.95, 0, -0.05 - sw * side * 0.55);
    const swingL = Math.pow(Math.max(0, -c * dir), 1.5), swingR = Math.pow(Math.max(0, c * dir), 1.5);
    const kneeA = (0.95 + 0.55 * sprint) * amp * (guard ? 0.5 : 1);
    this.knL.rotation.set(C.kneeL + crouch * 1.75 + kneeA * swingL + 0.12 * amp * (1 - swingL), 0, 0);
    this.knR.rotation.set(C.kneeR + crouch * 1.75 + kneeA * swingR + 0.12 * amp * (1 - swingR), 0, 0);
  }

  animate(dt, ctx) {
    const t = this.stateT;
    if (this.state === 'action') this.computePose(this.cur, t);
    else {
      this.computePose(this.target, t);
      const k = Math.min(1, dt * (this.state === 'move' ? 14 : 22));
      for (const f of FIELDS) this.cur[f] += (this.target[f] - this.cur[f]) * k;
    }
    this.applyPose(this.cur);
    if (this.armorFlinch > 0) this.spine.rotation.x -= Math.sin((this.armorFlinch / 0.25) * Math.PI) * 0.15;

    // Whole-body moves: roll, death, and the whirl of a spinning cut.
    let spin = 0;
    if (this.state === 'action' && this.action.move.spin) {
      const m = this.action.move, u = t / m.dur;
      spin = Math.min(1, Math.max(0, (u - m.a) / (m.b - m.a))) * Math.PI * 2;
    }
    if (this.state === 'dodge') {
      const tt = Math.min(1, t / (this.def.dodge.time * 0.82));
      this.body.rotation.set(EASE.inOut(tt) * Math.PI * 2, 0, 0);
      this.body.position.y = 0.55 - Math.sin(tt * Math.PI) * 0.25;
    } else if (this.state === 'dead') {
      const tt = Math.min(1, t / 0.9);
      this.body.rotation.set(-EASE.in(tt) * 1.45, 0, 0);
      this.body.position.y = 0.55 - EASE.in(tt) * 0.4;
    } else {
      this.body.rotation.set(this.body.rotation.x * 0.5, spin, 0);
    }
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.root.updateMatrixWorld(true);

    // Diegetic cues: the visor or eye-slits burn with the Oath; vials count flasks.
    const o = this.oath.ratio;
    const pulse = this.specialReady ? 0.78 + 0.22 * Math.sin(ctx.time * 8) : 1;
    const vis = (0.3 + o * 0.95) * pulse;
    this.visorMat.color.setRGB(0.85 * vis, 0.65 * vis, 0.25 * vis);
    for (let i = 0; i < this.vials.length; i++) this.vials[i].visible = i < this.flasks;
    this.flaskMesh.visible = this.state === 'action' && this.action.name === 'heal' && !this.action.fired;
    const flame = this.state === 'action' && (this.action.move.flame || this.action.move.ember) ? 1 : 0;
    const chargeGlow = this.state === 'charge' ? this.charge * 0.9 : 0;
    this.bladeMat.emissiveIntensity = Math.max(flame * 2.2, this.flashBlade * 1.6, chargeGlow, this.specialReady ? 0.2 + 0.15 * Math.sin(ctx.time * 6) : 0);
  }

  /**
   * Sweep each weapon between the last step and this one against every body
   * (vertical segment + radius), or the hero's own body for charges and dashes.
   * Also feeds one slash ribbon per weapon.
   */
  hitTest(ctx) {
    if (this.state !== 'action') { this.havePrev = false; return; }
    const a = this.action, m = a.move;
    if (m.kind !== 'attack') return;
    const u = this.stateT / m.dur;
    const armLag = LAGS.arm * LAG;
    const live = u >= m.a - 0.02 && u <= m.b + armLag + 0.04;
    const trail = u >= m.a * 0.8 && u <= m.b + armLag + 0.1;
    const ribbons = ctx.ribbons || (ctx.ribbon ? [ctx.ribbon] : []);
    const hits = [];
    for (let bi = 0; bi < this.blades.length; bi++) {
      const bl = this.blades[bi];
      bl.base.getWorldPosition(_base); bl.mid.getWorldPosition(_mid); bl.tip.getWorldPosition(_tip);
      const rb = ribbons[bi];
      if (trail && rb) {
        if (this.havePrev) {
          _v.lerpVectors(this.prevTips[bi], _tip, 0.5); _v2.lerpVectors(this.prevBases[bi], _base, 0.5);
          rb.push(_v2, _v, ctx.time - 1 / 120);
        }
        rb.push(_base, _tip, ctx.time);
        if ((m.flame || m.ember) && ctx.onFlameTrail) ctx.onFlameTrail(_tip, m.ember);
      }
      if (live) {
        for (const e of ctx.enemies) {
          if (!e.alive || a.hitSet.has(e) || hits.includes(e)) continue;
          if (Math.abs(e.pos.y - this.pos.y) > 3) continue;
          let hit = false;
          if (a.name === 'riposte') {
            hit = e === a.target && u >= m.a + (m.b - m.a) * 0.5 && e.distTo(this.pos) < 3.8;
          } else {
            _p2[0] = e.pos.x; _p2[1] = e.pos.y + 0.25; _p2[2] = e.pos.z;
            _q2[0] = e.pos.x; _q2[1] = e.pos.y + (e.height || 1.8) * 0.92; _q2[2] = e.pos.z;
            const rad = e.radius + 0.16;
            _p1[0] = _base.x; _p1[1] = _base.y; _p1[2] = _base.z; _q1[0] = _tip.x; _q1[1] = _tip.y; _q1[2] = _tip.z;
            hit = segmentDistance(_p1, _q1, _p2, _q2) < rad;
            if (!hit && this.havePrev) {
              const pt = this.prevTips[bi], pm = this.prevMids[bi];
              _p1[0] = pt.x; _p1[1] = pt.y; _p1[2] = pt.z;
              hit = segmentDistance(_p1, _q1, _p2, _q2) < rad;
              if (!hit) {
                _p1[0] = pm.x; _p1[1] = pm.y; _p1[2] = pm.z; _q1[0] = _mid.x; _q1[1] = _mid.y; _q1[2] = _mid.z;
                hit = segmentDistance(_p1, _q1, _p2, _q2) < rad;
              }
            }
          }
          if (hit) hits.push(e);
        }
      }
      this.prevTips[bi].copy(_tip); this.prevMids[bi].copy(_mid); this.prevBases[bi].copy(_base);
    }
    // Body sweeps: shoulder charges and the ember dash strike everything they pass through.
    if (live && m.sweepRadius) {
      for (const e of ctx.enemies) {
        if (!e.alive || a.hitSet.has(e) || hits.includes(e)) continue;
        if (Math.abs(e.pos.y - this.pos.y) > 2.2) continue;
        if (Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) < m.sweepRadius + e.radius) hits.push(e);
      }
    }
    for (const e of hits) { a.hitSet.add(e); this.stats.hits++; ctx.onSwingHit?.(this, e, a); }
    this.havePrev = true;
  }

  bladeTipWorld(out) { return this.blades[0].tip.getWorldPosition(out); }

  // ================================================================ cloak
  updateCloak(dt, wind, gust) {
    const cl = this.cloth, cfg = this.capeCfg, cols = cfg.cols;
    const m = this.chest.matrixWorld;
    for (let i = 0; i < cols; i++) {
      const u = i / (cols - 1) - 0.5;
      // Pins arc over the shoulder blades; the outer pins wrap forward like a collar.
      _pin.set(-u * cfg.pinWidth, cfg.pinY + (0.5 - Math.abs(u)) * cfg.collar, cfg.pinZ + Math.abs(u) * cfg.wrap * 2).applyMatrix4(m);
      if (!this.clothReady) cl.pin(i, _pin.x, _pin.y, _pin.z);
      else cl.movePin(i, _pin.x, _pin.y, _pin.z);
    }
    if (!this.clothReady) {
      for (let r = 1; r < cfg.rows; r++) for (let c = 0; c < cols; c++) {
        const i = r * cols + c, top = c * 3;
        cl.pos[i * 3] = cl.pos[top] - this.facing.x * 0.04 * r; cl.pos[i * 3 + 1] = cl.pos[top + 1] - r * cfg.spacing; cl.pos[i * 3 + 2] = cl.pos[top + 2] - this.facing.z * 0.04 * r;
      }
      cl.prev.set(cl.pos);
      this.clothReady = true;
    }
    // Wind, gust flutter, and a lift that streams the cape behind a running hero.
    const flutter = (Math.random() - 0.5) * 4 * (0.5 + gust);
    const drag = Math.min(1.5, this.locoAmp) * 3.2;
    cl.step(dt, wind.x * 0.9 + flutter - this.facing.x * drag, -9.8 + drag * 0.8, wind.z * 0.9 + flutter - this.facing.z * drag, 0.982, 6);
    this.chest.getWorldPosition(_v);
    cl.collideSphere(_v.x - this.facing.x * 0.03, _v.y + 0.02, _v.z - this.facing.z * 0.03, 0.31);
    this.hips.getWorldPosition(_v);
    cl.collideSphere(_v.x - this.facing.x * 0.03, _v.y - 0.1, _v.z - this.facing.z * 0.03, 0.29);
    for (const [th, kn] of [[this.thL, this.knL], [this.thR, this.knR]]) {
      th.getWorldPosition(_v); cl.collideSphere(_v.x, _v.y - 0.2, _v.z, 0.15);
      kn.getWorldPosition(_v); cl.collideSphere(_v.x, _v.y - 0.12, _v.z, 0.13);
    }
    cl.floor(this.pos.y + 0.03);
    this.clothPos.needsUpdate = true;
    this.cloak.geometry.computeVertexNormals();
    this.cloak.geometry.computeBoundingSphere();
  }

  teleport(p, yaw) {
    const dx = p.x - this.pos.x, dy = p.y - this.pos.y, dz = p.z - this.pos.z;
    this.pos.copy(p);
    if (yaw !== undefined) this.yaw = yaw;
    this.vel.set(0, 0, 0); this.vy = 0;
    this.cloth.translate(dx, dy, dz);
    this.clothReady = false;
  }
}
