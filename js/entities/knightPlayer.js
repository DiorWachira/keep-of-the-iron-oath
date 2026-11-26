// The Oath-Bound Knight.
//
// Rig:  root → body (roll pivot) → hips → spine → chest → head / shoulderL / shoulderR → hands → sword / shield
//                               → legRoot → thighs → knees
// Look: after the concept art — a crowned great helm with a burning eye slit, layered blued
//       pauldrons, mail at every joint, gauntlets, tassets, a tattered oxblood cloak and a
//       wheel-pommel longsword.
// Motion: every move is a keyframed timeline in four phases (core/moves.js). Joints sample the
//       timeline with a kinetic-chain lag (hips → spine → chest → arm), so the hips snap first
//       and the sword arm whips through last. Root motion lunges respect wall collision, the
//       blade's swept segment is tested against enemy bodies each step, and the cloak follows.
import * as THREE from 'three';
import { VerletCloth } from '../core/verlet.js';
import { Stamina, Gauge, PARRY_COOLDOWN, segmentDistance } from '../core/combat.js';
import {
  MOVES, phaseOf, canChain, canDodgeCancel, lungeSpeed, attackStats,
  HEAVY_HOLD, CHARGE_FULL, CHARGE_MAX, RIPOSTE_WINDOW, RISING_WINDOW,
} from '../core/moves.js';
import { shieldFace } from '../world/textures.js';

const RADIUS = 0.42;
const HEIGHT = 1.85;
const RUN = 5.0, SPRINT = 7.4, GUARD_WALK = 2.0, CHARGE_WALK = 1.1;
const DODGE_TIME = 0.62, BACKSTEP_TIME = 0.42;
const HEAL_AMOUNT = 45;
const GRAVITY = 26;
const LAG = 0.024; // normalised kinetic-chain delay per joint group

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _pin = new THREE.Vector3();
const _base = new THREE.Vector3(), _tip = new THREE.Vector3(), _mid = new THREE.Vector3();
const A3 = () => [0, 0, 0];
const _p1 = A3(), _q1 = A3(), _p2 = A3(), _q2 = A3();

const EASE = {
  lin: (t) => t,
  inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  out: (t) => 1 - Math.pow(1 - t, 3),
  in: (t) => t * t * t,
  outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  inExpo: (t) => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
  inOutExpo: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2),
};

// ------------------------------------------------------------------ poses
const GROUPS = {
  core: ['crouch', 'hipsYaw', 'hipsPitch', 'hipsRoll', 'legL', 'legR', 'kneeL', 'kneeR'],
  spine: ['spineYaw', 'spinePitch', 'spineRoll', 'shLx', 'shLy', 'shLz', 'elL', 'wrLx'],
  chest: ['chestYaw', 'headX', 'headY'],
  arm: ['shRx', 'shRy', 'shRz', 'elR', 'wrRx', 'wrRz'],
};
const FIELDS = Object.values(GROUPS).flat();
const LAGS = { core: 0, spine: 1, chest: 2, arm: 3 };

const READY_V = {
  crouch: 0.1, hipsYaw: 0.18, hipsPitch: 0, hipsRoll: 0, legL: 0.18, legR: -0.16, kneeL: 0.1, kneeR: 0.12,
  spineYaw: -0.12, spinePitch: 0.06, spineRoll: 0, shLx: -0.62, shLy: 0, shLz: 0.3, elL: -1.25, wrLx: 0,
  chestYaw: 0, headX: 0.05, headY: 0.06,
  shRx: -0.42, shRy: 0, shRz: -0.22, elR: -1.05, wrRx: -0.55, wrRz: 0.25,
};
const P = (o) => ({ ...READY_V, ...o });
const READY = P({});
const GUARD = P({ crouch: 0.32, hipsYaw: 0.3, spineYaw: 0.32, spinePitch: 0.12, shLx: -1.3, shLz: 0.06, elL: -1.6, shRx: -0.28, shRz: -0.42, elR: -1.45, wrRx: -0.2, wrRz: 0.4, legL: 0.3, legR: -0.28, kneeL: 0.25, kneeR: 0.3, headX: 0.1 });
const SPRINT_P = P({ crouch: 0.15, spinePitch: 0.38, spineYaw: -0.05, shRx: 0.42, shRz: -0.25, elR: -0.45, wrRx: 0.25, wrRz: 0.1, shLx: -0.25, shLz: 0.35, elL: -1.0, headX: -0.2 });
const ROLL = P({ crouch: 1, spinePitch: 0.7, headX: 0.5, shRx: -1.0, elR: -1.8, shLx: -1.1, elL: -1.9 });
const BACKSTEP = P({ crouch: 0.4, spinePitch: -0.18, shLx: -1.1, elL: -1.6, legL: -0.2, legR: 0.35 });
const HURT = P({ spinePitch: -0.42, headX: -0.35, shRz: -0.6, shLz: 0.75, elR: -0.6, elL: -0.7, crouch: 0.2 });
const BREAK = P({ spinePitch: -0.55, headX: -0.4, shLx: -0.3, shLz: 1.35, elL: -0.4, shRz: -0.85, crouch: 0.3 });
const DEAD = P({ crouch: 0.4, spinePitch: 0.2, headX: 0.6, shRx: 0.1, shLx: 0.1, elR: -0.2, elL: -0.3 });

