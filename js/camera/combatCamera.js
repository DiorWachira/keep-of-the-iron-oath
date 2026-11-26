// Third-person spring-arm camera: mouse orbit, obstacle push-in, Soulslike
// lock-on, FoV punches and trauma-based directional shake.
import * as THREE from 'three';

const _pivot = new THREE.Vector3();
const _desired = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _look = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

export class CombatCamera {
  constructor(camera, world) {
    this.camera = camera;
    this.world = world;
    this.yaw = 0;
    this.pitch = 0.28;
    this.dist = 4.6;
    this.curDist = 4.6;
    this.pivot = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.fovBase = 62;
    this.fovPunch = 0;
    this.trauma = 0;
    this.kick = new THREE.Vector2();
    this.kickVel = new THREE.Vector2();
    this.sensitivity = 0.0024;
    this.reduceMotion = false;
    this.time = 0;
    this.initialized = false;
    this.orbit = null; // title-screen flyover
    this.lungeFov = 0;   // set each frame from the knight's root-motion speed
    this.lungeExtra = 0;
  }

  addMouse(dx, dy, locked) {
    const s = this.sensitivity;
    if (locked) { this.yaw -= dx * s * 0.15; return; }
    this.yaw -= dx * s;
    this.pitch = Math.min(1.1, Math.max(-0.35, this.pitch + dy * s));
  }

  punch(amount) { if (!this.reduceMotion) this.fovPunch = Math.min(14, this.fovPunch + amount); }

  /** Shake: amount 0..1, optional screen-space direction (dx, dy) for a directional kick. */
  shake(amount, dx = 0, dy = 0) {
    const k = this.reduceMotion ? 0.25 : 1;
    this.trauma = Math.min(1, this.trauma + amount * k);
    this.kickVel.x += dx * amount * 6 * k;
    this.kickVel.y += dy * amount * 6 * k;
  }

  snapBehind(yaw) { this.yaw = yaw; this.initialized = false; }

  update(dt, player, target) {
    this.time += dt;
    const cam = this.camera;
    if (this.orbit) {
      // Slow flyover around the keep for the title screen.
      const o = this.orbit;
      o.a += dt * 0.045;
      cam.position.set(o.cx + Math.cos(o.a) * o.r, o.y + Math.sin(o.a * 0.7) * 3, o.cz + Math.sin(o.a) * o.r);
      cam.lookAt(o.cx, o.ly, o.cz);
      cam.fov = 50;
      cam.updateProjectionMatrix();
      return;
    }
    _pivot.set(player.pos.x, player.pos.y + 1.55, player.pos.z);
    if (!this.initialized) { this.pivot.copy(_pivot); this.initialized = true; this.curDist = this.dist; }
    this.pivot.lerp(_pivot, 1 - Math.exp(-14 * dt));

    if (target) {
      const ty = Math.atan2(target.pos.x - player.pos.x, target.pos.z - player.pos.z);
      let d = ty - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 7);
      const dist = Math.hypot(target.pos.x - player.pos.x, target.pos.z - player.pos.z);
      const hDiff = (target.pos.y + (target.lockHeight ?? 1.4)) - (player.pos.y + 1.55);
      const wantPitch = Math.min(0.7, Math.max(0.08, 0.22 + (target.kind === 'boss' ? 0.12 : 0) - hDiff * 0.08 + (dist < 3 ? 0.12 : 0)));
      this.pitch += (wantPitch - this.pitch) * Math.min(1, dt * 4);
    }

    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    _right.set(-fz, 0, fx);
    const dist = this.dist + (target && target.kind === 'boss' ? 1.4 : 0);
    _desired.set(-fx * cp, sp, -fz * cp);
    // Over-the-shoulder offset.
    // Large foes get a wider over-the-shoulder offset so both bodies stay framed.
    const big = target && (target.kind === 'boss' || target.radius > 0.9);
    const shoulder = big ? 0.85 : 0.42;
    const ox = _right.x * shoulder, oz = _right.z * shoulder;
    _dir.copy(_desired).normalize();
    const hit = this.world.raycast(this.pivot.x + ox, this.pivot.y, this.pivot.z + oz, _dir.x, _dir.y, _dir.z, dist + 0.35);
    const allowed = Math.max(0.7, Math.min(dist, hit - 0.35));
    if (allowed < this.curDist) this.curDist = allowed;
    else this.curDist += (allowed - this.curDist) * Math.min(1, dt * 2.5);

    cam.position.set(this.pivot.x + ox + _dir.x * this.curDist, this.pivot.y + _dir.y * this.curDist, this.pivot.z + oz + _dir.z * this.curDist);
    // Never under the floor.
    const g = this.world.groundHeight(cam.position.x, cam.position.z, cam.position.y + 0.5, 2);
    if (g > -Infinity && cam.position.y < g + 0.35) cam.position.y = g + 0.35;

    if (target) {
      _look.set(target.pos.x, target.pos.y + (target.lockHeight ?? 1.4) * 0.8, target.pos.z);
      _look.lerp(this.pivot, 0.62);
    } else {
      _look.set(this.pivot.x + ox, this.pivot.y + 0.05, this.pivot.z + oz);
      _look.addScaledVector(_desired, -1.5);
    }
    this.look.lerp(_look, 1 - Math.exp(-18 * dt));

    // Shake: trauma squared drives noise; kick is a damped spring.
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    const tr = this.trauma * this.trauma;
    const t = this.time * 38;
    const nx = (Math.sin(t * 1.13) + Math.sin(t * 2.71 + 1.3) * 0.5) * tr * 0.18;
    const ny = (Math.sin(t * 1.37 + 2.1) + Math.sin(t * 3.11) * 0.5) * tr * 0.14;
    this.kickVel.x += (-this.kick.x * 180 - this.kickVel.x * 18) * dt;
    this.kickVel.y += (-this.kick.y * 180 - this.kickVel.y * 18) * dt;
    this.kick.x += this.kickVel.x * dt;
    this.kick.y += this.kickVel.y * dt;
    cam.position.addScaledVector(_right, nx + this.kick.x * 0.12);
    cam.position.y += ny + this.kick.y * 0.12;
    cam.lookAt(this.look);
    cam.rotateZ((Math.sin(t * 0.9) * tr * 0.025) + this.kick.x * 0.01);

    this.fovPunch += (0 - this.fovPunch) * Math.min(1, dt * 7);
    // Widen a touch while lunging: speed reads as motion, not as a zoom.
    const lungeTarget = this.reduceMotion ? 0 : Math.min(8, this.lungeFov * 0.85);
    this.lungeExtra += (lungeTarget - this.lungeExtra) * Math.min(1, dt * (lungeTarget > this.lungeExtra ? 12 : 4));
    const fov = this.fovBase + this.fovPunch + this.lungeExtra;
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }

  /** Camera-relative forward yaw used for movement input. */
  get moveYaw() { return this.yaw; }
}
