import * as THREE from 'three';
import type { Collider, SectorId } from '../types';
import type { EnemyModelKind } from '../data/modelBank';
import { createEnemyModel, type EnemyModelInstance } from './EnemyModel';

export type EnemyState = 'patrol' | 'investigate' | 'search' | 'chase' | 'return' | 'stunned';

export interface EnemyTarget {
  pos: THREE.Vector3;
  crouching: boolean;
  noiseRadius: number;
  flashlight: boolean;
}

export class Enemy {
  id: string;
  sector: SectorId;
  group = new THREE.Group();
  pos = new THREE.Vector3();
  state: EnemyState = 'patrol';
  suspicion = 0;
  waypoints: THREE.Vector2[] = [];
  waypointIndex = 0;
  speedScale = 1;
  active = true;
  attackCooldown = 0;
  lastSeen = new THREE.Vector3();
  private speed = 0;
  private walkPhase = 0;
  private waitTimer = 0;
  private searchTimer = 0;
  private stunTimer = 0;
  private lostTimer = 0;
  private hearTimer = 0;
  private investigatePos = new THREE.Vector3();
  private investigating = false;
  private stuckTimer = 0;
  private stuckDir = new THREE.Vector3();
  private stuckDirTimer = 0;
  private lastPos = new THREE.Vector3();
  private attackWindup = 0;
  private readonly windupTime = 0.5;
  private patrolDir = 1;
  private waitPhase = 0;
  private searchPoints: THREE.Vector3[] = [];
  private searchIndex = 0;
  private searchPause = 0;
  private searchScanTimer = 0;
  private searchPointTimer = 0;
  private hearPause = 0;
  private model: EnemyModelInstance | null = null;
  readonly modelKind: EnemyModelKind;
  private body: THREE.Group;
  private armL: THREE.Group;
  private armR: THREE.Group;
  private legL: THREE.Group;
  private legR: THREE.Group;
  private head: THREE.Group;
  private eyeMat: THREE.MeshStandardMaterial;
  private cone: THREE.Mesh;
  private stepTimer = 0;
  onAlert: ((enemy: Enemy) => void) | null = null;
  onAttack: ((enemy: Enemy) => void) | null = null;
  onStep: ((enemy: Enemy) => void) | null = null;
  onTelegraph: ((enemy: Enemy) => void) | null = null;

