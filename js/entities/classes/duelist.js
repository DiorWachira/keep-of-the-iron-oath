// Ashen Duelist: hood and ember-eyed mask, leather and mail, twin curved sabres.
import * as THREE from 'three';
import { poseFactory, commonPoses } from '../rig.js';
import { capeTexture } from '../../world/textures.js';

// Low, wide fencing stance with both blades forward and points angled in.
const P = poseFactory({
  crouch: 0.2, hipsYaw: 0.3, legL: 0.3, legR: -0.25, kneeL: 0.18, kneeR: 0.2,
  spineYaw: -0.2, spinePitch: 0.12, shLx: -0.62, shLy: -0.35, shLz: 0.2, elL: -1.15, wrLx: -0.6, wrLz: -0.35,
  headX: 0.08, shRx: -0.5, shRz: -0.12, elR: -1.2, wrRx: -0.65, wrRz: 0.35,
});
const READY = P();
// Parrying posture: the left blade upright in front, the right drawn back to answer.
const GUARD = P({ crouch: 0.32, hipsYaw: 0.35, spineYaw: 0.1, spinePitch: 0.14, shLx: -0.95, shLy: -0.9, shLz: 0.1, elL: -1.55, wrLx: 0.55, wrLz: 0, shRx: -0.25, shRz: -0.35, elR: -1.6, wrRx: -0.3, legL: 0.38, legR: -0.3, kneeL: 0.3, kneeR: 0.3 });
const SPRINT = P({ crouch: 0.2, spinePitch: 0.5, shRx: 0.65, shRz: -0.25, elR: -0.3, wrRx: 0.6, shLx: 0.65, shLy: 0, shLz: 0.25, elL: -0.3, wrLx: 0.6, headX: -0.25 });
const C = commonPoses(P);

const TC_WIND = P({ crouch: 0.26, hipsYaw: -0.3, spineYaw: -0.7, shRx: -1.7, shRz: -1.15, elR: -1.2, wrRx: 0.35, shLx: -0.9, shLy: -0.8, elL: -1.3 });
const TC_HIT = P({ crouch: 0.3, hipsYaw: 0.35, spineYaw: 0.75, spinePitch: 0.18, shRx: -1.35, shRz: 0.7, elR: -0.12, wrRx: -0.2, shLx: -0.5, shLy: 0, shLz: 0.6, elL: -1.0, legL: 0.55, legR: -0.35 });
const CS_WIND = P({ crouch: 0.3, hipsYaw: 0.4, spineYaw: 0.75, shLx: -1.6, shLy: 0.2, shLz: 1.15, elL: -1.1, wrLx: 0.35, shRx: -0.8, shRz: 0.3, elR: -1.3 });
const CS_HIT = P({ crouch: 0.28, hipsYaw: -0.35, spineYaw: -0.75, spinePitch: 0.18, shLx: -1.35, shLy: 0, shLz: -0.7, elL: -0.15, wrLx: -0.2, shRx: -0.6, shRz: -0.5, elR: -1.2, legL: -0.3, legR: 0.5 });
const WH_WIND = P({ crouch: 0.35, spineYaw: -0.6, shRx: -1.5, shRz: -1.4, elR: -0.3, wrRx: 0.1, shLx: -1.5, shLy: 0, shLz: 1.4, elL: -0.3, wrLx: 0.1 });
const WH_HIT = P({ crouch: 0.3, spineYaw: 0.2, shRx: -1.55, shRz: -1.45, elR: -0.1, wrRx: 0, shLx: -1.55, shLy: 0, shLz: 1.45, elL: -0.1, wrLx: 0 });
const TL_WIND = P({ crouch: 0.42, hipsYaw: -0.2, spineYaw: -0.3, shRx: -0.6, shRz: -0.3, elR: -2.0, wrRx: 1.0, shLx: -0.6, shLy: -0.2, shLz: 0.3, elL: -2.0, wrLx: 1.0, legL: 0.4, legR: -0.4 });
const TL_HIT = P({ crouch: 0.4, spineYaw: 0.05, spinePitch: 0.35, shRx: -1.55, shRz: -0.05, elR: -0.02, wrRx: 0, shLx: -1.55, shLy: 0, shLz: 0.05, elL: -0.02, wrLx: 0, legL: 0.9, legR: -0.6, kneeL: 0.45 });
const PL_COIL = P({ crouch: 0.55, hipsYaw: -0.5, spineYaw: -0.8, shRx: -0.4, shRz: -0.4, elR: -2.05, wrRx: 1.05, shLx: -0.9, shLy: -0.6, shLz: 0.3, elL: -1.2, legL: 0.55, legR: -0.55, kneeL: 0.5, kneeR: 0.55 });
const PL_HIT = P({ crouch: 0.42, hipsYaw: 0.25, spineYaw: 0.35, spinePitch: 0.4, shRx: -1.57, shRz: 0, elR: 0, wrRx: 0, shLx: 0.4, shLy: 0, shLz: 0.6, elL: -0.4, legL: 0.95, legR: -0.65, kneeL: 0.45 });
const EF_WIND = P({ crouch: 0.75, spinePitch: 0.5, shRx: 0.5, shRz: -0.4, elR: -0.4, wrRx: 0.5, shLx: 0.5, shLy: 0, shLz: 0.4, elL: -0.4, wrLx: 0.5, kneeL: 0.5, kneeR: 0.5 });
const EF_HIT = P({ crouch: 0.05, spinePitch: -0.35, headX: -0.2, shRx: -2.75, shRz: -0.3, elR: -0.1, shLx: -2.75, shLy: 0, shLz: 0.3, elL: -0.1, legL: 0.5, legR: -0.3 });
const DG_IN = P({ ...GUARD, shLx: -0.7, elL: -2.0, wrLx: 0.7 });
const DG_OUT = P({ ...GUARD, crouch: 0.36, spineYaw: 0.3, shLx: -1.25, shLy: -0.85, elL: -1.0, wrLx: 0.45, legL: 0.42 });
const DASH_W = P({ crouch: 0.6, spinePitch: 0.55, shRx: 0.85, shRz: -0.3, elR: -0.2, wrRx: 0.3, shLx: 0.85, shLy: 0, shLz: 0.3, elL: -0.2, wrLx: 0.3, legL: 0.6, legR: -0.6 });
const DASH_H = P({ crouch: 0.5, spinePitch: 0.45, spineYaw: 0.5, shRx: -1.4, shRz: 0.8, elR: -0.15, shLx: -1.4, shLy: 0, shLz: -0.8, elL: -0.15, legL: 0.7, legR: -0.6 });

