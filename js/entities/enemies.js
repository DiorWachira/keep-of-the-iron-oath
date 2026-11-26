// Enemies: Clockwork Sentinels, Spectral Wraiths (with deflectable soul bolts)
// and the two-phase boss, Vaelen the Corrupted Warden. Every attack is data:
// windup / active / recovery, reach, arc, and whether it can be parried.
import * as THREE from 'three';
import { Gauge, Posture, phaseAt, attackLength, inArc } from '../core/combat.js';
import { VerletCloth } from '../core/verlet.js';

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const TAU = Math.PI * 2;
const OR = new THREE.Color(1.0, 0.72, 0.28);
const CRIMSON = new THREE.Color(1.0, 0.16, 0.14);

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

function mesh(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}

// ------------------------------------------------------------------ glints
/** Star-shaped telegraph flash: Or means "parry this", Purpure means "dodge this". */
export class Glints {
  constructor(scene, n = 10) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.15, 'rgba(255,255,255,0.6)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU, r = i % 2 === 0 ? 64 : 9;
      g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
    }
    g.closePath(); g.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.items = [];
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, fog: false }));
      s.visible = false; s.renderOrder = 30;
      scene.add(s);
      this.items.push({ s, t: 0, life: 0, follow: null });
    }
    this.next = 0;
  }
  spawn(obj, color, size = 1.2) {
    const it = this.items[this.next];
    this.next = (this.next + 1) % this.items.length;
    it.follow = obj; it.t = 0; it.life = 0.38; it.size = size;
    it.s.material.color.copy(color);
    it.s.visible = true;
  }
  update(dt) {
    for (const it of this.items) {
      if (!it.s.visible) continue;
      it.t += dt;
      const k = it.t / it.life;
      if (k >= 1) { it.s.visible = false; continue; }
      it.follow.getWorldPosition(it.s.position);
      const sc = Math.sin(k * Math.PI) * it.size;
      it.s.scale.set(sc, sc, 1);
      it.s.material.rotation = k * 1.2;
    }
  }
}

// ------------------------------------------------------------------ base
class Enemy {
  constructor(kind, scene, spawn) {
    this.kind = kind;
    this.scene = scene;
    this.spawnData = spawn;
    this.pos = new THREE.Vector3(...spawn.pos);
    this.home = this.pos.clone();
    this.yaw = spawn.yaw ?? 0;
    this.facing = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.vel = new THREE.Vector3();
    this.state = 'idle';
    this.stateT = 0;
    this.attack = null;
    this.hitDone = false;
    this.glinted = false;
    this.cooldown = 1 + Math.random();
    this.aggro = false;
    this.dead = false;
    this.root = new THREE.Group();
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    scene.add(this.root);
    this.lastHitT = -10;
  }
  get alive() { return !this.dead; }
  get staggered() { return this.state === 'broken'; }
  setState(s) { this.state = s; this.stateT = 0; }

  face(targetYaw, dt, rate) {
    this.yaw += wrap(targetYaw - this.yaw) * Math.min(1, dt * rate);
    this.facing.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }
  yawTo(p) { return Math.atan2(p.x - this.pos.x, p.z - this.pos.z); }
  distTo(p) { return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }

  startAttack(atk) {
    this.attack = atk;
    this.hitDone = false;
    this.glinted = false;
    this.setState('attack');
  }

  /** Called by the combat director when the player lands a blow. */
  takeHit(hit, ctx) {
    if (this.dead) return { killed: false, broke: false };
    this.lastHitT = ctx.time;
    this.aggro = true;
    // Directional flinch and knockback along the blow.
    if (hit.dir) {
      const side = Math.sign(this.facing.x * hit.dir.z - this.facing.z * hit.dir.x) || 1;
      this.flinchSide = side;
      this.flinchT = hit.heavy ? 0.42 : 0.28;
      this.flinchMax = this.flinchT;
      const k = (hit.heavy ? 0.32 : 0.16) * (this.kind === 'boss' ? 0.25 : 1);
      this.pos.x += hit.dir.x * k; this.pos.z += hit.dir.z * k;
      this.vel.x += hit.dir.x * k * 10; this.vel.z += hit.dir.z * k * 10;
    }
    let dmg = hit.damage;
    if (this.state === 'broken' && hit.critical) dmg = hit.critical;
    this.hp.sub(dmg);
    let broke = false;
    if (this.state !== 'broken' && this.hp.value > 0) broke = this.posture.hit(hit.posture);
    if (this.hp.value <= 0) { this.die(ctx); return { killed: true, broke: false, damage: dmg }; }
    if (broke) this.breakPosture(ctx);
    else this.onHurt?.(hit, ctx);
    return { killed: false, broke, damage: dmg };
  }

  breakPosture(ctx) {
    this.setState('broken');
    this.attack = null;
    ctx.onPostureBreak?.(this);
  }

  onParried(ctx, postureDmg) {
    if (this.dead) return;
    const broke = this.posture.hit(postureDmg);
    if (broke) this.breakPosture(ctx);
    else { this.setState('recoil'); this.attack = null; }
  }

  die(ctx) {
    this.dead = true;
    this.setState('dying');
    this.attack = null;
    ctx.onEnemyDeath?.(this);
  }

  moveAndCollide(dt, ctx, hover = 0) {
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    ctx.world.resolve(this.pos, this.radius, this.height);
    const g = ctx.world.groundHeight(this.pos.x, this.pos.z, this.pos.y - hover + 0.05);
    if (g > -Infinity) this.pos.y += (g + hover - this.pos.y) * Math.min(1, dt * 12);
  }

  /** Shared attack timeline: glint, hit test once in the active window. */
  runAttack(dt, ctx, glintObj, glintColor) {
    const a = this.attack;
    const t = this.stateT;
    // Raise, hold the raised pose, glint just before the strike snaps forward.
    const glintAt = Math.max(a.raise ?? a.windup * 0.4, a.windup - (a.glintLead ?? 0.42));
    if (!this.glinted && t >= glintAt) {
      this.glinted = true;
      ctx.glints.spawn(glintObj, a.parryable === false ? CRIMSON : glintColor, a.parryable === false ? 2.3 : 1.7);
      ctx.onTelegraph?.(this, a);
    }
    const ph = phaseAt(a, t);
    if (ph === 'active' && !this.hitDone && a.damage > 0) {
      const p = ctx.player;
      const reach = a.range + (p.radius ?? 0.4);
      if (p.alive && Math.abs(p.pos.y - this.pos.y) < 2.4 && inArc(this.pos.x, this.pos.z, this.facing.x, this.facing.z, p.pos.x, p.pos.z, reach, a.arc)) {
        this.hitDone = true;
        ctx.strikePlayer(this, a);
      }
    }
    return ph;
  }

  /** Wind-up pose sampler: ease into the raised pose, then hold it with a faint tremble. */
  windupPose(P, REST, W, t, a) {
    const raise = a.raise ?? a.windup;
    lerpP(P, REST, W, easeInOut(Math.min(1, t / raise)));
    if (t > raise) for (const k in P) P[k] += Math.sin(t * 47 + k.length) * 0.006;
  }

  /** Additive flinch twist, applied over any pose. */
  flinchAmount(dt) {
    if (!this.flinchT) return 0;
    this.flinchT = Math.max(0, this.flinchT - dt);
    const k = this.flinchT / (this.flinchMax || 0.3);
    return Math.sin(k * Math.PI) * this.flinchSide;
  }

  dispose() { this.dead = true; this.scene.remove(this.root); }
}