// Light 1: forehand cleave, right-to-left with a left-foot lunge.
const L1_WIND = P({ crouch: 0.26, hipsYaw: -0.38, spineYaw: -0.82, spinePitch: 0.02, chestYaw: -0.16, shRx: -1.78, shRz: -1.22, elR: -1.28, wrRx: 0.35, wrRz: 0.2, shLx: -0.92, shLz: -0.18, elL: -1.65, legL: 0.1, legR: -0.1 });
const L1_HIT = P({ crouch: 0.3, hipsYaw: 0.42, spineYaw: 0.88, spinePitch: 0.16, chestYaw: 0.18, shRx: -1.36, shRz: 0.72, elR: -0.12, wrRx: -0.2, wrRz: 0.05, shLx: -0.55, shLz: 0.65, elL: -1.0, legL: 0.62, legR: -0.42, kneeL: 0.35, kneeR: 0.1 });
const L1_FOLLOW = P({ crouch: 0.26, hipsYaw: 0.5, spineYaw: 1.08, spinePitch: 0.14, chestYaw: 0.2, shRx: -1.05, shRz: 1.0, elR: -0.4, wrRx: -0.55, wrRz: 0.7, shLx: -0.5, shLz: 0.7, elL: -1.0, legL: 0.55, legR: -0.38, kneeL: 0.3 });
// Light 2: rising backhand, momentum flips from the cleave's follow-through.
const L2_WIND = P({ crouch: 0.32, hipsYaw: 0.55, spineYaw: 1.0, spinePitch: 0.2, shRx: -0.72, shRz: 1.05, elR: -0.62, wrRx: -0.1, wrRz: 0.6, shLx: -0.6, shLz: 0.55, elL: -1.1, legL: 0.5, legR: -0.35 });
const L2_HIT = P({ crouch: 0.12, hipsYaw: -0.32, spineYaw: -0.78, spinePitch: -0.06, chestYaw: -0.16, shRx: -2.25, shRz: -1.02, elR: -0.18, wrRx: -0.15, wrRz: -0.2, shLx: -1.0, shLz: -0.1, elL: -1.5, legL: -0.3, legR: 0.5, kneeR: 0.3 });
const L2_FOLLOW = P({ crouch: 0.1, hipsYaw: -0.4, spineYaw: -0.92, spinePitch: -0.1, shRx: -2.55, shRz: -1.3, elR: -0.5, wrRx: 0.2, wrRz: -0.3, shLx: -1.0, elL: -1.5, legL: -0.25, legR: 0.45 });
// Light 3: two-handed overhand crush with a leap.
const L3_WIND = P({ crouch: 0.5, hipsYaw: -0.1, spineYaw: -0.15, spinePitch: -0.32, headX: -0.18, shRx: -2.95, shRz: -0.12, elR: -0.55, wrRx: 0.55, wrRz: 0, shLx: -0.55, shLz: 1.0, elL: -0.6, legL: 0.35, legR: -0.3, kneeL: 0.3, kneeR: 0.4 });
const L3_HIT = P({ crouch: 0.6, hipsYaw: 0.05, spineYaw: 0.05, spinePitch: 0.62, headX: 0.25, shRx: -0.95, shRz: -0.05, elR: -0.08, wrRx: -0.05, wrRz: 0, shLx: -0.9, shLz: 0.85, elL: -0.7, legL: 0.65, legR: -0.5, kneeL: 0.6, kneeR: 0.3 });
const L3_HOLD = P({ crouch: 0.55, spinePitch: 0.5, headX: 0.2, shRx: -0.85, elR: -0.12, wrRx: -0.05, shLx: -0.8, shLz: 0.8, elL: -0.7, legL: 0.6, legR: -0.45, kneeL: 0.55 });
// Heavy thrust: coiled crouch, then a piercing lunge.
const TH_COIL = P({ crouch: 0.6, hipsYaw: -0.42, spineYaw: -0.72, spinePitch: 0.1, chestYaw: -0.12, shRx: -0.38, shRz: -0.42, elR: -2.05, wrRx: 1.0, wrRz: 0, shLx: -1.25, shLz: 0.3, elL: -1.15, legL: 0.55, legR: -0.55, kneeL: 0.45, kneeR: 0.55 });
const TH_HIT = P({ crouch: 0.36, hipsYaw: 0.22, spineYaw: 0.28, spinePitch: 0.32, chestYaw: 0.1, shRx: -1.55, shRz: 0.02, elR: -0.02, wrRx: 0.02, wrRz: 0, shLx: -0.4, shLz: 0.9, elL: -0.6, legL: 0.85, legR: -0.6, kneeL: 0.4 });
const TH_HOLD = P({ crouch: 0.34, hipsYaw: 0.2, spineYaw: 0.22, spinePitch: 0.28, shRx: -1.45, shRz: 0, elR: -0.12, wrRx: 0.05, shLx: -0.45, shLz: 0.8, elL: -0.7, legL: 0.75, legR: -0.55, kneeL: 0.35 });
// Rising counter: from a low tuck into an upward slash.
const RS_WIND = P({ crouch: 0.72, hipsYaw: -0.3, spineYaw: -0.55, spinePitch: 0.4, shRx: 0.55, shRz: -0.42, elR: -0.38, wrRx: 0.45, wrRz: 0, shLx: -0.8, elL: -1.4, legL: 0.4, legR: -0.4, kneeL: 0.5, kneeR: 0.6 });
const RS_HIT = P({ crouch: 0.05, hipsYaw: 0.25, spineYaw: 0.38, spinePitch: -0.28, headX: -0.15, shRx: -2.7, shRz: -0.22, elR: -0.12, wrRx: -0.1, shLx: -0.6, shLz: 0.7, elL: -1.0, legL: 0.5, legR: -0.3 });
const RS_FOLLOW = P({ crouch: 0.08, hipsYaw: 0.3, spineYaw: 0.45, spinePitch: -0.3, shRx: -2.9, shRz: 0.05, elR: -0.45, wrRx: 0.3, shLx: -0.6, shLz: 0.7, elL: -1.0, legL: 0.45, legR: -0.3 });
// Riposte: a drawn-back stab driven through the guard, then a wrenching twist.
const RP_WIND = P({ crouch: 0.35, hipsYaw: -0.45, spineYaw: -0.68, spinePitch: 0.05, shRx: -0.95, shRz: -0.32, elR: -2.05, wrRx: 0.95, wrRz: 0, shLx: -1.3, shLz: 0.1, elL: -1.0, legL: 0.4, legR: -0.4 });
const RP_HIT = P({ crouch: 0.45, hipsYaw: 0.2, spineYaw: 0.18, spinePitch: 0.4, shRx: -1.6, shRz: 0, elR: -0.02, wrRx: 0, shLx: -1.45, shLz: 0.0, elL: -0.6, legL: 0.9, legR: -0.6, kneeL: 0.5 });
const RP_TWIST = P({ crouch: 0.45, hipsYaw: -0.1, spineYaw: -0.35, spinePitch: 0.35, shRx: -1.5, shRz: -0.1, elR: -0.4, wrRx: 0.1, wrRz: -0.9, shLx: -1.2, elL: -0.8, legL: 0.8, legR: -0.6, kneeL: 0.5 });
// Shield bash / deflect snap.
const PA_IN = P({ crouch: 0.3, spineYaw: 0.1, shLx: -1.0, shLz: -0.1, elL: -2.0, shRx: -0.3, shRz: -0.4, elR: -1.4 });
const PA_OUT = P({ crouch: 0.34, hipsYaw: 0.25, spineYaw: 0.48, spinePitch: 0.18, shLx: -1.62, shLz: 0.32, elL: -0.28, shRx: -0.25, shRz: -0.5, elR: -1.5, legL: 0.4, legR: -0.3 });
const KINDLE = P({ shRx: -2.0, shRz: -0.15, elR: -0.3, wrRx: -0.25, spinePitch: 0.12, crouch: 0.15 });
const HEAL = P({ shLx: -2.1, shLz: -0.38, elL: -2.2, headX: -0.28, spinePitch: -0.06 });

