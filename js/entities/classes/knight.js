// Knight of the Oath: crowned great helm, layered blued plate, kite shield, longsword.
import * as THREE from 'three';
import { poseFactory, commonPoses } from '../rig.js';
import { shieldFace, capeTexture } from '../../world/textures.js';

const P = poseFactory({
  crouch: 0.1, hipsYaw: 0.18, legL: 0.18, legR: -0.16, kneeL: 0.1, kneeR: 0.12,
  spineYaw: -0.12, spinePitch: 0.06, shLx: -0.62, shLy: -0.55, shLz: 0.25, elL: -1.3,
  headX: 0.05, headY: 0.06, shRx: -0.42, shRz: -0.22, elR: -1.05, wrRx: -0.55, wrRz: 0.25,
});
const READY = P();
// Braced guard: the shield arm rotates inward so the kite shield sits square in front of the chest.
const GUARD = P({ crouch: 0.34, hipsYaw: 0.22, spineYaw: 0.18, spinePitch: 0.14, shLx: -0.78, shLy: -1.42, shLz: 0.12, elL: -1.72, wrLx: 0, shRx: -0.3, shRz: -0.45, elR: -1.5, wrRx: -0.15, wrRz: 0.45, legL: 0.32, legR: -0.3, kneeL: 0.28, kneeR: 0.32, headX: 0.12 });
const SPRINT = P({ crouch: 0.15, spinePitch: 0.38, spineYaw: -0.05, shRx: 0.42, shRz: -0.25, elR: -0.45, wrRx: 0.25, wrRz: 0.1, shLx: -0.35, shLy: -0.3, shLz: 0.35, elL: -1.0, headX: -0.2 });
const C = commonPoses(P);