// ------------------------------------------------------------------ CLOCKWORK SENTINEL
const SENTINEL_ATTACKS = {
  slam: { name: 'slam', windup: 1.15, raise: 0.5, active: 0.14, recovery: 0.9, range: 3.0, arc: 0.55, damage: 34, guardCost: 44, parryable: true, lunge: 1.2 },
  bash1: { name: 'bash1', windup: 0.72, raise: 0.26, active: 0.12, recovery: 0.22, range: 2.1, arc: 0.4, damage: 16, guardCost: 22, parryable: true, lunge: 5, chain: 'bash2' },
  bash2: { name: 'bash2', windup: 0.36, active: 0.12, recovery: 0.75, range: 2.1, arc: 0.4, damage: 20, guardCost: 24, parryable: true, lunge: 5 },
  thrust: { name: 'thrust', windup: 0.98, raise: 0.4, active: 0.16, recovery: 0.65, range: 3.7, arc: 0.75, damage: 24, guardCost: 30, parryable: true, lunge: 7 },
};
const S_REST = { body: 0, bodyY: 0, aRx: -0.35, aRz: -0.1, eR: -1.25, aLx: -0.9, aLz: 0.2, eL: -1.0 };
const S_POSES = {
  slam: [{ body: -0.25, bodyY: 0, aRx: -3.05, aRz: -0.15, eR: -0.25, aLx: -0.4, aLz: 0.5, eL: -0.6 }, { body: 0.4, bodyY: 0, aRx: -0.75, aRz: -0.05, eR: -0.05, aLx: -0.4, aLz: 0.5, eL: -0.6 }],
  bash1: [{ body: 0.05, bodyY: 0.6, aRx: -0.2, aRz: -0.2, eR: -1.3, aLx: -0.55, aLz: 0.95, eL: -1.2 }, { body: 0.2, bodyY: -0.35, aRx: -0.2, aRz: -0.2, eR: -1.3, aLx: -1.65, aLz: 0.0, eL: -0.2 }],
  bash2: [{ body: 0.05, bodyY: 0.5, aRx: -0.2, aRz: -0.2, eR: -1.3, aLx: -0.5, aLz: 0.8, eL: -1.3 }, { body: 0.25, bodyY: -0.4, aRx: -0.2, aRz: -0.2, eR: -1.3, aLx: -1.7, aLz: -0.1, eL: -0.1 }],
  thrust: [{ body: -0.05, bodyY: -0.35, aRx: -1.15, aRz: -0.2, eR: -1.95, aLx: -0.6, aLz: 0.4, eL: -0.9 }, { body: 0.25, bodyY: 0.2, aRx: -1.6, aRz: 0, eR: -0.05, aLx: -0.6, aLz: 0.4, eL: -0.9 }],
};
const S_RECOIL = { body: -0.5, bodyY: 0.3, aRx: -1.8, aRz: -0.6, eR: -0.4, aLx: -0.2, aLz: 1.0, eL: -0.3 };
const S_KNEEL = { body: 0.7, bodyY: 0, aRx: -0.1, aRz: -0.3, eR: -0.2, aLx: 0.1, aLz: 0.5, eL: -0.2 };
const lerpP = (out, a, b, t) => { for (const k in a) out[k] = a[k] + (b[k] - a[k]) * t; return out; };

