// Shared rig kit for every playable class: the skeleton every class decorates,
// the pose vocabulary, eases, and the kinetic-chain timeline sampler.
//
// Skeleton: root → body (roll pivot) → hips → spine → chest → head / shoulderL / shoulderR → elbows → hands
//                                   → legRoot → thighs → knees
import * as THREE from 'three';

export const EASE = {
  lin: (t) => t,
  inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  out: (t) => 1 - Math.pow(1 - t, 3),
  in: (t) => t * t * t,
  outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  inExpo: (t) => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
  inOutExpo: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2),
};

// Joint groups sample the same timeline with increasing delay: hips lead, the weapon arm trails.
export const GROUPS = {
  core: ['crouch', 'bodyYaw', 'hipsYaw', 'hipsPitch', 'hipsRoll', 'legL', 'legR', 'kneeL', 'kneeR'],
  spine: ['spineYaw', 'spinePitch', 'spineRoll', 'shLx', 'shLy', 'shLz', 'elL', 'wrLx', 'wrLz'],
  chest: ['chestYaw', 'headX', 'headY'],
  arm: ['shRx', 'shRy', 'shRz', 'elR', 'wrRx', 'wrRz'],
};
export const FIELDS = Object.values(GROUPS).flat();
export const LAGS = { core: 0, spine: 1, chest: 2, arm: 3 };
export const LAG = 0.024;

const ZERO = Object.fromEntries(FIELDS.map((f) => [f, 0]));

/** Returns a pose factory whose unspecified fields fall back to the class's ready stance. */
export function poseFactory(ready) {
  const base = { ...ZERO, ...ready };
  return (o = {}) => ({ ...base, ...o });
}

export function lerpPose(out, a, b, t) {
  for (const f of FIELDS) out[f] = a[f] + (b[f] - a[f]) * t;
  return out;
}

/** Sample a move timeline at normalised time u, with per-group kinetic-chain lag. */
export function sampleTimeline(out, from, keys, u) {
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

/** Poses every class shares, derived from its own ready stance. */
export function commonPoses(P) {
  return {
    ROLL: P({ crouch: 1, spinePitch: 0.7, headX: 0.5, shRx: -1.0, elR: -1.8, shLx: -1.1, elL: -1.9 }),
    BACKSTEP: P({ crouch: 0.4, spinePitch: -0.18, shLx: -1.0, elL: -1.6, legL: -0.2, legR: 0.35 }),
    HURT: P({ spinePitch: -0.42, headX: -0.35, shRz: -0.6, shLz: 0.75, elR: -0.6, elL: -0.7, crouch: 0.2 }),
    BREAK: P({ spinePitch: -0.55, headX: -0.4, shLx: -0.3, shLz: 1.35, elL: -0.4, shRz: -0.85, crouch: 0.3 }),
    DEAD: P({ crouch: 0.4, spinePitch: 0.2, headX: 0.6, shRx: 0.1, shLx: 0.1, elR: -0.2, elL: -0.3 }),
    KINDLE: P({ shRx: -2.0, shRz: -0.15, elR: -0.3, wrRx: -0.25, spinePitch: 0.12, crouch: 0.15 }),
    HEAL: P({ shLx: -2.1, shLy: 0, shLz: -0.38, elL: -2.2, headX: -0.28, spinePitch: -0.06 }),
  };
}

// ------------------------------------------------------------------ mesh kit
export function makeKit() {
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
  const marker = (parent, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); return o; };
  return { add, G, shell, ring, marker };
}

/**
 * Build the shared skeleton onto a hero. Proportions vary per class:
 * scale (overall), shoulder (half-width), hip (half-width).
 */
export function buildSkeleton(hero, { scale = 1.06, shoulder = 0.27, hip = 0.11 } = {}) {
  const { G } = makeKit();
  hero.root = new THREE.Group();
  hero.root.scale.setScalar(scale);
  hero.body = G(hero.root, 0, 0.55, 0);
  hero.hips = G(hero.body, 0, 0.43, 0);
  hero.legRoot = G(hero.body, 0, 0.43, 0);
  hero.spine = G(hero.hips, 0, 0.08, 0);
  hero.chest = G(hero.spine, 0, 0.26, 0);
  hero.head = G(hero.chest, 0, 0.36, 0);
  hero.shL = G(hero.chest, shoulder, 0.15, 0); hero.elL = G(hero.shL, 0, -0.31, 0); hero.handL = G(hero.elL, 0, -0.29, 0);
  hero.shR = G(hero.chest, -shoulder, 0.15, 0); hero.elR = G(hero.shR, 0, -0.31, 0); hero.handR = G(hero.elR, 0, -0.29, 0);
  hero.thL = G(hero.legRoot, hip, -0.04, 0); hero.knL = G(hero.thL, 0, -0.43, 0);
  hero.thR = G(hero.legRoot, -hip, -0.04, 0); hero.knR = G(hero.thR, 0, -0.43, 0);
}