const L1_WIND = P({ crouch: 0.26, hipsYaw: -0.38, spineYaw: -0.82, spinePitch: 0.02, chestYaw: -0.16, shRx: -1.78, shRz: -1.22, elR: -1.28, wrRx: 0.35, wrRz: 0.2, shLx: -0.85, shLy: -1.2, shLz: 0.0, elL: -1.65, legL: 0.1, legR: -0.1 });
const L1_HIT = P({ crouch: 0.3, hipsYaw: 0.42, spineYaw: 0.88, spinePitch: 0.16, chestYaw: 0.18, shRx: -1.36, shRz: 0.72, elR: -0.12, wrRx: -0.2, wrRz: 0.05, shLx: -0.55, shLy: -0.3, shLz: 0.65, elL: -1.0, legL: 0.62, legR: -0.42, kneeL: 0.35, kneeR: 0.1 });
const L1_FOLLOW = P({ crouch: 0.26, hipsYaw: 0.5, spineYaw: 1.08, spinePitch: 0.14, chestYaw: 0.2, shRx: -1.05, shRz: 1.0, elR: -0.4, wrRx: -0.55, wrRz: 0.7, shLx: -0.5, shLy: -0.3, shLz: 0.7, elL: -1.0, legL: 0.55, legR: -0.38, kneeL: 0.3 });
const L2_WIND = P({ crouch: 0.32, hipsYaw: 0.55, spineYaw: 1.0, spinePitch: 0.2, shRx: -0.72, shRz: 1.05, elR: -0.62, wrRx: -0.1, wrRz: 0.6, shLx: -0.6, shLy: -0.3, shLz: 0.55, elL: -1.1, legL: 0.5, legR: -0.35 });
const L2_HIT = P({ crouch: 0.12, hipsYaw: -0.32, spineYaw: -0.78, spinePitch: -0.06, chestYaw: -0.16, shRx: -2.25, shRz: -1.02, elR: -0.18, wrRx: -0.15, wrRz: -0.2, shLx: -0.9, shLy: -1.2, shLz: 0.0, elL: -1.55, legL: -0.3, legR: 0.5, kneeR: 0.3 });
const L2_FOLLOW = P({ crouch: 0.1, hipsYaw: -0.4, spineYaw: -0.92, spinePitch: -0.1, shRx: -2.55, shRz: -1.3, elR: -0.5, wrRx: 0.2, wrRz: -0.3, shLx: -0.9, shLy: -1.2, elL: -1.5, legL: -0.25, legR: 0.45 });
const L3_WIND = P({ crouch: 0.5, hipsYaw: -0.1, spineYaw: -0.15, spinePitch: -0.32, headX: -0.18, shRx: -2.95, shRz: -0.12, elR: -0.55, wrRx: 0.55, wrRz: 0, shLx: -0.55, shLy: 0, shLz: 1.0, elL: -0.6, legL: 0.35, legR: -0.3, kneeL: 0.3, kneeR: 0.4 });
const L3_HIT = P({ crouch: 0.6, hipsYaw: 0.05, spineYaw: 0.05, spinePitch: 0.62, headX: 0.25, shRx: -0.95, shRz: -0.05, elR: -0.08, wrRx: -0.05, wrRz: 0, shLx: -0.9, shLy: 0, shLz: 0.85, elL: -0.7, legL: 0.65, legR: -0.5, kneeL: 0.6, kneeR: 0.3 });
const L3_HOLD = P({ crouch: 0.55, spinePitch: 0.5, headX: 0.2, shRx: -0.85, elR: -0.12, wrRx: -0.05, shLx: -0.8, shLy: 0, shLz: 0.8, elL: -0.7, legL: 0.6, legR: -0.45, kneeL: 0.55 });
const TH_COIL = P({ crouch: 0.6, hipsYaw: -0.42, spineYaw: -0.72, spinePitch: 0.1, chestYaw: -0.12, shRx: -0.38, shRz: -0.42, elR: -2.05, wrRx: 1.0, wrRz: 0, shLx: -0.9, shLy: -1.3, shLz: 0.1, elL: -1.6, legL: 0.55, legR: -0.55, kneeL: 0.45, kneeR: 0.55 });
const TH_HIT = P({ crouch: 0.36, hipsYaw: 0.22, spineYaw: 0.28, spinePitch: 0.32, chestYaw: 0.1, shRx: -1.55, shRz: 0.02, elR: -0.02, wrRx: 0.02, wrRz: 0, shLx: -0.4, shLy: 0, shLz: 0.9, elL: -0.6, legL: 0.85, legR: -0.6, kneeL: 0.4 });
const TH_HOLD = P({ crouch: 0.34, hipsYaw: 0.2, spineYaw: 0.22, spinePitch: 0.28, shRx: -1.45, shRz: 0, elR: -0.12, wrRx: 0.05, shLx: -0.45, shLy: 0, shLz: 0.8, elL: -0.7, legL: 0.75, legR: -0.55, kneeL: 0.35 });
const RS_WIND = P({ crouch: 0.72, hipsYaw: -0.3, spineYaw: -0.55, spinePitch: 0.4, shRx: 0.55, shRz: -0.42, elR: -0.38, wrRx: 0.45, wrRz: 0, shLx: -0.8, shLy: -1.0, elL: -1.5, legL: 0.4, legR: -0.4, kneeL: 0.5, kneeR: 0.6 });
const RS_HIT = P({ crouch: 0.05, hipsYaw: 0.25, spineYaw: 0.38, spinePitch: -0.28, headX: -0.15, shRx: -2.7, shRz: -0.22, elR: -0.12, wrRx: -0.1, shLx: -0.6, shLy: 0, shLz: 0.7, elL: -1.0, legL: 0.5, legR: -0.3 });
const RS_FOLLOW = P({ crouch: 0.08, hipsYaw: 0.3, spineYaw: 0.45, spinePitch: -0.3, shRx: -2.9, shRz: 0.05, elR: -0.45, wrRx: 0.3, shLx: -0.6, shLy: 0, shLz: 0.7, elL: -1.0, legL: 0.45, legR: -0.3 });
const RP_WIND = P({ crouch: 0.35, hipsYaw: -0.45, spineYaw: -0.68, spinePitch: 0.05, shRx: -0.95, shRz: -0.32, elR: -2.05, wrRx: 0.95, wrRz: 0, shLx: -0.85, shLy: -1.35, shLz: 0.1, elL: -1.65, legL: 0.4, legR: -0.4 });
const RP_HIT = P({ crouch: 0.45, hipsYaw: 0.2, spineYaw: 0.18, spinePitch: 0.4, shRx: -1.6, shRz: 0, elR: -0.02, wrRx: 0, shLx: -1.2, shLy: -0.9, shLz: 0.0, elL: -1.0, legL: 0.9, legR: -0.6, kneeL: 0.5 });
const RP_TWIST = P({ crouch: 0.45, hipsYaw: -0.1, spineYaw: -0.35, spinePitch: 0.35, shRx: -1.5, shRz: -0.1, elR: -0.4, wrRx: 0.1, wrRz: -0.9, shLx: -1.0, shLy: -0.9, elL: -1.0, legL: 0.8, legR: -0.6, kneeL: 0.5 });
// Deflect: tuck the shield in, then punch it straight out in front.
const PA_IN = P({ crouch: 0.3, spineYaw: 0.05, shLx: -0.6, shLy: -1.45, shLz: 0.15, elL: -2.1, shRx: -0.3, shRz: -0.4, elR: -1.4 });
const PA_OUT = P({ crouch: 0.36, hipsYaw: 0.18, spineYaw: 0.3, spinePitch: 0.2, shLx: -1.15, shLy: -1.3, shLz: 0.05, elL: -1.05, shRx: -0.25, shRz: -0.5, elR: -1.5, legL: 0.42, legR: -0.3 });