export class Sentinel extends Enemy {
  constructor(scene, spawn, mats) {
    super('sentinel', scene, spawn);
    this.name = 'Clockwork Sentinel';
    this.radius = 0.62; this.height = 2.4; this.reach = 0.3;
    this.lockHeight = 1.7;
    this.hp = new Gauge(150);
    this.posture = new Posture(100, 14, 2.0);
    this.speed = 2.7;
    this.pose = { ...S_REST };
    this.gearSpin = 0;
    this.walkPhase = Math.random() * 6;
    const brass = mats.brass, iron = mats.iron, steel = mats.steel;
    const r = this.root;
    this.body = new THREE.Group(); this.body.position.y = 1.15; r.add(this.body);
    mesh(this.body, new THREE.CylinderGeometry(0.46, 0.38, 0.95, 14), brass, 0, 0.45, 0, 0, 0, 0, 1, 1, 0.8);
    mesh(this.body, new THREE.CylinderGeometry(0.48, 0.48, 0.07, 16), iron, 0, 0.2, 0, 0, 0, 0, 1, 1, 0.82);
    mesh(this.body, new THREE.CylinderGeometry(0.49, 0.49, 0.07, 16), iron, 0, 0.75, 0, 0, 0, 0, 1, 1, 0.82);
    // Chest gear behind a cut-out window.
    this.gear = new THREE.Group();
    this.gear.position.set(0, 0.48, 0.34);
    mesh(this.gear, new THREE.CylinderGeometry(0.24, 0.24, 0.06, 18), brass, 0, 0, 0, Math.PI / 2);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      mesh(this.gear, new THREE.BoxGeometry(0.07, 0.07, 0.06), brass, Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0, 0, 0, a);
    }
    mesh(this.gear, new THREE.CylinderGeometry(0.06, 0.06, 0.1, 8), iron, 0, 0, 0.02, Math.PI / 2);
    this.body.add(this.gear);
    mesh(this.body, new THREE.TorusGeometry(0.3, 0.035, 6, 24), iron, 0, 0.48, 0.33);
    // Head: iron helm with a single lens.
    const head = new THREE.Group(); head.position.y = 1.05; this.body.add(head);
    this.head = head;
    mesh(head, new THREE.SphereGeometry(0.24, 14, 10, 0, TAU, 0, Math.PI * 0.62), iron, 0, 0, 0);
    mesh(head, new THREE.CylinderGeometry(0.25, 0.22, 0.18, 14), iron, 0, -0.06, 0);
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0xcfd6e0 });
    mesh(head, new THREE.CylinderGeometry(0.06, 0.06, 0.05, 12), this.eyeMat, 0, -0.02, 0.22, Math.PI / 2);
    mesh(head, new THREE.ConeGeometry(0.05, 0.3, 6), brass, 0, 0.3, 0);
    // Pauldrons + arms.
    const arm = (s) => {
      const sh = new THREE.Group(); sh.position.set(0.55 * s, 0.85, 0); this.body.add(sh);
      mesh(sh, new THREE.SphereGeometry(0.2, 10, 8), brass, 0, 0.02, 0, 0, 0, 0, 1.1, 0.8, 1.0);
      mesh(sh, new THREE.CylinderGeometry(0.08, 0.08, 0.42, 8), iron, 0, -0.22, 0);
      const el = new THREE.Group(); el.position.y = -0.44; sh.add(el);
      mesh(el, new THREE.SphereGeometry(0.1, 8, 6), brass);
      mesh(el, new THREE.CylinderGeometry(0.09, 0.07, 0.4, 8), brass, 0, -0.2, 0);
      return { sh, el };
    };
    const R = arm(-1), L = arm(1);
    this.aR = R.sh; this.eR = R.el; this.aL = L.sh; this.eL = L.el;
    // Halberd along the forearm.
    const hal = new THREE.Group(); hal.position.y = -0.42; this.eR.add(hal);
    mesh(hal, new THREE.CylinderGeometry(0.035, 0.035, 2.7, 6), mats.wood, 0, -0.85, 0);
    const axe = new THREE.Shape();
    axe.moveTo(0, 0); axe.lineTo(0.42, 0.18); axe.quadraticCurveTo(0.55, -0.15, 0.42, -0.42); axe.lineTo(0, -0.22); axe.closePath();
    mesh(hal, new THREE.ExtrudeGeometry(axe, { depth: 0.03, bevelEnabled: false }), steel, 0.02, -1.75, -0.015);
    mesh(hal, new THREE.ConeGeometry(0.05, 0.4, 6), steel, 0, -2.38, 0, Math.PI);
    mesh(hal, new THREE.BoxGeometry(0.16, 0.06, 0.06), iron, -0.08, -1.95, 0);
    this.weaponTip = new THREE.Object3D(); this.weaponTip.position.set(0.2, -2.0, 0); hal.add(this.weaponTip);
    // Round shield on the left forearm.
    const sh = mesh(this.eL, new THREE.CylinderGeometry(0.48, 0.48, 0.07, 20), iron, 0.1, -0.24, 0, 0, 0, Math.PI / 2);
    mesh(this.eL, new THREE.CylinderGeometry(0.12, 0.12, 0.1, 10), brass, 0.15, -0.24, 0, 0, 0, Math.PI / 2);
    this.shieldMesh = sh;
    // Piston legs.
    const leg = (s) => {
      const hip = new THREE.Group(); hip.position.set(0.24 * s, 1.15, 0); r.add(hip);
      mesh(hip, new THREE.SphereGeometry(0.12, 8, 6), iron);
      mesh(hip, new THREE.CylinderGeometry(0.1, 0.08, 0.55, 8), brass, 0, -0.28, 0);
      const kn = new THREE.Group(); kn.position.y = -0.56; hip.add(kn);
      mesh(kn, new THREE.CylinderGeometry(0.05, 0.05, 0.5, 6), steel, 0, -0.25, 0);
      mesh(kn, new THREE.BoxGeometry(0.22, 0.1, 0.36), iron, 0, -0.55, 0.06);
      return { hip, kn };
    };
    this.legL = leg(1); this.legR = leg(-1);
  }

  onHurt(hit, ctx) {
    if (hit.heavy && this.state !== 'attack') { this.setState('flinch'); }
  }

  update(dt, ctx) {
    this.stateT += dt;
    this.posture.update(dt, this.hp.ratio > 0.5 ? 1 : 0.5);
    const p = ctx.player;
    const d = this.distTo(p.pos);
    let speed = 0, wantYaw = null;
    const P = this.pose;
    switch (this.state) {
      case 'idle': {
        lerpP(P, P, S_REST, Math.min(1, dt * 6));
        if (p.alive && d < 11 && Math.abs(p.pos.y - this.pos.y) < 3) { this.aggro = true; this.setState('chase'); ctx.onAggro?.(this); }
        if (this.distTo(this.home) > 0.5) { wantYaw = this.yawTo(this.home); speed = 1.6; }
        break;
      }
      case 'chase': {
        lerpP(P, P, S_REST, Math.min(1, dt * 6));
        if (!p.alive || this.distTo(this.home) > 26) { this.aggro = false; this.setState('idle'); break; }
        wantYaw = this.yawTo(p.pos);
        this.cooldown -= dt;
        if (d > 2.6) speed = this.speed;
        else if (this.cooldown > 0) { speed = 0; this.strafe = this.strafe || (Math.random() < 0.5 ? -1 : 1); }
        if (this.cooldown <= 0 && Math.abs(wrap(wantYaw - this.yaw)) < 0.5) {
          const r = Math.random();
          if (d < 2.4) this.startAttack(r < 0.5 ? SENTINEL_ATTACKS.bash1 : SENTINEL_ATTACKS.slam);
          else if (d < 3.4) this.startAttack(r < 0.6 ? SENTINEL_ATTACKS.slam : SENTINEL_ATTACKS.thrust);
          else if (d < 5) this.startAttack(SENTINEL_ATTACKS.thrust);
        }
        break;
      }
      case 'attack': {
        const a = this.attack;
        const t = this.stateT;
        if (t < a.windup * 0.8) wantYaw = this.yawTo(p.pos);
        const [W, E] = S_POSES[a.name];
        if (t < a.windup) this.windupPose(P, S_REST, W, t, a);
        else if (t < a.windup + a.active) lerpP(P, W, E, easeOut((t - a.windup) / a.active));
        else lerpP(P, E, S_REST, easeInOut(Math.min(1, (t - a.windup - a.active) / a.recovery)));
        const lt = (t - a.windup * 0.7) / (a.active + a.windup * 0.3);
        if (lt > 0 && lt < 1 && d > 1.4) speed = a.lunge * Math.sin(lt * Math.PI);
        const ph = this.runAttack(dt, ctx, this.weaponTip, OR);
        if (ph === 'active' && a.name === 'slam' && !this.slammed) { this.slammed = true; ctx.onSlamImpact?.(this, this.weaponTip, 0.6); }
        if (ph === 'done') {
          this.slammed = false;
          if (a.chain && d < 3.2) this.startAttack(SENTINEL_ATTACKS[a.chain]);
          else { this.setState('chase'); this.cooldown = 0.7 + Math.random() * 0.9; }
        }
        break;
      }
      case 'recoil': {
        lerpP(P, S_RECOIL, S_REST, easeInOut(Math.min(1, this.stateT / 0.9)));
        this.vel.set(-this.facing.x * 1.5, 0, -this.facing.z * 1.5);
        if (this.stateT > 0.9) { this.setState('chase'); this.cooldown = 0.4; }
        break;
      }
      case 'flinch': {
        lerpP(P, S_RECOIL, S_REST, Math.min(1, this.stateT / 0.35));
        if (this.stateT > 0.35) this.setState('chase');
        break;
      }
      case 'broken': {
        lerpP(P, P, S_KNEEL, Math.min(1, dt * 8));
        if (this.stateT > 3.2) { this.posture.reset(); this.setState('chase'); this.cooldown = 0.3; }
        break;
      }
      case 'dying': {
        lerpP(P, P, S_KNEEL, Math.min(1, dt * 4));
        this.root.rotation.z = Math.min(1.45, this.root.rotation.z + dt * (0.4 + this.stateT * 2));
        if (this.stateT > 3.5) { this.root.position.y -= dt * 0.6; }
        if (this.stateT > 6) this.root.visible = false;
        return;
      }
      default: break;
    }
    if (wantYaw !== null) this.face(wantYaw, dt, this.state === 'attack' ? 5 : 6);
    // Velocity.
    if (this.state === 'chase' || this.state === 'idle' || this.state === 'attack') {
      let tx = this.facing.x * speed, tz = this.facing.z * speed;
      if (this.state === 'chase' && speed === 0 && this.strafe) {
        tx = this.facing.z * this.strafe * 1.2; tz = -this.facing.x * this.strafe * 1.2;
      }
      this.vel.x += (tx - this.vel.x) * Math.min(1, dt * 8);
      this.vel.z += (tz - this.vel.z) * Math.min(1, dt * 8);
    } else if (this.state !== 'recoil') this.vel.multiplyScalar(Math.max(0, 1 - dt * 8));
    this.moveAndCollide(dt, ctx);
    // Pose.
    const moving = Math.hypot(this.vel.x, this.vel.z);
    this.walkPhase += dt * moving * 2.2;
    const sw = Math.sin(this.walkPhase) * Math.min(1, moving / 2.5) * 0.5;
    if (moving > 0.5 && Math.sign(Math.sin(this.walkPhase)) !== this.stepSign) { this.stepSign = Math.sign(Math.sin(this.walkPhase)); ctx.onEnemyStep?.(this); }
    const fl = this.flinchAmount(dt);
    this.body.rotation.set(P.body - Math.abs(fl) * 0.32, P.bodyY + fl * 0.55, fl * 0.15);
    this.body.position.y = 1.15 - (this.state === 'broken' ? 0.35 : 0) - Math.abs(sw) * 0.05;
    this.head.rotation.x += ((this.state === 'broken' ? 0.75 : 0) - this.head.rotation.x) * Math.min(1, dt * 6);
    this.aR.rotation.set(P.aRx, 0, P.aRz);
    this.eR.rotation.set(P.eR, 0, 0);
    this.aL.rotation.set(P.aLx, 0, P.aLz);
    this.eL.rotation.set(P.eL, 0, 0);
    const kneel = this.state === 'broken' ? 1 : 0;
    this.legL.hip.rotation.x = sw - kneel * 1.2; this.legR.hip.rotation.x = -sw - kneel * 0.3;
    this.legL.kn.rotation.x = Math.max(0, -sw) * 0.8 + kneel * 1.6; this.legR.kn.rotation.x = Math.max(0, sw) * 0.8 + kneel * 1.9;
    this.gearSpin += dt * (this.state === 'attack' ? 14 : this.aggro ? 4 : 1.2);
    this.gear.rotation.z = this.gearSpin;
    const eye = this.state === 'broken' ? 0.25 : 1;
    this.eyeMat.color.setRGB(0.81 * eye, 0.84 * eye, 0.88 * eye);
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
  }
}

// ------------------------------------------------------------------ SPECTRAL WRAITH
const WRAITH_CLAW = { name: 'claw', windup: 0.55, active: 0.12, recovery: 0.55, range: 2.1, arc: 0.45, damage: 18, guardCost: 20, parryable: true, lunge: 6 };
export const SOUL_BOLT = { name: 'bolt', damage: 22, guardCost: 18, parryable: true };

