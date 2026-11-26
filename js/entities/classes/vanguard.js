// Ironbound Vanguard: horned bucket helm, blackened heavy plate, fur mantle, greathammer.
import * as THREE from 'three';
import { poseFactory, commonPoses } from '../rig.js';
import { capeTexture } from '../../world/textures.js';

// Idle with the hammer resting on the right shoulder; the left hand loose and ready.
const P = poseFactory({
  crouch: 0.14, hipsYaw: 0.12, legL: 0.16, legR: -0.16, kneeL: 0.12, kneeR: 0.12,
  spineYaw: -0.08, spinePitch: 0.08, shLx: -0.45, shLy: -0.3, shLz: 0.25, elL: -0.9,
  headX: 0.05, shRx: -0.55, shRz: -0.3, elR: -2.35, wrRx: -1.0, wrRz: 0.1,
});
const READY = P();
// Haft block: the hammer held level across the body in both hands.
const GUARD = P({ crouch: 0.36, spinePitch: 0.12, shRx: -1.0, shRy: 0, shRz: -0.2, elR: -0.7, wrRx: 0, wrRz: 1.5, shLx: -1.15, shLy: -0.55, shLz: 0.1, elL: -0.75, legL: 0.3, legR: -0.3, kneeL: 0.3, kneeR: 0.3 });
const SPRINT = P({ crouch: 0.16, spinePitch: 0.32, shRx: -0.6, shRz: -0.35, elR: -2.3, wrRx: -1.0, shLx: -0.2, shLz: 0.35, elL: -1.0, headX: -0.15 });
const C = commonPoses(P);

const two = (o) => P({ shLx: (o.shRx ?? -1) * 0.95, shLy: -0.85, shLz: 0.1, elL: (o.elR ?? -1) * 0.9, ...o });
const S1_WIND = two({ crouch: 0.34, hipsYaw: -0.5, spineYaw: -1.0, chestYaw: -0.2, shRx: -1.5, shRz: -1.25, elR: -1.0, wrRx: 0.55, legL: 0.2, legR: -0.25 });
const S1_HIT = two({ crouch: 0.32, hipsYaw: 0.5, spineYaw: 0.92, chestYaw: 0.2, spinePitch: 0.18, shRx: -1.45, shRz: 0.65, elR: -0.2, wrRx: -0.1, shLy: 0.1, shLz: 0.6, legL: 0.6, legR: -0.45, kneeL: 0.35 });
const S1_FOLLOW = two({ crouch: 0.3, hipsYaw: 0.6, spineYaw: 1.2, spinePitch: 0.2, shRx: -1.1, shRz: 0.95, elR: -0.45, wrRx: -0.4, shLy: 0.2, shLz: 0.7, legL: 0.55, legR: -0.4 });
const S2_WIND = two({ crouch: 0.34, hipsYaw: 0.55, spineYaw: 1.1, shRx: -1.2, shRz: 0.95, elR: -0.7, wrRx: -0.2, shLy: 0.15, shLz: 0.65, legL: 0.5, legR: -0.35 });
const S2_HIT = two({ crouch: 0.3, hipsYaw: -0.45, spineYaw: -0.95, spinePitch: 0.15, shRx: -1.45, shRz: -1.2, elR: -0.2, wrRx: 0.1, legL: -0.35, legR: 0.55, kneeR: 0.35 });
const S2_FOLLOW = two({ crouch: 0.28, hipsYaw: -0.55, spineYaw: -1.15, shRx: -1.2, shRz: -1.4, elR: -0.5, wrRx: 0.3, legL: -0.3, legR: 0.5 });
const OVER = two({ crouch: 0.48, spinePitch: -0.35, headX: -0.2, shRx: -3.0, shRz: -0.1, elR: -0.6, wrRx: 0.7, shLx: -2.85, shLy: 0, shLz: 0.2, elL: -0.7, legL: 0.35, legR: -0.3, kneeL: 0.35, kneeR: 0.4 });
const SMASH = two({ crouch: 0.66, spinePitch: 0.72, headX: 0.25, shRx: -0.95, shRz: -0.05, elR: -0.1, wrRx: -0.05, shLx: -0.95, shLy: 0, shLz: -0.15, elL: -0.25, legL: 0.7, legR: -0.5, kneeL: 0.65, kneeR: 0.35 });
const SMASH_HOLD = two({ crouch: 0.6, spinePitch: 0.6, headX: 0.2, shRx: -0.85, elR: -0.15, wrRx: -0.05, shLx: -0.85, shLy: 0, shLz: -0.1, elL: -0.3, legL: 0.65, legR: -0.5, kneeL: 0.6 });
const COIL = two({ crouch: 0.62, hipsYaw: -0.45, spineYaw: -0.65, spinePitch: 0.25, shRx: 0.55, shRz: -0.35, elR: -0.35, wrRx: 0.45, shLx: 0.2, shLy: -0.4, elL: -0.5, legL: 0.5, legR: -0.5, kneeL: 0.5, kneeR: 0.55 });
const CHARGE_W = P({ crouch: 0.5, spineYaw: -0.45, spinePitch: 0.42, shLx: -0.95, shLy: -0.5, shLz: 0.35, elL: -1.4, shRx: 0.3, shRz: -0.3, elR: -0.9, wrRx: 0.6, legL: 0.45, legR: -0.4 });
const CHARGE_H = P({ crouch: 0.42, spineYaw: -0.2, spinePitch: 0.55, chestYaw: -0.25, shLx: -1.3, shLy: -0.6, shLz: 0.4, elL: -1.5, shRx: 0.4, shRz: -0.3, elR: -0.9, wrRx: 0.6, legL: 0.85, legR: -0.6, kneeL: 0.4 });
const DEFL_IN = P({ ...GUARD, crouch: 0.4, shRx: -0.9, shLx: -0.85, elR: -1.5, elL: -1.45 });
const DEFL_OUT = P({ ...GUARD, crouch: 0.42, spinePitch: 0.22, shRx: -1.35, elR: -0.9, shLx: -1.3, elL: -0.85, legL: 0.4, legR: -0.3 });