const TIMELINES = {
  light1: [[0.30, L1_WIND, 'inOut'], [0.45, L1_HIT, 'outExpo'], [0.64, L1_FOLLOW, 'out'], [1, READY, 'inOut']],
  light2: [[0.26, L2_WIND, 'inOut'], [0.42, L2_HIT, 'outExpo'], [0.62, L2_FOLLOW, 'out'], [1, READY, 'inOut']],
  light3: [[0.36, L3_WIND, 'inOut'], [0.5, L3_HIT, 'inExpo'], [0.7, L3_HOLD, 'out'], [1, READY, 'inOut']],
  thrust: [[0.12, TH_COIL, 'out'], [0.32, TH_HIT, 'outExpo'], [0.6, TH_HOLD, 'out'], [1, READY, 'inOut']],
  rising: [[0.18, RS_WIND, 'out'], [0.38, RS_HIT, 'outExpo'], [0.6, RS_FOLLOW, 'out'], [1, READY, 'inOut']],
  riposte: [[0.3, RP_WIND, 'inOut'], [0.44, RP_HIT, 'outExpo'], [0.72, RP_TWIST, 'inOut'], [1, READY, 'inOut']],
  parry: [[0.1, PA_IN, 'out'], [0.34, PA_OUT, 'outExpo'], [1, GUARD, 'inOut']],
  kindle: [[0.4, C.KINDLE, 'inOut'], [0.62, C.KINDLE, 'lin'], [1, READY, 'inOut']],
  heal: [[0.4, C.HEAL, 'inOut'], [0.72, C.HEAL, 'lin'], [1, READY, 'inOut']],
};
TIMELINES.special = TIMELINES.thrust;