export class Wraith extends Enemy {
  constructor(scene, spawn, mats) {
    super('wraith', scene, spawn);
    this.name = 'Spectral Wraith';
    this.radius = 0.5; this.height = 2.0; this.reach = 0.2;
    this.lockHeight = 1.6;
    this.hp = new Gauge(80);
    this.posture = new Posture(60, 10, 1.6);
    this.hover = 0.45;
    this.alpha = 1;
    this.orbitDir = Math.random() < 0.5 ? -1 : 1;
    this.mat = new THREE.MeshStandardMaterial({ color: 0x0a1222, emissive: 0x3d6aae, emissiveIntensity: 0.45, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, roughness: 0.9, metalness: 0 });
    this.innerMat = new THREE.MeshBasicMaterial({ color: 0x9fc0ee, transparent: true, opacity: 0.9 });
    const r = this.root;
    this.body = new THREE.Group(); this.body.position.y = 0.4; r.add(this.body);
    mesh(this.body, new THREE.ConeGeometry(0.55, 1.6, 14, 4, true), this.mat, 0, 0.75, 0).castShadow = false;
    mesh(this.body, new THREE.SphereGeometry(0.28, 12, 10, 0, TAU, 0, Math.PI * 0.7), this.mat, 0, 1.55, 0.02).castShadow = false;
    // Hollow face with two cold eyes.
    mesh(this.body, new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: 0x05070c }), 0, 1.46, 0.12, 0, 0, 0, 1, 1.2, 0.6);
    for (const s of [-1, 1]) mesh(this.body, new THREE.SphereGeometry(0.025, 6, 4), this.innerMat, 0.055 * s, 1.5, 0.2);
    // Tatters: strips that wave.
    this.strips = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      const g = new THREE.PlaneGeometry(0.16, 0.9, 1, 4); g.translate(0, -0.45, 0);
      const s = mesh(this.body, g, this.mat, Math.sin(a) * 0.45, 0.05, Math.cos(a) * 0.45, 0, a, 0);
      s.castShadow = false;
      this.strips.push(s);
    }
    // Claws.
    this.arms = [];
    for (const s of [-1, 1]) {
      const arm = new THREE.Group(); arm.position.set(0.42 * s, 1.15, 0.05); this.body.add(arm);
      const g = new THREE.ConeGeometry(0.06, 0.9, 6); g.translate(0, -0.45, 0);
      mesh(arm, g, this.mat, 0, 0, 0).castShadow = false;
      for (let k = 0; k < 3; k++) mesh(arm, new THREE.ConeGeometry(0.015, 0.22, 4), this.innerMat, (k - 1) * 0.04, -0.95, 0.03, 0.3).castShadow = false;
      this.arms.push(arm);
    }
    this.clawTip = new THREE.Object3D(); this.clawTip.position.set(0, -0.95, 0.05); this.arms[0].add(this.clawTip);
    this.orb = mesh(this.body, new THREE.SphereGeometry(0.12, 10, 8), this.innerMat, 0, 1.0, 0.55);
    this.orb.visible = false;
  }

  onHurt(hit, ctx) {
    if (this.state !== 'attack' || hit.heavy) { this.setState('flinch'); this.attack = null; }
    // Wraiths answer pressure with a phase-dash.
    if (Math.random() < 0.35) this.dashSoon = true;
  }

  update(dt, ctx) {
    this.stateT += dt;
    this.posture.update(dt);
    const p = ctx.player;
    const d = this.distTo(p.pos);
    const t = ctx.time;
    let wantYaw = this.aggro ? this.yawTo(p.pos) : null;
    let tvx = 0, tvz = 0;
    let armA = 0;
    switch (this.state) {
      case 'idle':
        if (p.alive && d < 13 && Math.abs(p.pos.y - this.pos.y) < 3) { this.aggro = true; this.setState('drift'); ctx.onAggro?.(this); }
        break;
      case 'drift': {
        if (!p.alive) { this.setState('idle'); this.aggro = false; break; }
        this.cooldown -= dt;
        // Keep a duelling distance and orbit.
        const want = 6.5;
        const fx = (p.pos.x - this.pos.x) / Math.max(d, 0.01), fz = (p.pos.z - this.pos.z) / Math.max(d, 0.01);
        const radial = (d - want) * 0.9;
        tvx = fx * radial + -fz * this.orbitDir * 1.8;
        tvz = fz * radial + fx * this.orbitDir * 1.8;
        if (this.dashSoon || (this.cooldown < -1.5 && Math.random() < dt)) { this.dashSoon = false; this.startDash(p); break; }
        if (this.cooldown <= 0) {
          if (d < 2.8) this.startAttack(WRAITH_CLAW);
          else if (d < 14) { this.setState('cast'); this.orb.visible = true; }
          this.cooldown = 1.6 + Math.random() * 1.2;
        }
        break;
      }
      case 'cast': {
        const k = Math.min(1, this.stateT / 0.85);
        this.orb.scale.setScalar(0.3 + k * 1.2);
        armA = -1.6 * k;
        if (this.stateT >= 0.85) {
          this.orb.visible = false;
          this.orb.getWorldPosition(_v);
          ctx.projectiles.fire(_v, p, this);
          this.setState('drift');
        }
        break;
      }
      case 'dash': {
        const k = this.stateT / 0.38;
        this.alpha = Math.abs(Math.cos(k * Math.PI)) * 0.85 + 0.1;
        tvx = this.dashV.x; tvz = this.dashV.z;
        if (k >= 1) { this.alpha = 1; this.setState('drift'); this.cooldown = Math.min(this.cooldown, 0.4); }
        if (Math.random() < 0.6) ctx.fx.glow.emit(this.pos.x, this.pos.y + 1, this.pos.z, 0, 0.5, 0, { life: 0.6, size: 0.35, r: 0.35, g: 0.52, b: 0.8, a: 0.6, gravity: 0.5, drag: 2 });
        break;
      }
      case 'attack': {
        const a = this.attack;
        const st = this.stateT;
        armA = st < a.windup ? -2.4 * easeInOut(st / a.windup) : st < a.windup + a.active ? -2.4 + 3.0 * easeOut((st - a.windup) / a.active) : 0.6 * (1 - Math.min(1, (st - a.windup - a.active) / a.recovery));
        if (st > a.windup * 0.6 && st < a.windup + a.active) { tvx = this.facing.x * a.lunge; tvz = this.facing.z * a.lunge; }
        if (d < 1.2) { tvx = 0; tvz = 0; }
        const ph = this.runAttack(dt, ctx, this.clawTip, OR);
        if (ph === 'done') { this.setState('drift'); this.cooldown = 1.2 + Math.random(); }
        break;
      }
      case 'recoil':
        armA = 1.2 * (1 - this.stateT / 0.8);
        tvx = -this.facing.x * 2; tvz = -this.facing.z * 2;
        if (this.stateT > 0.8) this.setState('drift');
        break;
      case 'flinch':
        tvx = -this.facing.x * 1.5; tvz = -this.facing.z * 1.5;
        if (this.stateT > 0.3) this.setState('drift');
        break;
      case 'broken':
        this.alpha = 0.45 + Math.sin(t * 12) * 0.1;
        if (this.stateT > 3.0) { this.alpha = 1; this.posture.reset(); this.setState('drift'); }
        break;
      case 'dying': {
        const k = Math.min(1, this.stateT / 1.2);
        this.alpha = 1 - k;
        this.body.scale.set(1 + k * 0.4, 1 - k * 0.6, 1 + k * 0.4);
        if (Math.random() < 0.7 && k < 1) ctx.fx.glow.emit(this.pos.x + (Math.random() - 0.5), this.pos.y + 1 + Math.random(), this.pos.z + (Math.random() - 0.5), 0, 1.2, 0, { life: 1, size: 0.3, r: 0.35, g: 0.52, b: 0.85, a: 0.7, gravity: 1, drag: 1 });
        this.mat.opacity = 0.5 * this.alpha;
        if (k >= 1) this.root.visible = false;
        this.root.position.copy(this.pos);
        return;
      }
      default: break;
    }
    if (wantYaw !== null) this.face(wantYaw, dt, 7);
    this.vel.x += (tvx - this.vel.x) * Math.min(1, dt * 5);
    this.vel.z += (tvz - this.vel.z) * Math.min(1, dt * 5);
    this.moveAndCollide(dt, ctx, this.hover + Math.sin(t * 1.7 + this.home.x) * 0.12);
    // Ripples on the black water below.
    if (ctx.water && ctx.water.contains(this.pos.x, this.pos.z, this.pos.y - this.hover) && Math.random() < dt * 2.5) ctx.water.addRipple(this.pos.x, this.pos.z, 0.6);
    // Animate.
    for (let i = 0; i < this.strips.length; i++) this.strips[i].rotation.x = Math.sin(t * 3 + i * 1.3) * 0.35 - Math.hypot(this.vel.x, this.vel.z) * 0.08;
    this.arms[0].rotation.x = armA; this.arms[1].rotation.x = armA * 0.6 + Math.sin(t * 2) * 0.1;
    const fl = this.flinchAmount(dt);
    this.body.rotation.set(-Math.abs(fl) * 0.45 + (this.state === 'broken' ? 0.5 : 0), fl * 0.6, fl * 0.2);
    this.mat.opacity = 0.5 * this.alpha;
    this.mat.emissiveIntensity = this.state === 'broken' ? 0.15 : 0.42 + Math.sin(t * 3 + this.home.z) * 0.12;
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
  }

  startDash(p) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const fx = (p.pos.x - this.pos.x), fz = (p.pos.z - this.pos.z);
    const d = Math.hypot(fx, fz) || 1;
    const close = d > 9 ? 0.6 : -0.2;
    this.dashV = new THREE.Vector3((-fz / d * side + fx / d * close) * 13, 0, (fx / d * side + fz / d * close) * 13);
    this.setState('dash');
  }
}

