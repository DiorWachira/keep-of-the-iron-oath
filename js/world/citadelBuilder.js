// The citadel: four connected wards built from merged stone geometry, with
// collision data, instanced torches, interactive braziers, gates, a one-way
// drawbridge, a square newel stair and the round High Sanctum.
//
// Layout (top view, +x east, +z south, y up):
//
//   Crypt (y=-6)           Gatehouse (y=0)         Armory (y=0)    Stair → Terrace (y=6) → Sanctum (y=6)
//   x -50..-26             x -12..12               x 13..40        x 30..38      x 41..46      centre (58,-34) r=13
//   ←—— descending corridor ——┘   └—— Warden's Gate ——┘   └— rune barrier
//        │ exit ramp up                 │ portcullis
//   Landing (y=0) ═ drawbridge ═ Battlements (y=0), x -24..24, z 8..40, towers W/E with beacons
import * as THREE from 'three';
import { GeoBatch, boxGeo } from './geometry.js';
import { runeStone, roseWindow, banner, RUNES } from './textures.js';

export const Y_CRYPT = -6;
export const WATER_Y = -5.72;
export const SANCTUM = { cx: 58, cz: -34, r: 13, y: 6 };

const TAU = Math.PI * 2;

export function buildCitadel({ scene, world, mats, flames, lights, runeOrder, clueLayout }) {
  const batch = new GeoBatch();
  const root = new THREE.Group();
  root.name = 'citadel';
  scene.add(root);

  // ------------------------------------------------------------------ helpers
  const wallBox = (key, minX, minY, minZ, maxX, maxY, maxZ, { collide = true, camera = true, tile = 3, tag } = {}) => {
    batch.boxMinMax(key, minX, minY, minZ, maxX, maxY, maxZ, tile);
    if (collide) return world.addBox(minX, minY, minZ, maxX, maxY, maxZ, { camera, tag });
    return null;
  };
  const collider = (minX, minY, minZ, maxX, maxY, maxZ, opts) => world.addBox(minX, minY, minZ, maxX, maxY, maxZ, opts);

  /** Wall running along x with door openings [[x0, x1, height]]. */
  const wallRunX = (key, x0, x1, z0, z1, y0, y1, openings = [], opts = {}) => {
    let cur = x0;
    for (const [a, b, h] of [...openings].sort((p, q) => p[0] - q[0])) {
      if (a > cur) wallBox(key, cur, y0, z0, a, y1, z1, opts);
      if (y0 + h < y1) wallBox(key, a, h + (opts.baseY ?? 0), z0, b, y1, z1, opts);
      cur = b;
    }
    if (cur < x1) wallBox(key, cur, y0, z0, x1, y1, z1, opts);
  };
  const wallRunZ = (key, z0, z1, x0, x1, y0, y1, openings = [], opts = {}) => {
    let cur = z0;
    for (const [a, b, h] of [...openings].sort((p, q) => p[0] - q[0])) {
      if (a > cur) wallBox(key, x0, y0, cur, x1, y1, a, opts);
      if (y0 + h < y1) wallBox(key, x0, h + (opts.baseY ?? 0), a, x1, y1, b, opts);
      cur = b;
    }
    if (cur < z1) wallBox(key, x0, y0, cur, x1, y1, z1, opts);
  };

  /** Enclosed room; walls sit outside the interior rectangle. */
  const room = ({ minX, maxX, minZ, maxZ, y, h, t = 1, key = 'stone', floorKey = 'floor', ceilKey = key, doors = {}, walls = {}, ceiling = true, surface = 'stone' }) => {
    batch.boxMinMax(floorKey, minX - t, y - 0.6, minZ - t, maxX + t, y, maxZ + t, 3);
    world.addFloor(minX, maxX, minZ, maxZ, y, { surface });
    const o = { baseY: y };
    const W = { n: true, s: true, e: true, w: true, ...walls };
    for (const [a, b] of doors.n || []) world.addFloor(a, b, minZ - t - 0.05, minZ, y);
    for (const [a, b] of doors.s || []) world.addFloor(a, b, maxZ, maxZ + t + 0.05, y);
    for (const [a, b] of doors.w || []) world.addFloor(minX - t - 0.05, minX, a, b, y);
    for (const [a, b] of doors.e || []) world.addFloor(maxX, maxX + t + 0.05, a, b, y);
    if (W.n) wallRunX(key, minX - t, maxX + t, minZ - t, minZ, y - 0.6, y + h, doors.n, o);
    if (W.s) wallRunX(key, minX - t, maxX + t, maxZ, maxZ + t, y - 0.6, y + h, doors.s, o);
    if (W.w) wallRunZ(key, minZ, maxZ, minX - t, minX, y - 0.6, y + h, doors.w, o);
    if (W.e) wallRunZ(key, minZ, maxZ, maxX, maxX + t, y - 0.6, y + h, doors.e, o);
    if (ceiling) {
      batch.boxMinMax(ceilKey, minX - t, y + h, minZ - t, maxX + t, y + h + 0.6, maxZ + t, 3);
      collider(minX - t, y + h, minZ - t, maxX + t, y + h + 0.6, maxZ + t);
    }
  };

  /** Crenellated parapet along x or z. Camera can see over it. */
  const parapet = (axis, a0, a1, c0, c1, y, { key = 'stoneWet', gaps = [], h = 1.05, merlon = 0.85 } = {}) => {
    const segs = [];
    let cur = a0;
    for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) { if (g0 > cur) segs.push([cur, g0]); cur = g1; }
    if (cur < a1) segs.push([cur, a1]);
    for (const [s0, s1] of segs) {
      if (axis === 'x') {
        batch.boxMinMax(key, s0, y - 0.6, c0, s1, y + h, c1);
        collider(s0, y - 0.6, c0, s1, y + h + merlon, c1, { camera: false });
      } else {
        batch.boxMinMax(key, c0, y - 0.6, s0, c1, y + h, s1);
        collider(c0, y - 0.6, s0, c1, y + h + merlon, s1, { camera: false });
      }
      const len = s1 - s0;
      const n = Math.max(1, Math.floor(len / 1.7));
      const step = len / n;
      for (let i = 0; i < n; i++) {
        const m0 = s0 + i * step + step * 0.2, m1 = s0 + i * step + step * 0.8;
        if (axis === 'x') batch.boxMinMax(key, m0, y + h, c0, m1, y + h + merlon, c1);
        else batch.boxMinMax(key, c0, y + h, m0, c1, y + h + merlon, m1);
      }
    }
  };

  /** Merlons on top of a tall wall (visual only). */
  const crenels = (axis, a0, a1, c0, c1, y, key = 'stoneWet') => {
    const len = a1 - a0, n = Math.max(1, Math.floor(len / 1.8)), step = len / n;
    for (let i = 0; i < n; i++) {
      const m0 = a0 + i * step + step * 0.22, m1 = a0 + i * step + step * 0.78;
      if (axis === 'x') batch.boxMinMax(key, m0, y, c0, m1, y + 1.0, c1);
      else batch.boxMinMax(key, c0, y, m0, c1, y + 1.0, m1);
    }
  };

  /** Visual stair steps over a ramp floor. dir: +1 rises toward +axis, -1 toward -axis. */
  const steps = (key, axis, a0, a1, c0, c1, yLow, yHigh, dir, { n = Math.round(Math.abs(a1 - a0) / 0.42), bottom = null } = {}) => {
    const run = (a1 - a0) / n;
    for (let k = 0; k < n; k++) {
      const s0 = a0 + k * run, s1 = s0 + run;
      const frac = dir > 0 ? (k + 1) / n : (n - k) / n;
      const top = yLow + (yHigh - yLow) * frac;
      const bot = bottom ?? top - 0.6;
      if (axis === 'x') batch.boxMinMax(key, s0, bot, c0, s1, top, c1, 2);
      else batch.boxMinMax(key, c0, bot, s0, c1, top, s1, 2);
    }
  };

  // ------------------------------------------------------------ torches (instanced)
  const torchList = [];
  const torch = (x, y, z, dx, dz) => torchList.push({ x, y, z, dx, dz });

  // ------------------------------------------------------------- braziers
  const coalGeo = new THREE.CylinderGeometry(0.42, 0.36, 0.14, 16);
  const bowlGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.06, 0), new THREE.Vector2(0.3, 0.04), new THREE.Vector2(0.5, 0.18),
    new THREE.Vector2(0.58, 0.42), new THREE.Vector2(0.62, 0.46), new THREE.Vector2(0.5, 0.44), new THREE.Vector2(0.44, 0.24),
  ], 20);
  const braziers = [];
  function makeBrazier(id, x, y, z, { size = 1, tint = [1, 1, 1], lit = false, plinth = true, rune = null, kind = 'brazier' } = {}) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    if (plinth) {
      const pl = new THREE.Mesh(boxGeo(1.1 * size, 0.9 * size, 1.1 * size, 1.5), mats.stone);
      pl.position.y = 0.45 * size; pl.castShadow = pl.receiveShadow = true; g.add(pl);
      const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * size, 0.18 * size, 0.5 * size, 8), mats.iron);
      legs.position.y = 1.12 * size; g.add(legs);
      world.addBox(x - 0.55 * size, y, z - 0.55 * size, x + 0.55 * size, y + 1.5 * size, z + 0.55 * size, { camera: false });
    }
    const bowl = new THREE.Mesh(bowlGeo, mats.iron);
    bowl.scale.setScalar(size);
    bowl.position.y = (plinth ? 1.32 : 0.0) * size;
    bowl.castShadow = true; g.add(bowl);
    const coalMat = mats.coal.clone();
    const coal = new THREE.Mesh(coalGeo, coalMat);
    coal.scale.setScalar(size);
    coal.position.y = bowl.position.y + 0.36 * size;
    g.add(coal);
    if (rune) {
      // Rune carved on the plinth face; glows Or when lit.
      const faceMat = new THREE.MeshStandardMaterial({ map: runeStone(rune, 0, { seed: 40 + rune.length }), roughness: 0.9, emissive: 0xd8a640, emissiveIntensity: 0 });
      faceMat.emissiveMap = faceMat.map;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.9 * size, 1.4 * size * 0.62), faceMat);
      face.position.set(0, 0.45 * size, 0.56 * size);
      g.add(face);
      g.userData.faceMat = faceMat;
    }
    root.add(g);
    const top = new THREE.Vector3(x, y + coal.position.y + 0.05, z);
    const flame = flames.add(top.x, top.y, top.z, 0, tint);
    const b = {
      id, kind, rune, group: g, pos: new THREE.Vector3(x, y, z), top, size, lit: false, level: 0, flame, coalMat,
      light: lights.add({ pos: top.clone().add(new THREE.Vector3(0, 0.6, 0)), color: tint[2] < 0.7 ? 0xffb45a : 0xff8c3a, intensity: 30 * size, range: 16 * size, flicker: 0.3, active: () => b.level > 0.02 }),
      ignite() { if (this.lit) return false; this.lit = true; return true; },
      snuff() { this.lit = false; },
      update(dt) {
        const target = this.lit ? 1 : 0;
        this.level += (target - this.level) * Math.min(1, dt * (this.lit ? 3 : 6));
        flames.set(this.flame, this.top.x, this.top.y - 0.1, this.top.z, this.level * 1.15 * this.size);
        this.coalMat.emissiveIntensity = this.level * 1.6;
        this.light.scale = this.level;
        if (g.userData.faceMat) g.userData.faceMat.emissiveIntensity = this.level * 0.9;
      },
    };
    if (lit) { b.lit = true; b.level = 1; }
    braziers.push(b);
    return b;
  }

  // ------------------------------------------------------------- shrines
  const shrines = [];
  function makeShrine(id, name, x, y, z, yaw, lit) {
    const g = new THREE.Group();
    g.position.set(x, y, z); g.rotation.y = yaw;
    // Stepped altar.
    const s1 = new THREE.Mesh(boxGeo(2.4, 0.25, 2.4, 1.5), mats.stone); s1.position.y = 0.125;
    const s2 = new THREE.Mesh(boxGeo(1.6, 0.25, 1.6, 1.5), mats.stone); s2.position.y = 0.375;
    const s3 = new THREE.Mesh(boxGeo(0.9, 0.5, 0.9, 1.5), mats.stone); s3.position.y = 0.75;
    for (const m of [s1, s2, s3]) { m.castShadow = m.receiveShadow = true; g.add(m); }
    // An oath sword planted point-down through a ring.
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.2, 0.02), mats.steel); blade.position.set(0, 1.4, -0.25);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.06), mats.gold); guard.position.set(0, 2.02, -0.25);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.26, 6), mats.leather); grip.position.set(0, 2.18, -0.25);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 6, 20), mats.gold); ring.position.set(0, 1.62, -0.25);
    for (const m of [blade, guard, grip, ring]) { m.castShadow = true; g.add(m); }
    root.add(g);
    world.addFloor(x - 1.2, x + 1.2, z - 1.2, z + 1.2, 0.25 + y);
    world.addFloor(x - 0.8, x + 0.8, z - 0.8, z + 0.8, 0.5 + y);
    world.addBox(x - 0.45, y, z - 0.45, x + 0.45, y + 2.3, z + 0.45, { camera: false });
    const b = makeBrazier(`shrine-${id}`, x + Math.sin(yaw) * 0.0, y + 1.0, z, { size: 0.45, plinth: false, tint: [1, 0.85, 0.55], lit, kind: 'shrine' });
    const shrine = {
      id, name, brazier: b, pos: new THREE.Vector3(x, y, z), yaw,
      spawn: new THREE.Vector3(x + Math.sin(yaw) * 5.2, y, z + Math.cos(yaw) * 5.2),
    };
    shrines.push(shrine);
    return shrine;
  }

  // ========================================================= ZONE 1: BATTLEMENTS
  // Terrace body and rain-slick paving.
  batch.boxMinMax('cliff', -25, -42, 7, 26, -0.6, 42, 6);
  batch.boxMinMax('floorWet', -25, -0.6, 7.4, 25, 0, 41, 3);
  world.addFloor(-24.4, 24.4, 8.6, 40.4, 0, { surface: 'stone', tag: 'battlements' });
  world.addFloor(-2.5, 2.5, 7.9, 9.2, 0, { tag: 'portcullis-threshold' });
  // Parapets: south, west (with drawbridge gap), east, and north-west run beside the keep.
  parapet('x', -25, 25, 40.4, 41, 0);
  parapet('z', 7.4, 41, -25, -24.4, 0, { gaps: [[35.5, 38.5]] });
  parapet('z', 7.4, 41, 24.4, 25, 0);
  // Keep facade (south wall of gatehouse and armory), with the portcullis arch.
  wallRunX('stoneWet', -13, 41, 8, 9, -0.6, 14, [[-2.5, 2.5, 5]]);
  crenels('x', -13, 41, 8, 9.2, 14);
  wallBox('stoneWet', -25, -0.6, 7.4, -13, 2.2, 8.6, { camera: false }); // low wall west of the keep
  // Portcullis arch trim and buttresses.
  for (const bx of [-3.4, 2.6]) wallBox('stone', bx, 0, 9, bx + 0.8, 6.2, 9.7);
  wallBox('stone', -3.4, 5.4, 9, 3.4, 6.2, 9.7);
  for (const bx of [-13.5, 11.6, 25, 40.2]) wallBox('stoneWet', bx, -0.6, 9, bx + 1.4, 13, 10.2);

  // Watchtowers (west, east) with external stair ramps up to the beacon roofs.
  function watchtower(side) {
    const s = side; // -1 west, +1 east
    const tx0 = s < 0 ? -24.4 : 17, tx1 = s < 0 ? -17 : 24.4;
    const lx0 = s < 0 ? -17 : 14.5, lx1 = s < 0 ? -14.5 : 17;
    wallBox('stoneWet', tx0, -0.6, 14, tx1, 4, 21);             // tower block
    wallBox('stoneWet', lx0, -0.6, 14, lx1, 4, 21);             // landing block
    world.addFloor(Math.min(tx0, lx0), Math.max(tx1, lx1), 14, 21, 4, { tag: 'tower' });
    batch.boxMinMax('floorWet', Math.min(tx0, lx0), 3.9, 13.4, Math.max(tx1, lx1), 4.02, 21.6, 3);
    // Ramp along the landing's south side, rising toward the tower.
    world.addRamp(lx0, lx1, 21, 28, 'z', 4, 0, { tag: 'tower-ramp' });
    steps('stoneWet', 'z', 21, 28, lx0, lx1, 0, 4, -1, { n: 16, bottom: -0.6 });
    collider(lx0 - 0.25, -0.6, 21, lx0, 5.1, 28, { camera: false });
    collider(lx1, -0.6, 21, lx1 + 0.25, 5.1, 28, { camera: false });
    // Ramp side parapets, stepped to follow the stair.
    for (let k = 0; k < 7; k++) {
      const z0 = 21 + k, top = 4 - k * (4 / 7) + 1.0;
      batch.boxMinMax('stoneWet', lx0 - 0.25, -0.6, z0, lx0, top, z0 + 1);
      batch.boxMinMax('stoneWet', lx1, -0.6, z0, lx1 + 0.25, top, z0 + 1);
    }
    // Roof parapets.
    const x0 = Math.min(tx0, lx0), x1 = Math.max(tx1, lx1);
    parapet('x', x0 - 0.6, x1 + 0.6, 13.4, 14, 4);
    if (s < 0) { parapet('z', 13.4, 21.6, x0 - 0.6, x0, 4); parapet('z', 13.4, 21, x1, x1 + 0.6, 4); parapet('x', x0 - 0.6, lx0, 21, 21.6, 4); }
    else { parapet('z', 13.4, 21.6, x1, x1 + 0.6, 4); parapet('z', 13.4, 21, x0 - 0.6, x0, 4); parapet('x', lx1, x1 + 0.6, 21, 21.6, 4); }
    // Corner turret.
    const ux0 = s < 0 ? -24.4 : 21, ux1 = s < 0 ? -21 : 24.4;
    wallBox('stoneWet', ux0, 4, 14, ux1, 10, 17.4);
    crenels('x', ux0, ux1, 13.8, 17.6, 10);
    batch.boxMinMax('stoneWet', ux0 - 0.2, 9.4, 13.8, ux1 + 0.2, 10, 17.6);
    torch(s < 0 ? -22.7 : 22.7, 6.5, 17.45, 0, 1);
    torch(s < 0 ? -14.35 : 14.35, 2.6, 24.5, s < 0 ? 1 : -1, 0);
    const bx = s < 0 ? -18.6 : 18.6;
    return makeBrazier(s < 0 ? 'west' : 'east', bx, 4, 18.2, { size: 1.25, kind: 'beacon' });
  }
  const beaconWest = watchtower(-1);
  const beaconEast = watchtower(1);

  // Battlements props: rubble, barrels, a cart.
  const prop = (key, cx, cz, w, h, d, y = 0) => wallBox(key, cx - w / 2, y, cz - d / 2, cx + w / 2, y + h, cz + d / 2, { camera: false });
  prop('wood', 12, 33, 1.0, 1.1, 1.0); prop('wood', 13.2, 33.5, 1.0, 1.0, 1.0); prop('wood', 12.6, 34.6, 1.0, 0.9, 1.0);
  prop('stoneWet', -6, 27, 1.6, 0.5, 1.2); prop('stoneWet', -5.3, 27.4, 0.8, 0.9, 0.7);
  prop('wood', 6, 15, 2.6, 0.7, 1.4);
  for (const x of [-10, -6, 6, 10, 18, 22]) torch(x, 3.3, 9.2, 0, 1);
  for (const x of [-18, -6, 6, 18]) torch(x, 1.5, 40.15, 0, -1);
  torch(-24.15, 1.5, 30, 1, 0); torch(24.15, 1.5, 30, -1, 0);

  // Portcullis + winch (chains, pulleys, counterweights).
  const portcullis = buildPortcullis();
  function buildPortcullis() {
    const g = new THREE.Group();
    const barGeo = new THREE.BoxGeometry(0.14, 5.0, 0.14);
    const crossGeo = new THREE.BoxGeometry(5.0, 0.14, 0.14);
    const parts = [];
    for (let i = 0; i < 10; i++) { const m = barGeo.clone(); m.translate(-2.25 + i * 0.5, 2.5, 0); parts.push(m); }
    for (let j = 0; j < 6; j++) { const m = crossGeo.clone(); m.translate(0, 0.4 + j * 0.9, 0); parts.push(m); }
    for (let i = 0; i < 10; i++) { const m = new THREE.ConeGeometry(0.09, 0.3, 6); m.rotateX(Math.PI); m.translate(-2.25 + i * 0.5, -0.12, 0); parts.push(m); }
    const mesh = new THREE.Mesh(mergeSimple(parts), mats.iron);
    mesh.castShadow = true;
    g.add(mesh);
    g.position.set(0, 0, 8.5);
    root.add(g);
    const col = collider(-2.5, 0, 8.25, 2.5, 5, 8.75, { tag: 'portcullis' });
    // Chains: instanced torus links along each chain path.
    const linkGeo = new THREE.TorusGeometry(0.07, 0.022, 4, 8);
    const LINKS = 70;
    const links = new THREE.InstancedMesh(linkGeo, mats.iron, LINKS * 2);
    links.castShadow = true;
    root.add(links);
    const pulleys = [];
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 16), mats.iron);
      p.rotation.x = Math.PI / 2; p.position.set(s * 2.2, 6.6, 9.85);
      root.add(p); pulleys.push(p);
      const axle = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.9), mats.iron);
      axle.position.set(s * 2.2, 6.6, 9.45); root.add(axle);
    }
    const weights = [-1, 1].map((s) => {
      const w = new THREE.Mesh(boxGeo(0.7, 1.1, 0.7, 1), mats.iron);
      w.castShadow = true; w.position.set(s * 3.4, 5.4, 10.0); root.add(w); return w;
    });
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();
    let idx = 0;
    const layChain = (a, b, count, twist) => {
      for (let k = 0; k < count; k++) {
        _p.lerpVectors(a, b, (k + 0.5) / count);
        _e.set(0, (k % 2) * Math.PI / 2 + twist, 0);
        _q.setFromEuler(_e);
        _m.compose(_p, _q, _s);
        links.setMatrixAt(idx++, _m);
      }
    };
    const state = {
      group: g, collider: col, lift: 0, opening: false, open: false, onRaised: null,
      raise() { if (this.open || this.opening) return false; this.opening = true; return true; },
      setOpen() { this.lift = 4.6; this.open = true; this.opening = false; this.collider.enabled = false; this.layout(); },
      reset() { this.lift = 0; this.open = false; this.opening = false; this.collider.enabled = true; this.layout(); },
      layout() {
        g.position.y = this.lift;
        idx = 0;
        for (const s of [-1, 1]) {
          const w = weights[s < 0 ? 0 : 1];
          w.position.y = 5.4 - this.lift * 0.9;
          _a.set(s * 2.0, 5.0 + this.lift, 8.5); _b.set(s * 2.0, 6.6, 9.75);
          layChain(_a, _b, 18, 0);
          _a.set(s * 2.62, 6.6, 9.9); _b.set(w.position.x, w.position.y + 0.55, 10.0);
          layChain(_a, _b, LINKS - 18, 0.4);
          pulleys[s < 0 ? 0 : 1].rotation.y = this.lift * 2.2 * s;
        }
        links.instanceMatrix.needsUpdate = true;
      },
      update(dt) {
        if (!this.opening) return;
        this.lift = Math.min(4.6, this.lift + dt * 1.25);
        if (this.lift > 2.2) this.collider.enabled = false;
        if (this.lift >= 4.6) { this.opening = false; this.open = true; this.onRaised?.(); }
        this.layout();
      },
    };
    state.layout();
    return state;
  }

  // Order banners on the facade.
  const orderBanner = new THREE.MeshStandardMaterial({ map: banner('order'), roughness: 0.95, side: THREE.DoubleSide, transparent: true, alphaTest: 0.5 });
  for (const x of [-7.5, 7.5]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 4.0, 1, 6), orderBanner);
    m.position.set(x, 9.5, 9.25); root.add(m); m.castShadow = true;
  }

  const shrineBattlements = makeShrine('battlements', 'Shrine of the Ramparts', -12, 0, 35, Math.PI * 0.8, true);

  // ============================================================ GATEHOUSE (hub)
  room({
    minX: -12, maxX: 12, minZ: -12, maxZ: 8, y: 0, h: 8, key: 'stone', floorKey: 'floor',
    doors: { w: [[-6, -2, 4]], e: [[-6, -2, 4]] }, walls: { s: false },
  });
  for (const [cx, cz] of [[-6, -7], [6, -7], [-6, 2], [6, 2]]) {
    wallBox('stone', cx - 0.7, 0, cz - 0.7, cx + 0.7, 8, cz + 0.7);
    batch.boxMinMax('stone', cx - 0.95, 6.9, cz - 0.95, cx + 0.95, 7.4, cz + 0.95);
    batch.boxMinMax('stone', cx - 0.95, 0, cz - 0.95, cx + 0.95, 0.4, cz + 0.95);
  }
  for (const [x, z, dx, dz] of [[-11.7, -9, 1, 0], [11.7, -9, -1, 0], [-11.7, 4, 1, 0], [11.7, 4, -1, 0], [-4, -11.7, 0, 1], [4, -11.7, 0, 1], [-4, 7.7, 0, -1], [4, 7.7, 0, -1]]) torch(x, 3.2, z, dx, dz);
  const wardenBanner = new THREE.MeshStandardMaterial({ map: banner('warden'), roughness: 0.95, side: THREE.DoubleSide, transparent: true, alphaTest: 0.5 });
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(3, 6, 1, 6), wardenBanner); m.position.set(0, 4.4, -11.9); root.add(m); }

  // Warden's Gate (east door of the gatehouse): heavy iron-bound leaf on a hinge.
  const wardenGate = (() => {
    const pivot = new THREE.Group();
    pivot.position.set(12.5, 0, -6);
    const leaf = new THREE.Mesh(boxGeo(0.3, 4, 4, 2), mats.wood);
    leaf.position.set(0, 2, 2); leaf.castShadow = true; pivot.add(leaf);
    for (const y of [0.6, 2, 3.4]) { const band = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 4.02), mats.iron); band.position.set(0, y, 2); pivot.add(band); }
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.4), mats.gold); lock.position.set(-0.05, 1.8, 3.4); pivot.add(lock);
    root.add(pivot);
    const col = collider(12.2, 0, -6, 12.8, 4, -2, { tag: 'warden-gate' });
    return {
      pivot, collider: col, open: false, t: 0, opening: false, pos: new THREE.Vector3(12, 0, -4),
      unlock() { if (this.open || this.opening) return false; this.opening = true; return true; },
      setOpen() { this.t = 1; this.open = true; this.opening = false; this.collider.enabled = false; pivot.rotation.y = -1.75; },
      reset() { this.t = 0; this.open = false; this.opening = false; this.collider.enabled = true; pivot.rotation.y = 0; },
      update(dt) {
        if (!this.opening) return;
        this.t = Math.min(1, this.t + dt * 0.55);
        const e = 1 - Math.pow(1 - this.t, 3);
        pivot.rotation.y = -1.75 * e;
        if (this.t > 0.35) this.collider.enabled = false;
        if (this.t >= 1) { this.opening = false; this.open = true; }
      },
    };
  })();

  // ============================================================ CRYPT CORRIDOR
  world.addRamp(-26, -12, -6, -2, 'x', Y_CRYPT, 0, { tag: 'crypt-corridor' });
  steps('stone', 'x', -26, -12.6, -6, -2, Y_CRYPT, 0, 1, { n: 30, bottom: Y_CRYPT - 0.6 });
  wallBox('stone', -25, Y_CRYPT - 0.6, -7, -13, 4.6, -6);
  wallBox('stone', -25, Y_CRYPT - 0.6, -2, -13, 4.6, -1);
  for (let k = 0; k < 3; k++) {
    const x1 = -12.6 - k * (13.4 / 3), x0 = x1 - 13.4 / 3;
    const cy = 4 - k * 2;
    wallBox('stone', x0, cy, -7, x1, cy + 0.6, -1);
    if (k > 0) batch.boxMinMax('stone', x1, cy, -7, x1 + 0.3, cy + 2.6, -1);
  }
  torch(-18, -0.4, -5.75, 0, 1);
  torch(-22.5, -2.4, -2.25, 0, -1);

  // ============================================================ ZONE 2: FLOODED CRYPTS
  room({
    minX: -50, maxX: -26, minZ: -18, maxZ: 22, y: Y_CRYPT, h: 5.5, key: 'stoneDark', floorKey: 'cryptFloor', ceilKey: 'stoneDark',
    doors: { e: [[-6, -2, 4]], s: [[-35, -31, 4]] }, surface: 'water',
  });
  batch.boxMinMax('cliff', -52, -42, -20, -25, Y_CRYPT - 0.6, 24, 6);
  // Dividing wall with a western gap: the route snakes through the nave.
  wallBox('stoneDark', -44, Y_CRYPT - 0.6, 3.5, -26, -0.5, 4.5);
  // Pillars with rib vaults.
  const cryptPillars = [];
  for (const px of [-44, -38, -32]) for (const pz of [-12, -6, 0, 10, 16]) {
    wallBox('stoneDark', px - 0.55, Y_CRYPT, pz - 0.55, px + 0.55, -0.5, pz + 0.55);
    batch.boxMinMax('stoneDark', px - 0.75, Y_CRYPT, pz - 0.75, px + 0.75, Y_CRYPT + 0.5, pz + 0.75);
    batch.boxMinMax('stoneDark', px - 0.75, -3.9, pz - 0.75, px + 0.75, -3.6, pz + 0.75);
    cryptPillars.push([px, pz]);
  }
  const rib = (cx, cz, alongX) => {
    const g = new THREE.TorusGeometry(3, 0.17, 5, 14, Math.PI);
    batch.add('stoneDark', g, cx, -3.75, cz, 0, alongX ? 0 : Math.PI / 2, 0, 1, 0.82, 1);
  };
  for (const pz of [-12, -6, 0, 10, 16]) { rib(-41, pz, true); rib(-35, pz, true); }
  for (const px of [-44, -38, -32]) { rib(px, -9, false); rib(px, -3, false); rib(px, 13, false); }
  // Sarcophagi.
  for (const [cx, cz, rot] of [[-48.2, -14, 0], [-48.2, -8, 0], [-48.2, -1, 0], [-28, -14, 0], [-28, 12, 0], [-48.2, 9, 0]]) {
    wallBox('stoneDark', cx - 0.75, Y_CRYPT, cz - 1.3, cx + 0.75, Y_CRYPT + 1.05, cz + 1.3, { camera: false });
    batch.boxMinMax('stone', cx - 0.85, Y_CRYPT + 1.05, cz - 1.4, cx + 0.85, Y_CRYPT + 1.25, cz + 1.4);
  }
  for (const [x, z, dx, dz] of [[-26.3, -12, -1, 0], [-26.3, 10, -1, 0], [-49.7, -6, 1, 0], [-49.7, 13, 1, 0], [-38, -17.7, 0, 1], [-41, 21.7, 0, -1], [-29, 21.7, 0, -1], [-35, 3.2, 0, -1], [-35, 4.8, 0, 1]]) torch(x, Y_CRYPT + 2.6, z, dx, dz);

  // Water with ripple shader.
  const water = buildWater(-50, -26, -18, 22, WATER_Y);

  // Key altar in the south-west chamber.
  const keyAltar = new THREE.Group();
  keyAltar.position.set(-46.5, Y_CRYPT, 17);
  {
    const a = new THREE.Mesh(boxGeo(1.6, 1.0, 1.0, 1), mats.stone); a.position.y = 0.5; a.castShadow = a.receiveShadow = true; keyAltar.add(a);
    const c = new THREE.Mesh(boxGeo(1.9, 0.12, 1.3, 1), mats.stone); c.position.y = 1.06; keyAltar.add(c);
  }
  world.addBox(-47.3, Y_CRYPT, 16.5, -45.7, Y_CRYPT + 1.1, 17.5, { camera: false });
  const keyMesh = new THREE.Group();
  {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.035, 8, 20), mats.gold);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 8), mats.gold); shaft.rotation.z = Math.PI / 2; shaft.position.x = 0.38;
    const bit = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.04), mats.gold); bit.position.set(0.6, -0.07, 0);
    keyMesh.add(bow, shaft, bit);
    keyMesh.position.set(0, 1.35, 0);
    keyAltar.add(keyMesh);
  }
  root.add(keyAltar);
  const keyLight = lights.add({ pos: new THREE.Vector3(-46.5, Y_CRYPT + 2.0, 17), color: 0xffc46a, intensity: 8, range: 7, flicker: 0.1, active: () => !key.taken });
  const key = {
    pos: new THREE.Vector3(-46.5, Y_CRYPT, 17), taken: false, mesh: keyMesh, light: keyLight,
    take() { if (this.taken) return false; this.taken = true; keyMesh.visible = false; return true; },
    reset() { this.taken = false; keyMesh.visible = true; },
    update(t) { keyMesh.rotation.y = t * 1.2; keyMesh.position.y = 1.35 + Math.sin(t * 2) * 0.05; },
  };

  // Exit ramp tunnel up to the outer landing.
  world.addRamp(-35, -31, 22, 34, 'z', Y_CRYPT, 0, { tag: 'crypt-exit' });
  steps('stoneDark', 'z', 22.4, 34, -35, -31, Y_CRYPT, 0, 1, { n: 26, bottom: Y_CRYPT - 0.6 });
  wallBox('stoneDark', -36, Y_CRYPT - 0.6, 23, -35, 4.2, 34);
  wallBox('stoneDark', -31, Y_CRYPT - 0.6, 23, -30, 4.2, 34);
  for (let k = 0; k < 3; k++) {
    const z0 = 23 + k * (11 / 3), z1 = z0 + 11 / 3;
    const cy = -0.4 + k * 2;
    wallBox('stoneDark', -36, cy, z0, -30, cy + 0.6, z1);
    if (k > 0) batch.boxMinMax('stoneDark', -36, cy - 2, z0 - 0.3, -30, cy, z0);
  }
  torch(-34.75, -2.5, 27, 1, 0);
  torch(-31.25, -0.5, 31.5, -1, 0);

  // Landing outside, across the chasm from the battlements.
  batch.boxMinMax('cliff', -38, -42, 33.4, -29, -0.6, 41, 6);
  batch.boxMinMax('floorWet', -37.6, -0.6, 33.4, -29, 0, 41, 3);
  world.addFloor(-37, -29, 34, 40.4, 0, { tag: 'landing' });
  parapet('z', 33.4, 41, -37.6, -37, 0);
  parapet('x', -37.6, -29, 40.4, 41, 0);
  wallBox('stoneDark', -37.6, -0.6, 33.4, -36, 4.2, 34);
  wallBox('stoneDark', -30, -0.6, 33.4, -29, 4.2, 34);
  parapet('z', 34, 41, -29.6, -29, 0, { gaps: [[35.5, 38.5]] });
  torch(-36.75, 1.5, 37.5, 1, 0);
  const chasmGuard = collider(-29, -12, 35.5, -24.4, 3, 38.5, { camera: false, tag: 'chasm' });
  const bridgeFloor = world.addFloor(-29, -24.4, 35.5, 38.5, 0.12, { enabled: false, surface: 'wood', tag: 'bridge' });

  const drawbridge = (() => {
    const pivot = new THREE.Group();
    pivot.position.set(-29, 0, 37);
    const deck = new THREE.Mesh(boxGeo(4.7, 0.24, 3, 1.5), mats.wood);
    deck.position.set(2.35, 0, 0); deck.castShadow = deck.receiveShadow = true;
    pivot.add(deck);
    for (const z of [-1.3, 1.3]) { const b = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.1, 0.16), mats.iron); b.position.set(2.35, 0.15, z); pivot.add(b); }
    pivot.rotation.z = Math.PI / 2;
    root.add(pivot);
    return {
      pivot, down: false, falling: false, angle: Math.PI / 2, vel: 0, onLanded: null,
      kickPos: new THREE.Vector3(-30.2, 0, 37),
      kick() { if (this.down || this.falling) return false; this.falling = true; this.vel = 0.4; return true; },
      setDown() { this.down = true; this.falling = false; this.angle = 0; pivot.rotation.z = 0; bridgeFloor.enabled = true; chasmGuard.enabled = false; },
      reset() { this.down = false; this.falling = false; this.angle = Math.PI / 2; pivot.rotation.z = this.angle; bridgeFloor.enabled = false; chasmGuard.enabled = true; },
      update(dt) {
        if (!this.falling) return;
        this.vel += dt * 5.5 * Math.cos(this.angle) + dt * 1.2;
        this.angle -= this.vel * dt;
        if (this.angle <= 0) {
          if (this.vel > 1.2) { this.angle = 0; this.vel = -this.vel * 0.18; this.onLanded?.(); }
          else { this.setDown(); }
        }
        pivot.rotation.z = Math.max(0, this.angle);
      },
    };
  })();

  // ============================================================ ZONE 3: ARMORY
  room({
    minX: 13, maxX: 40, minZ: -24, maxZ: 8, y: 0, h: 6.5, key: 'stone', floorKey: 'floor', ceilKey: 'wood',
    doors: { n: [[35.5, 38, 3.2]] }, walls: { s: false, w: false },
  });
  wallBox('stone', 12, -0.6, -25, 13, 7.1, -13);
  wallBox('stone', 12, 7.1, -13, 13, 9, 9, { collide: false });
  // Keep mass above the interiors (visual).
  batch.boxMinMax('stoneWet', -13, 8.6, -13, 13, 14, 9, 4);
  batch.boxMinMax('stoneWet', 12, 7.1, -25, 41, 14, 9, 4);
  crenels('z', -13, 9, -13.2, -12, 14); crenels('x', -13, 12, -13.2, -12, 14); crenels('x', 12, 41, -25.2, -24, 14); crenels('z', -25, 9, 40, 41.2, 14);
  for (let x = 15; x < 40; x += 4) batch.boxMinMax('wood', x, 5.8, -24, x + 0.45, 6.5, 8, 2);
  // Weapon racks.
  const rack = (cx, cz, alongZ) => {
    const w = alongZ ? 0.5 : 3, d = alongZ ? 3 : 0.5;
    wallBox('wood', cx - w / 2, 0, cz - d / 2, cx + w / 2, 0.2, cz + d / 2, { camera: false });
    batch.boxMinMax('wood', cx - w / 2, 1.9, cz - d / 2, cx + w / 2, 2.05, cz + d / 2);
    collider(cx - w / 2, 0, cz - d / 2, cx + w / 2, 2.1, cz + d / 2, { camera: false });
    for (let k = 0; k < 6; k++) {
      const off = -1.25 + k * 0.5;
      const sx = alongZ ? cx : cx + off, sz = alongZ ? cz + off : cz;
      batch.add('steel', new THREE.BoxGeometry(0.06, 1.7, 0.03), sx, 1.05, sz, alongZ ? 0.08 : 0, alongZ ? Math.PI / 2 : 0, alongZ ? 0 : 0.08);
      batch.add('iron', new THREE.BoxGeometry(0.3, 0.05, 0.05), sx, 1.62, sz, 0, alongZ ? Math.PI / 2 : 0, 0);
    }
    for (const e of [-1.45, 1.45]) {
      const px = alongZ ? cx : cx + e, pz = alongZ ? cz + e : cz;
      batch.boxMinMax('wood', px - 0.07, 0, pz - 0.07, px + 0.07, 2.05, pz + 0.07);
    }
  };
  rack(13.6, -19, true); rack(13.6, -14.5, true); rack(39.4, -12, true); rack(39.4, -6, true); rack(39.4, 0.5, true);
  rack(24, 7.4, false);
  // Anvils.
  const anvil = (cx, cz) => {
    wallBox('stoneDark', cx - 0.45, 0, cz - 0.45, cx + 0.45, 0.55, cz + 0.45, { camera: false });
    batch.boxMinMax('iron', cx - 0.25, 0.55, cz - 0.2, cx + 0.25, 0.75, cz + 0.2);
    batch.boxMinMax('iron', cx - 0.6, 0.75, cz - 0.26, cx + 0.45, 0.98, cz + 0.26);
    batch.add('iron', new THREE.ConeGeometry(0.2, 0.5, 4), cx + 0.68, 0.87, cz, 0, Math.PI / 4, -Math.PI / 2);
    collider(cx - 0.65, 0, cz - 0.45, cx + 0.8, 1.0, cz + 0.45, { camera: false });
  };
  anvil(17.5, -8); anvil(35, -2.5);
  // Forge hearth with live coals.
  wallBox('stoneDark', 33.5, 0, 4.4, 38, 1.0, 7.6, { camera: false });
  batch.boxMinMax('stoneDark', 34, 1.0, 6.6, 37.5, 4.5, 7.6);
  const forgeCoal = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.15, 2.2), mats.coal.clone());
  forgeCoal.material.emissiveIntensity = 1.2;
  forgeCoal.position.set(35.75, 1.05, 5.7); root.add(forgeCoal);
  for (let k = 0; k < 4; k++) flames.add(34.4 + k * 0.9, 1.05, 5.6 + (k % 2) * 0.4, 0.55);
  lights.add({ pos: new THREE.Vector3(35.75, 2.0, 5.5), color: 0xff7a2a, intensity: 26, range: 12, flicker: 0.35 });

  // Swinging censers on chains (their light swings with them).
  const censers = [];
  for (const [cx, cz, ph] of [[20, -10, 0], [26.5, -5, 1.7], [33, -11, 3.1]]) {
    const pivot = new THREE.Group();
    pivot.position.set(cx, 6.5, cz);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.4, 4), mats.iron);
    chain.position.y = -1.2; pivot.add(chain);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), mats.brass);
    body.position.y = -2.55; body.castShadow = true; pivot.add(body);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.3, 10), mats.brass);
    cap.position.y = -2.25; pivot.add(cap);
    root.add(pivot);
    const lp = new THREE.Vector3();
    const src = lights.add({ pos: lp, color: 0xffa04a, intensity: 7, range: 7, flicker: 0.2 });
    const fi = flames.add(cx, 3.9, cz, 0.22);
    censers.push({ pivot, phase: ph, lp, src, fi, body });
  }

  // Rune puzzle: three clue pillars, three rune braziers.
  const runeBraziers = [];
  const brazierRunes = clueLayout.braziers; // e.g. ['crown','moon','tower'] left → right
  [19, 26.5, 34].forEach((x, i) => {
    const rune = brazierRunes[i];
    runeBraziers.push(makeBrazier(`rune-${rune}`, x, 0, -17.5, { size: 1.0, rune, kind: 'rune' }));
  });
  const cluePillars = [];
  [20, 26.5, 33].forEach((x, i) => {
    const rune = clueLayout.pillars[i];
    const count = runeOrder.indexOf(rune) + 1;
    wallBox('stone', x - 0.6, 0, -0.6, x + 0.6, 6.5, 0.6);
    const mat = new THREE.MeshStandardMaterial({ map: runeStone(rune, count, { seed: 60 + i }), roughness: 0.9 });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.4), mat);
    face.position.set(x, 1.9, 0.605); root.add(face);
    torch(x, 3.9, 0.62, 0, 1);
    cluePillars.push({ x, rune, count, pos: new THREE.Vector3(x, 0, 1.2) });
  });
  for (const [x, z, dx, dz] of [[13.3, -8, 1, 0], [13.3, -22, 1, 0], [39.7, -16, -1, 0], [39.7, -9, -1, 0], [39.7, 3.5, -1, 0], [16, -23.7, 0, 1], [24, -23.7, 0, 1], [31, -23.7, 0, 1], [20, 7.7, 0, -1], [30, 7.7, 0, -1]]) torch(x, 3.2, z, dx, dz);

  // Spiral-stair barrier (iron grate) that sinks into the floor when the runes are solved.
  const stairBarrier = (() => {
    const parts = [];
    for (let i = 0; i < 6; i++) { const g = new THREE.BoxGeometry(0.12, 3.2, 0.12); g.translate(-1.05 + i * 0.42, 1.6, 0); parts.push(g); }
    for (let j = 0; j < 4; j++) { const g = new THREE.BoxGeometry(2.5, 0.12, 0.12); g.translate(0, 0.4 + j * 0.85, 0); parts.push(g); }
    const mesh = new THREE.Mesh(mergeSimple(parts), mats.iron);
    mesh.position.set(36.75, 0, -24.5); mesh.castShadow = true;
    root.add(mesh);
    const col = collider(35.5, 0, -24.8, 38, 3.2, -24.2, { tag: 'barrier' });
    return {
      mesh, collider: col, open: false, t: 0, opening: false,
      lower() { if (this.open || this.opening) return false; this.opening = true; return true; },
      setOpen() { this.t = 1; this.open = true; this.opening = false; col.enabled = false; mesh.position.y = -3.3; },
      reset() { this.t = 0; this.open = false; this.opening = false; col.enabled = true; mesh.position.y = 0; },
      update(dt) {
        if (!this.opening) return;
        this.t = Math.min(1, this.t + dt * 0.4);
        mesh.position.y = -3.3 * this.t;
        if (this.t > 0.6) col.enabled = false;
        if (this.t >= 1) { this.opening = false; this.open = true; }
      },
    };
  })();

  const shrineArmory = makeShrine('armory', 'Shrine of the Anvil', 17, 0, 3.5, Math.PI * 0.75, false);

  // ============================================================ SQUARE NEWEL STAIR (to y = 6)
  // Walls.
  wallBox('stone', 29, -0.6, -34, 30, 16, -24);
  wallBox('stone', 29, -0.6, -34, 39, 16, -33);
  wallBox('stone', 38, -0.6, -34, 39, 16, -27.5);
  wallBox('stone', 38, -0.6, -27.5, 39, 6, -25);
  wallBox('stone', 38, 9.5, -27.5, 39, 16, -25);
  wallBox('stone', 38, -0.6, -25, 39, 16, -24);
  wallBox('stone', 29, 6.5, -25, 38, 16, -24);
  crenels('x', 29, 39, -34.2, -33, 16); crenels('z', -34, -24, 28.8, 30, 16); crenels('z', -34, -24, 38, 39.2, 16);
  batch.boxMinMax('stone', 29, 15.4, -34, 39, 16, -24); // roof slab
  collider(29, 13, -34, 39, 16, -24);
  // Core.
  wallBox('stone', 32.5, -0.6, -30.5, 35.5, 16, -27.5);
  // Floors.
  world.addFloor(30, 38, -33, -25, 0, { tag: 'stair-base' });
  world.addFloor(35.5, 38, -27.5, -24, 0, { tag: 'stair-entry' });
  world.addRamp(35.5, 38, -30.5, -27.5, 'z', 1.5, 0, { tag: 'flight1' });
  world.addFloor(35.5, 38, -33, -30.5, 1.5, { tag: 'ne' });
  world.addRamp(32.5, 35.5, -33, -30.5, 'x', 3, 1.5, { tag: 'flight2' });
  world.addFloor(30, 32.5, -33, -30.5, 3, { tag: 'nw' });
  world.addRamp(30, 32.5, -30.5, -27.5, 'z', 3, 4.5, { tag: 'flight3' });
  world.addFloor(30, 32.5, -27.5, -25, 4.5, { tag: 'sw' });
  world.addRamp(32.5, 35.5, -27.5, -25, 'x', 4.5, 6, { tag: 'flight4' });
  world.addFloor(35.5, 38, -27.5, -25, 6, { tag: 'se-top' });
  // Solid stone under the upper flights, so nobody walks beneath them.
  wallBox('stone', 30, -0.6, -27.5, 35.5, 4.0, -25, { camera: false });
  wallBox('stone', 30, -0.6, -30.5, 32.5, 2.5, -27.5, { camera: false });
  wallBox('stone', 30, -0.6, -33, 35.5, 1.0, -30.5, { camera: false });
  // Visual flights and landings.
  steps('stone', 'z', -30.5, -27.5, 35.5, 38, 0, 1.5, -1, { n: 8, bottom: -0.6 });
  batch.boxMinMax('stone', 35.5, 0.9, -33, 38, 1.5, -30.5);
  steps('stone', 'x', 32.5, 35.5, -33, -30.5, 1.5, 3, -1, { n: 8 });
  batch.boxMinMax('stone', 30, 2.4, -33, 32.5, 3, -30.5);
  steps('stone', 'z', -30.5, -27.5, 30, 32.5, 3, 4.5, 1, { n: 8 });
  batch.boxMinMax('stone', 30, 3.9, -27.5, 32.5, 4.5, -25);
  steps('stone', 'x', 32.5, 35.5, -27.5, -25, 4.5, 6, 1, { n: 8 });
  batch.boxMinMax('stone', 35.5, 5.6, -27.5, 38, 6, -25);
  // Railing on the top landing.
  wallBox('iron', 35.5, 6, -27.7, 38, 7.1, -27.5, { camera: false });
  torch(37.75, 3.0, -29, -1, 0); torch(30.25, 5.6, -29, 1, 0); torch(34, 9.0, -25.25, 0, -1);

  // Flying bridge and terrace (outdoors, y = 6).
  world.addFloor(38, 41, -27.5, -25, 6, { tag: 'passage' });
  world.addFloor(41, 46, -30, -22.5, 6, { tag: 'terrace' });
  world.addFloor(46, 49, -27.5, -25, 6, { tag: 'neck' });
  batch.boxMinMax('floorWet', 39, 5.4, -27.5, 41, 6, -25);
  batch.boxMinMax('floorWet', 41, 5.4, -30.6, 46.6, 6, -21.9);
  batch.boxMinMax('floorWet', 46, 5.4, -27.5, 49, 6, -25);
  batch.boxMinMax('cliff', 41.3, -42, -30.3, 46.3, 5.4, -22.2, 6);
  for (const z of [-27.4, -25.6]) batch.boxMinMax('stoneWet', 39.3, -10, z - 0.35, 40.7, 5.4, z + 0.35);
  parapet('x', 39, 41, -28.1, -27.5, 6);
  parapet('x', 39, 41, -25, -24.4, 6);
  parapet('x', 40.4, 46.6, -30.6, -30, 6);
  parapet('x', 40.4, 46.6, -22.5, -21.9, 6);
  parapet('z', -30.6, -27.5, 40.4, 41, 6);
  parapet('z', -25, -21.9, 40.4, 41, 6);
  parapet('z', -30.6, -27.5, 46, 46.6, 6);
  parapet('z', -25, -21.9, 46, 46.6, 6);
  wallBox('stoneWet', 46, 6, -28.1, 48.6, 10.5, -27.5);
  wallBox('stoneWet', 46, 6, -25, 48.6, 10.5, -24.4);
  wallBox('stoneWet', 46, 10.5, -28.1, 48.6, 11.5, -24.4, { collide: false });
  torch(46.3, 8.2, -28.4, -1, 0); torch(46.3, 8.2, -24.1, -1, 0);
  const shrineTerrace = makeShrine('terrace', 'Shrine of the Last Vigil', 43.5, 6, -26.25, Math.PI / 2, false);

  // Fog gate at the sanctum threshold (abyssal, purpure).
  const fogGate = (() => {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uLevel: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        uniform float uTime; uniform float uLevel; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 15731.7); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){
          float v = n(vUv * vec2(6.0, 3.0) + vec2(0.0, -uTime * 0.6)) * 0.6 + n(vUv * vec2(14.0, 7.0) + vec2(uTime * 0.3, -uTime)) * 0.4;
          float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x) * smoothstep(1.0, 0.7, vUv.y);
          vec3 c = vec3(0.45, 0.16, 0.62) * v * 1.4;
          gl_FragColor = vec4(c * edge * uLevel, v * edge * uLevel);
        }`,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 4.2), mat);
    mesh.rotation.y = Math.PI / 2; mesh.position.set(47.6, 8.1, -26.25);
    mesh.visible = false;
    root.add(mesh);
    const col = collider(47.3, 6, -27.5, 47.9, 10.5, -25, { enabled: false, tag: 'fog-gate' });
    return {
      mesh, collider: col, on: false, level: 0,
      raise() { this.on = true; col.enabled = true; mesh.visible = true; },
      drop() { this.on = false; col.enabled = false; },
      update(dt, t) { this.level += ((this.on ? 1 : 0) - this.level) * Math.min(1, dt * 3); mat.uniforms.uLevel.value = this.level; mat.uniforms.uTime.value = t; mesh.visible = this.level > 0.01; },
    };
  })();

  // ============================================================ ZONE 4: HIGH SANCTUM
  const { cx: SX, cz: SZ, r: SR, y: SY } = SANCTUM;
  batch.add('cliff', new THREE.CylinderGeometry(SR + 1.4, SR + 3, 48, 32, 1, true), SX, SY - 24.6, SZ);
  {
    const floor = new THREE.CylinderGeometry(SR + 0.6, SR + 0.6, 0.6, 40);
    const uv = floor.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 9, uv.getY(i) * 9);
    batch.add('floor', floor, SX, SY - 0.3, SZ);
  }
  world.addFloor(SX - SR, SX + SR, SZ - SR, SZ + SR, SY, { tag: 'sanctum' });
  const gapA = Math.atan2(-26.25 - SZ, 47 - SX);
  world.addRing(SX, SZ, SR, SY - 0.5, SY + 16, [[gapA - 0.11, gapA + 0.11]]);
  const SEG = 36;
  for (let i = 0; i < SEG; i++) {
    const a = (i + 0.5) / SEG * TAU;
    let da = Math.abs(((a - gapA + Math.PI) % TAU + TAU) % TAU - Math.PI);
    const w = (TAU * (SR + 0.6)) / SEG * 1.06;
    const x = SX + Math.cos(a) * (SR + 0.6), z = SZ + Math.sin(a) * (SR + 0.6);
    const ry = -a + Math.PI / 2;
    if (da < 0.15) {
      batch.add('stone', boxGeo(w, 12.1, 1.2, 3), x, SY + 10.55, z, 0, ry, 0);
      continue;
    }
    batch.add('stone', boxGeo(w, 16.6, 1.2, 3), x, SY + 8 - 0.3, z, 0, ry, 0);
    // Buttress every third segment.
    if (i % 3 === 0) batch.add('stoneWet', boxGeo(1.2, 15, 2.2, 3), SX + Math.cos(a) * (SR + 2), SY + 7, SZ + Math.sin(a) * (SR + 2), 0, ry, 0);
  }
  // Broken conical roof: missing a wedge so moonlight and rain fall in.
  batch.add('stoneWet', new THREE.ConeGeometry(SR + 1.6, 12, 36, 1, true, 0.9, TAU - 2.1), SX, SY + 16 + 6, SZ);
  // Rose window (north), moonlight shafts, throne.
  const rose = new THREE.Mesh(new THREE.CircleGeometry(4.6, 48), new THREE.MeshBasicMaterial({ map: roseWindow(), transparent: true, alphaTest: 0.1, side: THREE.DoubleSide, fog: false }));
  rose.position.set(SX, SY + 10.5, SZ - SR + 0.05);
  root.add(rose);
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uFlash: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uFlash; varying vec2 vUv;
      void main(){
        float edge = sin(vUv.x * 3.14159);
        float dust = 0.85 + 0.15 * sin(vUv.y * 40.0 + uTime * 0.7 + vUv.x * 9.0);
        float a = edge * edge * smoothstep(0.0, 0.35, vUv.y) * 0.075 * dust * (1.0 + uFlash * 2.5);
        gl_FragColor = vec4(vec3(0.6, 0.68, 0.85) * a, a);
      }`,
  });
  const beams = [];
  for (const [ox, len, tilt] of [[-1.8, 16, 0.55], [0.4, 17, 0.62], [2.4, 15, 0.5]]) {
    const geo = new THREE.CylinderGeometry(1.3, 0.55, len, 16, 1, true);
    geo.translate(0, -len / 2, 0);
    const m = new THREE.Mesh(geo, beamMat);
    m.position.set(SX + ox, SY + 11, SZ - SR + 0.6);
    m.rotation.x = -tilt;
    m.renderOrder = 8;
    root.add(m);
    beams.push(m);
  }
  // Throne dais.
  world.addFloor(SX - 4, SX + 4, SZ - SR + 0.2, SZ - SR + 4.6, SY + 0.25);
  world.addFloor(SX - 2.6, SX + 2.6, SZ - SR + 0.2, SZ - SR + 3.0, SY + 0.5);
  batch.boxMinMax('stone', SX - 4, SY, SZ - SR, SX + 4, SY + 0.25, SZ - SR + 4.6);
  batch.boxMinMax('stone', SX - 2.6, SY + 0.25, SZ - SR, SX + 2.6, SY + 0.5, SZ - SR + 3.0);
  wallBox('stoneDark', SX - 1.3, SY + 0.5, SZ - SR + 0.2, SX + 1.3, SY + 1.4, SZ - SR + 1.8, { camera: false });
  batch.boxMinMax('stoneDark', SX - 1.3, SY + 1.4, SZ - SR + 0.2, SX + 1.3, SY + 5.4, SZ - SR + 0.7);
  batch.add('stoneDark', new THREE.ConeGeometry(0.4, 1.4, 4), SX - 1.1, SY + 6.0, SZ - SR + 0.45);
  batch.add('stoneDark', new THREE.ConeGeometry(0.4, 1.4, 4), SX + 1.1, SY + 6.0, SZ - SR + 0.45);
  for (const x of [-3.4, 3.4]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 6.5, 1, 6), wardenBanner); m.position.set(SX + x, SY + 6, SZ - SR + 0.75); root.add(m); }

  // Destructible pillars.
  const pillarGeo = new THREE.CylinderGeometry(0.72, 0.85, 14, 8);
  const capGeo = boxGeo(1.9, 0.6, 1.9, 1.5);
  const pillars = [];
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) / 8 * TAU + 0.12;
    const px = SX + Math.cos(a) * 8.6, pz = SZ + Math.sin(a) * 8.6;
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(pillarGeo, mats.stone); shaft.position.y = 7; shaft.castShadow = shaft.receiveShadow = true;
    const base = new THREE.Mesh(capGeo, mats.stone); base.position.y = 0.3; base.castShadow = true;
    g.add(shaft, base);
    g.position.set(px, SY, pz);
    root.add(g);
    const col = collider(px - 0.75, SY, pz - 0.75, px + 0.75, SY + 14, pz + 0.75, { tag: 'pillar' });
    pillars.push({
      group: g, collider: col, pos: new THREE.Vector3(px, SY, pz), radius: 0.8, alive: true, hp: 3,
      destroy() { if (!this.alive) return false; this.alive = false; g.visible = false; col.enabled = false; return true; },
      reset() { this.alive = true; this.hp = 3; g.visible = true; col.enabled = true; },
    });
  }
  // Sanctum wall torches.
  for (let i = 0; i < 10; i++) {
    const a = (i + 0.5) / 10 * TAU;
    let da = Math.abs(((a - gapA + Math.PI) % TAU + TAU) % TAU - Math.PI);
    if (da < 0.4) continue;
    if (Math.abs(((a + Math.PI / 2 + Math.PI) % TAU + TAU) % TAU - Math.PI) < 0.35) continue; // keep rose window clear
    torch(SX + Math.cos(a) * (SR - 0.25), SY + 3.4, SZ + Math.sin(a) * (SR - 0.25), -Math.cos(a), -Math.sin(a));
  }

  // Distant silhouettes: other towers of the citadel, lost in fog.
  for (const [x, z, r, h] of [[-70, -60, 6, 46], [90, 20, 7, 40], [-80, 50, 5, 34], [20, -90, 8, 52], [110, -70, 6, 44]]) {
    batch.add('cliff', new THREE.CylinderGeometry(r, r * 1.15, h + 40, 10), x, h / 2 - 20, z);
    batch.add('stoneDark', new THREE.ConeGeometry(r * 1.25, r * 2.4, 10), x, h + r * 1.2, z);
  }

  // ------------------------------------------------------------- torches: build instances
  const sconceParts = [];
  { const a = new THREE.BoxGeometry(0.08, 0.08, 0.5); a.translate(0, 0, 0.25); sconceParts.push(a); }
  { const b = new THREE.CylinderGeometry(0.14, 0.07, 0.22, 8); b.translate(0, 0.08, 0.5); sconceParts.push(b); }
  { const c = new THREE.BoxGeometry(0.2, 0.32, 0.06); c.translate(0, -0.05, 0.02); sconceParts.push(c); }
  const sconceMesh = new THREE.InstancedMesh(mergeSimple(sconceParts), mats.iron, torchList.length);
  sconceMesh.castShadow = true;
  {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    torchList.forEach((t, i) => {
      q.setFromAxisAngle(up, Math.atan2(t.dx, t.dz));
      p.set(t.x, t.y, t.z);
      m.compose(p, q, s);
      sconceMesh.setMatrixAt(i, m);
      const fx = t.x + t.dx * 0.5, fz = t.z + t.dz * 0.5;
      flames.add(fx, t.y + 0.16, fz, 0.42);
      lights.add({ pos: new THREE.Vector3(fx, t.y + 0.55, fz), color: 0xff9440, intensity: 14, range: 11, flicker: 0.32 });
    });
  }
  root.add(sconceMesh);

  // ------------------------------------------------------------- finalize static geometry
  const statics = batch.build(mats, { noShadow: ['cliff'] });
  root.add(statics);

  // ------------------------------------------------------------- zones & helpers
  const zoneAt = (p) => {
    if (p.x > 38.5 && p.z < -19 && p.y > 4) return 'sanctum';
    if (p.x > 12.6 && p.x < 41 && p.z < 8.6) return 'armory';
    if (p.x < -24.8 || (p.x < -12.6 && p.z < 8)) return 'crypt';
    return 'battlements';
  };
  /** 0..1: how exposed to the sky a point is (rain, lightning). */
  const outdoorAt = (p) => {
    if (p.z > 8.6 && p.x > -25 && p.x < 25) return 1;              // battlements
    if (p.x < -28.8 && p.z > 33.5) return 1;                        // landing
    if (p.x > 38.8 && p.x < 47 && p.y > 4.5 && p.z < -21) return 1;  // passage + terrace
    if (Math.hypot(p.x - SX, p.z - SZ) < SR && p.y > 4.5) return 0.55; // broken roof
    return 0;
  };

  const warps = {
    battlements: { pos: shrineBattlements.spawn.clone(), yaw: Math.atan2(12, -27) },
    crypt: { pos: new THREE.Vector3(-29.5, Y_CRYPT, -4), yaw: -Math.PI / 2 },
    armory: { pos: new THREE.Vector3(17, 0, 0.5), yaw: Math.PI },
    sanctum: { pos: new THREE.Vector3(42.2, 6, -26.25), yaw: Math.PI / 2 },
  };

  const enemySpawns = [
    { type: 'sentinel', zone: 'battlements', pos: [-6, 0, 23], yaw: Math.PI },
    { type: 'sentinel', zone: 'battlements', pos: [8.5, 0, 25], yaw: Math.PI },
    { type: 'sentinel', zone: 'battlements', pos: [0, 0, 13.5], yaw: 0 },
    { type: 'sentinel', zone: 'battlements', pos: [0, 0, -5], yaw: 0 },
    { type: 'wraith', zone: 'crypt', pos: [-37, Y_CRYPT, -9], yaw: Math.PI / 2 },
    { type: 'wraith', zone: 'crypt', pos: [-46, Y_CRYPT, -2], yaw: Math.PI / 2 },
    { type: 'wraith', zone: 'crypt', pos: [-36, Y_CRYPT, 9], yaw: 0 },
    { type: 'sentinel', zone: 'crypt', pos: [-40, Y_CRYPT, 15], yaw: -Math.PI / 2 },
    { type: 'sentinel', zone: 'armory', pos: [24, 0, -8], yaw: Math.PI },
    { type: 'sentinel', zone: 'armory', pos: [31, 0, -2.5], yaw: -Math.PI / 2 },
    { type: 'sentinel', zone: 'armory', pos: [22, 0, -20], yaw: 0 },
  ];

  function update(dt, t) {
    for (const b of braziers) b.update(dt);
    portcullis.update(dt);
    wardenGate.update(dt);
    drawbridge.update(dt);
    stairBarrier.update(dt);
    fogGate.update(dt, t);
    key.update(t);
    for (const c of censers) {
      const sw = Math.sin(t * 1.1 + c.phase) * 0.32;
      c.pivot.rotation.z = sw; c.pivot.rotation.x = Math.cos(t * 0.8 + c.phase) * 0.12;
      c.lp.set(c.pivot.position.x + Math.sin(sw) * 2.55, c.pivot.position.y - Math.cos(sw) * 2.55 + 0.1, c.pivot.position.z - Math.sin(c.pivot.rotation.x) * 2.55);
      flames.set(c.fi, c.lp.x, c.lp.y + 0.2, c.lp.z, 0.2);
    }
    beamMat.uniforms.uTime.value = t;
  }

  function resetForNewGame() {
    for (const b of braziers) { if (b.kind !== 'shrine' || b.id !== 'shrine-battlements') { b.lit = false; b.level = 0; } }
    portcullis.reset(); wardenGate.reset(); drawbridge.reset(); stairBarrier.reset(); fogGate.drop(); fogGate.level = 0;
    key.reset();
    for (const p of pillars) p.reset();
  }

  /** Line segments of every collider and floor patch, for the inspector overlay. */
  function debugOverlay() {
    const pts = [], cols = [];
    const push = (a, b, c) => { pts.push(a[0], a[1], a[2], b[0], b[1], b[2]); cols.push(...c, ...c); };
    for (const bx of world.boxes) {
      const c = bx.enabled ? [0.85, 0.65, 0.25] : [0.35, 0.35, 0.35];
      const { minX: x0, minY: y0, minZ: z0, maxX: x1, maxY: y1, maxZ: z1 } = bx;
      const v = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]];
      for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) push(v[a], v[b], c);
    }
    for (const f of world.floors) {
      if (!f.enabled) continue;
      const c = [0.3, 0.6, 0.4];
      const h = (x, z) => (f.type === 'flat' ? f.y0 : (f.axis === 'x' ? f.y0 + (f.y1 - f.y0) * (x - f.minX) / (f.maxX - f.minX) : f.y0 + (f.y1 - f.y0) * (z - f.minZ) / (f.maxZ - f.minZ))) + 0.03;
      const nx = Math.max(1, Math.round((f.maxX - f.minX) / 2)), nz = Math.max(1, Math.round((f.maxZ - f.minZ) / 2));
      for (let i = 0; i <= nx; i++) { const x = f.minX + (f.maxX - f.minX) * i / nx; push([x, h(x, f.minZ), f.minZ], [x, h(x, f.maxZ), f.maxZ], c); }
      for (let k = 0; k <= nz; k++) { const z = f.minZ + (f.maxZ - f.minZ) * k / nz; push([f.minX, h(f.minX, z), z], [f.maxX, h(f.maxX, z), z], c); }
    }
    for (const r of world.rings) {
      for (let i = 0; i < 64; i++) {
        const a0 = i / 64 * TAU, a1 = (i + 1) / 64 * TAU;
        push([r.cx + Math.cos(a0) * r.r, SY + 0.05, r.cz + Math.sin(a0) * r.r], [r.cx + Math.cos(a1) * r.r, SY + 0.05, r.cz + Math.sin(a1) * r.r], [0.6, 0.4, 0.8]);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.75, fog: false }));
    lines.renderOrder = 20;
    lines.frustumCulled = false;
    return lines;
  }

  return {
    root, zoneAt, outdoorAt, warps, enemySpawns, update, resetForNewGame, debugOverlay,
    beacons: { west: beaconWest, east: beaconEast }, braziers, runeBraziers, cluePillars,
    shrines, portcullis, wardenGate, drawbridge, stairBarrier, fogGate, key, water, pillars, beams, beamMat,
    sanctum: { ...SANCTUM, gapA, threshold: 10.5, bossSpawn: new THREE.Vector3(SX, SY, SZ - SR + 3.6) },
  };

  // ------------------------------------------------------------- water
  function buildWater(x0, x1, z0, z1, y) {
    const MAXR = 24;
    const ripples = [];
    for (let i = 0; i < MAXR; i++) ripples.push(new THREE.Vector4(0, 0, -100, 0));
    const MAXL = 8;
    const uniforms = {
      uTime: { value: 0 },
      uRipples: { value: ripples },
      uLightPos: { value: Array.from({ length: MAXL }, () => new THREE.Vector3()) },
      uLightCol: { value: Array.from({ length: MAXL }, () => new THREE.Vector3()) },
      uFogColor: { value: new THREE.Color(0x07080b) },
      uFogDensity: { value: 0.03 },
      uCamPos: { value: new THREE.Vector3() },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        varying vec3 vWorld; varying float vDepth;
        void main(){
          vec4 w = modelMatrix * vec4(position, 1.0);
          vWorld = w.xyz;
          vec4 mv = viewMatrix * w;
          vDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        #define MAXR ${MAXR}
        #define MAXL ${MAXL}
        uniform float uTime; uniform vec4 uRipples[MAXR];
        uniform vec3 uLightPos[MAXL]; uniform vec3 uLightCol[MAXL];
        uniform vec3 uFogColor; uniform float uFogDensity; uniform vec3 uCamPos;
        varying vec3 vWorld; varying float vDepth;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){
          vec2 p = vWorld.xz;
          vec2 grad = vec2(0.0);
          // Expanding concentric rings from footsteps.
          for (int i = 0; i < MAXR; i++){
            vec4 r = uRipples[i];
            float age = uTime - r.z;
            if (age < 0.0 || age > 3.2) continue;
            vec2 d = p - r.xy;
            float dist = length(d) + 1e-4;
            float rad = age * 1.35;
            float env = exp(-pow((dist - rad) * 2.6, 2.0)) * exp(-age * 1.3) * r.w;
            grad += (d / dist) * cos((dist - rad) * 16.0) * env * 2.2;
          }
          // Drips from the vault: faint random rings.
          vec2 cell = floor(p / 3.0);
          float hc = hash(cell);
          float tt = fract(uTime * 0.23 + hc);
          vec2 dc = p - (cell + 0.5 + (vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5) * 0.8) * 3.0;
          float dd = length(dc) + 1e-4;
          grad += (dc / dd) * cos((dd - tt * 2.4) * 18.0) * exp(-pow((dd - tt * 2.4) * 3.0, 2.0)) * (1.0 - tt) * 0.35;
          vec3 n = normalize(vec3(-grad.x * 0.35, 1.0, -grad.y * 0.35));
          vec3 v = normalize(uCamPos - vWorld);
          float fres = pow(1.0 - max(0.0, dot(n, v)), 4.0);
          vec3 col = vec3(0.008, 0.012, 0.014);
          // Fake reflection of the dark vault above, brightened by fresnel.
          col += vec3(0.03, 0.035, 0.045) * fres;
          // Torch reflections: sharp specular streaks.
          for (int i = 0; i < MAXL; i++){
            vec3 L = uLightPos[i] - vWorld;
            float dl = length(L);
            vec3 l = L / dl;
            vec3 h = normalize(l + v);
            float spec = pow(max(0.0, dot(n, h)), 140.0) * 6.0 + pow(max(0.0, dot(n, h)), 18.0) * 0.18;
            col += uLightCol[i] * spec / (1.0 + dl * dl * 0.06);
          }
          float a = 0.82 + fres * 0.15;
          float fog = 1.0 - exp(-uFogDensity * uFogDensity * vDepth * vDepth);
          col = mix(col, uFogColor, fog);
          gl_FragColor = vec4(col, a);
        }`,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    mesh.renderOrder = 2;
    root.add(mesh);
    // The exit ramp's lower end is flooded too.
    const ramp = new THREE.Mesh(new THREE.PlaneGeometry(4, 2), mat);
    ramp.rotation.x = -Math.PI / 2; ramp.position.set(-33, y, 23); root.add(ramp);
    let next = 0;
    return {
      mesh, uniforms, y,
      contains(px, pz, py) { return py < y + 0.2 && py > y - 1.2 && px > x0 && px < x1 && pz > z0 && pz < z1 + 2; },
      addRipple(px, pz, amp = 1) { ripples[next].set(px, pz, uniforms.uTime.value, amp); next = (next + 1) % MAXR; },
      update(t, camPos, pool, fog) {
        uniforms.uTime.value = t;
        uniforms.uCamPos.value.copy(camPos);
        uniforms.uFogColor.value.copy(fog.color);
        uniforms.uFogDensity.value = fog.density;
        for (let i = 0; i < MAXL; i++) {
          const l = pool.lights[i];
          if (!l) { uniforms.uLightCol.value[i].set(0, 0, 0); continue; }
          uniforms.uLightPos.value[i].copy(l.position);
          uniforms.uLightCol.value[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity * 0.05);
        }
      },
    };
  }
}

/** Merge simple geometries (non-material-batched helper). */
function mergeSimple(list) {
  const pos = [], nor = [], uv = [], idx = [];
  let off = 0;
  for (const g of list) {
    const ng = g.index ? g : g;
    pos.push(...ng.attributes.position.array);
    nor.push(...ng.attributes.normal.array);
    if (ng.attributes.uv) uv.push(...ng.attributes.uv.array); else for (let i = 0; i < ng.attributes.position.count; i++) uv.push(0, 0);
    if (ng.index) for (const i of ng.index.array) idx.push(i + off);
    else for (let i = 0; i < ng.attributes.position.count; i++) idx.push(i + off);
    off += ng.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}

export { RUNES };