const TIMELINES = {
  light1: [[0.30, L1_WIND, 'inOut'], [0.45, L1_HIT, 'outExpo'], [0.64, L1_FOLLOW, 'out'], [1, READY, 'inOut']],
  light2: [[0.26, L2_WIND, 'inOut'], [0.42, L2_HIT, 'outExpo'], [0.62, L2_FOLLOW, 'out'], [1, READY, 'inOut']],
  light3: [[0.36, L3_WIND, 'inOut'], [0.5, L3_HIT, 'inExpo'], [0.7, L3_HOLD, 'out'], [1, READY, 'inOut']],
  thrust: [[0.12, TH_COIL, 'out'], [0.32, TH_HIT, 'outExpo'], [0.6, TH_HOLD, 'out'], [1, READY, 'inOut']],
  rising: [[0.18, RS_WIND, 'out'], [0.38, RS_HIT, 'outExpo'], [0.6, RS_FOLLOW, 'out'], [1, READY, 'inOut']],
  riposte: [[0.3, RP_WIND, 'inOut'], [0.44, RP_HIT, 'outExpo'], [0.72, RP_TWIST, 'inOut'], [1, READY, 'inOut']],
  parry: [[0.1, PA_IN, 'out'], [0.34, PA_OUT, 'outExpo'], [1, GUARD, 'inOut']],
  kindle: [[0.4, KINDLE, 'inOut'], [0.62, KINDLE, 'lin'], [1, READY, 'inOut']],
  heal: [[0.4, HEAL, 'inOut'], [0.72, HEAL, 'lin'], [1, READY, 'inOut']],
};
TIMELINES.flame = TIMELINES.thrust;

function lerpPose(out, a, b, t) { for (const f of FIELDS) out[f] = a[f] + (b[f] - a[f]) * t; return out; }

/** Sample a move timeline at normalised time u with per-group kinetic lag. */
function sampleTimeline(out, from, name, u) {
  const keys = TIMELINES[name];
  for (const [g, fields] of Object.entries(GROUPS)) {
    const ug = Math.max(0, Math.min(1, u - LAGS[g] * LAG));
    let prevU = 0, prev = from, k = 0;
    while (k < keys.length - 1 && ug > keys[k][0]) { prevU = keys[k][0]; prev = keys[k][1]; k++; }
    const [ku, kp, ke] = keys[k];
    const t = ku > prevU ? EASE[ke](Math.min(1, (ug - prevU) / (ku - prevU))) : 1;
    for (const f of fields) out[f] = prev[f] + (kp[f] - prev[f]) * t;
  }
  return out;
}

export class Knight {
  constructor(scene, mats) {
    this.scene = scene;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.vy = 0;
    this.yaw = 0;
    this.facing = new THREE.Vector3(0, 0, 1);
    this.radius = RADIUS;
    this.height = HEIGHT;
    this.hp = new Gauge(100);
    this.stamina = new Stamina(100);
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
    this.dodgeDir = new THREE.Vector3();
    this.hurtSide = 1;
    this.cur = P({});
    this.target = P({});
    this.snap = P({});
    this.lift = 0;
    this.lungeNow = 0;
    this.flashBlade = 0;
    this.prevTip = new THREE.Vector3();
    this.prevMid = new THREE.Vector3();
    this.havePrev = false;
    this.stats = { parries: 0, deaths: 0, hits: 0 };
    this.buildRig(mats);
    this.buildCloak(mats);
  }