export default {
  id: 'knight',
  skeleton: { scale: 1.06, shoulder: 0.27, hip: 0.11 },
  locomotion: { armSwing: 0.42, weaponArm: 0.3, lean: 0.12, stride: 1.0 },
  ribbon: { tip: [1.0, 0.8, 0.48], inner: [0.5, 0.58, 0.72] },
  // A long heraldic cape: oxblood, a gold-thread border, the Order's sword.
  cape: { cols: 11, rows: 16, spacing: 0.084, pinWidth: 0.5, pinY: 0.19, pinZ: -0.17, wrap: 0.14, collar: 0.06,
    tex: { base: [96, 14, 22], border: [150, 112, 48], emblem: 'sword', tatter: 0.45, seed: 21 }, color: 0x9a7474 },
  poses: { READY, GUARD, SPRINT, ...C },
  timelines: TIMELINES,

  build(hero, m, kit) {
    const { add, G, shell, ring, marker } = kit;
    const plate = m.plate, dark = m.plateDark, mail = m.mail, leather = m.leatherWorn, brass = m.brassTrim;

    // Waist: mail skirt, faulds, belt, flask vials, tabard.
    add(hero.hips, ring(0.2, 0.27, 0.36), mail, 0, -0.2, 0, 0, 0, 0, 1, 1, 0.82);
    for (let i = 0; i < 3; i++) add(hero.hips, ring(0.215 + i * 0.018, 0.235 + i * 0.02, 0.075), plate, 0, -0.02 - i * 0.065, 0, 0, 0, 0, 1, 1, 0.84);
    add(hero.hips, new THREE.TorusGeometry(0.205, 0.02, 6, 24), leather, 0, 0.06, 0, Math.PI / 2, 0, 0, 1, 0.84, 1);
    add(hero.hips, new THREE.BoxGeometry(0.07, 0.06, 0.02), brass, 0, 0.06, 0.18);
    const tabard = new THREE.MeshStandardMaterial({ color: 0x2a0c10, roughness: 0.95, side: THREE.DoubleSide });
    add(hero.hips, new THREE.PlaneGeometry(0.2, 0.55, 1, 4), tabard, 0, -0.28, 0.2, -0.06);
    add(hero.hips, new THREE.PlaneGeometry(0.2, 0.5, 1, 4), tabard, 0, -0.26, -0.19, 0.06);
    hero.addVials(hero.hips, 0.205, 0.17);

    // Torso: mail shirt, plackart, breastplate with ridge, rondels, gorget, fur ruff.
    add(hero.spine, ring(0.2, 0.19, 0.3, false), mail, 0, 0.1, 0, 0, 0, 0, 1, 1, 0.78);
    add(hero.spine, shell(0.21, 0.7, 1.2, Math.PI * 1.2, -Math.PI * 0.1), plate, 0, 0.12, 0.0, 0, 0, 0, 1.0, 0.55, 0.85);
    const breast = new THREE.LatheGeometry([
      new THREE.Vector2(0.17, -0.18), new THREE.Vector2(0.22, -0.1), new THREE.Vector2(0.255, 0.02),
      new THREE.Vector2(0.25, 0.12), new THREE.Vector2(0.2, 0.2), new THREE.Vector2(0.12, 0.24),
    ], 22);
    add(hero.chest, breast, plate, 0, 0.02, 0, 0, 0, 0, 1, 1, 0.74);
    add(hero.chest, new THREE.BoxGeometry(0.022, 0.36, 0.03), dark, 0, 0.02, 0.18, -0.12);
    for (const s of [-1, 1]) {
      add(hero.chest, new THREE.CylinderGeometry(0.055, 0.055, 0.015, 16), plate, 0.16 * s, 0.1, 0.165, Math.PI / 2 - 0.3, 0, 0);
      add(hero.chest, new THREE.TorusGeometry(0.055, 0.008, 6, 16), brass, 0.16 * s, 0.1, 0.17, -0.3, 0, 0);
    }
    for (const [y, r] of [[0.24, 0.11], [0.29, 0.1]]) add(hero.chest, ring(r, r + 0.03, 0.05), plate, 0, y, 0, 0, 0, 0, 1, 1, 0.9);
    const fur = new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 1 });
    for (let i = 0; i < 26; i++) {
      const a = Math.PI * (0.1 + 0.8 * (i / 25));
      const l = 0.07 + (i % 3) * 0.02;
      add(hero.chest, new THREE.ConeGeometry(0.03, l, 4), fur, Math.cos(a) * 0.21, 0.215 + (i % 2) * 0.012, -Math.sin(a) * 0.16, -2.0 - (i % 3) * 0.15, 0, Math.cos(a) * 0.9);
    }

    // Head: great helm with crown, eye slits, breaths, mail aventail.
    const h = hero.head;
    add(h, ring(0.17, 0.215, 0.12), mail, 0, -0.11, 0, 0, 0, 0, 1, 1, 0.92);
    add(h, new THREE.CylinderGeometry(0.142, 0.15, 0.27, 18, 1, false), plate, 0, 0.03, 0);
    add(h, shell(0.143, 0, Math.PI / 2), plate, 0, 0.165, 0, 0, 0, 0, 1, 0.55, 1);
    add(h, new THREE.BoxGeometry(0.03, 0.3, 0.03), brass, 0, 0.04, 0.142);
    add(h, new THREE.BoxGeometry(0.29, 0.024, 0.02), brass, 0, 0.055, 0.136);
    add(h, new THREE.BoxGeometry(0.27, 0.04, 0.02), new THREE.MeshBasicMaterial({ color: 0x050405 }), 0, 0.045, 0.14);
    hero.visorMat = new THREE.MeshBasicMaterial({ color: 0xd8a640 });
    for (const s of [-1, 1]) add(h, new THREE.BoxGeometry(0.09, 0.012, 0.02), hero.visorMat, 0.06 * s, 0.045, 0.146);
    const holeMat = new THREE.MeshBasicMaterial({ color: 0x060506 });
    for (let k = 0; k < 6; k++) add(h, new THREE.CylinderGeometry(0.007, 0.007, 0.02, 6), holeMat, 0.035 + (k % 2) * 0.022, -0.04 - Math.floor(k / 2) * 0.025, 0.145, Math.PI / 2);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x6e5528, metalness: 1, roughness: 0.55 });
    add(h, new THREE.TorusGeometry(0.128, 0.011, 6, 24), crownMat, 0, 0.2, 0, Math.PI / 2);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, tall = k === 2 ? 1.6 : 1;
      add(h, new THREE.ConeGeometry(0.014, 0.045 * tall, 4), crownMat, Math.cos(a) * 0.128, 0.225 + 0.012 * (tall - 1), Math.sin(a) * 0.128);
    }

    // Arms: layered pauldrons, rerebrace, couter, vambrace, gauntlet.
    for (const [sh, el, hand, s] of [[hero.shL, hero.elL, hero.handL, 1], [hero.shR, hero.elR, hero.handR, -1]]) {
      const big = s > 0 ? 1.15 : 1;
      for (let k = 0; k < 4; k++) add(sh, shell((0.15 - k * 0.012) * big, 0, Math.PI * 0.55), k === 0 ? plate : dark, 0.03 * s, 0.05 - k * 0.07, 0, 0, 0, -0.55 * s - k * 0.12 * s, 1.12, 0.62, 1.08);
      add(sh, new THREE.TorusGeometry(0.15 * big, 0.008, 6, 20, Math.PI), brass, 0.035 * s, 0.07, 0, Math.PI / 2, 0, -0.55 * s);
      add(sh, ring(0.068, 0.062, 0.3, false), mail, 0, -0.16, 0);
      add(sh, new THREE.CylinderGeometry(0.074, 0.068, 0.2, 14, 1, true, -Math.PI * 0.15, Math.PI * 1.3), plate, 0, -0.16, 0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
      add(el, shell(0.075, 0, Math.PI * 0.8), plate, 0, 0, -0.01, -Math.PI / 2, 0, 0);
      add(el, new THREE.CylinderGeometry(0.07, 0.07, 0.012, 14), dark, 0.06 * s, 0, -0.01, 0, 0, Math.PI / 2);
      add(el, new THREE.CylinderGeometry(0.066, 0.056, 0.25, 14), plate, 0, -0.14, 0);
      hero.gauntlet(hand, dark, plate);
    }

    // Longsword: fullered blade, downturned quillons, wire-wrapped grip, wheel pommel.
    hero.bladeMat = m.steel.clone();
    hero.bladeMat.color.set(0xb9c0ca);
    hero.bladeMat.emissive = new THREE.Color(0xff7a2a);
    hero.bladeMat.emissiveIntensity = 0;
    const sword = G(hero.handR, 0, -0.06, 0);
    add(sword, new THREE.CylinderGeometry(0.019, 0.021, 0.24, 8), leather, 0, 0.05, 0);
    for (let k = 0; k < 5; k++) add(sword, new THREE.TorusGeometry(0.021, 0.004, 4, 10), brass, 0, -0.04 + k * 0.045, 0, Math.PI / 2);
    add(sword, new THREE.CylinderGeometry(0.045, 0.045, 0.024, 14), brass, 0, 0.2, 0, 0, 0, Math.PI / 2);
    add(sword, new THREE.BoxGeometry(0.3, 0.03, 0.04), dark, 0, -0.085, 0);
    for (const s of [-1, 1]) add(sword, new THREE.BoxGeometry(0.06, 0.028, 0.035), dark, 0.165 * s, -0.1, 0, 0, 0, s * 0.6);
    add(sword, hero.bladeGeometry(0.036, 1.02, 0.14), hero.bladeMat, 0, -0.1, 0);
    hero.blades = [{ base: marker(sword, 0, -0.28, 0), mid: marker(sword, 0, -0.72, 0), tip: marker(sword, 0, -1.24, 0) }];

    // Kite shield on the left forearm: iron rim, the Order's arms, rivets.
    const kite = new THREE.Shape();
    kite.moveTo(0, 0.36); kite.quadraticCurveTo(0.29, 0.35, 0.29, 0.12); kite.quadraticCurveTo(0.27, -0.22, 0, -0.54);
    kite.quadraticCurveTo(-0.27, -0.22, -0.29, 0.12); kite.quadraticCurveTo(-0.29, 0.35, 0, 0.36);
    // Strapped across the forearm: the long axis stays upright when the arm crosses the chest.
    const strap = G(hero.elL, 0.075, -0.15, 0); strap.rotation.set(0, Math.PI / 2, 0);
    const shield = G(strap, 0, 0, 0); shield.rotation.z = Math.PI / 2;
    add(shield, new THREE.ExtrudeGeometry(kite, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.018, bevelSegments: 1, curveSegments: 12 }), dark, 0, 0, -0.025);
    const face = new THREE.ShapeGeometry(kite, 12);
    const uv = face.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + 0.29) / 0.58, (uv.getY(i) + 0.54) / 0.9);
    add(shield, face, new THREE.MeshStandardMaterial({ map: shieldFace(), color: 0x8a8580, roughness: 0.8, metalness: 0.2 }), 0, 0, 0.032);
    for (const [x, y] of [[0, 0.3], [0.22, 0.12], [-0.22, 0.12], [0, -0.42]]) add(shield, new THREE.SphereGeometry(0.014, 6, 4), brass, x, y, 0.035);
    hero.shield = shield;

    hero.legs(plate, dark, mail, { tassets: true });
    hero.flaskMesh = add(hero.handL, new THREE.CapsuleGeometry(0.032, 0.08, 4, 8), hero.vialMat, 0, -0.1, 0.05);
    hero.flaskMesh.visible = false;
    hero.capeTexture = capeTexture(this.cape.tex);
  },
};