  constructor(id: string, sector: SectorId, waypoints: Array<[number, number]>, modelKind: EnemyModelKind = 'brute') {
    this.id = id;
    this.sector = sector;
    this.modelKind = modelKind;
    this.waypoints = waypoints.map(([x, z]) => new THREE.Vector2(x, z));
    const dark = new THREE.MeshStandardMaterial({ color: 0x171b1d, roughness: 0.62, metalness: 0.55, emissive: 0x120704, emissiveIntensity: 0.5 });
    const plate = new THREE.MeshStandardMaterial({ color: 0x2a2c2b, roughness: 0.5, metalness: 0.6, emissive: 0x1a0a02, emissiveIntensity: 0.5 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x0d0f10, roughness: 0.95 });
    this.eyeMat = new THREE.MeshStandardMaterial({ color: 0x1a0600, emissive: 0xff7a24, emissiveIntensity: 3, roughness: 0.3 });
    const glow = new THREE.MeshStandardMaterial({ color: 0x100300, emissive: 0xff8a3a, emissiveIntensity: 1.1, roughness: 0.4 });

    this.body = new THREE.Group();
    this.body.position.y = 0;
    this.group.add(this.body);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.78, 0.34), dark);
    torso.position.y = 1.28;
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.body.add(torso);
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.06), plate);
    chest.position.set(0, 1.34, 0.19);
    this.body.add(chest);
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.26, 0.02), glow);
    core.position.set(0, 1.34, 0.225);
    this.body.add(core);

    const abdomen = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.32, 0.28), rubber);
    abdomen.position.y = 0.97;
    this.body.add(abdomen);

    this.head = new THREE.Group();
    this.head.position.y = 1.86;
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.32, 0.3), dark);
    skull.castShadow = true;
    this.head.add(skull);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.03), this.eyeMat);
    visor.position.set(0, 0.03, 0.16);
    this.head.add(visor);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.18), plate);
    jaw.position.set(0, -0.17, 0.08);
    this.head.add(jaw);
    this.body.add(this.head);

    const makeArm = (side: number) => {
      const g = new THREE.Group();
      g.position.set(side * 0.36, 1.6, 0);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.44, 8), dark);
      upper.position.y = -0.22;
      upper.castShadow = true;
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.42, 8), plate);
      lower.position.y = -0.64;
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.09), rubber);
      hand.position.y = -0.9;
      g.add(upper, lower, hand);
      this.body.add(g);
      return g;
    };
    this.armL = makeArm(-1);
    this.armR = makeArm(1);

    const makeLeg = (side: number) => {
      const g = new THREE.Group();
      g.position.set(side * 0.16, 0.9, 0);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.075, 0.44, 8), rubber);
      thigh.position.y = -0.24;
      thigh.castShadow = true;
      const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.42, 8), dark);
      calf.position.y = -0.66;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.28), plate);
      foot.position.set(0, -0.9, 0.06);
      g.add(thigh, calf, foot);
      this.body.add(g);
      return g;
    };
    this.legL = makeLeg(-1);
    this.legR = makeLeg(1);

    // search light cone
    const coneGeo = new THREE.ConeGeometry(1.5, 6.5, 18, 1, true);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xff9a4a,
      transparent: true,
      opacity: 0.035,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.cone = new THREE.Mesh(coneGeo, coneMat);
    this.cone.rotation.x = -Math.PI / 2;
    this.cone.position.set(0, 1.86, -3.2);
    this.body.add(this.cone);

    const eyeLight = new THREE.PointLight(0xff7a24, 1.2, 2.5, 2);
    eyeLight.position.y = 1.86;
    this.body.add(eyeLight);

    this.pos.set(this.waypoints[0]?.x ?? 0, 0, this.waypoints[0]?.y ?? 0);
    this.patrolDir = Math.random() < 0.5 ? -1 : 1;
    this.group.position.copy(this.pos);
  }

  spawnAt(x: number, z: number): void {
    this.pos.set(x, 0, z);
    this.lastPos.copy(this.pos);
    this.group.position.copy(this.pos);
    this.setNearestWaypoint();
  }

  /** Replaces the procedural body with an embedded GLB character when models are ready. */
  attachModel(kind: EnemyModelKind = this.modelKind): void {
    if (this.model) return;
    const instance = createEnemyModel(kind);
    if (!instance) return;
    this.model = instance;
    this.group.add(instance.root);
    this.body.visible = false;
  }

  private setNearestWaypoint(): void {
    let best = 0;
    let bd = Infinity;
    this.waypoints.forEach((w, i) => {
      const d = (w.x - this.pos.x) ** 2 + (w.y - this.pos.z) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    this.waypointIndex = best;
  }

  hearNoise(x: number, z: number): void {
    if (this.state === 'chase' || this.state === 'stunned') return;
    this.investigatePos.set(x + (Math.random() - 0.5) * 2.4, 0, z + (Math.random() - 0.5) * 2.4);
    this.investigating = true;
    this.hearPause = 0.55 + Math.random() * 0.25;
    this.suspicion = Math.max(this.suspicion, 0.3);
    if (this.state === 'patrol' || this.state === 'return' || this.state === 'search') this.state = 'investigate';
  }

  forceSearch(x: number, z: number): void {
    if (this.state === 'stunned') return;
    this.investigatePos.set(x, 0, z);
    this.investigating = true;
    this.hearPause = 0.35;
    this.state = 'investigate';
    this.suspicion = Math.max(this.suspicion, 0.4);
  }

  private enterSearch(center: THREE.Vector3, radius = 4, pointCount = 4): void {
    this.state = 'search';
    this.searchPoints = [];
    for (let i = 0; i < pointCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = radius * (0.4 + Math.random() * 0.6);
      this.searchPoints.push(new THREE.Vector3(center.x + Math.cos(angle) * dist, 0, center.z + Math.sin(angle) * dist));
    }
    this.searchIndex = 0;
    this.searchPause = 0;
    this.searchScanTimer = 0;
    this.searchPointTimer = 0;
    this.searchTimer = 0;
    this.investigating = false;
    this.lookAroundBase.copy(center);
  }

  stun(seconds: number): void {
    this.state = 'stunned';
    this.stunTimer = seconds;
    this.suspicion = 0;
  }

  update(dt: number, target: EnemyTarget, colliders: Collider[], powered: boolean): void {
    if (!this.active) return;
    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.stuckDirTimer > 0) this.stuckDirTimer -= dt;

    const playerDist = this.pos.distanceTo(target.pos);
    const los = this.hasLineOfSight(target.pos, colliders);
    const closeSense = playerDist < (target.crouching ? 2.0 : 3.4) && los;
    const sees = closeSense || (playerDist < (target.crouching ? 11 : 17) && los && this.inFov(target.pos, target.crouching));

    if (this.state === 'stunned') {
      this.stunTimer -= dt;
      this.speed = 0;
      if (this.stunTimer <= 0) this.enterSearch(this.pos, 2.5, 3);
      this.animate(dt);
      this.group.position.copy(this.pos);
      return;
    }

    if (sees) {
      const closeness = 1 - Math.min(1, playerDist / 20);
      const lightBonus = target.flashlight && playerDist < 22 ? 0.25 : 0;
      this.suspicion = Math.min(1.6, this.suspicion + (0.55 + closeness * 1.4 + lightBonus) * dt * (powered ? 1.12 : 1));
      this.lastSeen.copy(target.pos);
      this.lostTimer = 0;
      if (this.suspicion > 0.3 && this.state === 'patrol') {
        this.state = 'investigate';
        this.investigatePos.copy(target.pos);
        this.investigating = true;
      }
      if (this.suspicion > 0.78 && this.state !== 'chase') {
        this.state = 'chase';
        this.onAlert?.(this);
      }
    } else {
      this.suspicion = Math.max(0, this.suspicion - 0.22 * dt);
      if (this.state === 'chase') {
        this.lostTimer += dt;
        if (this.lostTimer > 3.5) {
          this.enterSearch(this.lastSeen, 4.5, 4);
          this.searchTimer = 0;
        }
      }
    }

    if (target.noiseRadius > 0 && playerDist < target.noiseRadius) {
      this.hearTimer += dt;
      if (this.hearTimer > 0.55 && this.state !== 'chase') {
        this.hearTimer = 0;
        this.hearNoise(target.pos.x, target.pos.z);
      }
    } else {
      this.hearTimer = Math.max(0, this.hearTimer - dt);
    }

    let goal: THREE.Vector3 | null = null;
    let desiredSpeed = 0;

    switch (this.state) {
      case 'patrol': {
        const wp = this.waypoints[this.waypointIndex];
        if (!wp) break;
        goal = new THREE.Vector3(wp.x, 0, wp.y);
        desiredSpeed = 1.35;
        if (this.pos.distanceTo(goal) < 0.6) {
          if (this.waitTimer <= 0) this.waitTimer = 1.4 + Math.random() * 3.2;
          this.waitTimer -= dt;
          this.waitPhase += dt;
          this.head.rotation.y = Math.sin(this.waitPhase * 1.15) * 0.55;
          if (this.waitTimer <= 0) {
            let next = this.waypointIndex + this.patrolDir;
            if (next >= this.waypoints.length || next < 0) {
              this.patrolDir *= -1;
              next = this.waypointIndex + this.patrolDir;
            }
            this.waypointIndex = Math.max(0, Math.min(this.waypoints.length - 1, next));
            this.waitPhase = 0;
          }
          goal = null;
        }
        break;
      }
      case 'investigate': {
        if (this.hearPause > 0) {
          this.hearPause -= dt;
          desiredSpeed = 0;
          const dx = this.investigatePos.x - this.pos.x;
          const dz = this.investigatePos.z - this.pos.z;
          this.group.rotation.y = this.lerpAngle(this.group.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 4));
          break;
        }
        goal = this.investigatePos.clone();
        desiredSpeed = 2.0;
        if (this.pos.distanceTo(goal) < 1.0) {
          this.enterSearch(this.investigatePos, 4.5, 4);
        }
        break;
      }
      case 'search': {
        this.searchTimer += dt;
        this.suspicion = Math.max(this.suspicion, 0.2);
        if (sees) {
          this.suspicion += 1.5 * dt;
          if (this.suspicion > 0.7) {
            this.state = 'chase';
            this.onAlert?.(this);
          }
          if (this.state === 'chase') break;
        }
        if (this.searchPause > 0) {
          this.searchPause -= dt;
          desiredSpeed = 0;
          this.head.rotation.y = Math.sin((this.searchTimer + this.searchPause) * 2.3) * 0.95;
          break;
        }
        const searchPoint = this.searchPoints[this.searchIndex];
        if (searchPoint) {
          goal = searchPoint;
          desiredSpeed = 1.55;
          this.searchPointTimer += dt;
          if (this.pos.distanceTo(searchPoint) < 0.75 || this.searchPointTimer > 3.2) {
            this.searchIndex++;
            this.searchPointTimer = 0;
            this.searchPause = 1.0 + Math.random() * 1.2;
            this.head.rotation.y = 0;
          }
        } else {
          desiredSpeed = 0;
          this.head.rotation.y = Math.sin(this.searchTimer * 1.6) * 0.9;
          this.searchScanTimer += dt;
        }
        if (this.searchTimer > 16 || this.searchScanTimer > 3.2) {
          this.state = 'return';
          this.investigating = false;
          this.setNearestWaypoint();
        }
        break;
      }
      case 'chase': {
        if (this.attackWindup > 0) {
          this.attackWindup -= dt;
          desiredSpeed = 0;
          const dx = target.pos.x - this.pos.x;
          const dz = target.pos.z - this.pos.z;
          this.group.rotation.y = this.lerpAngle(this.group.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 8));
          if (this.attackWindup <= 0) {
            if (playerDist < 1.75 && this.hasLineOfSight(target.pos, colliders)) {
              this.attackCooldown = 2.2;
              this.onAttack?.(this);
            } else {
              this.attackCooldown = 1.1;
            }
          }
          break;
        }
        goal = target.pos.clone();
        desiredSpeed = 4.35;
        if (playerDist < 1.35 && this.attackCooldown <= 0 && this.hasLineOfSight(target.pos, colliders)) {
          this.attackWindup = this.windupTime;
          this.onTelegraph?.(this);
          desiredSpeed = 0;
        }
        break;
      }
      case 'return': {
        const wp = this.waypoints[this.waypointIndex];
        if (!wp) {
          this.state = 'patrol';
          break;
        }
        goal = new THREE.Vector3(wp.x, 0, wp.y);
        desiredSpeed = 1.8;
        if (this.pos.distanceTo(goal) < 0.8) {
          this.state = 'patrol';
          this.suspicion = 0;
        }
        break;
      }
    }

    if (goal) {
      const dir = goal.clone().sub(this.pos);
      dir.y = 0;
      const dist = dir.length();
      if (dist > 0.01) dir.multiplyScalar(1 / dist);
      // gentle obstacle avoidance: if blocked, sidestep
      if (this.stuckDirTimer > 0) {
        dir.add(this.stuckDir).normalize();
      }
      const step = Math.min(desiredSpeed * this.speedScale, dist) * dt;
      const beforeX = this.pos.x;
      const beforeZ = this.pos.z;
      this.moveWithCollisions(dir.x * step, dir.z * step, colliders);
      const moved = Math.hypot(this.pos.x - beforeX, this.pos.z - beforeZ);
      if (moved < step * 0.25) {
        this.stuckTimer += dt;
        if (this.stuckTimer > 0.45) {
          const ang = Math.random() > 0.5 ? 1 : -1;
          this.stuckDir.set(-dir.z * ang, 0, dir.x * ang).multiplyScalar(1.4);
          this.stuckDirTimer = 0.55;
          this.stuckTimer = 0;
        }
      } else {
        this.stuckTimer = Math.max(0, this.stuckTimer - dt * 2);
      }
      this.speed = moved / Math.max(dt, 0.001);
      // face movement direction
      const targetYaw = Math.atan2(dir.x, dir.z);
      this.group.rotation.y = this.lerpAngle(this.group.rotation.y, targetYaw, Math.min(1, dt * 6));
      // step audio
      this.stepTimer += dt * this.speed;
      if (this.stepTimer > 1.5) {
        this.stepTimer = 0;
        this.onStep?.(this);
      }
    } else {
      this.speed = 0;
      if (this.state === 'patrol' && this.waypoints.length) {
        const wp = this.waypoints[this.waypointIndex];
        const targetYaw = Math.atan2(wp.x - this.pos.x, wp.y - this.pos.z);
        this.group.rotation.y = this.lerpAngle(this.group.rotation.y, targetYaw, Math.min(1, dt * 2));
      }
    }

    // visual state
    this.eyeMat.emissiveIntensity = this.attackWindup > 0 ? 6.5 : this.state === 'chase' ? 5 : this.state === 'investigate' || this.state === 'search' ? 3.4 : 2.2;
    (this.cone.material as THREE.MeshBasicMaterial).opacity = this.attackWindup > 0 ? 0.07 : this.state === 'chase' ? 0.05 : 0.03;
    this.animate(dt);
    this.group.position.set(this.pos.x, 0, this.pos.z);
    this.lastPos.copy(this.pos);
  }

  private lookAroundBase = new THREE.Vector3();

  private animate(dt: number): void {
    if (this.model) {
      this.model.update(dt, this.state, this.speed, this.attackWindup > 0);
      this.group.position.set(this.pos.x, 0, this.pos.z);
      return;
    }
    this.walkPhase += dt * Math.max(1.2, this.speed * 1.8);
    const swing = Math.min(0.7, this.speed * 0.14);
    const s = Math.sin(this.walkPhase);
    this.legL.rotation.x = s * swing;
    this.legR.rotation.x = -s * swing;
    if (this.attackWindup > 0) {
      const p = 1 - this.attackWindup / this.windupTime;
      this.armL.rotation.x = -1.15 * p;
      this.armR.rotation.x = -1.35 * p;
      this.armL.rotation.z = -0.18 * p;
      this.armR.rotation.z = 0.18 * p;
      this.head.rotation.x = -0.15 * p;
    } else {
      this.armL.rotation.x = -s * swing * 0.8;
      this.armR.rotation.x = s * swing * 0.8;
      this.armL.rotation.z = 0;
      this.armR.rotation.z = 0;
      this.head.rotation.x = 0;
    }
    const bob = this.speed > 0.1 ? Math.abs(Math.sin(this.walkPhase)) * 0.035 : 0;
    this.body.position.y = bob;
    const waitingScan = this.state === 'patrol' && this.waitTimer > 0;
    if (this.state !== 'search' && !waitingScan) this.head.rotation.y *= 0.9;
  }

  private moveWithCollisions(dx: number, dz: number, colliders: Collider[]): void {
    const r = 0.4;
    // axis-separated movement slides along walls instead of stopping dead at corners
    let nx = this.pos.x + dx;
    for (const c of colliders) {
      if (!c.active) continue;
      if (nx + r > c.minX && nx - r < c.maxX && this.pos.z + r > c.minZ && this.pos.z - r < c.maxZ) {
        if (dx > 0) nx = c.minX - r;
        else if (dx < 0) nx = c.maxX + r;
      }
    }
    this.pos.x = nx;
    let nz = this.pos.z + dz;
    for (const c of colliders) {
      if (!c.active) continue;
      if (this.pos.x + r > c.minX && this.pos.x - r < c.maxX && nz + r > c.minZ && nz - r < c.maxZ) {
        if (dz > 0) nz = c.minZ - r;
        else if (dz < 0) nz = c.maxZ + r;
      }
    }
    this.pos.z = nz;
  }

  private hasLineOfSight(target: THREE.Vector3, colliders: Collider[]): boolean {
    const x1 = this.pos.x;
    const z1 = this.pos.z;
    const x2 = target.x;
    const z2 = target.z;
    for (const c of colliders) {
      if (!c.active || c.maxY < 1.2) continue;
      if (x1 >= c.minX - 0.06 && x1 <= c.maxX + 0.06 && z1 >= c.minZ - 0.06 && z1 <= c.maxZ + 0.06) continue;
      if (segmentAABB(x1, z1, x2, z2, c)) return false;
    }
    return true;
  }

  private inFov(target: THREE.Vector3, crouching: boolean): boolean {
    const fx = Math.sin(this.group.rotation.y);
    const fz = Math.cos(this.group.rotation.y);
    const dx = target.x - this.pos.x;
    const dz = target.z - this.pos.z;
    const l = Math.hypot(dx, dz) || 1;
    const dot = (dx / l) * fx + (dz / l) * fz;
    return dot > (crouching ? 0.9 : 0.78);
  }

  private lerpAngle(a: number, b: number, t: number): number {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }

  get alertLevel(): number {
    return this.state === 'chase' ? 3 : this.state === 'investigate' || this.state === 'search' ? 2 : this.suspicion > 0.2 ? 1 : 0;
  }
}

function segmentAABB(x1: number, z1: number, x2: number, z2: number, c: Collider): boolean {
  // slab method in 2D
  const dx = x2 - x1;
  const dz = z2 - z1;
  let tmin = 0;
  let tmax = 1;
  for (const axis of [0, 1] as const) {
    const p = axis === 0 ? x1 : z1;
    const d = axis === 0 ? dx : dz;
    const min = axis === 0 ? c.minX : c.minZ;
    const max = axis === 0 ? c.maxX : c.maxZ;
    if (Math.abs(d) < 1e-8) {
      if (p < min || p > max) return false;
    } else {
      let t1 = (min - p) / d;
      let t2 = (max - p) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return false;
    }
  }
  return true;
}