const TIMELINES = {
  light1: [[0.3, TC_WIND, 'inOut'], [0.45, TC_HIT, 'outExpo'], [1, READY, 'inOut']],
  light2: [[0.28, CS_WIND, 'inOut'], [0.43, CS_HIT, 'outExpo'], [1, READY, 'inOut']],
  light3: [[0.26, WH_WIND, 'inOut'], [0.5, WH_HIT, 'lin'], [0.7, WH_HIT, 'out'], [1, READY, 'inOut']],
  light4: [[0.3, TL_WIND, 'inOut'], [0.45, TL_HIT, 'outExpo'], [0.66, TL_HIT, 'lin'], [1, READY, 'inOut']],
  thrust: [[0.12, PL_COIL, 'out'], [0.32, PL_HIT, 'outExpo'], [0.6, PL_HIT, 'lin'], [1, READY, 'inOut']],
  rising: [[0.18, EF_WIND, 'out'], [0.38, EF_HIT, 'outExpo'], [0.6, EF_HIT, 'out'], [1, READY, 'inOut']],
  riposte: [[0.28, TL_WIND, 'inOut'], [0.42, TL_HIT, 'outExpo'], [0.72, TL_HIT, 'lin'], [1, READY, 'inOut']],
  parry: [[0.08, DG_IN, 'out'], [0.3, DG_OUT, 'outExpo'], [1, GUARD, 'inOut']],
  special: [[0.14, DASH_W, 'out'], [0.5, DASH_H, 'lin'], [0.7, DASH_H, 'out'], [1, READY, 'inOut']],
  kindle: [[0.4, C.KINDLE, 'inOut'], [0.62, C.KINDLE, 'lin'], [1, READY, 'inOut']],
  heal: [[0.4, C.HEAL, 'inOut'], [0.72, C.HEAL, 'lin'], [1, READY, 'inOut']],
};