// ------------------------------------------------------------------ PROJECTILES
export class Projectiles {
  constructor(scene) {
    this.scene = scene;
    this.pool = [];
    const mat = new THREE.MeshBasicMaterial({ color: 0x9fc4ff });
    const halo = new THREE.MeshBasicMaterial({ color: 0x3f6db8, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < 12; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), mat));
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), halo));
      g.visible = false;
      scene.add(g);
      this.pool.push({ g, active: false, pos: g.position, vel: new THREE.Vector3(), owner: 'enemy', shooter: null, life: 0 });
    }
  }
  fire(from, target, shooter) {
    const b = this.pool.find((x) => !x.active);
    if (!b) return;
    b.active = true; b.g.visible = true; b.owner = 'enemy'; b.shooter = shooter; b.life = 6; b.target = target;
    b.pos.copy(from);
    _v.set(target.pos.x, target.pos.y + 1.2, target.pos.z).sub(from).normalize().multiplyScalar(7);
    b.vel.copy(_v);
    b.g.children[0].material.color.setHex(0x9fc4ff);
  }
  reflect(b) {
    b.owner = 'player';
    b.life = 4;
    const s = b.shooter;
    if (s && s.alive) _v.set(s.pos.x, s.pos.y + 1.2, s.pos.z).sub(b.pos).normalize().multiplyScalar(15);
    else _v.copy(b.vel).multiplyScalar(-2);
    b.vel.copy(_v);
    b.g.children[0].material.color.setHex(0xffd27a);
  }
  update(dt, ctx) {
    const p = ctx.player;
    for (const b of this.pool) {
      if (!b.active) continue;
      b.life -= dt;
      // Gentle homing.
      if (b.owner === 'enemy' && p.alive) {
        _v.set(p.pos.x, p.pos.y + 1.2, p.pos.z).sub(b.pos).normalize().multiplyScalar(b.vel.length());
        b.vel.lerp(_v, Math.min(1, dt * 0.8));
      } else if (b.owner === 'player' && b.shooter && b.shooter.alive) {
        _v.set(b.shooter.pos.x, b.shooter.pos.y + 1.2, b.shooter.pos.z).sub(b.pos).normalize().multiplyScalar(15);
        b.vel.lerp(_v, Math.min(1, dt * 4));
      }
      b.pos.addScaledVector(b.vel, dt);
      b.g.children[1].scale.setScalar(0.85 + Math.sin(ctx.time * 20) * 0.15);
      if (Math.random() < 0.8) ctx.fx.glow.emit(b.pos.x, b.pos.y, b.pos.z, 0, 0, 0, { life: 0.35, size: 0.22, r: b.owner === 'enemy' ? 0.35 : 1, g: b.owner === 'enemy' ? 0.55 : 0.75, b: b.owner === 'enemy' ? 0.95 : 0.3, a: 0.7, gravity: 0, drag: 0 });
      let done = b.life <= 0 || ctx.world.pointBlocked(b.pos.x, b.pos.y, b.pos.z);
      if (!done && b.owner === 'enemy' && p.alive) {
        _v2.set(p.pos.x, p.pos.y + 1.1, p.pos.z);
        if (_v2.distanceTo(b.pos) < 0.65) {
          const res = ctx.strikePlayer({ pos: b.pos, kind: 'bolt', name: 'Soul bolt', bolt: b }, SOUL_BOLT);
          if (res === 'parried') { this.reflect(b); continue; }
          done = true;
        }
      }
      if (!done && b.owner === 'player') {
        for (const e of ctx.enemies) {
          if (!e.alive) continue;
          _v2.set(e.pos.x, e.pos.y + (e.lockHeight ?? 1.2), e.pos.z);
          if (_v2.distanceTo(b.pos) < 0.6 + e.radius) { ctx.onBoltHitEnemy(e, b); done = true; break; }
        }
      }
      if (done) {
        b.active = false; b.g.visible = false;
        ctx.fx.glow.burst(b.pos.x, b.pos.y, b.pos.z, 14, 3, { life: 0.5, size: 0.12, r: 0.4, g: 0.6, b: 1, gravity: -2 });
      }
    }
  }
  clear() { for (const b of this.pool) { b.active = false; b.g.visible = false; } }
}

// ------------------------------------------------------------------ VAELEN, THE CORRUPTED WARDEN
const B = (o) => ({ body: 0, bodyY: 0, shRx: -0.4, shRz: -0.2, elR: -1.0, shLx: -0.6, shLz: 0.35, elL: -0.9, crouch: 0, ...o });
const V_REST = B({});
const VAELEN_ATTACKS = {
  s1: { name: 's1', windup: 0.95, raise: 0.42, active: 0.18, recovery: 0.24, range: 4.3, arc: 0.1, damage: 30, guardCost: 40, parryable: true, lunge: 3.5, chain: 's2', posture: 34 },
  s2: { name: 's2', windup: 0.52, active: 0.18, recovery: 0.24, range: 4.3, arc: 0.1, damage: 30, guardCost: 40, parryable: true, lunge: 3.5, chain: 's3', posture: 34 },
  s3: { name: 's3', windup: 1.1, raise: 0.45, active: 0.2, recovery: 1.05, range: 4.4, arc: 0.55, damage: 44, guardCost: 60, parryable: true, lunge: 2.5, posture: 46 },
  lunge: { name: 'lunge', windup: 1.0, raise: 0.42, active: 0.3, recovery: 0.95, range: 3.6, arc: 0.7, damage: 38, guardCost: 50, parryable: true, lunge: 14, posture: 40 },
  sweep: { name: 'sweep', windup: 1.2, raise: 0.5, active: 0.22, recovery: 0.85, range: 4.8, arc: -0.15, damage: 40, guardCost: 0, parryable: true, unblockable: true, lunge: 1.5, posture: 50 },
  slam: { name: 'slam', windup: 1.25, raise: 0.55, active: 0.12, recovery: 1.1, range: 3.2, arc: 0.2, damage: 32, guardCost: 0, parryable: false, unblockable: true, lunge: 1, posture: 0, shockwave: true },
  // Delayed overhead: a long, trembling hold that punishes a panic roll. Gold: parry it late.
  delayed: { name: 'delayed', windup: 1.65, raise: 0.45, glintLead: 0.3, active: 0.18, recovery: 1.0, range: 4.4, arc: 0.55, damage: 46, guardCost: 60, parryable: true, lunge: 2.5, posture: 52 },
  // Spinning wide sweep: hits all around. Gold: parryable.
  spin: { name: 'spin', windup: 0.95, raise: 0.45, active: 0.55, recovery: 0.9, range: 4.6, arc: -1, damage: 34, guardCost: 46, parryable: true, lunge: 2.0, posture: 40 },
  // Phase two: lunging abyssal thrust that cracks the floor. Crimson: roll.
  abyss: { name: 'abyss', windup: 1.05, raise: 0.45, active: 0.42, recovery: 1.0, range: 3.4, arc: 0.7, damage: 42, guardCost: 0, parryable: false, unblockable: true, lunge: 16, posture: 0, cracks: true },
};
const V_POSES = {
  s1: [B({ bodyY: -0.85, shRx: -1.4, shRz: -1.25, elR: -0.5 }), B({ bodyY: 0.9, shRx: -1.4, shRz: 0.8, elR: -0.2, body: 0.15 })],
  s2: [B({ bodyY: 0.85, shRx: -1.35, shRz: 0.85, elR: -1.1 }), B({ bodyY: -0.9, shRx: -1.3, shRz: -1.3, elR: -0.2, body: 0.15 })],
  s3: [B({ body: -0.3, shRx: -2.95, shRz: -0.15, elR: -0.3 }), B({ body: 0.5, shRx: -0.6, shRz: -0.05, elR: -0.05, crouch: 0.4 })],
  lunge: [B({ bodyY: -0.5, shRx: -0.9, shRz: -0.3, elR: -2.0, crouch: 0.3 }), B({ bodyY: 0.25, body: 0.4, shRx: -1.55, shRz: 0, elR: -0.05, crouch: 0.2 })],
  sweep: [B({ bodyY: -1.3, body: 0.2, shRx: -0.9, shRz: -1.4, elR: -0.3, crouch: 0.5 }), B({ bodyY: 1.3, body: 0.25, shRx: -0.9, shRz: 1.1, elR: -0.2, crouch: 0.5 })],
  slam: [B({ body: -0.35, shRx: -3.1, shRz: 0.1, elR: -0.2, shLx: -2.6, shLz: -0.1, elL: -0.4 }), B({ body: 0.75, shRx: -0.4, shRz: 0, elR: 0, shLx: -0.5, elL: -0.3, crouch: 0.8 })],
  delayed: [B({ body: -0.42, bodyY: -0.2, shRx: -3.15, shRz: -0.25, elR: -0.55, shLx: -1.2, shLz: 0.6, crouch: 0.2 }), B({ body: 0.62, shRx: -0.5, shRz: -0.05, elR: -0.05, crouch: 0.55 })],
  spin: [B({ bodyY: -1.5, body: 0.15, shRx: -1.25, shRz: -1.45, elR: -0.15, shLz: 1.0, crouch: 0.4 }), B({ bodyY: -1.4, body: 0.15, shRx: -1.25, shRz: -1.45, elR: -0.1, shLz: 1.0, crouch: 0.35 })],
  abyss: [B({ bodyY: -0.6, body: 0.1, shRx: -0.8, shRz: -0.35, elR: -2.1, crouch: 0.45 }), B({ bodyY: 0.2, body: 0.5, shRx: -1.6, shRz: 0, elR: -0.02, crouch: 0.3 })],
};
const V_KNEEL = B({ body: 0.75, shRx: -0.2, shRz: -0.5, elR: -0.3, shLx: -0.1, shLz: 0.6, elL: -0.3, crouch: 1 });
const V_ROAR = B({ body: -0.45, shRx: -0.5, shRz: -1.2, elR: -0.4, shLx: -0.5, shLz: 1.2, elL: -0.4 });
const V_RECOIL = B({ body: -0.45, bodyY: 0.3, shRx: -2.0, shRz: -0.8, elR: -0.4, shLz: 0.9 });

