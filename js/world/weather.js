// Nocturnal thunderstorm: cloud dome, wind-slanted rain streaks around the
// camera, forked lightning with delayed thunder, and moon/lightning lights.
import * as THREE from 'three';

const RAIN_COUNT = 2200;
const RAIN_BOX = { x: 44, y: 26, z: 44 };

export class Storm {
  constructor(scene, { onThunder } = {}) {
    this.scene = scene;
    this.onThunder = onThunder;
    this.flash = 0;
    this.nextStrike = 4 + Math.random() * 5;
    this.pendingThunder = [];
    this.wind = new THREE.Vector3(2.2, 0, 1.0);
    this.gust = 0;
    this.outdoor = 1;
    this.time = 0;

    // Sky dome with drifting fbm clouds lit from inside by lightning.
    this.skyUniforms = { uTime: { value: 0 }, uFlash: { value: 0 }, uFlashDir: { value: new THREE.Vector3(0.3, 0.5, -0.8).normalize() } };
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(420, 48, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyUniforms,
        vertexShader: /* glsl */`varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */`
          uniform float uTime; uniform float uFlash; uniform vec3 uFlashDir; varying vec3 vDir;
          float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
          float noise(vec3 p){
            vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                       mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
          }
          float fbm(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += noise(p) * a; p *= 2.03; a *= 0.5; } return s; }
          void main(){
            vec3 d = normalize(vDir);
            float h = d.y;
            vec3 p = d * 3.0 + vec3(uTime * 0.02, 0.0, uTime * 0.012);
            float c = fbm(p * 1.6);
            float c2 = fbm(p * 4.0 + c);
            vec3 low = vec3(0.045, 0.052, 0.066), high = vec3(0.12, 0.13, 0.16);
            vec3 col = mix(low, high, smoothstep(0.35, 0.8, c * 0.7 + c2 * 0.4));
            // Moon glow behind the clouds.
            vec3 moonDir = normalize(vec3(-0.45, 0.55, 0.7));
            float m = max(0.0, dot(d, moonDir));
            col += vec3(0.28, 0.32, 0.4) * pow(m, 220.0) * (1.0 - smoothstep(0.45, 0.7, c2));
            col += vec3(0.05, 0.06, 0.08) * pow(m, 12.0);
            // Lightning lights the clouds near the strike, through their thin parts.
            float f = max(0.0, dot(d, uFlashDir));
            col += vec3(0.55, 0.6, 0.75) * uFlash * (0.25 + pow(f, 6.0) * 1.6) * (0.4 + c2);
            col = mix(vec3(0.075, 0.09, 0.115), col, smoothstep(-0.25, 0.12, h));
            gl_FragColor = vec4(col, 1.0);
          }`,
      }),
    );
    sky.frustumCulled = false;
    sky.renderOrder = -10;
    scene.add(sky);
    this.sky = sky;

    // Rain streaks: two vertices each, slanted by the wind.
    const rg = new THREE.BufferGeometry();
    this.rainPos = new Float32Array(RAIN_COUNT * 6);
    this.rainSeed = new Float32Array(RAIN_COUNT * 3);
    for (let i = 0; i < RAIN_COUNT; i++) {
      this.rainSeed[i * 3] = Math.random() * RAIN_BOX.x;
      this.rainSeed[i * 3 + 1] = Math.random() * RAIN_BOX.y;
      this.rainSeed[i * 3 + 2] = Math.random() * RAIN_BOX.z;
    }
    rg.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x9aaec4, transparent: true, opacity: 0.32, depthWrite: false }));
    this.rain.frustumCulled = false;
    scene.add(this.rain);

    // Forked bolt, drawn far away.
    this.bolt = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xdfe8ff, transparent: true, opacity: 1, fog: false }));
    this.bolt.visible = false;
    this.bolt.frustumCulled = false;
    scene.add(this.bolt);

    // Lights: moon (shadowed) + lightning (unshadowed, scaled by how "outdoor" the camera is).
    this.moon = new THREE.DirectionalLight(0x9fb4d8, 1.35);
    this.moon.position.set(-40, 60, 50);
    this.moon.castShadow = true;
    this.moon.shadow.mapSize.set(2048, 2048);
    const sc = this.moon.shadow.camera;
    sc.left = -32; sc.right = 32; sc.top = 32; sc.bottom = -32; sc.near = 1; sc.far = 200;
    this.moon.shadow.bias = -0.0006;
    this.moon.shadow.normalBias = 0.03;
    scene.add(this.moon);
    scene.add(this.moon.target);
    this.lightning = new THREE.DirectionalLight(0xcad6ff, 0);
    this.lightning.position.set(20, 60, -40);
    scene.add(this.lightning);
    this.hemi = new THREE.HemisphereLight(0x5a6a88, 0x1a1612, 0.95);
    scene.add(this.hemi);
  }

  strike(camPos) {
    const ang = Math.random() * Math.PI * 2;
    const dist = 140 + Math.random() * 120;
    const x = camPos.x + Math.cos(ang) * dist, z = camPos.z + Math.sin(ang) * dist;
    const pts = [];
    let px = x, py = 160, pz = z;
    while (py > -20) {
      pts.push(new THREE.Vector3(px, py, pz));
      px += (Math.random() - 0.5) * 16; pz += (Math.random() - 0.5) * 16; py -= 8 + Math.random() * 14;
    }
    this.bolt.geometry.dispose();
    this.bolt.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    this.bolt.visible = true;
    this.boltLife = 0.18;
    this.skyUniforms.uFlashDir.value.set(x - camPos.x, 40, z - camPos.z).normalize();
    this.lightning.position.set(x - camPos.x, 60, z - camPos.z).normalize().multiplyScalar(60).add(camPos);
    this.lightning.target.position.copy(camPos);
    this.flashSeq = [0, 0.07, 0.16, 0.24].map((t, i) => ({ t, v: i % 2 === 0 ? 1 : 0.35 + Math.random() * 0.4 }));
    this.flashT = 0;
    const delay = Math.min(3.2, dist / 343 * 3.5);
    this.pendingThunder.push({ t: delay, intensity: 1 - (dist - 140) / 260 });
  }

  update(dt, camPos, focus) {
    this.time += dt;
    this.skyUniforms.uTime.value = this.time;
    this.sky.position.copy(camPos);

    // Gusting wind.
    this.gust = Math.max(0, Math.sin(this.time * 0.37) * Math.sin(this.time * 0.11 + 1.3));
    this.wind.set(2.0 + this.gust * 5.0, 0, 0.8 + Math.sin(this.time * 0.23) * 1.5);

    // Lightning schedule.
    this.nextStrike -= dt;
    if (this.nextStrike <= 0) {
      this.strike(camPos);
      this.nextStrike = 6 + Math.random() * 11;
    }
    if (this.flashSeq) {
      this.flashT += dt;
      let v = 0;
      for (const f of this.flashSeq) if (this.flashT >= f.t) v = f.v;
      if (this.flashT > 0.34) { this.flashSeq = null; v = 0; }
      this.flash = Math.max(v, this.flash - dt * 6);
    } else {
      this.flash = Math.max(0, this.flash - dt * 5);
    }
    if (this.boltLife > 0) { this.boltLife -= dt; if (this.boltLife <= 0) this.bolt.visible = false; }
    this.skyUniforms.uFlash.value = this.flash;
    this.lightning.intensity = this.flash * 4.5 * (0.15 + 0.85 * this.outdoor);
    for (let i = this.pendingThunder.length - 1; i >= 0; i--) {
      const p = this.pendingThunder[i];
      p.t -= dt;
      if (p.t <= 0) { this.onThunder?.(p.intensity); this.pendingThunder.splice(i, 1); }
    }

    // Moon shadow frustum follows the focus point (snapped to texels to stop shimmering).
    const snap = 64 / 2048;
    const fx = Math.round(focus.x / snap) * snap, fz = Math.round(focus.z / snap) * snap;
    this.moon.target.position.set(fx, focus.y, fz);
    this.moon.position.set(fx - 40, focus.y + 60, fz + 50);

    // Rain.
    this.rain.visible = this.outdoor > 0.05;
    this.rain.material.opacity = 0.32 * this.outdoor;
    if (this.rain.visible) {
      const fall = 22;
      const sx = this.wind.x * 0.05, sz = this.wind.z * 0.05;
      const ox = camPos.x - RAIN_BOX.x / 2, oy = camPos.y - RAIN_BOX.y / 2, oz = camPos.z - RAIN_BOX.z / 2;
      const t = this.time;
      for (let i = 0; i < RAIN_COUNT; i++) {
        const s = i * 3;
        let x = this.rainSeed[s] + this.wind.x * t, y = this.rainSeed[s + 1] - fall * t, z = this.rainSeed[s + 2] + this.wind.z * t;
        x = ((x - ox) % RAIN_BOX.x + RAIN_BOX.x) % RAIN_BOX.x + ox;
        y = ((y - oy) % RAIN_BOX.y + RAIN_BOX.y) % RAIN_BOX.y + oy;
        z = ((z - oz) % RAIN_BOX.z + RAIN_BOX.z) % RAIN_BOX.z + oz;
        const o = i * 6;
        this.rainPos[o] = x; this.rainPos[o + 1] = y; this.rainPos[o + 2] = z;
        this.rainPos[o + 3] = x - sx; this.rainPos[o + 4] = y + 0.6; this.rainPos[o + 5] = z - sz;
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
    }
  }
}