function sabre(add, parent, mat, guardMat, leather) {
  // Curved single-edged blade drawn as a shape and extruded thin.
  const s = new THREE.Shape();
  const L = 0.86;
  s.moveTo(-0.012, 0);
  for (let i = 1; i <= 12; i++) { const t = i / 12; s.lineTo(-0.012 + Math.sin(t * 1.2) * 0.09 * t, -L * t); }
  s.lineTo(0.05 + 0.02, -L - 0.06);
  for (let i = 12; i >= 0; i--) { const t = i / 12; s.lineTo(0.03 + Math.sin(t * 1.2) * 0.09 * t + 0.012 * (1 - t), -L * t); }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.004, bevelSegments: 1 });
  g.translate(-0.01, 0, -0.004);
  g.rotateY(Math.PI / 2);
  add(parent, g, mat, 0, -0.1, 0);
  add(parent, new THREE.CylinderGeometry(0.016, 0.018, 0.16, 8), leather, 0, 0.02, 0);
  add(parent, new THREE.TorusGeometry(0.05, 0.008, 6, 14, Math.PI), guardMat, 0, -0.08, 0, 0, Math.PI / 2, Math.PI);
  add(parent, new THREE.SphereGeometry(0.024, 8, 6), guardMat, 0, 0.11, 0);
}