export class Vaelen extends Enemy {
  constructor(scene, spawn, mats) {
    super('boss', scene, spawn);
    this.name = 'Vaelen, the Corrupted Warden';
    this.radius = 1.05; this.height = 3.4; this.reach = 0.6;
    this.lockHeight = 2.4;
    this.hp = new Gauge(1400);
    this.posture = new Posture(320, 10, 2.6);
    this.phase = 1;
    this.state = 'dormant';
    this.pose = { ...V_KNEEL };
    this.speedMul = 1;
    this.walkPhase = 0;
    const plate = mats.steel.clone(); plate.color.set(0x4a4650); plate.roughness = 0.6;
    const dark = mats.iron;
    const r = this.root;
    const S = 1.8;
    this.rig = new THREE.Group(); this.rig.scale.setScalar(S); r.add(this.rig);
    this.hips = new THREE.Group(); this.hips.position.y = 1.0; this.rig.add(this.hips);
    mesh(this.hips, new THREE.CylinderGeometry(0.2, 0.27, 0.5, 14, 1, true), dark, 0, -0.18, 0, 0, 0, 0, 1, 1, 0.85);
    this.torso = new THREE.Group(); this.torso.position.y = 0.08; this.hips.add(this.torso);
    mesh(this.torso, new THREE.CylinderGeometry(0.3, 0.21, 0.5, 16), plate, 0, 0.25, 0, 0, 0, 0, 1, 1, 0.72);
    mesh(this.torso, new THREE.BoxGeometry(0.06, 0.4, 0.04), mats.gold, 0, 0.27, 0.2, -0.15);
    const head = new THREE.Group(); head.position.y = 0.62; this.torso.add(head);
    this.headG = head;
    mesh(head, new THREE.CylinderGeometry(0.13, 0.15, 0.26, 12), plate);
    mesh(head, new THREE.SphereGeometry(0.14, 12, 8, 0, TAU, 0, Math.PI / 2), plate, 0, 0.12, 0);
    for (const s of [-1, 1]) mesh(head, new THREE.ConeGeometry(0.04, 0.34, 6), dark, 0.12 * s, 0.26, -0.02, -0.3, 0, -0.55 * s);
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0x8c4bb5 });
    mesh(head, new THREE.BoxGeometry(0.17, 0.018, 0.02), this.eyeMat, 0, 0.02, 0.14);
    const arm = (s) => {
      const sh = new THREE.Group(); sh.position.set(0.33 * s, 0.48, 0); this.torso.add(sh);
      mesh(sh, new THREE.SphereGeometry(0.17, 12, 8, 0, TAU, 0, Math.PI * 0.6), plate, 0.03 * s, 0.03, 0, 0, 0, -0.5 * s, 1.15, 0.95, 1.1);
      for (let k = 0; k < 3; k++) mesh(sh, new THREE.ConeGeometry(0.03, 0.16, 5), dark, 0.05 * s, 0.14, -0.06 + k * 0.06, 0, 0, -0.4 * s);
      mesh(sh, new THREE.CylinderGeometry(0.075, 0.07, 0.32, 10), plate, 0, -0.17, 0);
      const el = new THREE.Group(); el.position.y = -0.34; sh.add(el);
      mesh(el, new THREE.CylinderGeometry(0.07, 0.06, 0.32, 10), plate, 0, -0.17, 0);
      const hand = new THREE.Group(); hand.position.y = -0.34; el.add(hand);
      mesh(hand, new THREE.BoxGeometry(0.1, 0.12, 0.1), dark);
      return { sh, el, hand };
    };
    const R = arm(-1), L = arm(1);
    this.shR = R.sh; this.elR = R.el; this.handR = R.hand; this.shL = L.sh; this.elL = L.el; this.handL = L.hand;
    // Greatsword.
    this.bladeMat = mats.steel.clone(); this.bladeMat.color.set(0x6d6a74);
    this.bladeMat.emissive = new THREE.Color(0x9a2a7a); this.bladeMat.emissiveIntensity = 0;
    const gs = new THREE.Group(); gs.position.y = -0.04; this.handR.add(gs);
    mesh(gs, new THREE.CylinderGeometry(0.025, 0.028, 0.32, 8), mats.leather, 0, 0.06, 0);
    mesh(gs, new THREE.BoxGeometry(0.42, 0.05, 0.06), dark, 0, -0.12, 0);
    mesh(gs, new THREE.BoxGeometry(0.09, 1.45, 0.018), this.bladeMat, 0, -0.86, 0);
    mesh(gs, new THREE.ConeGeometry(0.064, 0.16, 4), this.bladeMat, 0, -1.66, 0, Math.PI, Math.PI / 4, 0, 1, 1, 0.2);
    this.bladePoints = [0.3, 0.7, 1.1, 1.5].map((y) => { const o = new THREE.Object3D(); o.position.y = -0.12 - y; gs.add(o); return o; });
    this.weaponTip = this.bladePoints[3];
    // Corruption lantern in the left hand.
    const lan = new THREE.Group(); lan.position.y = -0.18; this.handL.add(lan);
    mesh(lan, new THREE.TorusGeometry(0.05, 0.012, 6, 12), dark, 0, 0.12, 0);
    mesh(lan, new THREE.CylinderGeometry(0.11, 0.11, 0.04, 8), dark, 0, 0.06, 0);
    mesh(lan, new THREE.CylinderGeometry(0.12, 0.12, 0.04, 8), dark, 0, -0.22, 0);
    for (let k = 0; k < 4; k++) { const a = k / 4 * TAU; mesh(lan, new THREE.BoxGeometry(0.02, 0.28, 0.02), dark, Math.cos(a) * 0.1, -0.08, Math.sin(a) * 0.1); }
    this.lanternMat = new THREE.MeshBasicMaterial({ color: 0xb46ae0, transparent: true, opacity: 0.85 });
    mesh(lan, new THREE.SphereGeometry(0.07, 10, 8), this.lanternMat, 0, -0.08, 0).castShadow = false;
    this.lanternLight = new THREE.PointLight(0x9a4bd6, 0, 14, 1.6);
    this.lanternLight.position.y = -0.08;
    lan.add(this.lanternLight);
    this.lanternObj = lan;
    const leg = (s) => {
      const th = new THREE.Group(); th.position.set(0.13 * s, -0.05, 0); this.hips.add(th);
      mesh(th, new THREE.CylinderGeometry(0.1, 0.08, 0.45, 10), plate, 0, -0.22, 0);
      const kn = new THREE.Group(); kn.position.y = -0.46; th.add(kn);
      mesh(kn, new THREE.CylinderGeometry(0.08, 0.065, 0.46, 10), plate, 0, -0.23, 0);
      mesh(kn, new THREE.BoxGeometry(0.13, 0.08, 0.26), dark, 0, -0.48, 0.04);
      return { th, kn };
    };
    this.legL = leg(1); this.legR = leg(-1);
    // Tattered sable mantle: an 8x8 Verlet sheet.
    this.cloth = new VerletCloth(8, 8, 0.24);
    for (let i = 0; i < 8; i++) this.cloth.pinned[i] = 1;
    const cg = new THREE.BufferGeometry();
    this.clothAttr = new THREE.BufferAttribute(this.cloth.pos, 3).setUsage(THREE.DynamicDrawUsage);
    cg.setAttribute('position', this.clothAttr);
    const uv = []; for (let rr = 0; rr < 8; rr++) for (let c = 0; c < 8; c++) uv.push(c / 7, 1 - rr / 7);
    cg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const idx = []; for (let rr = 0; rr < 7; rr++) for (let c = 0; c < 7; c++) { const a = rr * 8 + c; idx.push(a, a + 8, a + 1, a + 1, a + 8, a + 9); }
    cg.setIndex(idx);
    const mantleMat = new THREE.MeshStandardMaterial({ color: 0x2a1d30, map: mats.textures.cloak, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 });
    this.mantle = new THREE.Mesh(cg, mantleMat);
    this.mantle.frustumCulled = false; this.mantle.castShadow = true;
    scene.add(this.mantle);
    this.clothReady = false;
  }

  get phaseLabel() { return this.phase === 1 ? 'I' : 'II'; }

  awaken() { if (this.state === 'dormant') { this.setState('awaken'); this.aggro = true; } }

  takeHit(hit, ctx) {
    if (this.state === 'dormant' || this.state === 'awaken' || this.state === 'ignite' || this.dead) return { killed: false, broke: false, damage: 0 };
    const r = super.takeHit({ ...hit, posture: hit.posture * 0.6 }, ctx);
    if (!r.killed && this.phase === 1 && this.hp.value <= this.hp.max * 0.5 && this.state !== 'broken') this.ignite(ctx);
    return r;
  }

  ignite(ctx) {
    this.phase = 2;
    this.speedMul = 1.22;
    this.setState('ignite');
    this.attack = null;
    this.posture.reset();
    ctx.onBossPhase?.(this, 2);
  }

  onParried(ctx, postureDmg) {
    if (this.dead || this.state === 'ignite') return;
    const broke = this.posture.hit(postureDmg);
    if (broke) this.breakPosture(ctx);
    else {
      // Vaelen shrugs off most parries but the last hit of a chain staggers him.
      if (!this.attack?.chain) { this.setState('recoil'); this.attack = null; }
    }
  }

  chooseAttack(d) {
    const r = Math.random();
    const A = VAELEN_ATTACKS;
    if (this.phase === 2) {
      if (d > 5 && r < 0.55) return A.abyss;
      if (r < 0.22 && d < 7) return A.slam;
      if (r < 0.34 && d < 4.2) return A.spin;
    }
    if (d > 5.5) return A.lunge;
    if (r < 0.14 && d < 4.4) return A.spin;
    if (r < 0.32) return A.delayed;
    if (d < 3.2 && r < 0.48) return A.sweep;
    if (r < 0.88) return A.s1;
    return A.lunge;
  }

  startAttack(atk) {
    const m = this.speedMul;
    super.startAttack(m === 1 ? atk : { ...atk, windup: atk.windup / m, raise: (atk.raise ?? atk.windup) / m, recovery: atk.recovery / m });
    this.spinYaw = 0;
  }

  update(dt, ctx) {
    this.stateT += dt;
    this.posture.update(dt, 1);
    const p = ctx.player;
    const d = this.distTo(p.pos);
    const P = this.pose;
    let speed = 0, wantYaw = null;
    switch (this.state) {
      case 'dormant':
        lerpP(P, P, V_KNEEL, Math.min(1, dt * 4));
        break;
      case 'awaken': {
        const k = Math.min(1, this.stateT / 2.6);
        lerpP(P, V_KNEEL, k < 0.6 ? V_KNEEL : V_ROAR, k < 0.6 ? 0 : easeInOut((k - 0.6) / 0.4));
        if (this.stateT > 2.6) { this.setState('chase'); this.cooldown = 0.6; }
        wantYaw = this.yawTo(p.pos);
        break;
      }
      case 'ignite': {
        const k = Math.min(1, this.stateT / 2.4);
        lerpP(P, P, V_ROAR, Math.min(1, dt * 6));
        if (this.stateT > 0.6 && !this.ignited) { this.ignited = true; ctx.onBossIgnite?.(this); }
        if (k >= 1) { this.setState('chase'); this.cooldown = 0.3; }
        break;
      }
      case 'chase': {
        lerpP(P, P, V_REST, Math.min(1, dt * 6));
        if (!p.alive) break;
        wantYaw = this.yawTo(p.pos);
        this.cooldown -= dt;
        if (d > 3.4) speed = (d > 8 ? 3.6 : 2.6) * this.speedMul;
        if (this.cooldown <= 0 && Math.abs(wrap(wantYaw - this.yaw)) < 0.45) this.startAttack(this.chooseAttack(d));
        break;
      }
      case 'attack': {
        const a = this.attack;
        const t = this.stateT;
        if (t < a.windup * 0.75) wantYaw = this.yawTo(p.pos);
        const base = a.name.replace(/^s([123])$/, 's$1');
        const [W, E] = V_POSES[base];
        if (t < a.windup) this.windupPose(P, V_REST, W, t, a);
        else if (t < a.windup + a.active) lerpP(P, W, E, easeOut((t - a.windup) / a.active));
        else lerpP(P, E, V_REST, easeInOut(Math.min(1, (t - a.windup - a.active) / a.recovery)));
        const lt = (t - a.windup * 0.6) / (a.active + a.windup * 0.4);
        if (lt > 0 && lt < 1 && d > 2.2) speed = a.lunge * Math.sin(lt * Math.PI);
        if (a.name === 'abyss') { const at = (t - a.windup) / a.active; speed = at > 0 && at < 1 ? a.lunge * Math.sin(at * Math.PI) : 0; if (at > 0 && at < 1) wantYaw = null; }
        // The spinning sweep turns the whole body through a full circle.
        if (a.name === 'spin') { const st2 = (t - a.windup) / a.active; this.spinYaw = st2 > 0 ? Math.min(1, st2) * Math.PI * 2 : 0; if (st2 > 0) wantYaw = null; }
        const ph = this.runAttack(dt, ctx, this.weaponTip, OR);
        if (ph === 'active' && a.cracks && Math.random() < 0.6) {
          ctx.cracks?.spawn(this.pos.x + (Math.random() - 0.5), this.pos.y, this.pos.z + (Math.random() - 0.5), 1.2 + Math.random());
          ctx.fx.glow.emit(this.pos.x, this.pos.y + 0.2, this.pos.z, (Math.random() - 0.5) * 2, 2 + Math.random() * 2, (Math.random() - 0.5) * 2, { life: 0.7, size: 0.28, r: 0.7, g: 0.2, b: 0.9, gravity: -4, drag: 1 });
        }
        if (ph === 'active' && a.shockwave && !this.slammed) {
          this.slammed = true;
          this.weaponTip.getWorldPosition(_v);
          ctx.spawnShockwave?.(this, _v);
        }
        if (ph === 'active' && a.name !== 'slam' && !this.swung) { this.swung = true; ctx.onBossSwing?.(this, a); }
        if (ph === 'done') {
          this.slammed = false; this.swung = false; this.spinYaw = 0;
          const chainLen = this.phase === 2 ? 4 : 3;
          this.chainCount = (this.chainCount || 0) + 1;
          if (a.chain && d < 5.5) this.startAttack(VAELEN_ATTACKS[a.chain]);
          else if (this.phase === 2 && a.name === 's3' && this.chainCount < chainLen + 1 && Math.random() < 0.6) this.startAttack(VAELEN_ATTACKS.lunge);
          else { this.chainCount = 0; this.setState('chase'); this.cooldown = (this.phase === 2 ? 0.45 : 0.85) + Math.random() * 0.6; }
        }
        break;
      }
      case 'recoil':
        lerpP(P, V_RECOIL, V_REST, easeInOut(Math.min(1, this.stateT / 1.0)));
        this.vel.set(-this.facing.x * 1.2, 0, -this.facing.z * 1.2);
        if (this.stateT > 1.0) { this.setState('chase'); this.cooldown = 0.35; }
        break;
      case 'broken':
        lerpP(P, P, V_KNEEL, Math.min(1, dt * 7));
        if (this.stateT > 4.2) { this.posture.reset(); this.setState('chase'); this.cooldown = 0.2; }
        break;
      case 'dying': {
        lerpP(P, P, V_KNEEL, Math.min(1, dt * 3));
        const k = Math.min(1, Math.max(0, this.stateT - 1.4) / 2.2);
        this.rig.scale.set(1.8 * (1 + k * 0.1), 1.8 * (1 - k * 0.92), 1.8 * (1 + k * 0.1));
        this.lanternLight.intensity = 30 * (1 - k);
        if (Math.random() < 0.9 && k < 1) ctx.fx.glow.emit(this.pos.x + (Math.random() - 0.5) * 1.5, this.pos.y + Math.random() * 3, this.pos.z + (Math.random() - 0.5) * 1.5, 0, 1.6, 0, { life: 1.2, size: 0.3, r: 0.6, g: 0.3, b: 0.9, a: 0.8, gravity: 1.5, drag: 1 });
        if (k >= 1) { this.root.visible = false; this.mantle.visible = false; }
        break;
      }
      default: break;
    }
    if (wantYaw !== null) this.face(wantYaw, dt, this.state === 'attack' ? 4 : 5);
    if (this.state === 'chase' || this.state === 'attack') {
      const tx = this.facing.x * speed, tz = this.facing.z * speed;
      this.vel.x += (tx - this.vel.x) * Math.min(1, dt * 7);
      this.vel.z += (tz - this.vel.z) * Math.min(1, dt * 7);
    } else if (this.state !== 'recoil') this.vel.multiplyScalar(Math.max(0, 1 - dt * 8));
    this.moveAndCollide(dt, ctx);
    // Pose.
    const mv = Math.hypot(this.vel.x, this.vel.z);
    this.walkPhase += dt * mv * 1.4;
    const sw = Math.sin(this.walkPhase) * Math.min(1, mv / 3) * 0.45;
    if (mv > 0.6 && Math.sign(Math.sin(this.walkPhase)) !== this.stepSign) { this.stepSign = Math.sign(Math.sin(this.walkPhase)); ctx.onEnemyStep?.(this); }
    this.hips.position.y = 1.0 - P.crouch * 0.28;
    const fl = this.flinchAmount(dt) * 0.35;
    this.torso.rotation.set(P.body - Math.abs(fl) * 0.3, P.bodyY + fl * 0.5, 0);
    this.headG.rotation.x += ((this.state === 'broken' || this.state === 'dying' ? 0.7 : 0) - this.headG.rotation.x) * Math.min(1, dt * 5);
    this.shR.rotation.set(P.shRx, 0, P.shRz); this.elR.rotation.set(P.elR, 0, 0);
    this.shL.rotation.set(P.shLx, 0, P.shLz); this.elL.rotation.set(P.elL, 0, 0);
    this.legL.th.rotation.x = sw - P.crouch * 1.3; this.legR.th.rotation.x = -sw - P.crouch * 0.4;
    this.legL.kn.rotation.x = Math.max(0, -sw) + P.crouch * 1.6; this.legR.kn.rotation.x = Math.max(0, sw) + P.crouch * 2.0;
    // Abyssal ignition: blade burns crimson-violet in phase two.
    const fire = this.phase === 2 && !this.dead ? 1 : 0;
    this.bladeMat.emissiveIntensity = fire * (1.6 + Math.sin(ctx.time * 9) * 0.4);
    if (fire && this.root.visible) {
      for (const bp of this.bladePoints) {
        if (Math.random() < 0.55) {
          bp.getWorldPosition(_v3);
          ctx.fx.glow.emit(_v3.x, _v3.y, _v3.z, (Math.random() - 0.5) * 0.6, 1.4 + Math.random(), (Math.random() - 0.5) * 0.6, { life: 0.45, size: 0.26, r: 0.85, g: 0.18, b: 0.6, a: 0.9, gravity: 2, drag: 1.5 });
        }
      }
    }
    if (!this.dead) this.lanternLight.intensity = this.state === 'dormant' ? 6 : 22 + Math.sin(ctx.time * 5) * 4 + fire * 10;
    this.eyeMat.color.setHex(this.state === 'broken' ? 0x3a2448 : 0x8c4bb5);
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw + (this.spinYaw || 0);
    this.root.updateMatrixWorld(true);
    this.updateMantle(dt, ctx);
  }

  updateMantle(dt, ctx) {
    const cl = this.cloth;
    const m = this.torso.matrixWorld;
    for (let i = 0; i < 8; i++) {
      const u = i / 7 - 0.5;
      _v.set(-u * 0.62, 0.52, -0.17 + Math.abs(u) * 0.1).applyMatrix4(m);
      if (!this.clothReady) cl.pin(i, _v.x, _v.y, _v.z); else cl.movePin(i, _v.x, _v.y, _v.z);
    }
    if (!this.clothReady) {
      for (let rr = 1; rr < 8; rr++) for (let c = 0; c < 8; c++) {
        const i = rr * 8 + c; cl.pos[i * 3] = cl.pos[c * 3] - this.facing.x * 0.1 * rr; cl.pos[i * 3 + 1] = cl.pos[c * 3 + 1] - rr * 0.24; cl.pos[i * 3 + 2] = cl.pos[c * 3 + 2] - this.facing.z * 0.1 * rr;
      }
      cl.prev.set(cl.pos);
      this.clothReady = true;
    }
    const w = ctx.wind;
    cl.step(dt, w.x * 0.4, -9.8, w.z * 0.4, 0.98, 4);
    this.torso.getWorldPosition(_v);
    cl.collideSphere(_v.x - this.facing.x * 0.05, _v.y + 0.4, _v.z - this.facing.z * 0.05, 0.58);
    this.hips.getWorldPosition(_v);
    cl.collideSphere(_v.x, _v.y - 0.2, _v.z, 0.5);
    cl.floor(this.pos.y + 0.04);
    this.clothAttr.needsUpdate = true;
    this.mantle.geometry.computeVertexNormals();
  }

  dispose() { super.dispose(); this.scene.remove(this.mantle); }
}

