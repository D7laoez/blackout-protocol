import * as THREE from 'three';
import type { Collider, InteractSpec } from '../types';
import type { Input } from '../core/Input';
import { settings } from '../core/Settings';

export type Surface = 'concrete' | 'metal' | 'tile';

export class Player {
  camera: THREE.PerspectiveCamera;
  pos = new THREE.Vector3(0, 0, 0);
  vel = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  onGround = true;
  crouching = false;
  sprinting = false;
  moving = false;
  speed = 0;
  eyeHeight = 1.68;
  radius = 0.34;
  height = 1.8;
  staminaFactor = 1;
  flashlight: THREE.SpotLight;
  flashlightTarget: THREE.Object3D;
  flashlightOn = true;
  flashlightLevel = 1;
  bobTime = 0;
  currentTarget: InteractSpec | null = null;
  noiseRadius = 0;
  surface: Surface = 'concrete';
  onFootstep: ((surface: Surface, run: boolean) => void) | null = null;
  private raycaster = new THREE.Raycaster();
  private shake = 0;
  private shakeTime = 0;
  private stepAccum = 0;
  private interactablesRef: Iterable<InteractSpec> = [];
  private lastTargetId = '';

  constructor(camera: THREE.PerspectiveCamera, scene: THREE.Scene) {
    this.camera = camera;
    this.camera.rotation.order = 'YXZ';
    scene.add(this.camera);
    this.camera.position.set(0, this.eyeHeight, 0);

    const spot = new THREE.SpotLight(0xfff0d4, 125, 30, 0.46, 0.52, 1.55);
    spot.castShadow = true;
    spot.shadow.mapSize.set(1024, 1024);
    spot.shadow.camera.near = 0.2;
    spot.shadow.camera.far = 30;
    spot.shadow.bias = -0.0008;
    this.flashlight = spot;
    const target = new THREE.Object3D();
    target.position.set(0, 0, -1);
    this.camera.add(spot);
    this.camera.add(target);
    spot.position.set(0.12, -0.08, 0);
    spot.target = target;
    this.flashlightTarget = target;

    // tiny fill so the player is never in absolute void
    const fill = new THREE.PointLight(0x7f98a5, 1.4, 4.5, 2);
    fill.position.set(0, 0.2, 0);
    this.camera.add(fill);
  }

  setSpawn(x: number, z: number, yaw: number): void {
    this.pos.set(x, 0, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = 0;
    this.onGround = true;
    this.camera.position.set(x, this.eyeHeight, z);
    this.camera.rotation.set(0, yaw, 0);
  }

  setInteractables(list: Iterable<InteractSpec>): void {
    // snapshot — Map iterators are one-shot and would be consumed after the first raycast
    this.interactablesRef = [...list];
  }

  toggleFlashlight(): boolean {
    if (this.flashlightLevel <= 0) {
      this.flashlightOn = false;
      return false;
    }
    this.flashlightOn = !this.flashlightOn;
    return this.flashlightOn;
  }

  setShadowQuality(size: number): void {
    if (this.flashlight.shadow.mapSize.x === size) return;
    this.flashlight.shadow.mapSize.set(size, size);
    this.flashlight.shadow.map?.dispose();
    this.flashlight.shadow.map = null;
  }

  update(dt: number, input: Input, colliders: Collider[]): void {
    const sens = settings.data.sensitivity * 0.0022;
    const look = input.consumeLook();
    if (look.x !== 0 || look.y !== 0) {
      this.yaw -= look.x * sens;
      this.pitch -= look.y * sens * (settings.data.invertY ? -1 : 1);
      this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
    }

    // movement intent
    let ix = input.moveX;
    let iz = input.moveZ;
    const len = Math.hypot(ix, iz);
    if (len > 1) {
      ix /= len;
      iz /= len;
    }
    this.crouching = input.isCrouching;
    this.sprinting = input.isSprinting && !this.crouching && len > 0.1 && this.staminaFactor > 0.2;

    const baseSpeed = this.crouching ? 1.65 : this.sprinting ? 5.3 : 3.35;
    const targetSpeed = baseSpeed * (0.55 + 0.45 * this.staminaFactor);
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const wx = (ix * cos + iz * sin) * targetSpeed;
    const wz = (-ix * sin + iz * cos) * targetSpeed;
    const accel = this.onGround ? 14 : 4.5;
    this.vel.x += (wx - this.vel.x) * Math.min(1, accel * dt);
    this.vel.z += (wz - this.vel.z) * Math.min(1, accel * dt);

    this.moving = len > 0.1 && Math.hypot(this.vel.x, this.vel.z) > 0.15;
    this.speed = Math.hypot(this.vel.x, this.vel.z);

    // jump
    if (input.wasPressed('Space') && this.onGround && !this.crouching) {
      this.vel.y = 5.4;
      this.onGround = false;
    }
    this.vel.y -= 21 * dt;
    if (this.vel.y < -30) this.vel.y = -30;

    // horizontal collision (axis separated)
    this.moveAxis(this.vel.x * dt, 0, colliders);
    this.moveAxis(0, this.vel.z * dt, colliders);
    this.pos.y += this.vel.y * dt;
    if (this.pos.y <= 0) {
      this.pos.y = 0;
      this.vel.y = 0;
      this.onGround = true;
    }
    if (this.pos.y > 3.1) {
      this.pos.y = 3.1;
      this.vel.y = Math.min(0, this.vel.y);
    }

    // head bob + footsteps
    const horizontal = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && horizontal > 0.3) {
      this.bobTime += dt * (6.2 + horizontal * 1.25);
      this.stepAccum += dt * horizontal;
      if (this.stepAccum > (this.crouching ? 1.35 : this.sprinting ? 1.7 : 1.15)) {
        this.stepAccum = 0;
        this.onFootstep?.(this.surface, this.sprinting);
      }
    } else {
      this.bobTime += dt * 1.1;
    }

    const bobAmt = settings.data.headBob && this.onGround ? Math.min(0.07, horizontal * 0.012) : 0;
    const eye = this.crouching ? 1.12 : this.eyeHeight;
    const bobY = Math.sin(this.bobTime * 2) * bobAmt;
    const bobX = Math.cos(this.bobTime) * bobAmt * 0.55;

    // camera shake
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      shakeX = (Math.random() - 0.5) * this.shake;
      shakeY = (Math.random() - 0.5) * this.shake;
    }