export default {
  id: 'duelist',
  skeleton: { scale: 1.0, shoulder: 0.24, hip: 0.1 },
  locomotion: { armSwing: 0.55, weaponArm: 0.45, lean: 0.2, stride: 1.12 },
  ribbon: { tip: [1.0, 0.55, 0.2], inner: [0.5, 0.45, 0.42] },
  // A long, narrow ash cape that streams behind like a banner, ember-stitched.
  cape: { cols: 8, rows: 19, spacing: 0.082, pinWidth: 0.36, pinY: 0.2, pinZ: -0.15, wrap: 0.1, collar: 0.05,
    tex: { base: [70, 66, 62], border: [176, 82, 32], emblem: 'ember', tatter: 0.75, seed: 47 }, color: 0xa09890 },
  poses: { READY, GUARD, SPRINT, ...C },
  timelines: TIMELINES,

  build(hero, m, kit) {
    const { add, G, shell, ring, marker } = kit;
    const leatherDark = new THREE.MeshStandardMaterial({ color: 0x3a2e26, roughness: 0.78 });
    const cloth = new THREE.MeshStandardMaterial({ color: 0x3c3a38, roughness: 0.95, side: THREE.DoubleSide });
    const mail = m.mail, plate = m.plate, brass = m.brassTrim;

    // Waist: wrapped sash, belt with pouches, a short mail skirt.
    add(hero.hips, ring(0.17, 0.22, 0.28), mail, 0, -0.16, 0, 0, 0, 0, 1, 1, 0.82);
    add(hero.hips, ring(0.185, 0.19, 0.1), cloth, 0, 0.03, 0, 0, 0, 0, 1, 1, 0.84);
    add(hero.hips, new THREE.TorusGeometry(0.19, 0.016, 6, 24), m.leatherWorn, 0, -0.02, 0, Math.PI / 2, 0, 0, 1, 0.84, 1);
    for (const a of [2.2, 2.6]) add(hero.hips, new THREE.BoxGeometry(0.07, 0.08, 0.05), leatherDark, Math.cos(a) * 0.19, -0.04, Math.sin(a) * 0.16);
    add(hero.hips, new THREE.PlaneGeometry(0.14, 0.62, 1, 5), cloth, 0.06, -0.33, 0.17, -0.06, 0.15, 0);
    hero.addVials(hero.hips, 0.195, 0.16);

    // Torso: leather jerkin with crossing straps and one pauldron on the lead shoulder.
    add(hero.spine, ring(0.18, 0.175, 0.3, false), leatherDark, 0, 0.1, 0, 0, 0, 0, 1, 1, 0.78);
    const jerkin = new THREE.LatheGeometry([
      new THREE.Vector2(0.16, -0.18), new THREE.Vector2(0.2, -0.08), new THREE.Vector2(0.225, 0.04),
      new THREE.Vector2(0.21, 0.14), new THREE.Vector2(0.16, 0.21), new THREE.Vector2(0.1, 0.24),
    ], 20);
    add(hero.chest, jerkin, leatherDark, 0, 0.02, 0, 0, 0, 0, 1, 1, 0.76);
    for (const s of [-1, 1]) add(hero.chest, new THREE.BoxGeometry(0.035, 0.5, 0.012), m.leatherWorn, 0, 0.02, 0.165, 0, 0, 0.62 * s);
    add(hero.chest, new THREE.BoxGeometry(0.05, 0.05, 0.02), brass, 0, 0.02, 0.17);
    // Scarf wound at the throat.
    add(hero.chest, new THREE.TorusGeometry(0.1, 0.045, 8, 16), cloth, 0, 0.25, 0, Math.PI / 2, 0, 0, 1, 1.1, 1);

    // Head: deep hood over an ember-eyed half mask.
    const h = hero.head;
    add(h, new THREE.SphereGeometry(0.12, 14, 10), new THREE.MeshStandardMaterial({ color: 0x1a1614, roughness: 0.9 }), 0, 0.02, 0);
    add(h, shell(0.122, 0.25, Math.PI * 0.45, Math.PI * 1.1, -Math.PI * 0.05), plate, 0, 0.0, 0.02, 0, 0, 0, 1, 1.05, 1.05);
    hero.visorMat = new THREE.MeshBasicMaterial({ color: 0xd8a640 });
    for (const s of [-1, 1]) add(h, new THREE.BoxGeometry(0.04, 0.012, 0.015), hero.visorMat, 0.042 * s, 0.03, 0.125, 0, 0, -0.18 * s);
    const hoodMat = new THREE.MeshStandardMaterial({ color: 0x46423e, roughness: 0.95, side: THREE.DoubleSide });
    add(h, shell(0.17, 0, Math.PI * 0.62, Math.PI * 1.55, Math.PI * 0.73), hoodMat, 0, 0.03, -0.01, 0.1, 0, 0, 1, 1.12, 1.15);
    add(h, new THREE.ConeGeometry(0.1, 0.22, 10, 1, true), hoodMat, 0, 0.02, -0.17, -1.9, 0, 0);
    add(h, ring(0.15, 0.2, 0.16), hoodMat, 0, -0.1, -0.01);

    // Arms: mail sleeves, bracers, a single lamed pauldron on the left.
    for (const [sh, el, hand, s] of [[hero.shL, hero.elL, hero.handL, 1], [hero.shR, hero.elR, hero.handR, -1]]) {
      if (s > 0) for (let k = 0; k < 3; k++) add(sh, shell(0.12 - k * 0.012, 0, Math.PI * 0.55), plate, 0.03, 0.05 - k * 0.06, 0, 0, 0, -0.55 - k * 0.12, 1.1, 0.6, 1.05);
      else add(sh, shell(0.09, 0, Math.PI * 0.5), leatherDark, -0.02, 0.04, 0, 0, 0, 0.5);
      add(sh, ring(0.06, 0.055, 0.3, false), mail, 0, -0.16, 0);
      add(el, new THREE.SphereGeometry(0.058, 10, 8), leatherDark, 0, 0, 0);
      add(el, new THREE.CylinderGeometry(0.06, 0.05, 0.24, 12), leatherDark, 0, -0.14, 0);
      for (let k = 0; k < 3; k++) add(el, new THREE.TorusGeometry(0.058 - k * 0.003, 0.006, 4, 12), brass, 0, -0.06 - k * 0.07, 0, Math.PI / 2);
      add(hand, new THREE.BoxGeometry(0.075, 0.085, 0.08), leatherDark, 0, -0.035, 0.005);
    }

    // Twin sabres.
    hero.bladeMat = m.steel.clone();
    hero.bladeMat.color.set(0xc9ccd2);
    hero.bladeMat.emissive = new THREE.Color(0xff6a20); hero.bladeMat.emissiveIntensity = 0;
    const right = G(hero.handR, 0, -0.05, 0), left = G(hero.handL, 0, -0.05, 0);
    sabre(add, right, hero.bladeMat, brass, m.leatherWorn);
    sabre(add, left, hero.bladeMat, brass, m.leatherWorn);
    hero.blades = [
      { base: marker(right, 0, -0.2, 0), mid: marker(right, 0, -0.55, 0.04), tip: marker(right, 0, -0.94, 0.07) },
      { base: marker(left, 0, -0.2, 0), mid: marker(left, 0, -0.55, 0.04), tip: marker(left, 0, -0.94, 0.07) },
    ];

    hero.legs(leatherDark, m.leatherWorn, mail, { tassets: false, light: true });
    hero.flaskMesh = add(hero.handL, new THREE.CapsuleGeometry(0.03, 0.07, 4, 8), hero.vialMat, 0.03, -0.1, 0.05);
    hero.flaskMesh.visible = false;
    hero.capeTexture = capeTexture(this.cape.tex);
  },
};