const TIMELINES = {
  light1: [[0.34, S1_WIND, 'inOut'], [0.5, S1_HIT, 'outExpo'], [0.68, S1_FOLLOW, 'out'], [1, READY, 'inOut']],
  light2: [[0.3, S2_WIND, 'inOut'], [0.46, S2_HIT, 'outExpo'], [0.66, S2_FOLLOW, 'out'], [1, READY, 'inOut']],
  light3: [[0.4, OVER, 'inOut'], [0.54, SMASH, 'inExpo'], [0.74, SMASH_HOLD, 'out'], [1, READY, 'inOut']],
  thrust: [[0.14, COIL, 'out'], [0.25, OVER, 'outExpo'], [0.34, SMASH, 'inExpo'], [0.62, SMASH_HOLD, 'out'], [1, READY, 'inOut']],
  rising: [[0.15, CHARGE_W, 'out'], [0.4, CHARGE_H, 'outExpo'], [0.62, CHARGE_H, 'lin'], [1, READY, 'inOut']],
  riposte: [[0.34, OVER, 'inOut'], [0.48, SMASH, 'inExpo'], [0.74, SMASH_HOLD, 'out'], [1, READY, 'inOut']],
  parry: [[0.1, DEFL_IN, 'out'], [0.34, DEFL_OUT, 'outExpo'], [1, GUARD, 'inOut']],
  special: [[0.3, COIL, 'inOut'], [0.42, OVER, 'outExpo'], [0.56, SMASH, 'inExpo'], [0.8, SMASH_HOLD, 'out'], [1, READY, 'inOut']],
  kindle: [[0.4, C.KINDLE, 'inOut'], [0.62, C.KINDLE, 'lin'], [1, READY, 'inOut']],
  heal: [[0.4, C.HEAL, 'inOut'], [0.72, C.HEAL, 'lin'], [1, READY, 'inOut']],
};