  // ================================================================ rig
  buildRig(m) {
    const plate = m.plate, dark = m.plateDark, mail = m.mail, leather = m.leatherWorn, brass = m.brassTrim;
    const add = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); mesh.scale.set(sx, sy, sz);
      mesh.castShadow = true; mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const G = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    const shell = (r, top, bot, thetaLen = Math.PI * 2, thetaStart = 0) => new THREE.SphereGeometry(r, 18, 10, thetaStart, thetaLen, top, bot);
    const ring = (rt, rb, h, open = true, seg = 18) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);

    this.root = new THREE.Group();
    this.root.scale.setScalar(1.06);
    this.body = G(this.root, 0, 0.55, 0);
    this.hips = G(this.body, 0, 0.43, 0);
    this.legRoot = G(this.body, 0, 0.43, 0);

    // ---- waist: mail skirt, faulds, belt, flask vials, tabard
    add(this.hips, ring(0.2, 0.27, 0.36), mail, 0, -0.2, 0, 0, 0, 0, 1, 1, 0.82);
    for (let i = 0; i < 3; i++) add(this.hips, ring(0.215 + i * 0.018, 0.235 + i * 0.02, 0.075), plate, 0, -0.02 - i * 0.065, 0, 0, 0, 0, 1, 1, 0.84);
    add(this.hips, new THREE.TorusGeometry(0.205, 0.02, 6, 24), leather, 0, 0.06, 0, Math.PI / 2, 0, 0, 1, 0.84, 1);
    add(this.hips, new THREE.BoxGeometry(0.07, 0.06, 0.02), brass, 0, 0.06, 0.18);
    const tabard = new THREE.MeshStandardMaterial({ color: 0x2a0c10, roughness: 0.95, side: THREE.DoubleSide });
    add(this.hips, new THREE.PlaneGeometry(0.2, 0.55, 1, 4), tabard, 0, -0.28, 0.2, -0.06);
    add(this.hips, new THREE.PlaneGeometry(0.2, 0.5, 1, 4), tabard, 0, -0.26, -0.19, 0.06);
    this.vialMat = new THREE.MeshStandardMaterial({ color: 0x5a0c12, emissive: 0xb8323a, emissiveIntensity: 0.9, roughness: 0.2 });
    this.vials = [];
    for (let i = 0; i < 3; i++) {
      const a = 0.9 + i * 0.33;
      this.vials.push(add(this.hips, new THREE.CapsuleGeometry(0.024, 0.055, 4, 8), this.vialMat, Math.cos(a) * 0.205, -0.0, Math.sin(a) * 0.17));
    }

    // ---- spine and chest: mail shirt, breastplate with ridge, plackart, rondels, gorget
    this.spine = G(this.hips, 0, 0.08, 0);
    add(this.spine, ring(0.2, 0.19, 0.3, false), mail, 0, 0.1, 0, 0, 0, 0, 1, 1, 0.78);
    add(this.spine, shell(0.21, 0.7, 1.2, Math.PI * 1.2, -Math.PI * 0.1), plate, 0, 0.12, 0.0, 0, 0, 0, 1.0, 0.55, 0.85); // plackart
    this.chest = G(this.spine, 0, 0.26, 0);
    const breast = new THREE.LatheGeometry([
      new THREE.Vector2(0.17, -0.18), new THREE.Vector2(0.22, -0.1), new THREE.Vector2(0.255, 0.02),
      new THREE.Vector2(0.25, 0.12), new THREE.Vector2(0.2, 0.2), new THREE.Vector2(0.12, 0.24),
    ], 22);
    add(this.chest, breast, plate, 0, 0.02, 0, 0, 0, 0, 1, 1, 0.74);
    add(this.chest, new THREE.BoxGeometry(0.022, 0.36, 0.03), dark, 0, 0.02, 0.18, -0.12); // medial ridge
    for (const s of [-1, 1]) {
      add(this.chest, new THREE.CylinderGeometry(0.055, 0.055, 0.015, 16), plate, 0.16 * s, 0.1, 0.165, Math.PI / 2 - 0.3, 0, 0);
      add(this.chest, new THREE.TorusGeometry(0.055, 0.008, 6, 16), brass, 0.16 * s, 0.1, 0.17, -0.3, 0, 0);
    }
    for (const [y, r] of [[0.24, 0.11], [0.29, 0.1]]) add(this.chest, ring(r, r + 0.03, 0.05), plate, 0, y, 0, 0, 0, 0, 1, 1, 0.9);
    // Fur ruff over the cloak line (concept: dark fur at the shoulder).
    const fur = new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 1 });
    for (let i = 0; i < 26; i++) {
      const a = Math.PI * (0.1 + 0.8 * (i / 25));
      const l = 0.07 + (i % 3) * 0.02;
      add(this.chest, new THREE.ConeGeometry(0.03, l, 4), fur, Math.cos(a) * 0.21, 0.215 + (i % 2) * 0.012, -Math.sin(a) * 0.16, -2.0 - (i % 3) * 0.15, 0, Math.cos(a) * 0.9);
    }

    // ---- head: great helm with crown, eye slits, breaths, mail aventail
    this.head = G(this.chest, 0, 0.36, 0);
    add(this.head, ring(0.17, 0.215, 0.12), mail, 0, -0.11, 0, 0, 0, 0, 1, 1, 0.92);
    add(this.head, new THREE.CylinderGeometry(0.142, 0.15, 0.27, 18, 1, false), plate, 0, 0.03, 0);
    add(this.head, shell(0.143, 0, Math.PI / 2), plate, 0, 0.165, 0, 0, 0, 0, 1, 0.55, 1);
    add(this.head, new THREE.BoxGeometry(0.03, 0.3, 0.03), brass, 0, 0.04, 0.142); // nasal cross
    add(this.head, new THREE.BoxGeometry(0.29, 0.024, 0.02), brass, 0, 0.055, 0.136);
    add(this.head, new THREE.BoxGeometry(0.27, 0.04, 0.02), new THREE.MeshBasicMaterial({ color: 0x050405 }), 0, 0.045, 0.14);
    this.visorMat = new THREE.MeshBasicMaterial({ color: 0xd8a640 });
    for (const s of [-1, 1]) this.visor = add(this.head, new THREE.BoxGeometry(0.09, 0.012, 0.02), this.visorMat, 0.06 * s, 0.045, 0.146);
    const holeMat = new THREE.MeshBasicMaterial({ color: 0x060506 });
    for (let k = 0; k < 6; k++) add(this.head, new THREE.CylinderGeometry(0.007, 0.007, 0.02, 6), holeMat, 0.035 + (k % 2) * 0.022, -0.04 - Math.floor(k / 2) * 0.025, 0.145, Math.PI / 2);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x6e5528, metalness: 1, roughness: 0.55 });
    add(this.head, new THREE.TorusGeometry(0.128, 0.011, 6, 24), crownMat, 0, 0.2, 0, Math.PI / 2);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const tall = k === 2 ? 1.6 : 1;
      add(this.head, new THREE.ConeGeometry(0.014, 0.045 * tall, 4), crownMat, Math.cos(a) * 0.128, 0.225 + 0.012 * (tall - 1), Math.sin(a) * 0.128);
    }

    // ---- arms: layered pauldrons, rerebrace, couter with fan, vambrace, gauntlet
    const arm = (s) => {
      const sh = G(this.chest, 0.27 * s, 0.15, 0);
      const big = s > 0 ? 1.15 : 1;
      for (let k = 0; k < 4; k++) {
        const r = (0.15 - k * 0.012) * big;
        add(sh, shell(r, 0, Math.PI * 0.55), k === 0 ? plate : dark, 0.03 * s, 0.05 - k * 0.07, 0, 0, 0, -0.55 * s - k * 0.12 * s, 1.12, 0.62, 1.08);
      }
      add(sh, new THREE.TorusGeometry(0.15 * big, 0.008, 6, 20, Math.PI), brass, 0.035 * s, 0.07, 0, Math.PI / 2, 0, -0.55 * s);
      add(sh, ring(0.068, 0.062, 0.3, false), mail, 0, -0.16, 0);
      add(sh, new THREE.CylinderGeometry(0.074, 0.068, 0.2, 14, 1, true, -Math.PI * 0.15, Math.PI * 1.3), plate, 0, -0.16, 0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
      const el = G(sh, 0, -0.31, 0);
      add(el, shell(0.075, 0, Math.PI * 0.8), plate, 0, 0, -0.01, -Math.PI / 2, 0, 0);
      add(el, new THREE.CylinderGeometry(0.07, 0.07, 0.012, 14), dark, 0.06 * s, 0, -0.01, 0, 0, Math.PI / 2);
      add(el, new THREE.CylinderGeometry(0.066, 0.056, 0.25, 14), plate, 0, -0.14, 0);
      const hand = G(el, 0, -0.29, 0);
      add(hand, new THREE.CylinderGeometry(0.075, 0.058, 0.07, 12, 1, true), dark, 0, 0.03, 0);
      add(hand, new THREE.BoxGeometry(0.085, 0.085, 0.09), dark, 0, -0.04, 0.005);
      for (let k = 0; k < 3; k++) add(hand, new THREE.BoxGeometry(0.088, 0.02, 0.095), plate, 0, -0.085 - k * 0.022, 0.01 + k * 0.006);
      return { sh, el, hand };
    };
    const L = arm(1), R = arm(-1);
    this.shL = L.sh; this.elL = L.el; this.handL = L.hand;
    this.shR = R.sh; this.elR = R.el; this.handR = R.hand;

    // ---- longsword: fullered blade, downturned quillons, long grip, wheel pommel
    this.bladeMat = m.steel.clone();
    this.bladeMat.color.set(0xb9c0ca);
    this.bladeMat.emissive = new THREE.Color(0xff7a2a);
    this.bladeMat.emissiveIntensity = 0;
    const sword = G(this.handR, 0, -0.06, 0);
    add(sword, new THREE.CylinderGeometry(0.019, 0.021, 0.24, 8), leather, 0, 0.05, 0);
    for (let k = 0; k < 5; k++) add(sword, new THREE.TorusGeometry(0.021, 0.004, 4, 10), brass, 0, -0.04 + k * 0.045, 0, Math.PI / 2);
    add(sword, new THREE.CylinderGeometry(0.045, 0.045, 0.024, 14), brass, 0, 0.2, 0, 0, 0, Math.PI / 2);
    add(sword, new THREE.CylinderGeometry(0.02, 0.02, 0.03, 8), dark, 0, 0.2, 0, 0, 0, Math.PI / 2);
    add(sword, new THREE.BoxGeometry(0.3, 0.03, 0.04), dark, 0, -0.085, 0);
    for (const s of [-1, 1]) add(sword, new THREE.BoxGeometry(0.06, 0.028, 0.035), dark, 0.165 * s, -0.1, 0, 0, 0, s * 0.6);
    add(sword, new THREE.BoxGeometry(0.06, 0.05, 0.05), dark, 0, -0.1, 0);
    const blade = new THREE.BufferGeometry();
    {
      const w = 0.036, l = 1.02, t = 0.009, f = 0.004;
      // Two bevels with a shallow fuller down the centre and a point.
      const v = [
        -w, 0, 0, -w * 0.35, 0, t, 0, 0, f, w * 0.35, 0, t, w, 0, 0, w * 0.35, 0, -t, 0, 0, -f, -w * 0.35, 0, -t,
        -w * 0.72, -l, 0, -w * 0.25, -l, t, 0, -l, f, w * 0.25, -l, t, w * 0.72, -l, 0, w * 0.25, -l, -t, 0, -l, -f, -w * 0.25, -l, -t,
        0, -l - 0.14, 0,
      ];
      const idx = [];
      for (let i = 0; i < 8; i++) { const a = i, b = (i + 1) % 8, c = i + 8, d = ((i + 1) % 8) + 8; idx.push(a, c, b, b, c, d); }
      for (let i = 0; i < 8; i++) idx.push(8 + i, 16, 8 + ((i + 1) % 8));
      blade.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      blade.setIndex(idx);
      blade.computeVertexNormals();
    }
    add(sword, blade, this.bladeMat, 0, -0.1, 0);
    this.bladeBase = new THREE.Object3D(); this.bladeBase.position.set(0, -0.28, 0); sword.add(this.bladeBase);
    this.bladeMid = new THREE.Object3D(); this.bladeMid.position.set(0, -0.72, 0); sword.add(this.bladeMid);
    this.bladeTip = new THREE.Object3D(); this.bladeTip.position.set(0, -1.24, 0); sword.add(this.bladeTip);
    this.sword = sword;

    // ---- kite shield on the left forearm: iron rim, the Order's arms, rivets
    const kite = new THREE.Shape();
    kite.moveTo(0, 0.36); kite.quadraticCurveTo(0.29, 0.35, 0.29, 0.12); kite.quadraticCurveTo(0.27, -0.22, 0, -0.54);
    kite.quadraticCurveTo(-0.27, -0.22, -0.29, 0.12); kite.quadraticCurveTo(-0.29, 0.35, 0, 0.36);
    const shield = G(this.elL, 0.075, -0.13, 0); shield.rotation.set(0, Math.PI / 2, 0);
    add(shield, new THREE.ExtrudeGeometry(kite, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.018, bevelSegments: 1, curveSegments: 12 }), dark, 0, 0, -0.025);
    const face = new THREE.ShapeGeometry(kite, 12);
    const uv = face.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + 0.29) / 0.58, (uv.getY(i) + 0.54) / 0.9);
    add(shield, face, new THREE.MeshStandardMaterial({ map: shieldFace(), color: 0x8a8580, roughness: 0.8, metalness: 0.2 }), 0, 0, 0.032);
    for (const [x, y] of [[0, 0.3], [0.22, 0.12], [-0.22, 0.12], [0, -0.42]]) add(shield, new THREE.SphereGeometry(0.014, 6, 4), brass, x, y, 0.035);
    this.shield = shield;

    // ---- legs: mail, cuisse, poleyn with fan, greave, lamed sabaton; tassets ride the thighs
    const leg = (s) => {
      const th = G(this.legRoot, 0.11 * s, -0.04, 0);
      add(th, ring(0.088, 0.075, 0.42, false), mail, 0, -0.21, 0);
      add(th, new THREE.CylinderGeometry(0.094, 0.08, 0.36, 14, 1, true, -Math.PI * 0.62, Math.PI * 1.24), plate, 0, -0.2, 0.004);
      add(th, new THREE.CylinderGeometry(0.15, 0.12, 0.17, 12, 1, true, -Math.PI * 0.45, Math.PI * 0.9), dark, 0.02 * s, -0.02, 0.0, 0.12, 0, 0);
      const kn = G(th, 0, -0.43, 0);
      add(kn, shell(0.07, 0, Math.PI * 0.75), plate, 0, 0, 0.03, Math.PI / 2, 0, 0);
      add(kn, new THREE.CylinderGeometry(0.065, 0.065, 0.012, 14), dark, 0.06 * s, 0, 0.02, 0, 0, Math.PI / 2);
      add(kn, new THREE.CylinderGeometry(0.074, 0.058, 0.4, 14), plate, 0, -0.21, 0);
      for (let k = 0; k < 3; k++) add(kn, new THREE.BoxGeometry(0.1, 0.035, 0.12 - k * 0.012), k === 2 ? dark : plate, 0, -0.43 - k * 0.012, 0.04 + k * 0.04, 0.25 * k, 0, 0);
      add(kn, new THREE.BoxGeometry(0.1, 0.05, 0.2), dark, 0, -0.455, 0.02);
      return { th, kn };
    };
    const LL = leg(1), RL = leg(-1);
    this.thL = LL.th; this.knL = LL.kn; this.thR = RL.th; this.knR = RL.kn;

    this.flaskMesh = add(this.handL, new THREE.CapsuleGeometry(0.032, 0.08, 4, 8), this.vialMat, 0, -0.1, 0.05);
    this.flaskMesh.visible = false;
    this.scene.add(this.root);
  }

  buildCloak(m) {
    const C = 10, R = 10;
    this.cloth = new VerletCloth(C, R, 0.09);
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
    const tex = m.textures.cloak;
    this.cloak = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, color: 0x8a6a6a, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95 }));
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
    this.riposteWindow = 0; this.riposteTarget = null;
    this.body.rotation.set(0, 0, 0);
    this.root.position.copy(this.pos); this.root.rotation.y = this.yaw;
    this.root.updateMatrixWorld(true);
    this.clothReady = false;
  }

  get alive() { return this.state !== 'dead'; }
  get busy() { return this.state !== 'move'; }
  /** Backwards-compatible view of the current attack for other systems. */
  get attack() { return this.state === 'action' && this.action.move.kind === 'attack' ? this.action.move : null; }

  setState(s) { this.state = s; this.stateT = 0; }

  inRecovery() {
    return this.state === 'action' && canDodgeCancel(this.action.move, this.stateT);
  }

  startAction(name, opts = {}) {
    const move = MOVES[name];
    if (!move) return false;
    if (move.stamina > 0 && !this.stamina.spend(move.stamina)) return false;
    this.snap = { ...this.cur };
    const stats = attackStats(move, opts.charge || 0);
    this.action = { name, move, stats, charge: opts.charge || 0, target: opts.target || null, hitSet: new Set(), fired: false, swung: false, impacted: false };
    this.setState('action');
    this.queued = null;
    this.havePrev = false;
    if (name === 'flame') { this.oath.value = 0; this.flashBlade = 1; }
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
    // Which side the blow came from, for a directional flinch.
    this.hurtSide = Math.sign(this.facing.x * -away.z + this.facing.z * away.x) || 1;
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
    this.riposteWindow = Math.max(0, this.riposteWindow - dt);
    const camYaw = ctx.camYaw;
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    let mx = -fz * input.x + fx * input.y;
    let mz = fx * input.x + fz * input.y;
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    const moving = ml > 0.1;
    const target = ctx.target;

    // Sprint: Shift while moving, drains stamina.
    this.sprinting = this.alive && this.state === 'move' && input.sprint && moving && !input.rmbHeld && this.stamina.canAct();
    if (this.sprinting) { this.stamina.sub(13 * dt); this.sprintT = (this.sprintT || 0) + dt; } else this.sprintT = 0;
    const busyRegen = this.state === 'dodge' || this.state === 'backstep' || (this.state === 'action' && this.action.move.kind === 'attack') || this.sprinting;
    this.stamina.update(dt, input.rmbHeld && this.state === 'move' ? 0.35 : busyRegen ? 0 : 1);

    if (this.alive) this.handleInput(input, ctx, moving, mx, mz, dt);

    this.guarding = this.alive && input.rmbHeld && (this.state === 'move' || this.state === 'blockstun' || (this.state === 'action' && this.action.name === 'parry'));
    this.iframes = (this.state === 'dodge' && this.stateT >= 0.04 && this.stateT <= 0.42) || (this.state === 'backstep' && this.stateT >= 0.04 && this.stateT <= 0.24);

    let speed = 0, wantYaw = null, rate = 12;
    const lockYaw = target ? Math.atan2(target.pos.x - this.pos.x, target.pos.z - this.pos.z) : null;
    this.lungeNow = 0;
    switch (this.state) {
      case 'move': {
        speed = this.guarding ? GUARD_WALK : this.sprinting ? SPRINT : RUN;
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
        const t = this.stateT / DODGE_TIME;
        const v = 10.5 * Math.pow(Math.max(0, 1 - t), 1.25) + 0.6;
        this.vel.set(this.dodgeDir.x * v, 0, this.dodgeDir.z * v);
        wantYaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z); rate = 30;
        if (this.stateT >= DODGE_TIME) { this.setState('move'); this.sinceDodge = 0; }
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
      const k = Math.min(1, dt * (this.state === 'move' ? 12 : this.state === 'action' ? 20 : 7));
      this.vel.x += (tx - this.vel.x) * k;
      this.vel.z += (tz - this.vel.z) * k;
    }

    const ox = this.pos.x, oz = this.pos.z;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    ctx.world.resolve(this.pos, RADIUS, HEIGHT);
    this.integrateVertical(dt, ctx.world);
    this.planarSpeed = Math.hypot(this.pos.x - ox, this.pos.z - oz) / Math.max(dt, 1e-4);

    if (this.grounded && this.state === 'move' && this.planarSpeed > 0.6) {
      this.walkPhase += dt * this.planarSpeed * (this.sprinting ? 1.55 : 1.9);
      const s = Math.sign(Math.sin(this.walkPhase));
      if (s !== this.lastStepSign) { this.lastStepSign = s; ctx.onFootstep?.(this, this.surface); }
    } else if (this.state === 'move') {
      this.walkPhase += (Math.round(this.walkPhase / Math.PI) * Math.PI - this.walkPhase) * Math.min(1, dt * 8);
    }
    this.flashBlade = Math.max(0, this.flashBlade - dt * 1.2);
  }

  handleInput(input, ctx, moving, mx, mz, dt) {
    const st = this.state;
    const canStart = st === 'move' || st === 'blockstun';
    const act = this.action;
    // Guard tap → deflect snap (also cancels late recovery).
    if (input.rmbPressed && (canStart || (st === 'action' && (act.name === 'parry' ? this.stateT > 0.2 : this.inRecovery())) || st === 'charge')) {
      this.charge = 0;
      this.startAction('parry');
      ctx.onDeflect?.(this);
    }
    // Dodge or backstep (cancels late recovery and charge).
    if (input.dodgePressed && (canStart || this.inRecovery() || st === 'charge') && this.stamina.spend(moving ? 20 : 12)) {
      this.action = null; this.queued = null; this.charge = 0;
      if (moving) { this.dodgeDir.set(mx, 0, mz).normalize(); this.setState('dodge'); }
      else this.setState('backstep');
      ctx.onDodge?.(this);
      return;
    }
    if (input.lmbPressed) {
      const rip = this.riposteWindow > 0 && this.riposteTarget && this.riposteTarget.alive && this.riposteTarget.distTo?.(this.pos) < 3.8 ? this.riposteTarget : ctx.findRiposte?.(this);
      const free = canStart || (st === 'action' && this.inRecovery()) || (st === 'action' && act.name === 'parry');
      const lateRoll = (st === 'dodge' && this.stateT > DODGE_TIME * 0.55) || (st === 'backstep' && this.stateT > BACKSTEP_TIME * 0.5);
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
        // Shift + LMB: an immediate, uncharged heavy thrust.
        this.startAction(this.oath.value >= this.oath.max ? 'flame' : 'thrust', { charge: 0.25 });
        this.lmbDown = false;
      } else {
        this.lmbDown = true; this.lmbT = 0;
      }
    }
    if (this.lmbDown) {
      this.lmbT += dt;
      // A press whose button is already up (fast tap, lost mouseup) counts as a tap.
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
        else if (this.state === 'action' && act.move.kind === 'attack') this.queued = act.move.chain || 'light1';
      }
    }
    if (input.healPressed && this.state === 'move' && this.flasks > 0 && this.hp.value < this.hp.max) this.startAction('heal');
  }

  releaseCharge() {
    const c = this.charge;
    this.charge = 0;
    this.setState('move');
    this.startAction(this.oath.value >= this.oath.max ? 'flame' : 'thrust', { charge: c });
  }

  runAction(dt, ctx, lockYaw, moving, mx, mz) {
    const a = this.action, m = a.move;
    const { phase, u } = phaseOf(m, this.stateT);
    this.actionYaw = null; this.actionRate = 14;
    // Steer during anticipation: toward the lock target, else the stick.
    const tgt = a.target || ctx.target;
    const tYaw = tgt ? Math.atan2(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z) : lockYaw;
    if (phase === 'anticipation') this.actionYaw = tYaw ?? (moving ? Math.atan2(mx, mz) : null);
    else if (phase === 'strike' && tYaw !== null) { this.actionYaw = tYaw; this.actionRate = 6; }
    // Root motion lunge; stop short of the target rather than passing through it.
    let lunge = lungeSpeed(m, this.stateT, a.stats.lunge);
    if (tgt && tgt.pos) {
      const d = Math.hypot(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z) - (tgt.radius || 0.5);
      if (d < 0.9) lunge = 0;
    }
    this.lungeNow = lunge;
    // Leap arc for the crushing finisher.
    this.lift = 0;
    if (m.leap) {
      const s = m.a * 0.8, e = m.b;
      if (u > s && u < e) this.lift = Math.sin(((u - s) / (e - s)) * Math.PI) * m.leap;
    }
    if (m.kind === 'attack' && phase === 'strike' && !a.swung) { a.swung = true; ctx.onSwing?.(this, a); }
    if (m.slam && u >= m.b && !a.impacted) { a.impacted = true; ctx.onSlamLand?.(this); }
    if (m.fireAt && !a.fired && u >= m.fireAt) {
      a.fired = true;
      if (a.name === 'heal') { this.flasks--; this.hp.add(HEAL_AMOUNT); ctx.onHeal?.(this); }
      if (a.cb) { a.cb(); this.flashBlade = 1; }
    }
    // Chain a buffered input in the last 35% of recovery.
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
    const st = this.state;
    if (st === 'action') {
      sampleTimeline(out, this.snap, this.action.name, t / this.action.move.dur);
      return out;
    }
    lerpPose(out, READY, READY, 0);
    switch (st) {
      case 'charge': {
        lerpPose(out, this.snap, TH_COIL, EASE.out(Math.min(1, t / 0.28)));
        if (this.charge >= 1) out.shRz += Math.sin(this.ctxTime * 60) * 0.012; // straining tremble
        break;
      }
      case 'dodge': lerpPose(out, READY, ROLL, Math.min(1, Math.sin(Math.min(1, t / DODGE_TIME) * Math.PI) * 1.6)); break;
      case 'backstep': lerpPose(out, READY, BACKSTEP, Math.sin(Math.min(1, t / BACKSTEP_TIME) * Math.PI)); break;
      case 'blockstun': lerpPose(out, GUARD, GUARD, 0); out.spinePitch -= 0.18 * (1 - t / 0.26); break;
      case 'hurt': lerpPose(out, HURT, READY, EASE.inOut(Math.min(1, t / 0.45))); out.spineYaw += this.hurtSide * 0.55 * (1 - Math.min(1, t / 0.45)); break;
      case 'guardbreak': lerpPose(out, BREAK, READY, EASE.in(Math.min(1, t / 1.05))); break;
      case 'dead': lerpPose(out, DEAD, DEAD, 0); break;
      default:
        if (this.guarding) lerpPose(out, READY, GUARD, 1);
        else if (this.sprinting) lerpPose(out, READY, SPRINT_P, 1);
        break;
    }
    return out;
  }

  applyPose(C, ctx) {
    const sp = Math.min(1, (this.planarSpeed || 0) / (this.sprinting ? SPRINT : RUN));
    const loco = this.state === 'move' || this.state === 'charge' ? sp : 0;
    const ph = this.walkPhase;
    const stride = this.sprinting ? 0.85 : this.guarding ? 0.35 : 0.6;
    const swing = Math.sin(ph) * stride * loco;
    const bob = Math.abs(Math.sin(ph)) * 0.05 * loco;
    const crouch = C.crouch;
    this.body.position.y = 0.55;
    this.hips.position.y = 0.43 - crouch * 0.24 - bob * 0.5 + this.lift;
    this.legRoot.position.y = this.hips.position.y;
    this.hips.rotation.set(C.hipsPitch, C.hipsYaw, C.hipsRoll);
    this.legRoot.rotation.set(0, C.hipsYaw * 0.35, 0);
    this.spine.rotation.set(C.spinePitch + loco * 0.1, C.spineYaw - C.hipsYaw * 0.3 + Math.sin(ph) * 0.08 * loco, C.spineRoll);
    this.chest.rotation.set(0, C.chestYaw, 0);
    this.head.rotation.set(C.headX, C.headY - C.spineYaw * 0.45, 0);
    this.shR.rotation.set(C.shRx - swing * 0.22, C.shRy, C.shRz);
    this.elR.rotation.set(C.elR, 0, 0);
    this.handR.rotation.set(C.wrRx, 0, C.wrRz);
    this.shL.rotation.set(C.shLx + swing * 0.25, C.shLy, C.shLz);
    this.elL.rotation.set(C.elL, 0, 0);
    this.handL.rotation.set(C.wrLx, 0, 0);
    this.thL.rotation.set(C.legL + swing - crouch * 0.95, 0, 0.05);
    this.thR.rotation.set(C.legR - swing - crouch * 0.95, 0, -0.05);
    this.knL.rotation.set(C.kneeL + Math.max(0, -Math.sin(ph + 0.6)) * 0.95 * loco + crouch * 1.75, 0, 0);
    this.knR.rotation.set(C.kneeR + Math.max(0, Math.sin(ph + 0.6)) * 0.95 * loco + crouch * 1.75, 0, 0);
  }

  animate(dt, ctx) {
    const t = this.stateT;
    if (this.state === 'action') {
      this.computePose(this.cur, t);
    } else {
      this.computePose(this.target, t);
      const k = Math.min(1, dt * (this.state === 'move' ? 16 : 24));
      for (const f of FIELDS) this.cur[f] += (this.target[f] - this.cur[f]) * k;
    }
    // A fresh deflect snaps the shield even mid-guard.
    this.applyPose(this.cur, ctx);

    // Whole-body moves: roll and death.
    if (this.state === 'dodge') {
      const tt = Math.min(1, t / (DODGE_TIME * 0.82));
      this.body.rotation.x = EASE.inOut(tt) * Math.PI * 2;
      this.body.position.y = 0.55 - Math.sin(tt * Math.PI) * 0.25;
    } else if (this.state === 'dead') {
      const tt = Math.min(1, t / 0.9);
      this.body.rotation.x = -EASE.in(tt) * 1.45;
      this.body.position.y = 0.55 - EASE.in(tt) * 0.4;
    } else {
      this.body.rotation.x *= 0.5;
    }
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.root.updateMatrixWorld(true);

    // Diegetic cues: visor burns with the Oath, vials count flasks, blade glows for flame / full charge.
    const o = this.oath.ratio;
    const pulse = o >= 1 ? 0.75 + 0.25 * Math.sin(ctx.time * 8) : 1;
    const vis = (0.3 + o * 0.95) * pulse;
    this.visorMat.color.setRGB(0.85 * vis, 0.65 * vis, 0.25 * vis);
    for (let i = 0; i < this.vials.length; i++) this.vials[i].visible = i < this.flasks;
    this.flaskMesh.visible = this.state === 'action' && this.action.name === 'heal' && !this.action.fired;
    const flame = this.state === 'action' && this.action.move.flame ? 1 : 0;
    const chargeGlow = this.state === 'charge' ? this.charge * 0.9 : 0;
    this.bladeMat.emissiveIntensity = Math.max(flame * 2.2, this.flashBlade * 1.6, chargeGlow, o >= 1 ? 0.25 + 0.2 * Math.sin(ctx.time * 6) : 0);
  }

  /**
   * Sweep the blade between the last step and this one and test it against
   * every body (vertical segment + radius). Also feeds the slash ribbon.
   */
  hitTest(ctx) {
    if (this.state !== 'action') { this.havePrev = false; return; }
    const a = this.action, m = a.move;
    if (m.kind !== 'attack') return;
    const u = this.stateT / m.dur;
    // The sword arm trails the hips by 3 lag steps, so its arc ends later than the core's.
    const armLag = LAGS.arm * LAG;
    const live = u >= m.a - 0.02 && u <= m.b + armLag + 0.04;
    const trail = u >= m.a * 0.8 && u <= m.b + armLag + 0.1;
    this.bladeBase.getWorldPosition(_base);
    this.bladeMid.getWorldPosition(_mid);
    this.bladeTip.getWorldPosition(_tip);
    if (trail && ctx.ribbon) {
      if (this.havePrev) {
        // Sub-sample so the ribbon curves instead of stepping.
        _v.lerpVectors(this.prevTip, _tip, 0.5); _v2.lerpVectors(this.prevBase || _base, _base, 0.5);
        ctx.ribbon.push(_v2, _v, ctx.time - 1 / 120);
      }
      ctx.ribbon.push(_base, _tip, ctx.time);
      if (m.flame && ctx.onFlameTrail) ctx.onFlameTrail(_tip);
    }
    if (live) {
      for (const e of ctx.enemies) {
        if (!e.alive || a.hitSet.has(e)) continue;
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
            _p1[0] = this.prevTip.x; _p1[1] = this.prevTip.y; _p1[2] = this.prevTip.z;
            hit = segmentDistance(_p1, _q1, _p2, _q2) < rad;
            if (!hit) {
              _p1[0] = this.prevMid.x; _p1[1] = this.prevMid.y; _p1[2] = this.prevMid.z;
              _q1[0] = _mid.x; _q1[1] = _mid.y; _q1[2] = _mid.z;
              hit = segmentDistance(_p1, _q1, _p2, _q2) < rad;
            }
          }
        }
        if (hit) {
          a.hitSet.add(e);
          this.stats.hits++;
          ctx.onSwingHit?.(this, e, a);
        }
      }
    }
    this.prevTip.copy(_tip); this.prevMid.copy(_mid);
    this.prevBase = this.prevBase || new THREE.Vector3();
    this.prevBase.copy(_base);
    this.havePrev = true;
  }

  bladeTipWorld(out) { return this.bladeTip.getWorldPosition(out); }
  bladeTipSpeed() { return this.havePrev ? 1 : 0; }

  // ================================================================ cloak
  updateCloak(dt, wind, gust) {
    const cl = this.cloth;
    const m = this.chest.matrixWorld;
    for (let i = 0; i < 10; i++) {
      const u = i / 9 - 0.5;
      _pin.set(-u * 0.46, 0.19, -0.17 + Math.abs(u) * 0.13).applyMatrix4(m);
      if (!this.clothReady) cl.pin(i, _pin.x, _pin.y, _pin.z);
      else cl.movePin(i, _pin.x, _pin.y, _pin.z);
    }
    if (!this.clothReady) {
      for (let r = 1; r < 10; r++) for (let c = 0; c < 10; c++) {
        const i = r * 10 + c, top = c * 3;
        cl.pos[i * 3] = cl.pos[top] - this.facing.x * 0.05 * r; cl.pos[i * 3 + 1] = cl.pos[top + 1] - r * 0.09; cl.pos[i * 3 + 2] = cl.pos[top + 2] - this.facing.z * 0.05 * r;
      }
      cl.prev.set(cl.pos);
      this.clothReady = true;
    }
    const flutter = (Math.random() - 0.5) * 4 * (0.5 + gust);
    cl.step(dt, wind.x * 0.9 + flutter, -9.8, wind.z * 0.9 + flutter, 0.982, 5);
    this.chest.getWorldPosition(_v);
    cl.collideSphere(_v.x - this.facing.x * 0.02, _v.y + 0.02, _v.z - this.facing.z * 0.02, 0.3);
    this.hips.getWorldPosition(_v);
    cl.collideSphere(_v.x - this.facing.x * 0.02, _v.y - 0.1, _v.z - this.facing.z * 0.02, 0.28);
    for (const th of [this.thL, this.thR]) { th.getWorldPosition(_v); cl.collideSphere(_v.x, _v.y - 0.22, _v.z, 0.13); }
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