    this.camera.position.set(this.pos.x + bobX, this.pos.y + eye + bobY, this.pos.z);
    this.camera.rotation.set(this.pitch + shakeY, this.yaw + shakeX, 0);

    // noise footprint
    if (this.crouching) this.noiseRadius = this.moving ? 2.5 : 0.5;
    else if (this.sprinting) this.noiseRadius = this.moving ? 15 : 1;
    else this.noiseRadius = this.moving ? 6.5 : 1;

    // flashlight
    this.flashlight.visible = this.flashlightOn && this.flashlightLevel > 0;
    if (this.flashlight.visible) {
      const low = this.flashlightLevel < 0.18;
      const flick = low ? 0.45 + Math.random() * 0.4 : 1;
      this.flashlight.intensity = 125 * flick;
      this.flashlight.color.setHex(low ? 0xffe0a0 : 0xfff2dc);
    }

    // interaction target (raycast + proximity fallback) — throttled by caller
    this.updateTarget();
  }

  private moveAxis(dx: number, dz: number, colliders: Collider[]): void {
    if (dx === 0 && dz === 0) return;
    let nx = this.pos.x + dx;
    let nz = this.pos.z + dz;
    const r = this.radius;
    for (const c of colliders) {
      if (!c.active) continue;
      if (this.pos.y + 0.05 >= c.maxY) continue; // above obstacle
      if (this.pos.y + this.height < c.minY) continue;
      if (nx + r > c.minX && nx - r < c.maxX && nz + r > c.minZ && nz - r < c.maxZ) {
        if (dx > 0) nx = c.minX - r;
        else if (dx < 0) nx = c.maxX + r;
        if (dz > 0) nz = c.minZ - r;
        else if (dz < 0) nz = c.maxZ + r;
      }
    }
    this.pos.x = nx;
    this.pos.z = nz;
  }

  updateTarget(): void {
    const origin = this.camera.position;
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    this.raycaster.set(origin, dir);
    this.raycaster.far = 3.2;
    const meshes: THREE.Object3D[] = [];
    for (const spec of this.interactablesRef) {
      if (spec.enabled && spec.mesh.visible) meshes.push(spec.mesh);
    }
    const hits = this.raycaster.intersectObjects(meshes, true);
    let found: InteractSpec | null = null;
    for (const hit of hits) {
      let obj: THREE.Object3D | null = hit.object;
      while (obj && !obj.userData.interactId) obj = obj.parent;
      if (obj?.userData.interactId) {
        const spec = this.getSpec(obj.userData.interactId as string);
        if (spec?.enabled) {
          found = spec;
          break;
        }
      }
      if (!obj) break;
    }
    // proximity fallback — aim assist for doors/terminals
    if (!found) {
      let best = Infinity;
      for (const spec of this.interactablesRef) {
        if (!spec.enabled || !spec.mesh.visible) continue;
        const d = origin.distanceTo(spec.pos);
        if (d > (spec.radius ?? 2.2)) continue;
        const to = spec.pos.clone().sub(origin).normalize();
        const dot = to.dot(dir);
        if (dot < 0.55) continue;
        const score = d * (1.6 - dot);
        if (score < best) {
          best = score;
          found = spec;
        }
      }
    }
    this.currentTarget = found;
    const id = found?.id ?? '';
    if (id !== this.lastTargetId) this.lastTargetId = id;
  }

  private getSpec(id: string): InteractSpec | null {
    for (const spec of this.interactablesRef) if (spec.id === id) return spec;
    return null;
  }

  get forward(): THREE.Vector3 {
    return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(-1);
  }

  triggerShake(mag: number, time: number): void {
    this.shake = mag;
    this.shakeTime = Math.max(this.shakeTime, time);
  }

  damageKnockback(fromX: number, fromZ: number): void {
    const dx = this.pos.x - fromX;
    const dz = this.pos.z - fromZ;
    const l = Math.hypot(dx, dz) || 1;
    this.vel.x += (dx / l) * 6;
    this.vel.z += (dz / l) * 6;
    this.triggerShake(0.04, 0.4);
  }

  teleport(x: number, z: number): void {
    this.pos.set(x, 0, z);
    this.vel.set(0, 0, 0);
  }
}