export default {
  id: 'vanguard',
  skeleton: { scale: 1.12, shoulder: 0.31, hip: 0.13 },
  locomotion: { armSwing: 0.32, weaponArm: 0.08, lean: 0.16, stride: 0.86 },
  ribbon: { tip: [1.0, 0.62, 0.3], inner: [0.42, 0.42, 0.44] },
  cape: { cols: 12, rows: 11, spacing: 0.092, pinWidth: 0.64, pinY: 0.2, pinZ: -0.2, wrap: 0.16, collar: 0.08,
    tex: { base: [34, 40, 30], border: [96, 96, 90], emblem: 'hammer', tatter: 0.25, fur: true, seed: 33 }, color: 0x9a9a8c },
  poses: { READY, GUARD, SPRINT, ...C },
  timelines: TIMELINES,

  build(hero, m, kit) {
    const { add, G, shell, ring, marker } = kit;
    const blackened = m.plateDark.clone(); blackened.color = new THREE.Color(0x80848c);
    const plate = blackened, mail = m.mail, leather = m.leatherWorn, brass = m.brassTrim, iron = m.iron;
    const fur = new THREE.MeshStandardMaterial({ color: 0x2b241d, roughness: 1 });

    // Waist: heavy mail skirt, broad belt with a square buckle, plate faulds, vials.
    add(hero.hips, ring(0.24, 0.32, 0.4), mail, 0, -0.22, 0, 0, 0, 0, 1, 1, 0.84);
    for (let i = 0; i < 3; i++) add(hero.hips, ring(0.25 + i * 0.02, 0.27 + i * 0.022, 0.08), plate, 0, -0.02 - i * 0.07, 0, 0, 0, 0, 1, 1, 0.86);
    add(hero.hips, new THREE.TorusGeometry(0.24, 0.032, 6, 24), leather, 0, 0.06, 0, Math.PI / 2, 0, 0, 1, 0.86, 1);
    add(hero.hips, new THREE.BoxGeometry(0.11, 0.09, 0.03), brass, 0, 0.06, 0.21);
    hero.addVials(hero.hips, 0.245, 0.2);

    // Torso: a barrel breastplate with a thick ridge, plackart and a high gorget.
    add(hero.spine, ring(0.24, 0.23, 0.32, false), mail, 0, 0.1, 0, 0, 0, 0, 1, 1, 0.8);
    const breast = new THREE.LatheGeometry([
      new THREE.Vector2(0.2, -0.2), new THREE.Vector2(0.27, -0.1), new THREE.Vector2(0.3, 0.03),
      new THREE.Vector2(0.29, 0.14), new THREE.Vector2(0.23, 0.22), new THREE.Vector2(0.13, 0.27),
    ], 22);
    add(hero.chest, breast, plate, 0, 0.02, 0, 0, 0, 0, 1, 1, 0.78);
    add(hero.chest, new THREE.BoxGeometry(0.04, 0.42, 0.04), iron, 0, 0.02, 0.215, -0.12);
    add(hero.chest, ring(0.13, 0.17, 0.12), plate, 0, 0.27, 0, 0, 0, 0, 1, 1, 0.92);
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      add(hero.chest, new THREE.ConeGeometry(0.04, 0.13 + (i % 3) * 0.03, 4), fur, Math.cos(a) * 0.25, 0.27 + (i % 2) * 0.02, Math.sin(a) * 0.2, Math.sin(a) * 1.3, 0, -Math.cos(a) * 1.3);
    }

    // Head: bucket helm, T-shaped burning visor, curved horns.
    const h = hero.head;
    add(h, ring(0.18, 0.24, 0.12), mail, 0, -0.12, 0);
    add(h, new THREE.CylinderGeometry(0.16, 0.165, 0.31, 18, 1, false), plate, 0, 0.04, 0);
    add(h, new THREE.CylinderGeometry(0.162, 0.162, 0.03, 18), iron, 0, 0.2, 0);
    add(h, new THREE.BoxGeometry(0.3, 0.03, 0.02), iron, 0, 0.045, 0.158);
    hero.visorMat = new THREE.MeshBasicMaterial({ color: 0xd8a640 });
    add(h, new THREE.BoxGeometry(0.22, 0.014, 0.02), hero.visorMat, 0, 0.06, 0.163);
    add(h, new THREE.BoxGeometry(0.016, 0.13, 0.02), hero.visorMat, 0, 0.0, 0.163);
    for (const s of [-1, 1]) {
      const horn = new THREE.TorusGeometry(0.16, 0.026, 6, 12, Math.PI * 0.55);
      add(h, horn, new THREE.MeshStandardMaterial({ color: 0xcbbfa6, roughness: 0.7 }), 0.14 * s, 0.1, 0, 0, s > 0 ? 0 : Math.PI, 0.2, 1, 1, 1);
    }

    // Arms: spiked pauldrons, heavy couters, armoured gauntlets.
    for (const [sh, el, hand, s] of [[hero.shL, hero.elL, hero.handL, 1], [hero.shR, hero.elR, hero.handR, -1]]) {
      for (let k = 0; k < 3; k++) add(sh, shell(0.19 - k * 0.015, 0, Math.PI * 0.55), k === 0 ? plate : m.plateDark, 0.04 * s, 0.06 - k * 0.08, 0, 0, 0, -0.5 * s - k * 0.12 * s, 1.15, 0.65, 1.1);
      for (let k = 0; k < 3; k++) add(sh, new THREE.ConeGeometry(0.025, 0.12, 5), iron, (0.06 + k * 0.035) * s, 0.15 - k * 0.03, -0.04 + k * 0.04, 0, 0, -0.6 * s);
      add(sh, ring(0.08, 0.074, 0.3, false), mail, 0, -0.16, 0);
      add(sh, new THREE.CylinderGeometry(0.086, 0.08, 0.2, 14, 1, true, -Math.PI * 0.15, Math.PI * 1.3), plate, 0, -0.17, 0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
      add(el, shell(0.085, 0, Math.PI * 0.8), plate, 0, 0, -0.01, -Math.PI / 2, 0, 0);
      add(el, new THREE.CylinderGeometry(0.078, 0.066, 0.25, 14), plate, 0, -0.14, 0);
      hero.gauntlet(hand, m.plateDark, plate, 1.18);
    }

    // Greathammer: iron-banded haft, square head with a back spike.
    hero.bladeMat = m.steel.clone(); hero.bladeMat.color.set(0x9aa0a8);
    hero.bladeMat.emissive = new THREE.Color(0xff8a3a); hero.bladeMat.emissiveIntensity = 0;
    const hammer = G(hero.handR, 0, -0.02, 0);
    const haft = new THREE.MeshStandardMaterial({ map: m.wood.map, color: 0xc8a27a, roughness: 0.8 });
    add(hammer, new THREE.CylinderGeometry(0.03, 0.034, 1.55, 8), haft, 0, -0.5, 0);
    for (const y of [0.12, -0.3, -0.9]) add(hammer, new THREE.CylinderGeometry(0.038, 0.038, 0.06, 8), iron, 0, y, 0);
    add(hammer, new THREE.BoxGeometry(0.2, 0.2, 0.42), hero.bladeMat, 0, -1.24, 0.05);
    add(hammer, new THREE.BoxGeometry(0.24, 0.05, 0.46), iron, 0, -1.14, 0.05);
    add(hammer, new THREE.BoxGeometry(0.24, 0.05, 0.46), iron, 0, -1.34, 0.05);
    add(hammer, new THREE.ConeGeometry(0.05, 0.22, 4), iron, 0, -1.24, -0.27, -Math.PI / 2);
    add(hammer, new THREE.ConeGeometry(0.04, 0.12, 4), iron, 0, -1.4, 0.05, Math.PI);
    hero.blades = [{ base: marker(hammer, 0, -0.75, 0), mid: marker(hammer, 0, -1.05, 0.05), tip: marker(hammer, 0, -1.36, 0.05) }];

    hero.legs(plate, m.plateDark, mail, { tassets: true, heavy: true });
    hero.flaskMesh = add(hero.handL, new THREE.CapsuleGeometry(0.032, 0.08, 4, 8), hero.vialMat, 0, -0.1, 0.05);
    hero.flaskMesh.visible = false;
    hero.capeTexture = capeTexture(this.cape.tex);
  },
};