// ------------------------------------------------------------------ SHOCKWAVE
export class Shockwaves {
  constructor(scene) {
    this.items = [];
    const mat = new THREE.MeshBasicMaterial({ color: 0xa04bd6, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64), mat.clone());
      m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 9;
      scene.add(m);
      this.items.push({ m, r: 0, active: false, hit: false, center: new THREE.Vector3(), owner: null, pillarsHit: new Set() });
    }
  }
  spawn(center, owner) {
    const it = this.items.find((x) => !x.active) || this.items[0];
    it.active = true; it.r = 0.5; it.hit = false; it.owner = owner; it.center.copy(center); it.pillarsHit.clear();
    it.m.position.set(center.x, center.y + 0.08, center.z);
    it.m.visible = true;
  }
  update(dt, ctx) {
    for (const it of this.items) {
      if (!it.active) continue;
      it.r += dt * 10;
      it.m.scale.set(it.r, it.r, 1);
      it.m.material.opacity = Math.max(0, 0.85 * (1 - it.r / 16));
      // Emit motes along the front.
      for (let k = 0; k < 6; k++) {
        const a = Math.random() * TAU;
        ctx.fx.glow.emit(it.center.x + Math.cos(a) * it.r, it.center.y + 0.15, it.center.z + Math.sin(a) * it.r, 0, 1.5 + Math.random(), 0, { life: 0.5, size: 0.3, r: 0.6, g: 0.25, b: 0.85, a: 0.8, gravity: -1, drag: 1 });
      }
      const p = ctx.player;
      const d = Math.hypot(p.pos.x - it.center.x, p.pos.z - it.center.z);
      if (!it.hit && p.alive && Math.abs(d - it.r) < 0.75 && p.pos.y - it.center.y < 0.8) {
        it.hit = true;
        ctx.strikePlayer({ pos: it.center, kind: 'shockwave', name: 'Abyssal shockwave' }, { name: 'shockwave', damage: 30, parryable: false, unblockable: true });
      }
      for (const pl of ctx.pillars) {
        if (!pl.alive || it.pillarsHit.has(pl)) continue;
        const dp = Math.hypot(pl.pos.x - it.center.x, pl.pos.z - it.center.z);
        if (Math.abs(dp - it.r) < 0.9) { it.pillarsHit.add(pl); ctx.onPillarHit?.(pl); }
      }
      if (it.r > 16) { it.active = false; it.m.visible = false; }
    }
  }
  clear() { for (const it of this.items) { it.active = false; it.m.visible = false; } }
}

export function createEnemy(spawn, scene, mats) {
  if (spawn.type === 'sentinel') return new Sentinel(scene, spawn, mats);
  if (spawn.type === 'wraith') return new Wraith(scene, spawn, mats);
  throw new Error(`Unknown enemy type ${spawn.type}`);
}

export { VAELEN_ATTACKS, SENTINEL_ATTACKS };
