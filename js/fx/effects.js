// Visual effects: instanced flames, pooled particles, sword ribbons, debris,
// and a fixed-size point-light pool reassigned to the nearest fire sources.
import * as THREE from 'three';

const NOISE_GLSL = /* glsl */`
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
`;

/** All fire in the world drawn as one instanced, camera-facing shader quad. */
export class FlameField {
  constructor(scene, capacity = 192) {
    this.capacity = capacity;
    this.count = 0;
    const geo = new THREE.PlaneGeometry(1, 1.6);
    geo.translate(0, 0.8, 0);
    this.seed = new Float32Array(capacity);
    this.tint = new Float32Array(capacity * 3).fill(1);
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(this.seed, 1));
    geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(this.tint, 3));
    this.uniforms = { uTime: { value: 0 }, uFogDensity: { value: 0.03 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        attribute float aSeed; attribute vec3 aTint;
        varying vec2 vUv; varying float vSeed; varying vec3 vTint; varying float vDepth;
        void main(){
          vUv = uv; vSeed = aSeed; vTint = aTint;
          vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float s = length(instanceMatrix[0].xyz);
          c.xy += position.xy * s;
          vDepth = -c.z;
          gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime; uniform float uFogDensity;
        varying vec2 vUv; varying float vSeed; varying vec3 vTint; varying float vDepth;
        ${NOISE_GLSL}
        void main(){
          vec2 p = vUv; p.x -= 0.5;
          float t = uTime * 2.3 + vSeed * 17.0;
          float n = noise(vec2(p.x * 4.0 + vSeed, p.y * 3.0 - t * 1.6)) * 0.6 + noise(vec2(p.x * 9.0, p.y * 7.0 - t * 3.1)) * 0.3;
          float width = (1.0 - p.y) * 0.44 * (0.7 + n * 0.6);
          float d = abs(p.x + (n - 0.45) * 0.2 * p.y) / max(width, 0.001);
          float shape = smoothstep(1.0, 0.15, d) * smoothstep(1.0, 0.55, p.y + n * 0.3) * smoothstep(0.0, 0.1, p.y);
          vec3 col = mix(vec3(0.9, 0.18, 0.03), vec3(1.0, 0.62, 0.18), shape);
          col = mix(col, vec3(1.0, 0.93, 0.75), smoothstep(0.75, 1.0, shape) * (1.0 - p.y));
          col *= vTint;
          float fog = exp(-uFogDensity * uFogDensity * vDepth * vDepth);
          gl_FragColor = vec4(col * shape * 1.7 * fog, shape * fog);
        }`,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
    this._m = new THREE.Matrix4();
    this._p = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3();
  }

  /** Returns an index you can later resize/move with set(). */
  add(x, y, z, size, tint = [1, 1, 1]) {
    const i = this.count++;
    if (i >= this.capacity) throw new Error('FlameField full');
    this.seed[i] = Math.random() * 10;
    this.tint.set(tint, i * 3);
    this.set(i, x, y, z, size);
    this.mesh.count = this.count;
    this.mesh.geometry.attributes.aSeed.needsUpdate = true;
    this.mesh.geometry.attributes.aTint.needsUpdate = true;
    return i;
  }

  set(i, x, y, z, size) {
    this._p.set(x, y, z);
    this._s.setScalar(Math.max(size, 0.0001));
    this._m.compose(this._p, this._q, this._s);
    this.mesh.setMatrixAt(i, this._m);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  setTint(i, r, g, b) {
    this.tint[i * 3] = r; this.tint[i * 3 + 1] = g; this.tint[i * 3 + 2] = b;
    this.mesh.geometry.attributes.aTint.needsUpdate = true;
  }

  update(time, fogDensity) {
    this.uniforms.uTime.value = time;
    this.uniforms.uFogDensity.value = fogDensity;
  }
}

/** CPU-simulated pooled point particles. */
export class Particles {
  constructor(scene, capacity, { additive = true } = {}) {
    this.capacity = capacity;
    this.pos = new Float32Array(capacity * 3);
    this.vel = new Float32Array(capacity * 3);
    this.col = new Float32Array(capacity * 4);
    this.size = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    this.max = new Float32Array(capacity);
    this.grav = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.base = new Float32Array(capacity);
    this.next = 0;
    const g = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage);
    this.sizeAttr = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.posAttr);
    g.setAttribute('aColor', this.colAttr);
    g.setAttribute('aSize', this.sizeAttr);
    this.uniforms = { uScale: { value: 400 }, uFogDensity: { value: 0.03 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: /* glsl */`
        attribute vec4 aColor; attribute float aSize; uniform float uScale;
        varying vec4 vColor; varying float vDepth;
        void main(){
          vColor = aColor;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vDepth = -mv.z;
          gl_PointSize = aSize * uScale / max(0.1, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform float uFogDensity; varying vec4 vColor; varying float vDepth;
        void main(){
          vec2 d = gl_PointCoord - 0.5;
          float a = smoothstep(0.5, 0.1, length(d));
          float fog = exp(-uFogDensity * uFogDensity * vDepth * vDepth);
          gl_FragColor = vec4(vColor.rgb * fog, vColor.a * a * fog);
        }`,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    scene.add(this.points);
  }

  emit(x, y, z, vx, vy, vz, { life = 0.6, size = 0.08, r = 1, g = 0.8, b = 0.3, a = 1, gravity = -9.8, drag = 1.5 } = {}) {
    const i = this.next;
    this.next = (this.next + 1) % this.capacity;
    const o = i * 3;
    this.pos[o] = x; this.pos[o + 1] = y; this.pos[o + 2] = z;
    this.vel[o] = vx; this.vel[o + 1] = vy; this.vel[o + 2] = vz;
    this.col[i * 4] = r; this.col[i * 4 + 1] = g; this.col[i * 4 + 2] = b; this.col[i * 4 + 3] = a;
    this.life[i] = life; this.max[i] = life; this.size[i] = size; this.base[i] = size;
    this.grav[i] = gravity; this.drag[i] = drag;
  }

  burst(x, y, z, n, speed, opts = {}, spread = 1, up = 0) {
    for (let k = 0; k < n; k++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
      const s = speed * (0.35 + Math.random() * 0.65);
      this.emit(x, y, z,
        Math.sin(ph) * Math.cos(th) * s * spread,
        Math.cos(ph) * s * spread + up,
        Math.sin(ph) * Math.sin(th) * s * spread,
        { ...opts, life: (opts.life ?? 0.6) * (0.6 + Math.random() * 0.6) });
    }
  }

  update(dt, fogDensity) {
    this.uniforms.uFogDensity.value = fogDensity;
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i] <= 0) { this.size[i] = 0; continue; }
      this.life[i] -= dt;
      const o = i * 3;
      const k = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[o] *= k; this.vel[o + 1] = this.vel[o + 1] * k + this.grav[i] * dt; this.vel[o + 2] *= k;
      this.pos[o] += this.vel[o] * dt; this.pos[o + 1] += this.vel[o + 1] * dt; this.pos[o + 2] += this.vel[o + 2] * dt;
      const t = Math.max(0, this.life[i] / this.max[i]);
      this.size[i] = this.base[i] * (0.4 + 0.6 * t);
      this.col[i * 4 + 3] = Math.min(this.col[i * 4 + 3], t * 1.5);
    }
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
  }

  clear() { this.life.fill(0); }
}

/** Sword slash ribbon: a strip between hilt and tip samples that fades with age. */
export class Ribbon {
  constructor(scene, samples = 28, color = new THREE.Color(1.0, 0.8, 0.48), inner = new THREE.Color(0.5, 0.58, 0.72)) {
    this.samples = samples;
    this.base = []; this.tip = []; this.time = [];
    for (let i = 0; i < samples; i++) { this.base.push(new THREE.Vector3()); this.tip.push(new THREE.Vector3()); this.time.push(-1); }
    this.n = 0;
    this.color = color.clone();
    this.inner = inner.clone();
    const g = new THREE.BufferGeometry();
    this.posArr = new Float32Array(samples * 2 * 3);
    this.colArr = new Float32Array(samples * 2 * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.posArr, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.colArr, 3).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < samples - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 7;
    scene.add(this.mesh);
  }

  push(base, tip, t) {
    // Shift samples (small N, cheap).
    for (let i = this.samples - 1; i > 0; i--) {
      this.base[i].copy(this.base[i - 1]); this.tip[i].copy(this.tip[i - 1]); this.time[i] = this.time[i - 1];
    }
    this.base[0].copy(base); this.tip[0].copy(tip); this.time[0] = t;
    this.n = Math.min(this.samples, this.n + 1);
  }

  setColors(tip, inner) { this.color.copy(tip); this.inner.copy(inner); }

  update(t, life = 0.17) {
    let visible = 0;
    for (let i = 0; i < this.samples; i++) {
      const age = this.time[i] < 0 ? 99 : t - this.time[i];
      const f = Math.max(0, 1 - age / life);
      if (f > 0) visible++;
      const o = i * 6;
      const b = this.base[i], p = this.tip[i];
      // Ribbon is brightest near the tip.
      this.posArr[o] = b.x + (p.x - b.x) * 0.35; this.posArr[o + 1] = b.y + (p.y - b.y) * 0.35; this.posArr[o + 2] = b.z + (p.z - b.z) * 0.35;
      this.posArr[o + 3] = p.x; this.posArr[o + 4] = p.y; this.posArr[o + 5] = p.z;
      // Steel at the inner edge, amber at the tip, fading with age (vertex-faded).
      const c = this.color, n = this.inner, f2 = f * f;
      this.colArr[o] = n.r * f2 * 0.35; this.colArr[o + 1] = n.g * f2 * 0.35; this.colArr[o + 2] = n.b * f2 * 0.35;
      this.colArr[o + 3] = c.r * f; this.colArr[o + 4] = c.g * f; this.colArr[o + 5] = c.b * f;
    }
    this.mesh.visible = visible >= 2;
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.color.needsUpdate = true;
  }

  clear() { this.time.fill(-1); this.n = 0; this.mesh.visible = false; }
}

/** Instanced stone chunks with simple bouncing physics (pillar rubble, gear scrap). */
export class Debris {
  constructor(scene, material, capacity = 160) {
    this.capacity = capacity;
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, capacity);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.items = Array.from({ length: capacity }, () => ({
      p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 0, life: 0, floor: 0,
    }));
    this.next = 0;
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3();
    for (let i = 0; i < capacity; i++) { this._m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this._m); }
    scene.add(this.mesh);
  }

  spawn(x, y, z, vx, vy, vz, size, floorY, life = 8) {
    const it = this.items[this.next];
    this.next = (this.next + 1) % this.capacity;
    it.p.set(x, y, z); it.v.set(vx, vy, vz);
    it.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    it.w.set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
    it.s = size; it.life = life; it.floor = floorY;
  }

  update(dt) {
    for (let i = 0; i < this.capacity; i++) {
      const it = this.items[i];
      if (it.life <= 0) continue;
      it.life -= dt;
      it.v.y -= 18 * dt;
      it.p.addScaledVector(it.v, dt);
      if (it.p.y < it.floor + it.s * 0.5) {
        it.p.y = it.floor + it.s * 0.5;
        it.v.y *= -0.3; it.v.x *= 0.6; it.v.z *= 0.6; it.w.multiplyScalar(0.6);
      }
      it.r.x += it.w.x * dt; it.r.y += it.w.y * dt; it.r.z += it.w.z * dt;
      const s = it.life < 1 ? it.s * it.life : it.s;
      this._q.setFromEuler(it.r);
      this._s.setScalar(s);
      this._m.compose(it.p, this._q, this._s);
      this.mesh.setMatrixAt(i, this._m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    for (let i = 0; i < this.capacity; i++) { this.items[i].life = 0; this._m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this._m); }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/**
 * A fixed pool of PointLights. Changing the number of lights would recompile
 * every material, so the pool never changes size; it just moves to whichever
 * registered fire sources are closest to the player.
 */
export class LightPool {
  constructor(scene, size = 8) {
    this.lights = [];
    this.sources = [];
    this.assigned = new Array(size).fill(null);
    for (let i = 0; i < size; i++) {
      const l = new THREE.PointLight(0xff9a4a, 0, 14, 1.6);
      l.castShadow = false;
      scene.add(l);
      this.lights.push(l);
    }
    this.timer = 0;
    this._order = [];
  }

  /** source: { pos: Vector3, color: Color|hex, intensity, range, flicker (0..1), active: () => bool, priority? } */
  add(source) {
    source.color = new THREE.Color(source.color ?? 0xff9a4a);
    source.flicker ??= 0.25;
    source.range ??= 14;
    source.seed = Math.random() * 100;
    source.active ??= () => true;
    this.sources.push(source);
    return source;
  }

  update(dt, focus, time) {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.2;
      const order = this._order;
      order.length = 0;
      for (const s of this.sources) {
        if (!s.active()) continue;
        s._d = s.pos.distanceToSquared(focus) - (s.priority || 0);
        order.push(s);
      }
      order.sort((a, b) => a._d - b._d);
      const next = order.slice(0, this.lights.length);
      // Keep lights on sources that stay in the set to avoid popping.
      const keep = new Set(next);
      for (let i = 0; i < this.assigned.length; i++) if (this.assigned[i] && !keep.has(this.assigned[i])) this.assigned[i] = null;
      for (const s of next) {
        if (this.assigned.includes(s)) continue;
        const slot = this.assigned.indexOf(null);
        if (slot >= 0) { this.assigned[slot] = s; this.lights[slot].intensity = 0; }
      }
    }
    for (let i = 0; i < this.lights.length; i++) {
      const l = this.lights[i], s = this.assigned[i];
      if (!s || !s.active()) { l.intensity = Math.max(0, l.intensity - dt * 60); continue; }
      l.position.copy(s.pos);
      l.color.copy(s.color);
      l.distance = s.range;
      const f = 1 - s.flicker * (0.5 + 0.5 * Math.sin(time * 13 + s.seed) * Math.sin(time * 7.3 + s.seed * 2.1)) - s.flicker * 0.3 * Math.random();
      const target = s.intensity * f * (s.scale ?? 1);
      l.intensity += (target - l.intensity) * Math.min(1, dt * 14);
    }
  }
}

/** Expanding rings: a golden deflect burst (camera-facing) or a ground ring (flat). */
export class ImpactRings {
  constructor(scene, n = 8) {
    this.items = [];
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      m.visible = false; m.renderOrder = 12;
      scene.add(m);
      this.items.push({ m, t: 0, life: 0.3, r0: 0.2, r1: 2, flat: false });
    }
    this.next = 0;
  }
  spawn(pos, color, { r0 = 0.15, r1 = 1.8, life = 0.3, flat = false } = {}) {
    const it = this.items[this.next];
    this.next = (this.next + 1) % this.items.length;
    Object.assign(it, { t: 0, life, r0, r1, flat });
    it.m.position.copy(pos);
    it.m.material.color.set(color);
    it.m.rotation.set(flat ? -Math.PI / 2 : 0, 0, 0);
    it.m.visible = true;
  }
  update(dt, camera) {
    for (const it of this.items) {
      if (!it.m.visible) continue;
      it.t += dt;
      const k = it.t / it.life;
      if (k >= 1) { it.m.visible = false; continue; }
      const r = it.r0 + (it.r1 - it.r0) * (1 - Math.pow(1 - k, 3));
      it.m.scale.set(r, r, r);
      it.m.material.opacity = (1 - k) * 0.9;
      if (!it.flat) it.m.quaternion.copy(camera.quaternion);
    }
  }
}

/** Glowing ground cracks left by abyssal attacks; fade over a few seconds. */
export class GroundCracks {
  constructor(scene, n = 40) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    g.strokeStyle = '#fff'; g.lineCap = 'round';
    const branch = (x, y, a, len, w, depth) => {
      if (depth > 4 || len < 4) return;
      const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
      g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
      branch(x2, y2, a + (Math.random() - 0.5) * 1.2, len * 0.7, w * 0.7, depth + 1);
      if (Math.random() < 0.6) branch(x2, y2, a + (Math.random() - 0.5) * 2.2, len * 0.5, w * 0.6, depth + 1);
    };
    for (let k = 0; k < 5; k++) branch(64, 64, (k / 5) * Math.PI * 2 + Math.random(), 22, 4, 0);
    const tex = new THREE.CanvasTexture(c);
    this.items = [];
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, color: 0xb04bd6, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 3;
      scene.add(m);
      this.items.push({ m, t: 0, life: 3 });
    }
    this.next = 0;
  }
  spawn(x, y, z, size = 1.6) {
    const it = this.items[this.next];
    this.next = (this.next + 1) % this.items.length;
    it.t = 0; it.m.visible = true;
    it.m.position.set(x, y + 0.03, z);
    it.m.rotation.z = Math.random() * Math.PI * 2;
    it.m.scale.setScalar(size);
  }
  update(dt) {
    for (const it of this.items) {
      if (!it.m.visible) continue;
      it.t += dt;
      const k = it.t / it.life;
      if (k >= 1) { it.m.visible = false; continue; }
      it.m.material.opacity = (1 - k) * (0.7 + Math.sin(it.t * 20) * 0.1);
    }
  }
  clear() { for (const it of this.items) it.m.visible = false; }
}
