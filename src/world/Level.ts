import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Collider, InteractSpec, ItemId, SectorDef, SectorId, WorldHooks } from '../types';
import { Materials, SECTOR_TINTS } from './Materials';
import { audio } from '../core/Audio';

const WALL_H = 3.4;
const WALL_T = 0.3;
const DOOR_H = 2.9;

export interface DoorObj {
  id: string;
  sector: SectorId;
  pivot: THREE.Group;
  panel: THREE.Group;
  collider: Collider;
  open: boolean;
  angle: number;
  targetAngle: number;
  locked: boolean;
  initialLocked: boolean;
  keycard?: ItemId;
  code?: string;
  needsPower: boolean;
  label: string;
  spec: InteractSpec;
  countedOpen: boolean;
  creakPlayed: boolean;
  statusLight: THREE.Mesh;
}

export interface CameraObj {
  id: string;
  sector: SectorId;
  pos: THREE.Vector3;
  yaw: number;
  range: number;
  fov: number;
  broken: boolean;
  group: THREE.Group;
  lens: THREE.Mesh;
  baseColor: number;
  spec: InteractSpec;
}

interface LampObj {
  light: THREE.PointLight;
  fixture: THREE.Mesh;
  fixtureMat: THREE.MeshStandardMaterial;
  sector: SectorId;
  onColor: number;
  onIntensity: number;
  offIntensity: number;
  alwaysOn: boolean;
  flicker: boolean;
  phase: number;
  baseY: number;
}

interface DoorOptions {
  id: string;
  sector: SectorId;
  axis: 'x' | 'z';
  at: number;
  fixed: number;
  width: number;
  face: 0 | 1 | 2 | 3;
  label: string;
  locked?: boolean;
  keycard?: ItemId;
  code?: string;
  needsPower?: boolean;
}

export class Level {
  scene: THREE.Scene;
  group = new THREE.Group();
  mats: Materials;
  hooks: WorldHooks;
  colliders: Collider[] = [];
  interactables = new Map<string, InteractSpec>();
  doors = new Map<string, DoorObj>();
  cameras = new Map<string, CameraObj>();
  lamps: LampObj[] = [];
  sectors: Record<SectorId, SectorDef>;
  sectorList: SectorDef[];
  playerSpawn = new THREE.Vector3(-14.5, 0, 1.2);
  playerYaw = -Math.PI / 2;
  patrols: Record<string, Array<[number, number]>>;
  hiddenRects: Array<{ x1: number; z1: number; x2: number; z2: number }> = [];
  private flickerTime = 0;
  private flickerSector: SectorId | null = null;
  private dust: THREE.Points | null = null;
  private dustBase: Float32Array | null = null;
  private time = 0;
  private coreRing: THREE.Mesh | null = null;
  private powered = new Set<SectorId>();
  private powerPreview = false;
  private disposables: THREE.BufferGeometry[] = [];

  constructor(scene: THREE.Scene, hooks: WorldHooks) {
    this.scene = scene;
    this.hooks = hooks;
    this.mats = new Materials();
    this.sectors = {
      shelter: { id: 'shelter', name: 'EMERGENCY SHELTER', code: 'B1-S', x1: -18, z1: -8, x2: -6, z2: 10, color: SECTOR_TINTS.shelter, accent: '#ffd9a0', powerable: false },
      corridor: { id: 'corridor', name: 'CENTRAL CORRIDOR', code: 'B1-C', x1: -6, z1: -3, x2: 50, z2: 3, color: SECTOR_TINTS.corridor, accent: '#ff5a4a', powerable: true },
      medical: { id: 'medical', name: 'MEDICAL RESEARCH WING', code: 'B1-M', x1: -6, z1: 3, x2: 10, z2: 15, color: SECTOR_TINTS.medical, accent: '#cfe9ff', powerable: true },
      security: { id: 'security', name: 'SECURITY OPERATIONS', code: 'B1-O', x1: 14, z1: -17, x2: 26, z2: -3, color: SECTOR_TINTS.security, accent: '#7fb8ff', powerable: true },
      bio: { id: 'bio', name: 'BIOLOGICAL LAB', code: 'B1-B', x1: 14, z1: 3, x2: 28, z2: 17, color: SECTOR_TINTS.bio, accent: '#9dffc6', powerable: true },
      power: { id: 'power', name: 'POWER PLANT', code: 'B1-P', x1: 30, z1: -17, x2: 50, z2: -3, color: SECTOR_TINTS.power, accent: '#ffb26a', powerable: true },
      maintenance: { id: 'maintenance', name: 'MAINTENANCE TUNNEL', code: 'B1-T', x1: 26, z1: -17, x2: 30, z2: -3, color: SECTOR_TINTS.maintenance, accent: '#ffa45a', powerable: false },
      deep: { id: 'deep', name: 'DEEP LEVEL', code: 'B4-D', x1: 30, z1: 3, x2: 50, z2: 19, color: SECTOR_TINTS.deep, accent: '#ff6a5a', powerable: true },
      hidden: { id: 'hidden', name: 'OBSERVATION', code: 'B0-X', x1: -18, z1: 10, x2: -6, z2: 16, color: SECTOR_TINTS.hidden, accent: '#ff6a5a', powerable: false }
    };
    this.sectorList = Object.values(this.sectors);
    this.patrols = {
      shelter: [[-12, -3], [-11, 6]],
      medical: [[-4, 5.5], [8, 5.5], [8, 13], [-4, 13]],
      security: [[15.5, -14], [24, -14], [24, -5], [16, -5]],
      bio: [[16, 5], [26, 5], [26, 15], [16, 15]],
      power: [[32, -6], [47, -6], [47, -15], [33, -15]],
      maintenance: [[28, -15], [28, -5]],
      deep: [[33, 5], [47, 5], [47, 16], [33, 16]],
      corridor: [[-2, 0], [16, 0], [32, 0], [46, 0]]
    };
    this.build();
  }

  /* ---------- primitives ---------- */

  private box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, rotY = 0, cast = false, receive = true): THREE.Mesh {
    const geo = new THREE.BoxGeometry(w, h, d);
    this.disposables.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    this.group.add(mesh);
    return mesh;
  }

  private plane(w: number, h: number, mat: THREE.Material, x: number, y: number, z: number, rotX = 0, rotY = 0): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(w, h);
    this.disposables.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rotX, rotY, 0);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  /** plane with UVs scaled in metres so floor / wall textures never stretch. */
  private uvPlane(w: number, h: number, mat: THREE.Material, x: number, y: number, z: number, rotX = 0, rotY = 0, metresPerTile = 6): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(w, h);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * (w / metresPerTile), uv.getY(i) * (h / metresPerTile));
    }
    uv.needsUpdate = true;
    this.disposables.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rotX, rotY, 0);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  /** box with per-face UV scaling, so long walls tile instead of stretching. */
  private uvWallGeo(w: number, h: number, d: number): THREE.BoxGeometry {
    const geo = new THREE.BoxGeometry(w, h, d);
    const uv = geo.attributes.uv;
    const faceScales: Array<[number, number]> = [
      [d / 4, h / 3],
      [d / 4, h / 3],
      [w / 4, d / 4],
      [w / 4, d / 4],
      [w / 4, h / 3],
      [w / 4, h / 3]
    ];
    for (let f = 0; f < 6; f++) {
      for (let v = 0; v < 4; v++) {
        const i = f * 4 + v;
        uv.setXY(i, uv.getX(i) * faceScales[f][0], uv.getY(i) * faceScales[f][1]);
      }
    }
    uv.needsUpdate = true;
    return geo;
  }

  private cyl(rt: number, rb: number, h: number, mat: THREE.Material, x: number, y: number, z: number, seg = 16, cast = false): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(rt, rb, h, seg);
    this.disposables.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  private addCollider(minX: number, maxX: number, minZ: number, maxZ: number, minY: number, maxY: number, tag?: string): Collider {
    const c: Collider = { minX, maxX, minZ, maxZ, minY, maxY, active: true, tag };
    this.colliders.push(c);
    return c;
  }

  private shadowBlob(x: number, z: number, rx: number, rz: number): void {
    const geo = new THREE.PlaneGeometry(rx, rz);
    this.disposables.push(geo);
    const mesh = new THREE.Mesh(geo, this.mats.shadow);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.022, z);
    mesh.renderOrder = 1;
    this.group.add(mesh);
  }

  private propCollider(x: number, z: number, hx: number, hz: number, h: number, tag = 'prop'): Collider {
    return this.addCollider(x - hx, x + hx, z - hz, z + hz, 0, h, tag);
  }

  private orientedCollider(x: number, z: number, hx: number, hz: number, h: number, rot: number, tag = 'prop'): Collider {
    const c = Math.abs(Math.cos(rot));
    const s = Math.abs(Math.sin(rot));
    return this.propCollider(x, z, hx * c + hz * s, hx * s + hz * c, h, tag);
  }

  /* ---------- level construction ---------- */

  private build(): void {
    this.scene.add(this.group);
    this.buildFloorsAndCeilings();
    this.buildWalls();
    this.buildDoors();
    this.buildCorridorDetails();
    this.buildShelter();
    this.buildMedical();
    this.buildSecurity();
    this.buildBio();
    this.buildPower();
    this.buildMaintenance();
    this.buildDeep();
    this.buildHidden();
    this.buildDust();
  }

  private roomFloor(x1: number, z1: number, x2: number, z2: number, sector: SectorId): void {
    const w = x2 - x1;
    const d = z2 - z1;
    const mat = this.mats.sectorFloor[sector] ?? this.mats.floorDefault;
    const floor = this.uvPlane(w, d, mat, (x1 + x2) / 2, 0.001, (z1 + z2) / 2, -Math.PI / 2, 0, 6);
    floor.receiveShadow = true;
    const ceil = this.plane(w, d, this.mats.ceiling, (x1 + x2) / 2, WALL_H, (z1 + z2) / 2, Math.PI / 2);
    ceil.receiveShadow = false;
    // ceiling ribs
    const count = Math.max(1, Math.floor(d / 4));
    for (let i = 1; i < count; i++) {
      const z = z1 + (d / count) * i;
      this.box(w, 0.16, 0.22, this.mats.trim, (x1 + x2) / 2, WALL_H - 0.1, z, 0, false, false);
    }
    // wall base trim
    this.box(w, 0.18, 0.06, this.mats.trim, (x1 + x2) / 2, 0.12, z1 + 0.16, 0, false);
    this.box(w, 0.18, 0.06, this.mats.trim, (x1 + x2) / 2, 0.12, z2 - 0.16, 0, false);
    this.box(0.06, 0.18, d, this.mats.trim, x1 + 0.16, 0.12, (z1 + z2) / 2, 0, false);
    this.box(0.06, 0.18, d, this.mats.trim, x2 - 0.16, 0.12, (z1 + z2) / 2, 0, false);
  }

  private buildFloorsAndCeilings(): void {
    this.roomFloor(-18, -8, -6, 10, 'shelter');
    this.roomFloor(-6, -3, 50, 3, 'corridor');
    this.roomFloor(-6, 3, 10, 15, 'medical');
    this.roomFloor(14, -17, 26, -3, 'security');
    this.roomFloor(14, 3, 28, 17, 'bio');
    this.roomFloor(30, -17, 50, -3, 'power');
    this.roomFloor(26, -17, 30, -3, 'maintenance');
    this.roomFloor(30, 3, 50, 19, 'deep');
    this.roomFloor(-18, 10, -6, 16, 'hidden');
  }

  private wallSegX(z: number, x1: number, x2: number, sector: SectorId, height = WALL_H): void {
    if (x2 - x1 < 0.05) return;
    const mat = this.mats.sectorWall[sector] ?? this.mats.concrete;
    const geo = this.uvWallGeo(x2 - x1, height, WALL_T);
    this.disposables.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((x1 + x2) / 2, height / 2, z);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.addCollider(x1, x2, z - WALL_T / 2, z + WALL_T / 2, 0, height, 'wall');
  }

  private wallSegZ(x: number, z1: number, z2: number, sector: SectorId, height = WALL_H): void {
    if (z2 - z1 < 0.05) return;
    const mat = this.mats.sectorWall[sector] ?? this.mats.concrete;
    const geo = this.uvWallGeo(WALL_T, height, z2 - z1);
    this.disposables.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, height / 2, (z1 + z2) / 2);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.addCollider(x - WALL_T / 2, x + WALL_T / 2, z1, z2, 0, height, 'wall');
  }

  private wallRowX(z: number, x1: number, x2: number, sector: SectorId, gaps: Array<{ at: number; width: number }> = []): void {
    const sorted = [...gaps].sort((a, b) => a.at - b.at);
    let cur = x1;
    for (const g of sorted) {
      this.wallSegX(z, cur, g.at - g.width / 2, sector);
      cur = g.at + g.width / 2;
    }
    this.wallSegX(z, cur, x2, sector);
  }

  private wallRowZ(x: number, z1: number, z2: number, sector: SectorId, gaps: Array<{ at: number; width: number }> = []): void {
    const sorted = [...gaps].sort((a, b) => a.at - b.at);
    let cur = z1;
    for (const g of sorted) {
      this.wallSegZ(x, cur, g.at - g.width / 2, sector);
      cur = g.at + g.width / 2;
    }
    this.wallSegZ(x, cur, z2, sector);
  }

  private buildWalls(): void {
    // shelter
    this.wallRowZ(-18, -8, 10, 'shelter');
    this.wallRowX(-8, -18, -6, 'shelter');
    this.wallRowX(10, -18, -6, 'shelter', [{ at: -12, width: 3 }]);
    this.wallRowZ(-6, -8, 10, 'shelter', [{ at: 0, width: 3.2 }]);
    // hidden room
    this.wallRowZ(-18, 10, 16, 'hidden');
    this.wallRowX(16, -18, -6, 'hidden');
    this.wallRowZ(-6, 10, 16, 'hidden');
    // corridor north & south
    this.wallRowX(-3, -6, 50, 'corridor', [
      { at: 20, width: 3 },
      { at: 40, width: 3 }
    ]);
    this.wallRowX(3, -6, 50, 'corridor', [
      { at: 2, width: 3 },
      { at: 20, width: 3 },
      { at: 40, width: 3 }
    ]);
    this.wallRowZ(50, -3, 3, 'corridor');
    // medical (west side is covered by the shelter / hidden-room wall)
    this.wallRowX(15, -6, 10, 'medical');
    this.wallRowZ(10, 3, 15, 'medical');
    // security
    this.wallRowZ(14, -17, -3, 'security');
    this.wallRowX(-17, 14, 26, 'security');
    this.wallRowZ(26, -17, -3, 'security', [{ at: -12, width: 3 }]);
    // bio
    this.wallRowZ(14, 3, 17, 'bio');
    this.wallRowX(17, 14, 28, 'bio');
    this.wallRowZ(28, 3, 17, 'bio');
    // power
    this.wallRowZ(30, -17, -3, 'power', [{ at: -12, width: 3 }]);
    this.wallRowX(-17, 30, 50, 'power');
    this.wallRowZ(50, -17, -3, 'power');
    // maintenance (south side is the corridor wall)
    this.wallRowX(-17, 26, 30, 'maintenance');
    // deep
    this.wallRowZ(30, 3, 19, 'deep');
    this.wallRowX(19, 30, 50, 'deep');
    this.wallRowZ(50, 3, 19, 'deep');
  }

  private buildDoors(): void {
    this.createDoor({ id: 'door:shelter', sector: 'shelter', axis: 'z', at: 0, fixed: -6, width: 3, face: 2, label: 'SHELTER' });
    this.createDoor({ id: 'door:hidden', sector: 'shelter', axis: 'x', at: -12, fixed: 10, width: 3, face: 1, label: 'STORAGE', locked: true, code: '0451' });
    this.createDoor({ id: 'door:medical', sector: 'medical', axis: 'x', at: 2, fixed: 3, width: 3, face: 1, label: 'MEDICAL' });
    this.createDoor({ id: 'door:security', sector: 'security', axis: 'x', at: 20, fixed: -3, width: 3, face: 0, label: 'SECURITY' });
    this.createDoor({ id: 'door:bio', sector: 'bio', axis: 'x', at: 20, fixed: 3, width: 3, face: 1, label: 'BIO LAB' });
    this.createDoor({ id: 'door:power', sector: 'power', axis: 'x', at: 40, fixed: -3, width: 3, face: 0, label: 'POWER PLANT' });
    this.createDoor({ id: 'door:deep', sector: 'deep', axis: 'x', at: 40, fixed: 3, width: 3, face: 1, label: 'DEEP LEVEL', locked: true, keycard: 'keycardB' });
    this.createDoor({ id: 'door:maint-sec', sector: 'maintenance', axis: 'z', at: -12, fixed: 26, width: 3, face: 2, label: 'MAINTENANCE' });
    this.createDoor({ id: 'door:maint-pwr', sector: 'maintenance', axis: 'z', at: -12, fixed: 30, width: 3, face: 3, label: 'MAINTENANCE', locked: true, keycard: 'keycardA' });
  }

  private createDoor(o: DoorOptions): void {
    const { id, sector, axis, at, fixed, width, label } = o;
    const frameMat = this.mats.metalDark;
    const height = DOOR_H;

    // frame
    if (axis === 'x') {
      this.box(0.22, height + 0.2, WALL_T + 0.16, frameMat, at - width / 2 - 0.1, (height + 0.2) / 2, fixed);
      this.box(0.22, height + 0.2, WALL_T + 0.16, frameMat, at + width / 2 + 0.1, (height + 0.2) / 2, fixed);
      this.box(width + 0.44, 0.22, WALL_T + 0.16, frameMat, at, height + 0.1, fixed);
      this.box(width, 0.06, WALL_T + 0.2, this.mats.hazard, at, 0.03, fixed);
    } else {
      this.box(WALL_T + 0.16, height + 0.2, 0.22, frameMat, fixed, (height + 0.2) / 2, at - width / 2 - 0.1);
      this.box(WALL_T + 0.16, height + 0.2, 0.22, frameMat, fixed, (height + 0.2) / 2, at + width / 2 + 0.1);
      this.box(WALL_T + 0.16, 0.22, width + 0.44, frameMat, fixed, height + 0.1, at);
      this.box(WALL_T + 0.2, 0.06, width, this.mats.hazard, fixed, 0.03, at);
    }

    const pivot = new THREE.Group();
    const panel = new THREE.Group();
    const panelW = width - 0.16;
    const base = new THREE.Mesh(new THREE.BoxGeometry(axis === 'x' ? panelW : 0.11, height - 0.12, axis === 'x' ? 0.11 : panelW), this.mats.metal);
    base.position.y = (height - 0.12) / 2;
    base.castShadow = true;
    base.receiveShadow = true;
    panel.add(base);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(axis === 'x' ? panelW * 0.96 : 0.13, 0.16, axis === 'x' ? 0.13 : panelW * 0.96), this.mats.hazard);
    stripe.position.y = 0.42;
    panel.add(stripe);

    const window = new THREE.Mesh(new THREE.BoxGeometry(axis === 'x' ? panelW * 0.4 : 0.12, 0.5, axis === 'x' ? 0.12 : panelW * 0.4), this.mats.glass);
    window.position.y = 2.0;
    panel.add(window);

    const statusMat = new THREE.MeshStandardMaterial({ color: 0x220505, emissive: 0xff2a1a, emissiveIntensity: 2 });
    const status = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.06), statusMat);
    status.position.set(axis === 'x' ? panelW / 2 - 0.25 : 0.1, 1.2, axis === 'x' ? 0.1 : panelW / 2 - 0.25);
    panel.add(status);

    if (axis === 'x') {
      pivot.position.set(at - width / 2 + 0.08, 0, fixed);
      panel.position.set(panelW / 2, 0, 0);
    } else {
      pivot.position.set(fixed, 0, at - width / 2 + 0.08);
      panel.position.set(0, 0, panelW / 2);
    }
    pivot.add(panel);
    this.group.add(pivot);

    // wall sign
    const signFace: Record<number, [number, number, number]> = {
      0: [0, 0, 1],
      1: [0, 0, -1],
      2: [1, 0, 0],
      3: [-1, 0, 0]
    };
    const [nx, , nz] = signFace[o.face];
    let signX = at;
    let signZ = fixed;
    let signRot = 0;
    if (axis === 'x') {
      signZ = fixed + (nz > 0 ? 0.26 : -0.26);
      signRot = nz > 0 ? 0 : Math.PI;
    } else {
      signX = fixed + (nx > 0 ? 0.26 : -0.26);
      signRot = nx > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    this.plane(2.2, 0.44, this.mats.sign(label), signX, 3.12, signZ, 0, signRot);

    const collider = this.addCollider(
      axis === 'x' ? at - width / 2 : fixed - WALL_T / 2 - 0.05,
      axis === 'x' ? at + width / 2 : fixed + WALL_T / 2 + 0.05,
      axis === 'x' ? fixed - WALL_T / 2 - 0.05 : at - width / 2,
      axis === 'x' ? fixed + WALL_T / 2 + 0.05 : at + width / 2,
      0,
      height,
      'door'
    );

    const pos = new THREE.Vector3(axis === 'x' ? at : fixed, 1.4, axis === 'x' ? fixed : at);
    const spec: InteractSpec = {
      id,
      kind: 'door',
      mesh: pivot,
      label: o.locked ? `Locked — ${label}` : `Open ${label} door`,
      sub: o.locked ? (o.code ? 'Requires access code' : o.keycard ? 'Requires keycard' : 'Sealed') : '',
      pos,
      radius: 2.6,
      enabled: true,
      data: { locked: !!o.locked }
    };
    this.register(spec);

    const door: DoorObj = {
      id,
      sector,
      pivot,
      panel,
      collider,
      open: false,
      angle: 0,
      targetAngle: 0,
      locked: !!o.locked,
      initialLocked: !!o.locked,
      keycard: o.keycard,
      code: o.code,
      needsPower: !!o.needsPower,
      label,
      spec,
      countedOpen: false,
      creakPlayed: false,
      statusLight: status
    };
    spec.onUse = () => this.useDoor(door);
    this.doors.set(id, door);
    if (o.locked) {
      (status.material as THREE.MeshStandardMaterial).emissive.setHex(0xff7a30);
    }
  }

  /* ---------- interaction plumbing ---------- */

  register(spec: InteractSpec): void {
    this.interactables.set(spec.id, spec);
    spec.mesh.traverse((obj) => {
      obj.userData.interactId = spec.id;
    });
    if (spec.mesh.parent === null) this.group.add(spec.mesh);
  }

  private registerPoint(spec: InteractSpec): void {
    this.register(spec);
  }

  removeInteractable(id: string): void {
    const spec = this.interactables.get(id);
    if (!spec) return;
    spec.enabled = false;
    spec.mesh.visible = false;
  }

  /** Restores doors, cameras, pickups and one-shot containers without rebuilding geometry. */
  resetForRun(): void {
    for (const door of this.doors.values()) {
      door.locked = door.initialLocked;
      door.open = false;
      door.angle = 0;
      door.targetAngle = 0;
      door.pivot.rotation.y = 0;
      door.collider.active = true;
      door.countedOpen = false;
      door.creakPlayed = false;
      const locked = door.locked;
      door.spec.enabled = true;
      door.spec.label = locked ? `Locked — ${door.label}` : `Open ${door.label} door`;
      door.spec.sub = locked ? (door.code ? 'Requires access code' : door.keycard ? 'Requires keycard' : 'Sealed') : '';
      this.setDoorLockVisual(door, locked);
    }
    for (const spec of this.interactables.values()) {
      spec.enabled = true;
      spec.mesh.visible = true;
    }
    for (const cam of [...this.cameras.values()]) {
      if (cam.id.startsWith('CAM_X')) {
        cam.group.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (mesh.isMesh) mesh.geometry.dispose();
        });
        (cam.lens.material as THREE.Material).dispose();
        this.group.remove(cam.group);
        cam.spec.enabled = false;
        this.interactables.delete(cam.spec.id);
        this.cameras.delete(cam.id);
        continue;
      }
      cam.broken = false;
      cam.spec.enabled = true;
      (cam.lens.material as THREE.MeshStandardMaterial).color.setHex(cam.baseColor);
    }
    this.setPowerPreview(false);
  }

  useDoor(door: DoorObj): void {
    if (door.open) {
      door.open = false;
      door.targetAngle = 0;
      door.collider.active = true;
      door.creakPlayed = false;
      door.spec.label = door.locked ? `Locked — ${door.label}` : `Open ${door.label} door`;
      audio.door(false);
      this.hooks.message(`Closed ${door.label.toLowerCase()} door`);
      this.hooks.setObjectiveEvent('use', door.id);
      return;
    }
    if (door.locked) {
      if (door.code) {
        this.hooks.openKeypad(door.id);
        return;
      }
      if (door.keycard) {
        if (this.hooks.hasItem(door.keycard)) {
          door.locked = false;
          this.setDoorLockVisual(door, false);
          this.hooks.message('Clearance accepted. Door unlocked.', 'info');
          audio.keypadBeep(true);
          this.openDoor(door.id);
        } else {
          this.hooks.message('ACCESS DENIED — keycard required.', 'warn');
          audio.locked();
        }
        return;
      }
      this.hooks.message('This door is sealed.', 'warn');
      audio.locked();
      return;
    }
    this.openDoor(door.id);
  }

  openDoor(id: string): void {
    const door = this.doors.get(id);
    if (!door || door.open || door.locked) return;
    door.open = true;
    door.targetAngle = -Math.PI / 2;
    door.collider.active = false;
    door.creakPlayed = false;
    door.spec.label = `Close ${door.label} door`;
    audio.door(true);
    this.setDoorLockVisual(door, false);
    this.hooks.noiseAt(door.pivot.position.x, door.pivot.position.z, 7, 'door');
    this.hooks.setObjectiveEvent('use', door.id);
  }

  unlockDoor(id: string): void {
    const door = this.doors.get(id);
    if (!door) return;
    door.locked = false;
    this.setDoorLockVisual(door, false);
    door.spec.label = `Open ${door.label} door`;
    door.spec.sub = '';
    audio.keypadBeep(true);
  }

  /** Restore a saved door state (used by save/load). */
  applyDoorState(id: string, open: boolean, locked: boolean): void {
    const door = this.doors.get(id);
    if (!door) return;
    door.locked = !!locked;
    door.open = !!open && !door.locked;
    door.angle = door.open ? -Math.PI / 2 : 0;
    door.targetAngle = door.angle;
    door.pivot.rotation.y = door.angle;
    door.collider.active = !door.open;
    door.countedOpen = false;
    door.creakPlayed = true;
    door.spec.enabled = true;
    door.spec.label = door.open ? `Close ${door.label} door` : door.locked ? `Locked — ${door.label}` : `Open ${door.label} door`;
    door.spec.sub = door.locked ? (door.code ? 'Requires access code' : door.keycard ? 'Requires keycard' : 'Sealed') : '';
    this.setDoorLockVisual(door, door.locked);
  }

  private setDoorLockVisual(door: DoorObj, locked: boolean): void {
    const mat = door.statusLight.material as THREE.MeshStandardMaterial;
    mat.emissive.setHex(locked ? 0xff7a30 : 0x44ff88);
  }

  getDoor(id: string): DoorObj | undefined {
    return this.doors.get(id);
  }

  /* ---------- lamps ---------- */

  private addLamp(x: number, z: number, sector: SectorId, color: number, intensity: number, distance: number, opts: { alwaysOn?: boolean; flicker?: boolean; y?: number } = {}): void {
    const y = opts.y ?? 3.05;
    const fixtureMat = new THREE.MeshStandardMaterial({
      color: 0x0a0a08,
      emissive: color,
      emissiveIntensity: opts.alwaysOn ? 1.4 : 0.15,
      roughness: 0.4
    });
    const fixture = this.box(1.15, 0.1, 0.34, fixtureMat, x, WALL_H - 0.12, z, 0, false, false);
    // hanging stem
    this.box(0.06, 0.28, 0.06, this.mats.trim, x, WALL_H - 0.05, z, 0, false, false);
    const light = new THREE.PointLight(color, intensity, distance, 2);
    light.position.set(x, y, z);
    this.group.add(light);
    const lamp: LampObj = {
      light,
      fixture,
      fixtureMat,
      sector,
      onColor: color,
      onIntensity: intensity,
      offIntensity: opts.alwaysOn ? intensity * 0.9 : 0.55,
      alwaysOn: !!opts.alwaysOn,
      flicker: !!opts.flicker,
      phase: Math.random() * 10,
      baseY: y
    };
    this.lamps.push(lamp);
    // volumetric cone
    if (intensity > 2) {
      const coneGeo = new THREE.ConeGeometry(1.7, 2.4, 16, 1, true);
      this.disposables.push(coneGeo);
      const coneMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.035,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(x, WALL_H - 1.2, z);
      this.group.add(cone);
    }
  }

  setPowered(sectors: Set<SectorId>): void {
    this.powered = new Set(sectors);
    this.applyLights();
  }

  setPowerPreview(on: boolean): void {
    this.powerPreview = on;
    this.applyLights();
  }

  /** Reduce the number of active dynamic lights on lower-end hardware. */
  setQuality(quality: 'low' | 'medium' | 'high'): void {
    let i = 0;
    for (const lamp of this.lamps) {
      if (lamp.alwaysOn) {
        lamp.light.visible = true;
        continue;
      }
      if (quality === 'high') lamp.light.visible = true;
      else if (quality === 'medium') lamp.light.visible = i % 4 !== 0;
      else lamp.light.visible = i % 2 === 0;
      i++;
    }
  }

  private applyLights(): void {
    for (const lamp of this.lamps) {
      const powered = this.powerPreview || lamp.alwaysOn || this.powered.has(lamp.sector);
      const color = powered ? (lamp.alwaysOn ? 0xff2a1a : lamp.onColor) : 0xff2a1a;
      lamp.light.color.setHex(color);
      lamp.light.intensity = powered ? (lamp.alwaysOn ? lamp.onIntensity : lamp.onIntensity) : lamp.offIntensity;
      lamp.fixtureMat.emissive.setHex(color);
      lamp.fixtureMat.emissiveIntensity = powered ? (lamp.alwaysOn ? 2.2 : 2.4) : 0.35;
    }
  }

  /** Subtle flicker only — used by the QA harness and the menu. */
  setMenuPreview(on: boolean): void {
    this.setPowerPreview(on);
  }

  getSectorAt(x: number, z: number): SectorId {
    for (const s of this.sectorList) {
      if (x >= s.x1 && x <= s.x2 && z >= s.z1 && z <= s.z2) {
        // corridor sits under door thresholds; prefer rooms when inside
        return s.id;
      }
    }
    return 'corridor';
  }

  getSector(id: SectorId): SectorDef {
    return this.sectors[id];
  }

  /* ---------- shared details ---------- */

  private propCrate(x: number, z: number, size = 0.9, rot = 0): void {
    const geo = new RoundedBoxGeometry(size, size, size, 2, size * 0.045);
    this.disposables.push(geo);
    const mesh = new THREE.Mesh(geo, this.mats.rust);
    mesh.position.set(x, size / 2, z);
    mesh.rotation.y = rot;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    const band = this.mats.metalDark;
    this.box(size + 0.035, 0.08, size + 0.035, band, x, size * 0.74, z, rot, false);
    this.box(size + 0.035, 0.08, size + 0.035, band, x, size * 0.26, z, rot, false);
    // stencilled crate label
    this.plane(size * 0.62, size * 0.18, this.mats.sign('HALCYON-9', '#c4d2ce', 512, 128), x + Math.sin(rot) * (size / 2 + 0.012), size * 0.52, z + Math.cos(rot) * (size / 2 + 0.012), 0, rot);
    this.shadowBlob(x, z, size * 1.5, size * 1.5);
    this.propCollider(x, z, size / 2, size / 2, size, 'crate');
  }

  private propBarrel(x: number, z: number): void {
    this.cyl(0.32, 0.32, 0.92, this.mats.rust, x, 0.46, z, 16, true);
    this.cyl(0.335, 0.335, 0.06, this.mats.metalDark, x, 0.3, z, 16);
    this.cyl(0.335, 0.335, 0.06, this.mats.metalDark, x, 0.72, z, 16);
    this.shadowBlob(x, z, 1.1, 1.1);
    this.propCollider(x, z, 0.34, 0.34, 0.92, 'barrel');
  }

  private propLocker(x: number, z: number, rot: number, loot?: { item: ItemId; count: number }, id?: string): void {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.0, 0.55), this.mats.metalDark);
    body.position.y = 1;
    body.castShadow = true;
    g.add(body);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.86, 0.04), this.mats.metal);
    door.position.set(0, 1.0, 0.29);
    g.add(door);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.05), this.mats.trim);
    handle.position.set(0.3, 1.05, 0.33);
    g.add(handle);
    for (let i = 0; i < 3; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.01), this.mats.black);
      slat.position.set(0, 1.75 - i * 0.08, 0.315);
      g.add(slat);
    }
    g.position.set(x, 0, z);
    g.rotation.y = rot;
    this.group.add(g);
    this.shadowBlob(x, z, 1.5, 1.1);
    this.orientedCollider(x, z, 0.5, 0.35, 2, rot, 'locker');
    if (loot && id) {
      const pos = new THREE.Vector3(x, 1, z);
      const spec: InteractSpec = { id, kind: 'container', mesh: g, label: 'Search locker', pos, radius: 2.2, enabled: true, data: { loot } };
      spec.onUse = () => {
        if (!spec.enabled) return;
        if (this.hooks.pickupItem(loot.item, loot.count)) {
          this.hooks.message(`Found ${loot.item === 'keycardA' ? 'Level A keycard' : loot.item === 'keycardB' ? 'Level B keycard' : loot.item}`, 'info');
          spec.enabled = false;
          handle.position.x = 0.15;
          (door.material as THREE.MeshStandardMaterial).color.setHex(0x7a5a2a);
          this.hooks.setObjectiveEvent('use', id);
        }
      };
      this.register(spec);
    }
  }

  private propDesk(x: number, z: number, rot = 0, w = 1.7): void {
    this.box(w, 0.08, 0.75, this.mats.metalDark, x, 0.76, z, rot, true);
    this.box(0.08, 0.76, 0.65, this.mats.trim, x - w / 2 + 0.1, 0.38, z, rot, false);
    this.box(0.08, 0.76, 0.65, this.mats.trim, x + w / 2 - 0.1, 0.38, z, rot, false);
    this.shadowBlob(x, z, w * 1.15, 1.2);
    this.orientedCollider(x, z, w / 2, 0.45, 0.8, rot, 'desk');
  }

  private propChair(x: number, z: number, rot = 0): void {
    this.box(0.5, 0.07, 0.5, this.mats.rubber, x, 0.45, z, rot);
    this.box(0.5, 0.55, 0.07, this.mats.rubber, x + Math.sin(rot) * 0.22, 0.75, z + Math.cos(rot) * 0.22, rot);
    this.cyl(0.05, 0.07, 0.45, this.mats.trim, x, 0.22, z, 8);
  }

  private propMonitor(x: number, y: number, z: number, rot: number, w = 0.7, h = 0.45): void {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), this.mats.black);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.06, h - 0.06), this.mats.screen);
    screen.position.z = 0.032;
    g.add(frame, screen);
    g.position.set(x, y, z);
    g.rotation.y = rot;
    this.group.add(g);
  }

  private propTerminal(x: number, z: number, rot: number, w = 1.7): void {
    this.propDesk(x, z, rot, w);
    const topY = 0.8;
    const dx = Math.sin(rot);
    const dz = Math.cos(rot);
    this.propMonitor(x + dx * 0.2, topY + 0.42, z + dz * 0.2, rot + Math.PI, 0.82, 0.55);
    this.box(0.5, 0.06, 0.18, this.mats.trim, x + dx * 0.2, topY + 0.05, z + dz * 0.2, rot);
    this.box(0.06, 0.3, 0.2, this.mats.trim, x + dx * 0.2, topY + 0.16, z + dz * 0.2, rot);
  }

  private propPipes(x1: number, z1: number, x2: number, z2: number, heights: number[] = [2.5, 2.72], radius = 0.09): void {
    const alongX = Math.abs(x2 - x1) > Math.abs(z2 - z1);
    const len = alongX ? Math.abs(x2 - x1) : Math.abs(z2 - z1);
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    for (let i = 0; i < heights.length; i++) {
      const geo = new THREE.CylinderGeometry(radius - i * 0.015, radius - i * 0.015, len, 8);
      this.disposables.push(geo);
      const mesh = new THREE.Mesh(geo, i % 2 === 0 ? this.mats.pipe : this.mats.rust);
      mesh.position.set(cx, heights[i], cz);
      mesh.rotation.z = alongX ? Math.PI / 2 : 0;
      mesh.rotation.x = alongX ? 0 : Math.PI / 2;
      mesh.castShadow = true;
      this.group.add(mesh);
    }
    const brackets = Math.max(2, Math.floor(len / 5));
    for (let i = 0; i <= brackets; i++) {
      const t = i / brackets;
      const bx = alongX ? x1 + (x2 - x1) * t : cx;
      const bz = alongX ? cz : z1 + (z2 - z1) * t;
      this.box(0.1, 0.5, 0.1, this.mats.trim, bx, heights[0] + 0.15, bz, 0, false, false);
    }
  }

  private propUV(x: number, z: number): void {
    this.cyl(0.04, 0.04, 1.8, this.mats.metal, x, 0.9, z, 8);
    this.box(0.5, 0.05, 0.1, this.mats.metal, x, 1.8, z, 0, false);
    this.cyl(0.28, 0.28, 0.25, this.mats.glass, x, 1.95, z, 12);
    this.propCollider(x, z, 0.3, 0.3, 1.9, 'uv');
  }

  private propGurney(x: number, z: number, rot = 0): void {
    this.box(0.9, 0.14, 2.0, this.mats.metalDark, x, 0.72, z, rot, true);
    const sheetMat = new THREE.MeshStandardMaterial({ color: 0xb9b9a9, roughness: 0.95, metalness: 0 });
    this.box(0.78, 0.16, 1.75, sheetMat, x, 0.86, z, rot, true);
    // bloodstain on the sheet
    const stainGeo = new THREE.CircleGeometry(0.32, 12);
    this.disposables.push(stainGeo);
    const stain = new THREE.Mesh(stainGeo, this.mats.blood);
    stain.rotation.x = -Math.PI / 2;
    stain.position.set(x + 0.1, 0.945, z + 0.35);
    stain.scale.set(1.3, 0.7, 1);
    this.group.add(stain);
    for (const ox of [-0.36, 0.36]) {
      for (const oz of [-0.82, 0.82]) {
        const lx = x + ox * Math.cos(rot) - oz * Math.sin(rot);
        const lz = z + ox * Math.sin(rot) + oz * Math.cos(rot);
        this.cyl(0.035, 0.035, 0.72, this.mats.trim, lx, 0.36, lz, 8);
        const wheel = this.cyl(0.07, 0.07, 0.05, this.mats.rubber, lx, 0.07, lz, 10);
        wheel.rotation.z = Math.PI / 2;
      }
    }
    // side rails
    this.box(0.04, 0.05, 1.7, this.mats.metal, x - 0.44, 1.12, z, rot, false);
    this.box(0.04, 0.05, 1.7, this.mats.metal, x + 0.44, 1.12, z, rot, false);
    this.shadowBlob(x, z, 1.35, 2.5);
    this.orientedCollider(x, z, 0.5, 1.0, 0.86, rot, 'gurney');
  }

  private propTank(x: number, z: number): void {
    this.cyl(0.9, 0.9, 0.12, this.mats.metalDark, x, 0.06, z, 20);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 2.3, 20, 1, true), this.mats.glass);
    glass.position.set(x, 1.27, z);
    glass.castShadow = true;
    this.group.add(glass);
    const liquid = new THREE.MeshStandardMaterial({
      color: 0x1a5a33,
      emissive: 0x2aa85c,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.34,
      roughness: 0.25,
      metalness: 0.1
    });
    this.cyl(0.62, 0.62, 1.9, liquid, x, 1.2, z, 16).receiveShadow = false;
    // articulated silhouette suspended in the tank
    const corpseMat = new THREE.MeshStandardMaterial({ color: 0x0e1d14, emissive: 0x0f3320, emissiveIntensity: 0.5, roughness: 0.85, transparent: true, opacity: 0.9 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.7, 4, 8), corpseMat);
    torso.position.set(x, 1.25, z);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), corpseMat);
    head.position.set(x, 1.88, z);
    const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.65, 6), corpseMat);
    armL.position.set(x - 0.28, 1.3, z);
    armL.rotation.z = 0.15;
    const armR = armL.clone();
    armR.position.x = x + 0.28;
    armR.rotation.z = -0.15;
    this.group.add(torso, head, armL, armR);
    // rising bubbles and sediment
    const bubbleMat = new THREE.MeshBasicMaterial({ color: 0x7dffc0, transparent: true, opacity: 0.55 });
    for (let i = 0; i < 7; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.018 + Math.random() * 0.025, 6, 5), bubbleMat);
      b.position.set(x + (Math.random() - 0.5) * 0.9, 0.5 + Math.random() * 1.8, z + (Math.random() - 0.5) * 0.9);
      this.group.add(b);
    }
    this.cyl(0.78, 0.78, 0.5, new THREE.MeshBasicMaterial({ color: 0x1d8a4a, transparent: true, opacity: 0.55 }), x, 0.35, z, 20);
    this.cyl(0.95, 0.95, 0.14, this.mats.metalDark, x, 2.47, z, 20);
    this.cyl(0.1, 0.1, 0.5, this.mats.pipe, x + 0.55, 2.7, z, 8);
    this.shadowBlob(x, z, 2.5, 2.5);
    this.propCollider(x, z, 0.95, 0.95, 2.5, 'tank');
    const lamp = new THREE.PointLight(0x44ff88, 10, 7, 2);
    lamp.position.set(x, 1.4, z);
    this.group.add(lamp);
    // hazard ring
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.03, 6, 30), this.mats.glowAmber);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.02, z);
    this.group.add(ring);
  }

  private propServer(x: number, z: number, rot = 0): void {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.1, 0.9), this.mats.black);
    body.position.y = 1.05;
    body.castShadow = true;
    g.add(body);
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 2; c++) {
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.01), new THREE.MeshBasicMaterial({ color: Math.random() > 0.3 ? 0x44ff99 : 0xff4444 }));
        led.position.set(-0.12 + c * 0.24, 0.4 + r * 0.24, 0.46);
        g.add(led);
      }
    }
    g.position.set(x, 0, z);
    g.rotation.y = rot;
    this.group.add(g);
    this.shadowBlob(x, z, 1.3, 1.4);
    this.propCollider(x, z, 0.48, 0.5, 2.1, 'server');
  }

  private propGenerator(x: number, z: number): void {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.7, 1.3), this.mats.rust);
    body.position.y = 0.85;
    body.castShadow = true;
    g.add(body);
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.12, 1.4), this.mats.metalDark);
    top.position.y = 1.76;
    g.add(top);
    for (let i = 0; i < 3; i++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.03), this.mats.black);
      vent.position.set(-0.8 + i * 0.8, 0.8, 0.67);
      g.add(vent);
    }
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.16, 0.02), this.mats.hazard);
    stripe.position.set(0, 0.35, 0.67);
    g.add(stripe);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.2, 8), this.mats.pipe);
    pipe.position.set(1.1, 2.1, 0);
    g.add(pipe);
    g.position.set(x, 0, z);
    this.group.add(g);
    this.shadowBlob(x, z, 3.4, 1.9);
    this.propCollider(x, z, 1.45, 0.72, 1.85, 'generator');
  }

  private propElevator(x: number, z: number, rot: number): void {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.0, 0.4), this.mats.metalDark);
    frame.position.y = 1.5;
    g.add(frame);
    for (let i = 0; i < 2; i++) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.6, 0.08), this.mats.metal);
      door.position.set(-0.7 + i * 1.4, 1.3, 0.24);
      g.add(door);
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.02, 2.4, 0.02), this.mats.black);
      line.position.set(-0.7 + i * 1.4, 1.3, 0.29);
      g.add(line);
    }
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.05), this.mats.glowAmber);
    lamp.position.set(0, 2.95, 0.28);
    g.add(lamp);
    const btn = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.06), this.mats.metal);
    btn.position.set(1.85, 1.2, 0.26);
    g.add(btn);
    g.position.set(x, 0, z);
    g.rotation.y = rot;
    this.group.add(g);
    this.shadowBlob(x, z, 3.6, 1.4);
    this.orientedCollider(x, z, 1.6, 0.3, 3, rot, 'elevator');
    const pos = new THREE.Vector3(x, 1.3, z).add(new THREE.Vector3(Math.sin(rot), 0, Math.cos(rot)).multiplyScalar(0.6));
    const spec: InteractSpec = {
      id: 'elevator',
      kind: 'elevator',
      mesh: g,
      label: 'Call service elevator',
      sub: 'Requires Level C clearance',
      pos,
      radius: 2.6,
      enabled: true
    };
    spec.onUse = () => this.hooks.finalChoice('elevator');
    this.register(spec);
  }

  private propCore(x: number, z: number): void {
    this.cyl(1.8, 2.0, 0.4, this.mats.metalDark, x, 0.2, z, 24);
    this.cyl(0.9, 1.2, 1.4, this.mats.black, x, 1.0, z, 16);
    this.cyl(0.55, 0.55, 1.0, this.mats.glowCyan, x, 1.1, z, 16);
    const ringGeo = new THREE.TorusGeometry(1.45, 0.06, 8, 40);
    this.disposables.push(ringGeo);
    const ring = new THREE.Mesh(ringGeo, this.mats.glowCyan);
    ring.position.set(x, 1.35, z);
    ring.rotation.x = Math.PI / 2;
    this.group.add(ring);
    this.coreRing = ring;
    this.propCollider(x, z, 2, 2, 1.6, 'core');
    const pos = new THREE.Vector3(x, 1.3, z + 2.2);
    const spec: InteractSpec = {
      id: 'core',
      kind: 'core',
      mesh: ring,
      label: 'Access deep core terminal',
      sub: 'CLASSIFIED',
      pos,
      radius: 3,
      enabled: true
    };
    // invisible interaction volume in front of the core
    const hit = this.box(3.2, 2.2, 3.2, new THREE.MeshBasicMaterial({ visible: false }), x, 1.1, z, 0, false, false);
    spec.mesh = hit;
    spec.onUse = () => this.hooks.finalChoice('core');
    this.register(spec);
  }

  private propReactor(x: number, z: number): void {
    this.cyl(2.2, 2.4, 0.5, this.mats.metalDark, x, 0.25, z, 24);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 2.6, 24), this.mats.glowAmber);
    core.position.set(x, 1.7, z);
    this.group.add(core);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.08, 8, 32), this.mats.metal);
      ring.position.set(x, 0.8 + i * 0.7, z);
      ring.rotation.x = Math.PI / 2;
      this.group.add(ring);
    }
    this.cyl(2.0, 2.2, 0.2, this.mats.metalDark, x, 3.1, z, 24);
    this.shadowBlob(x, z, 5.4, 5.4);
    this.propCollider(x, z, 2.4, 2.4, 3.2, 'reactor');
    const hit = this.box(4.8, 3.2, 4.8, new THREE.MeshBasicMaterial({ visible: false }), x, 1.6, z, 0, false, false);
    const spec: InteractSpec = {
      id: 'reactor',
      kind: 'breach',
      mesh: hit,
      label: 'Reactor control',
      sub: 'CONTAINMENT PROTOCOL',
      pos: new THREE.Vector3(x, 1.4, z),
      radius: 3.6,
      enabled: true
    };
    spec.onUse = () => this.hooks.finalChoice('reactor');
    this.register(spec);
  }

  private propRadio(x: number, z: number, rot: number): void {
    this.propDesk(x, z, rot, 1.5);
    const bx = x;
    const bz = z;
    this.box(0.6, 0.28, 0.35, this.mats.metalDark, bx, 0.94, bz, rot, true);
    this.box(0.26, 0.18, 0.06, this.mats.screen, bx, 0.98, bz + 0.2, rot, false);
    const led = this.box(0.04, 0.04, 0.02, this.mats.glowRed, bx + 0.2, 0.9, bz + 0.25, rot, false);
    led.position.y = 0.9;
    const ant = this.cyl(0.01, 0.01, 0.9, this.mats.trim, bx - 0.2, 1.35, bz, 6);
    ant.rotation.z = 0.2;
    const pos = new THREE.Vector3(x, 1, z);
    const spec: InteractSpec = {
      id: 'terminal:radio',
      kind: 'radio',
      mesh: this.group,
      label: 'Use emergency radio',
      sub: 'CHANNEL 3',
      pos,
      radius: 2.4,
      enabled: true
    };
    // raycast target: radio box
    const hit = this.box(1.6, 0.8, 1.2, new THREE.MeshBasicMaterial({ visible: false }), x, 1.0, z, rot, false, false);
    spec.mesh = hit;
    spec.onUse = () => this.hooks.openRadio();
    this.register(spec);
  }

  private propCamera(id: string, x: number, z: number, y: number, yaw: number, sector: SectorId): void {
    const g = new THREE.Group();
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.3), this.mats.trim);
    mount.position.z = -0.15;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.38), this.mats.metalDark);
    body.position.z = 0.1;
    const lensMat = new THREE.MeshStandardMaterial({ color: 0x080a0b, roughness: 0.45, metalness: 0.3 });
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 10), lensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0, 0.33);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.02), this.mats.glowRed);
    led.position.set(0.12, 0.12, 0.1);
    g.add(mount, body, lens, led);
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    this.group.add(g);
    const pos = new THREE.Vector3(x, 2.45, z);
    const spec: InteractSpec = {
      id: `cam:${id}`,
      kind: 'camera',
      mesh: g,
      label: 'Sabotage camera',
      sub: 'Triggers a security response',
      pos,
      radius: 2.9,
      enabled: true
    };
    const cam: CameraObj = { id, sector, pos, yaw, range: 13, fov: 0.55, broken: false, group: g, lens, baseColor: 0x080a0b, spec };
    spec.onUse = () => this.hooks.sabotageCamera(id);
    this.register(spec);
    this.cameras.set(id, cam);
  }

  breakCamera(id: string, silent = false): void {
    const cam = this.cameras.get(id);
    if (!cam || cam.broken) return;
    cam.broken = true;
    (cam.lens.material as THREE.MeshStandardMaterial).color.setHex(0x1a1a1a);
    cam.spec.enabled = false;
    cam.spec.mesh.visible = true;
    const lens = cam.lens;
    (lens.material as THREE.MeshStandardMaterial).emissive?.setHex(0x000000);
    if (!silent) this.hooks.setObjectiveEvent('camera', id);
  }

  addCamera(id: string, x: number, z: number, y: number, yaw: number, sector: SectorId): void {
    this.propCamera(id, x, z, y, yaw, sector);
  }

  /* ---------- rooms ---------- */

  private buildCorridorDetails(): void {
    // emergency red lighting, offset toward the south wall
    for (let x = -2; x <= 46; x += 10) {
      this.addLamp(x, 2.15, 'corridor', 0xff3a24, 5, 11, { alwaysOn: true, flicker: x % 20 === 8 });
    }
    // work lights — only live when the corridor is powered
    for (const [x, fl] of [[4, false], [20, true], [36, false], [46, false]] as Array<[number, boolean]>) {
      this.addLamp(x, -1.7, 'corridor', 0xd3e6f0, 20, 16, { flicker: fl });
    }

    // wall panel bands and hazard skirting, broken at doorways
    const segments: Array<[number, number]> = [[-5.6, 18.5], [21.5, 38.5], [41.5, 49.6]];
    for (const [a, b] of segments) {
      const mid = (a + b) / 2;
      const len = b - a;
      for (const z of [-2.82, 2.82]) {
        this.box(len, 0.09, 0.045, this.mats.metalDark, mid, 1.42, z, 0, false, false);
        this.box(len, 0.09, 0.045, this.mats.metalDark, mid, 2.32, z, 0, false, false);
        this.box(len, 0.17, 0.035, this.mats.hazard, mid, 0.25, z, 0, false, false);
        this.box(len, 0.022, 0.06, this.mats.glowAmber, mid, 0.055, z * 0.955, 0, false, false);
      }
      // vertical structural ribs
      for (const x of [a + 1.6, (a + b) / 2, b - 1.6]) {
        for (const z of [-2.9, 2.9]) {
          this.box(0.3, WALL_H, 0.22, this.mats.metalDark, x, WALL_H / 2, z, 0, false, false);
        }
      }
    }

    // pipes and conduits
    this.propPipes(-5, 2.55, 49, 2.55, [2.45, 2.7, 2.92], 0.07);
    this.propPipes(-5, -2.55, 49, -2.55, [2.6, 2.85], 0.06);
    for (let x = 2; x < 50; x += 6) {
      // keep vertical conduits out of the corridor door openings (x=20 security, x=40 power/deep)
      if (Math.abs(x - 20) < 1.4 || Math.abs(x - 40) < 1.4) continue;
      this.box(0.22, WALL_H - 0.5, 0.08, this.mats.trim, x, (WALL_H - 0.5) / 2, -2.83, 0, false, false);
      if (x % 12 === 2) {
        this.box(0.34, 0.46, 0.16, this.mats.metalDark, x, 1.9, -2.78, 0, false, false);
        this.box(0.04, 0.06, 0.02, this.mats.glowGreen, x, 1.96, -2.69, 0, false, false);
      }
    }
    // cable tray overhead
    this.box(55, 0.1, 0.5, this.mats.metalDark, 22, WALL_H - 0.16, 1.7, 0, false, false);
    // extinguishers beside the sector doors
    const extMat = new THREE.MeshStandardMaterial({ color: 0x8a1a12, roughness: 0.55, metalness: 0.4 });
    for (const x of [18.6, 38.6]) {
      this.cyl(0.13, 0.13, 0.52, extMat, x, 0.72, -2.72, 10);
      this.box(0.08, 0.1, 0.06, this.mats.trim, x, 0.99, -2.72, 0, false, false);
    }

    // signage on the corridor wall
    this.plane(3.2, 0.5, this.mats.sign('CENTRAL CORRIDOR — B1'), 4.5, 2.8, -2.8, 0, 0);
    this.plane(2.6, 0.4, this.mats.sign('SHELTER — WEST', '#7fd6ff'), -5.6, 3.02, 0, 0, Math.PI / 2);
    this.plane(2.4, 0.36, this.mats.sign('SECTOR MAP / B1', '#9fd8c8', 512, 100), 33.5, 1.85, 2.8, 0, Math.PI);
    // cables along ceiling
    for (let i = 0; i < 5; i++) {
      const c = this.cyl(0.018, 0.018, 55, this.mats.rubber, 22, WALL_H - 0.26 - i * 0.035, -2.55 + i * 0.12, 6);
      c.rotation.z = Math.PI / 2;
    }
    // props against walls, keeping center clear
    this.propCrate(8.5, 2.2, 0.8, 0.2);
    this.propBarrel(10.2, 2.3);
    this.propCrate(4.0, 2.25, 0.7, -0.15);
    this.propBarrel(5.2, -2.3);
    this.propCrate(29, -2.2, 0.9, -0.3);
    this.propBarrel(31, 2.3);
    this.propCrate(45, 2.1, 0.7, 0.5);
    this.propCrate(26.0, 2.2, 0.8, 0.4);
    this.propGurney(12.5, 1.6, Math.PI / 2);
    this.propBarrel(42, -2.25);
    this.propCrate(48.2, -2.2, 0.6, -0.4);
    // drainage grates instead of fake circular puddles
    for (const [x, z, s] of [[-1, 1.1, 1], [16.5, -1.2, 0.8], [35.5, 1.4, 1.2]] as Array<[number, number, number]>) {
      this.plane(1.4 * s, 0.55 * s, this.mats.grate(), x, 0.016, z, -Math.PI / 2, 0);
    }
    // cameras
    this.propCamera('CAM_01', -2.0, 2.7, 3.0, Math.PI / 2, 'corridor');
    this.propCamera('CAM_02', 16.0, -2.7, 3.0, Math.PI / 2, 'corridor');
    this.propCamera('CAM_03', 34.0, 2.7, 3.0, -Math.PI / 2, 'corridor');
    // vents
    for (let x = 6; x < 48; x += 12) {
      this.plane(0.9, 0.6, this.mats.grate(), x, 2.2, -2.79, 0, 0);
    }
  }

  private buildShelter(): void {
    this.addLamp(-13, -4, 'shelter', 0xffd9a0, 19, 15, { flicker: true });
    this.addLamp(-10, 5, 'shelter', 0xffd9a0, 15, 13);
    this.addLamp(-14, 8, 'shelter', 0xff5a3a, 3, 8, { alwaysOn: true, flicker: true });
    this.addLamp(-12, 13, 'hidden', 0xff4a3a, 2, 7, { alwaysOn: true });

    this.plane(3.4, 0.55, this.mats.sign('EMERGENCY SHELTER — B1', '#ffd9a0'), -9.5, 3.05, -7.8, 0, 0);
    this.plane(2.0, 0.4, this.mats.sign('AUTHORIZED PERSONNEL', '#9fb8c0', 512, 110), -17.8, 2.4, 4, 0, Math.PI / 2);

    // bunks — west wall
    for (let i = 0; i < 2; i++) {
      const z = -4 + i * 3.2;
      this.box(1.0, 0.12, 2.2, this.mats.metalDark, -17.1, 0.42, z, 0, true);
      this.box(0.95, 0.22, 2.0, new THREE.MeshStandardMaterial({ color: 0x4a4236, roughness: 0.95 }), -17.1, 0.6, z, 0, true);
      this.box(0.95, 0.22, 2.0, new THREE.MeshStandardMaterial({ color: 0x3c3a33, roughness: 0.95 }), -17.1, 1.45, z, 0, true);
      this.box(1.0, 0.1, 2.1, this.mats.metalDark, -17.1, 1.25, z, 0, true);
      this.box(0.6, 0.14, 0.4, this.mats.paper, -17.1, 1.63, z - 0.7, 0, false);
      this.propCollider(-17.1, z, 0.55, 1.15, 1.7, 'bunk');
    }
    // private bed — sleep point
    this.box(1.1, 0.3, 2.1, this.mats.metalDark, -16.6, 0.25, 5.4, 0, true);
    this.box(1.0, 0.24, 1.95, new THREE.MeshStandardMaterial({ color: 0x4d4a3d, roughness: 0.96 }), -16.6, 0.5, 5.4, 0, true);
    this.box(0.55, 0.12, 0.4, this.mats.paper, -16.6, 0.66, 4.6, 0, false);
    this.propCollider(-16.6, 5.4, 0.55, 1.05, 0.6, 'bed');
    const bedSpec: InteractSpec = {
      id: 'bed:shelter',
      kind: 'bed',
      mesh: this.group,
      label: 'Sleep until next night',
      sub: 'Advances the campaign',
      pos: new THREE.Vector3(-15.6, 0.6, 5.4),
      radius: 2.6,
      enabled: true
    };
    const bedHit = this.box(1.8, 1.2, 2.6, new THREE.MeshBasicMaterial({ visible: false }), -16.2, 0.6, 5.4, 0, false, false);
    bedSpec.mesh = bedHit;
    bedSpec.onUse = () => this.hooks.sleepNight();
    this.register(bedSpec);

    // lockers — north wall
    this.propLocker(-9.2, -7.3, 0);
    this.propLocker(-8.1, -7.3, 0, { item: 'battery', count: 1 }, 'loot:shelter-locker');

    // central table + note + battery
    this.propDesk(-11.5, -1.6, 0.1, 2.0);
    this.propChair(-11.5, -0.8, Math.PI);
    this.propMonitor(-11.9, 1.18, -1.75, Math.PI, 0.6, 0.4);

    const doc1 = this.makeNote('doc:DOC_01', 'DOC_01', -11.0, 0.82, -1.5, 'Read medical log');
    doc1.onUse = () => this.hooks.openDoc('DOC_01');

    // radio console
    this.propRadio(-12.6, -6.9, 0);

    // save terminal
    this.propTerminal(-6.9, 6.4, Math.PI / 2, 1.4);
    const saveSpec: InteractSpec = {
      id: 'terminal:save',
      kind: 'save',
      mesh: this.group,
      label: 'Save facility state',
      sub: 'Checkpoint',
      pos: new THREE.Vector3(-6.9, 1, 6.4),
      radius: 2.4,
      enabled: true
    };
    const saveHit = this.box(1.8, 1.6, 1.4, new THREE.MeshBasicMaterial({ visible: false }), -6.9, 1.0, 6.4, 0, false, false);
    saveSpec.mesh = saveHit;
    saveSpec.onUse = () => this.hooks.saveCheckpoint();
    this.register(saveSpec);

    // battery pickup + crates
    const batSpec = this.makeItemPickup('pickup:shelter-battery', 'battery', 1, -11.9, 0.84, -1.85);
    void batSpec;
    this.propCrate(-13.4, 8.2, 0.9, 0.3);
    this.propCrate(-11.9, 8.5, 0.8, -0.2);
    this.propBarrel(-6.9, -3.4);
    this.propCrate(-7.4, 8.7, 0.7, 0.1);
  }

  private buildMedical(): void {
    this.addLamp(-2, 5.5, 'medical', 0xd6ecff, 23, 15, { flicker: true });
    this.addLamp(6, 5.5, 'medical', 0xd6ecff, 19, 14);
    this.addLamp(2, 12, 'medical', 0xbcd8e8, 13, 12, { flicker: true });
    this.plane(3.2, 0.5, this.mats.sign('MEDICAL RESEARCH WING', '#bfe4ff'), 2, 3.0, 14.7, 0, Math.PI);

    for (let i = 0; i < 3; i++) {
      const x = -3 + i * 3.2;
      this.propGurney(x, 7.0, 0);
      this.propUV(x + 0.8, 7.4);
      this.propMonitor(x, 1.55, 9.0, 0, 0.55, 0.4);
    }
    // privacy curtains on a ceiling rail
    const rail = this.cyl(0.035, 0.035, 10.2, this.mats.metal, -0.5, 2.78, 8.7, 8);
    rail.rotation.z = Math.PI / 2;
    const curtainMat = new THREE.MeshStandardMaterial({ color: 0x8da8a1, roughness: 0.95, metalness: 0, transparent: true, opacity: 0.36, side: THREE.DoubleSide });
    for (const x of [-1.4, 1.8, 5.0]) {
      const geo = new THREE.PlaneGeometry(1.05, 2.0, 1, 4);
      this.disposables.push(geo);
      const curtain = new THREE.Mesh(geo, curtainMat);
      curtain.position.set(x, 1.72, 8.7);
      curtain.rotation.y = 0.06;
      this.group.add(curtain);
    }
    // oxygen cylinders and tray stands
    for (let i = 0; i < 3; i++) {
      const x = -3 + i * 3.2;
      this.cyl(0.16, 0.16, 1.2, this.mats.metal, x + 1.1, 0.6, 8.4, 10);
      this.cyl(0.17, 0.17, 0.12, this.mats.glowGreen, x + 1.1, 1.22, 8.4, 10);
      this.box(0.55, 0.05, 0.4, this.mats.metal, x + 0.7, 1.0, 8.9, 0, false);
      this.cyl(0.02, 0.02, 0.9, this.mats.trim, x + 0.7, 0.5, 8.9, 6);
    }
    // wall notices and cabinet labels
    this.plane(1.6, 0.34, this.mats.sign('QUARANTINE / TRIAL 7', '#ffb347', 512, 100), -4.0, 2.2, 3.2, 0, Math.PI);
    this.plane(1.2, 0.28, this.mats.sign('BIOHAZARD', '#ff5a4a', 512, 100), 7.2, 2.2, 3.2, 0, Math.PI);
    this.plane(1.2, 0.3, this.mats.sign('SUPPLY', '#cfe9ff', 512, 100), 3.0, 1.4, 14.55, 0, Math.PI);

    // surgery lamp
    this.cyl(0.05, 0.05, 1.0, this.mats.trim, 0.2, 2.9, 7.0, 8);
    const surgery = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.12, 20), this.mats.glowCyan);
    surgery.position.set(0.2, 2.4, 7.0);
    this.group.add(surgery);
    this.addLamp(0.2, 7.0, 'medical', 0xcfeaff, 9, 7, { y: 2.2 });

    // cabinets south wall
    for (let i = 0; i < 4; i++) {
      const x = -4.8 + i * 2.6;
      this.box(1.5, 1.9, 0.55, this.mats.metal, x, 0.95, 14.3, 0, true);
      this.box(1.4, 1.7, 0.03, this.mats.metalDark, x, 1.0, 14.58, 0, false);
      this.box(0.05, 0.3, 0.04, this.mats.trim, x + 0.45, 1.05, 14.61, 0, false, false);
      this.propCollider(x, 14.3, 0.75, 0.3, 1.9, 'cabinet');
    }
    // keycard A in the first cabinet
    const keySpec = this.makeItemPickup('pickup:keycardA', 'keycardA', 1, -4.8, 1.15, 14.0, 'KEYCARD A');
    keySpec.data = { item: 'keycardA' };
    this.makeItemPickup('pickup:filter1', 'filter', 1, -2.2, 1.15, 14.0, 'OXYGEN FILTER');

    // desk with documents
    this.propDesk(8.2, 11.8, -0.2, 1.6);
    this.propChair(8.0, 12.6, Math.PI);
    this.propMonitor(8.4, 1.2, 11.9, Math.PI + 0.2, 0.6, 0.4);
    this.makeNote('doc:DOC_02', 'DOC_02', 7.9, 0.83, 11.6, 'Read research memo').onUse = () => this.hooks.openDoc('DOC_02');

    // medkit pickup
    this.makeItemPickup('pickup:medkit', 'medkit', 1, 4.4, 0.9, 7.2);
    this.makeItemPickup('pickup:medkit2', 'medkit', 1, -4.4, 1.95, 14.1);

    // sink
    this.box(1.2, 0.9, 0.7, this.mats.metalDark, -4.8, 0.45, 4.6, 0, true);
    this.box(1.0, 0.06, 0.4, this.mats.metal, -4.8, 0.92, 4.6, 0, false);
    // blood decal
    const blood = new THREE.CircleGeometry(0.9, 16);
    this.disposables.push(blood);
    const bm = new THREE.Mesh(blood, this.mats.blood);
    bm.rotation.x = -Math.PI / 2;
    bm.position.set(3.5, 0.015, 10.5);
    bm.scale.set(1.4, 0.8, 1);
    this.group.add(bm);
  }

  private buildSecurity(): void {
    this.addLamp(17, -6.5, 'security', 0x7fb8ff, 17, 13);
    this.addLamp(23, -14, 'security', 0x7fb8ff, 21, 14, { flicker: true });
    this.addLamp(17, -14, 'security', 0x5f9fe0, 13, 12);
    this.plane(3.4, 0.55, this.mats.sign('SECURITY OPERATIONS', '#9ccfff'), 20, 3.0, -16.7, 0, 0);

    // monitor wall
    this.box(10.2, 2.5, 0.14, this.mats.black, 20, 2.0, -16.75, 0, false);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 6; c++) {
        this.propMonitor(15.4 + c * 1.7, 0.9 + r * 0.72, -16.6, 0, 1.45, 0.58);
      }
    }
    // desks
    this.propDesk(17, -12.5, Math.PI, 2.2);
    this.propDesk(21.5, -12.5, Math.PI, 2.2);
    this.propChair(17, -11.6, 0);
    this.propChair(21.5, -11.6, 0);
    this.propChair(23.5, -12.2, 0.4);

    // security terminal
    this.propTerminal(19.6, -13.3, Math.PI, 1.8);
    const secSpec: InteractSpec = {
      id: 'terminal:security',
      kind: 'terminal',
      mesh: this.group,
      label: 'Access security terminal',
      sub: 'CAMERA / DOOR CONTROL',
      pos: new THREE.Vector3(19.6, 1, -13.3),
      radius: 2.5,
      enabled: true
    };
    const secHit = this.box(2.2, 1.6, 1.4, new THREE.MeshBasicMaterial({ visible: false }), 19.6, 1, -13.3, 0, false, false);
    secSpec.mesh = secHit;
    secSpec.onUse = () => this.hooks.openTerminal('security');
    this.register(secSpec);

    this.makeNote('doc:DOC_03', 'DOC_03', 22.0, 0.83, -12.4, 'Read security directive').onUse = () => this.hooks.openDoc('DOC_03');
    this.makeItemPickup('pickup:security-battery', 'battery', 1, 16.4, 1.2, -14.9);

    // lockers with keycard B
    this.propLocker(25.6, -7.2, -Math.PI / 2, { item: 'keycardB', count: 1 }, 'loot:security-keycard');
    this.propLocker(25.6, -8.3, -Math.PI / 2, { item: 'medkit', count: 1 }, 'loot:security-medkit');
    // server rack
    this.propServer(15.2, -16.2, 0.2);
    this.propCrate(24.8, -15.6, 0.8, 0.2);

    // camera inside security
    this.propCamera('CAM_04', 15.2, -15.4, 3.0, Math.PI / 2, 'security');
  }

  private buildBio(): void {
    this.addLamp(18, 9, 'bio', 0x9dffc6, 21, 15);
    this.addLamp(24, 13, 'bio', 0x9dffc6, 17, 14, { flicker: true });
    this.plane(3.0, 0.5, this.mats.sign('BIOLOGICAL RESEARCH', '#9dffc6'), 20, 3.0, 16.7, 0, Math.PI);

    // specimen tanks
    this.propTank(16.6, 7.4);
    this.propTank(20.0, 7.4);
    this.propTank(23.4, 7.4);
    this.plane(7.6, 1.2, this.mats.sign('CONTAINMENT BAY 04', '#9dffc6', 512, 128), 20, 2.9, 3.4, 0, 0);
    // lab tables
    this.propDesk(17.8, 12.4, 0.1, 2.6);
    this.propDesk(23.6, 12.4, -0.1, 2.6);
    this.propMonitor(17.4, 1.2, 12.6, Math.PI, 0.6, 0.4);
    this.makeNote('doc:DOC_04', 'DOC_04', 17.8, 0.83, 12.0, 'Read lab report').onUse = () => this.hooks.openDoc('DOC_04');
    this.makeNote('doc:DOC_05', 'DOC_05', 23.9, 0.83, 12.0, 'Read specimen file').onUse = () => this.hooks.openDoc('DOC_05');

    // recording
    const rec = this.makeRecording('rec:REC_01', 'REC_01', 26.6, 0.95, 5.2);
    rec.onUse = () => this.hooks.openRecording('REC_01');

    // containment cells
    for (let i = 0; i < 3; i++) {
      const z = 9 + i * 2.5;
      this.box(0.12, 2.8, 2.2, this.mats.glass, 27.6, 1.4, z, 0, false);
      this.box(0.2, 2.9, 0.15, this.mats.metalDark, 27.6, 1.45, z - 1.2, 0, true);
      this.box(0.2, 2.9, 0.15, this.mats.metalDark, 27.6, 1.45, z + 1.2, 0, true);
      this.box(0.6, 0.08, 1.8, this.mats.metalDark, 27.6, 0.04, z, 0, false);
      this.propCollider(27.6, z, 0.15, 1.2, 2.8, 'cell');
    }
    // breach door at south wall
    this.box(2.2, 2.4, 0.2, this.mats.hazard, 20, 1.2, 16.8, 0, true);
    this.plane(1.8, 0.35, this.mats.sign('SEALED — BREACH PROTOCOL', '#ff5a4a', 512, 100), 20, 2.65, 16.75, 0, Math.PI);
    const breachHit = this.box(2.4, 2.6, 0.5, new THREE.MeshBasicMaterial({ visible: false }), 20, 1.3, 16.7, 0, false, false);
    const breachSpec: InteractSpec = {
      id: 'breach:bio',
      kind: 'breach',
      mesh: breachHit,
      label: 'Inspect blast door',
      pos: new THREE.Vector3(20, 1.3, 16.6),
      radius: 2.6,
      enabled: true
    };
    breachSpec.onUse = () => {
      this.hooks.message('The blast door is welded shut from the inside. Something scratched the other side.', 'warn');
      this.hooks.setObjectiveEvent('use', 'breach:bio');
    };
    this.register(breachSpec);

    this.propBarrel(15.0, 15.4);
    this.propCamera('CAM_05', 27.6, 5.4, 3.0, -Math.PI / 2, 'bio');
  }

  private buildPower(): void {
    this.addLamp(34, -6, 'power', 0xffb26a, 15, 13);
    this.addLamp(42, -13, 'power', 0xffb26a, 21, 15, { flicker: true });
    this.addLamp(47, -6, 'power', 0xffc98a, 15, 13);
    this.plane(3.6, 0.55, this.mats.sign('POWER PLANT — B1', '#ffc98a'), 40, 3.05, -16.7, 0, 0);

    this.propGenerator(34.5, -13.2);
    this.propGenerator(39.0, -13.2);
    this.propReactor(45.5, -13.5);

    // breaker panel
    this.box(1.6, 1.2, 0.3, this.mats.metalDark, 49.6, 1.6, -8, 0, true);
    this.box(1.4, 0.9, 0.06, this.mats.black, 49.35, 1.6, -8);
    for (let i = 0; i < 6; i++) {
      const sw = this.box(0.12, 0.14, 0.06, i < 3 ? this.mats.glowAmber : this.mats.glowRed, 49.28, 1.85 - Math.floor(i / 3) * 0.3, -8.4 + (i % 3) * 0.32, 0, false, false);
      void sw;
    }
    const panelHit = this.box(1.8, 1.4, 0.6, new THREE.MeshBasicMaterial({ visible: false }), 49.3, 1.6, -8, 0, false, false);
    const panelSpec: InteractSpec = {
      id: 'panel:power',
      kind: 'panel',
      mesh: panelHit,
      label: 'Open power distribution',
      sub: 'ROUTE ELECTRICITY',
      pos: new THREE.Vector3(49.0, 1.6, -8),
      radius: 2.6,
      enabled: true
    };
    panelSpec.onUse = () => this.hooks.openPowerPanel();
    this.register(panelSpec);

    // generator fuel hatch
    const genHit = this.box(3.0, 2.2, 1.6, new THREE.MeshBasicMaterial({ visible: false }), 36.7, 1.1, -13.2, 0, false, false);
    const genSpec: InteractSpec = {
      id: 'generator:main',
      kind: 'generator',
      mesh: genHit,
      label: 'Refuel generator',
      sub: 'Requires fuel canister',
      pos: new THREE.Vector3(36.7, 1.2, -12.3),
      radius: 3.0,
      enabled: true
    };
    genSpec.onUse = () => {
      if (this.hooks.hasItem('fuel')) {
        this.hooks.consumeItem('fuel', 1);
        this.hooks.addFuel(30);
        this.hooks.message('Generator refuelled. +30 fuel.', 'info');
        audio.powerOn();
        this.hooks.setObjectiveEvent('use', 'generator:main');
      } else {
        this.hooks.message('Generator dry. Find a fuel canister.', 'warn');
        audio.denied();
      }
    };
    this.register(genSpec);

    this.makeItemPickup('pickup:fuel1', 'fuel', 1, 32.6, 0.5, -15.6);
    this.makeItemPickup('pickup:fuel2', 'fuel', 1, 44.0, 0.5, -5.4);
    this.makeNote('doc:DOC_06', 'DOC_06', 41.5, 0.83, -6.2, 'Read power log').onUse = () => this.hooks.openDoc('DOC_06');
    this.propPipes(31, -16.2, 48, -16.2, [2.4, 2.65], 0.12);
    this.propPipes(31, -4.0, 48, -4.0, [2.2], 0.1);
    this.propCrate(47.0, -15.0, 1.0, 0.3);
    this.propBarrel(32.0, -5.4);
    this.propDesk(41.5, -6.2, 0, 1.8);
    this.propCamera('CAM_06', 31.0, -15.4, 3.0, Math.PI / 2, 'power');
  }

  private buildMaintenance(): void {
    this.addLamp(28, -8, 'maintenance', 0xffa45a, 5, 7, { alwaysOn: true, flicker: true });
    this.addLamp(28, -14, 'maintenance', 0xffa45a, 4, 6, { alwaysOn: true });
    this.propPipes(26.4, -16, 26.4, -4, [1.2, 1.5, 2.7], 0.11);
    this.propPipes(29.6, -16, 29.6, -4, [1.8, 2.5], 0.08);
    // valve wheels
    for (const z of [-6.5, -10.2, -14.5]) {
      const wheelGeo = new THREE.TorusGeometry(0.32, 0.05, 8, 20);
      this.disposables.push(wheelGeo);
      const wheel = new THREE.Mesh(wheelGeo, this.mats.rust);
      wheel.position.set(26.55, 1.5, z);
      wheel.rotation.y = Math.PI / 2;
      this.group.add(wheel);
      this.cyl(0.06, 0.06, 0.3, this.mats.pipe, 26.45, 1.5, z, 8).rotation.z = Math.PI / 2;
    }
    this.makeItemPickup('pickup:fuel3', 'fuel', 1, 27.2, 0.5, -15.2);
    this.makeItemPickup('pickup:decoy1', 'decoy', 2, 29.0, 0.4, -5.2);
    this.makeItemPickup('pickup:filter2', 'filter', 1, 29.2, 0.4, -13.0, 'OXYGEN FILTER');
    this.propCrate(27.2, -3.9, 0.6, 0.4);
    // ladder
    for (let i = 0; i < 7; i++) {
      this.box(0.7, 0.05, 0.05, this.mats.metal, 27.0, 0.35 + i * 0.42, -16.6, 0, false);
    }
    this.box(0.05, 3.2, 0.05, this.mats.metal, 26.7, 1.6, -16.6);
    this.box(0.05, 3.2, 0.05, this.mats.metal, 27.3, 1.6, -16.6);
  }

  private buildDeep(): void {
    this.addLamp(34, 6.5, 'deep', 0xff4a3a, 11, 12, { alwaysOn: true });
    this.addLamp(43, 6.5, 'deep', 0xff4a3a, 13, 13, { alwaysOn: true, flicker: true });
    this.addLamp(40, 16, 'deep', 0xff6a5a, 15, 14);
    this.plane(4.2, 0.6, this.mats.sign('DEEP LEVEL — CLASSIFIED', '#ff5a4a'), 40, 3.1, 3.6, 0, Math.PI);

    this.propCore(39.5, 10.5);
    this.propElevator(49.5, 8.5, -Math.PI / 2);

    // server rows
    for (let i = 0; i < 4; i++) {
      this.propServer(32.8 + i * 4.5, 18.2, Math.PI);
    }
    for (let i = 0; i < 3; i++) {
      this.propServer(31.0, 12.5 + i * 2.2, Math.PI / 2);
    }
    // desks
    this.propDesk(34.0, 5.5, 0.2, 2.0);
    this.propChair(34.2, 6.4, Math.PI);
    this.makeNote('doc:DOC_07', 'DOC_07', 33.8, 0.83, 5.2, 'Read elevator manifest').onUse = () => this.hooks.openDoc('DOC_07');

    const recDesk = this.propDesk(43.8, 11.6, -0.2, 1.6);
    void recDesk;
    const rec = this.makeRecording('rec:REC_02', 'REC_02', 45.0, 0.95, 16.0);
    rec.onUse = () => this.hooks.openRecording('REC_02');
    this.makeNote('doc:DOC_08', 'DOC_08', 43.6, 0.83, 11.4, 'Read core log').onUse = () => this.hooks.openDoc('DOC_08');

    // hazard floor lines
    this.box(1.6, 0.02, 14, this.mats.hazard, 40.6, 0.02, 10.5, 0, false, false);
    this.box(18, 0.02, 0.16, this.mats.hazard, 40, 0.02, 4.4, 0, false, false);
    this.propBarrel(31.8, 4.6);
    this.propCrate(47.4, 17.2, 0.8, 0.1);
  }

  private buildHidden(): void {
    this.addLamp(-12, 13, 'hidden', 0xff6a5a, 4, 7, { alwaysOn: true, flicker: true });
    // observation window / screen wall
    this.box(9.0, 2.4, 0.12, this.mats.black, -12, 1.7, 15.75, 0, false);
    for (let i = 0; i < 3; i++) {
      this.propMonitor(-15.0 + i * 3.0, 1.6, 15.65, Math.PI, 1.8, 1.0);
    }
    this.propDesk(-12, 12.4, 0, 2.2);
    this.propChair(-12, 13.2, Math.PI);
    this.propMonitor(-12, 1.2, 12.3, Math.PI, 0.8, 0.5);
    this.makeNote('doc:DOC_09', 'DOC_09', -12.8, 0.83, 12.1, 'Read black file').onUse = () => this.hooks.openDoc('DOC_09');
    this.makeNote('doc:DOC_10', 'DOC_10', -11.2, 0.83, 12.1, 'Read subject file').onUse = () => this.hooks.openDoc('DOC_10');

    // keycard C lockbox
    this.box(0.6, 0.4, 0.45, this.mats.metalDark, -16.4, 0.9, 13.6, 0, true);
    this.box(0.55, 0.34, 0.02, this.mats.hazard, -16.4, 0.9, 13.83, 0, false);
    const lockSpec = this.makeItemPickup('pickup:keycardC', 'keycardC', 1, -16.4, 1.15, 13.6, 'KEYCARD C');
    lockSpec.label = 'Open black lockbox';
    this.propCrate(-7.0, 15.2, 0.8, 0.1);
    this.plane(2.4, 0.4, this.mats.sign('OBSERVATION — SUBLEVEL 0', '#ff6a5a', 512, 100), -12, 2.9, 15.5, 0, Math.PI);
  }

  /* ---------- interactive object factories ---------- */

  private makeNote(id: string, docId: string, x: number, y: number, z: number, label = 'Read document'): InteractSpec {
    const g = new THREE.Group();
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.44), this.mats.paper);
    paper.rotation.x = -Math.PI / 2;
    paper.rotation.z = Math.random() * 0.5 - 0.25;
    paper.position.y = 0.01;
    g.add(paper);
    const pencil = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.25, 6), this.mats.trim);
    pencil.rotation.z = Math.PI / 2;
    pencil.rotation.y = 0.4;
    pencil.position.set(0.24, 0.02, 0.1);
    g.add(pencil);
    g.position.set(x, y, z);
    this.group.add(g);
    const pos = new THREE.Vector3(x, y + 0.2, z);
    const spec: InteractSpec = {
      id,
      kind: 'document',
      mesh: g,
      label,
      sub: 'DOCUMENT',
      pos,
      radius: 2.0,
      enabled: true,
      data: { docId }
    };
    spec.onUse = () => this.hooks.openDoc(docId);
    this.register(spec);
    return spec;
  }

  private makeRecording(id: string, recId: string, x: number, y: number, z: number): InteractSpec {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.2), this.mats.metalDark);
    const btn1 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.03), this.mats.glowRed);
    btn1.position.set(-0.08, 0.05, 0);
    const btn2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.03), this.mats.glowCyan);
    btn2.position.set(0, 0.05, 0);
    g.add(body, btn1, btn2);
    g.position.set(x, y, z);
    this.group.add(g);
    const pos = new THREE.Vector3(x, y + 0.1, z);
    const spec: InteractSpec = {
      id,
      kind: 'recording',
      mesh: g,
      label: 'Play audio recording',
      sub: 'TAPE',
      pos,
      radius: 2.0,
      enabled: true,
      data: { recId }
    };
    spec.onUse = () => this.hooks.openRecording(recId);
    this.register(spec);
    return spec;
  }

  private makeItemPickup(id: string, item: ItemId, count: number, x: number, y: number, z: number, label?: string): InteractSpec {
    const g = new THREE.Group();
    if (item === 'battery') {
      const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 10), this.mats.glowAmber);
      cell.position.y = 0.11;
      g.add(cell);
    } else if (item === 'medkit') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.24), new THREE.MeshStandardMaterial({ color: 0xd8d4c8, roughness: 0.7 }));
      box.position.y = 0.08;
      g.add(box);
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.16), this.mats.glowRed);
      crossV.position.y = 0.17;
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.04), this.mats.glowRed);
      crossH.position.y = 0.17;
      g.add(crossV, crossH);
    } else if (item === 'fuel') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 0.2), new THREE.MeshStandardMaterial({ color: 0x8a3a1a, roughness: 0.7, metalness: 0.3 }));
      box.position.y = 0.21;
      g.add(box);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 8), this.mats.metalDark);
      cap.position.set(0.08, 0.44, 0);
      g.add(cap);
    } else if (item === 'keycardA' || item === 'keycardB' || item === 'keycardC') {
      const card = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.015, 0.16), new THREE.MeshStandardMaterial({ color: 0xcfe9ff, emissive: 0x3fa8d8, emissiveIntensity: 0.8, metalness: 0.4, roughness: 0.4 }));
      card.position.y = 0.02;
      card.rotation.y = 0.4;
      g.add(card);
    } else if (item === 'decoy') {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), this.mats.metalDark);
      ball.position.y = 0.1;
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.03), this.mats.glowCyan);
      led.position.y = 0.19;
      g.add(ball, led);
    } else {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.25), this.mats.rust);
      box.position.y = 0.1;
      g.add(box);
    }
    g.position.set(x, y, z);
    this.group.add(g);
    const pos = new THREE.Vector3(x, y + 0.2, z);
    const spec: InteractSpec = {
      id,
      kind: 'pickup',
      mesh: g,
      label: label ?? `Take ${item === 'keycardA' ? 'keycard A' : item === 'keycardB' ? 'keycard B' : item === 'keycardC' ? 'keycard C' : item}`,
      sub: 'ITEM',
      pos,
      radius: 2.0,
      enabled: true,
      data: { item, count }
    };
    spec.onUse = () => {
      if (!spec.enabled) return;
      if (this.hooks.pickupItem(item, count)) {
        this.removeInteractable(id);
        this.hooks.setObjectiveEvent('collect', item);
      }
    };
    this.register(spec);
    return spec;
  }

  /* ---------- dust ---------- */

  private buildDust(): void {
    const n = 900;
    const geo = new THREE.BufferGeometry();
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = -18 + Math.random() * 68;
      arr[i * 3 + 1] = 0.2 + Math.random() * 3.0;
      arr[i * 3 + 2] = -17 + Math.random() * 36;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    this.disposables.push(geo);
    const mat = new THREE.PointsMaterial({ color: 0xa8c4cc, size: 0.022, transparent: true, opacity: 0.35, depthWrite: false, sizeAttenuation: true });
    this.dust = new THREE.Points(geo, mat);
    this.dustBase = arr.slice();
    this.group.add(this.dust);
  }

  /* ---------- runtime ---------- */

  /** Briefly destabilises the work lights in one sector (used by ambient electrical events). */
  triggerFlicker(sector: SectorId, duration = 0.9): void {
    this.flickerSector = sector;
    this.flickerTime = duration;
  }

  update(dt: number, playerPos: THREE.Vector3): void {
    this.time += dt;
    // doors
    for (const door of this.doors.values()) {
      const diff = door.targetAngle - door.angle;
      if (Math.abs(diff) > 0.001) {
        door.angle += diff * Math.min(1, dt * 5.5);
        door.pivot.rotation.y = door.angle;
        if (!door.creakPlayed && Math.abs(door.angle) > 0.32) {
          door.creakPlayed = true;
          audio.doorCreak();
        }
      }
      if (door.open) {
        const d = Math.hypot(playerPos.x - door.pivot.position.x, playerPos.z - door.pivot.position.z);
        if (d > 7 && !door.countedOpen) {
          door.countedOpen = true;
          this.hooks.addMemory('doorsLeftOpen');
        }
        if (d < 3.5) door.countedOpen = false;
      } else {
        door.countedOpen = false;
      }
      const mat = door.statusLight.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 1.6 + Math.sin(this.time * 4 + door.pivot.position.x) * 0.6;
    }
    // lamps flicker
    for (const lamp of this.lamps) {
      if (!lamp.flicker) continue;
      const powered = this.powerPreview || lamp.alwaysOn || this.powered.has(lamp.sector);
      if (!powered && !lamp.alwaysOn) continue;
      const t = this.time * 11 + lamp.phase;
      let factor = 0.86 + Math.sin(t) * 0.1 + Math.sin(t * 3.7) * 0.04;
      if (Math.sin(t * 0.7) > 0.993) factor *= 0.25;
      if (Math.sin(t * 1.9 + 2) > 0.999) factor *= 0.1;
      if (this.flickerTime > 0 && this.flickerSector === lamp.sector) {
        factor *= Math.sin(this.time * 74 + lamp.phase) > 0 ? 0.18 : 1;
      }
      lamp.light.intensity = (powered ? lamp.onIntensity : lamp.offIntensity) * factor;
    }
    if (this.flickerTime > 0) this.flickerTime = Math.max(0, this.flickerTime - dt);
    // camera sweep visual
    for (const cam of this.cameras.values()) {
      if (!cam.broken) cam.group.rotation.y = cam.yaw + Math.sin(this.time * 0.35 + cam.pos.x) * 0.5;
    }
    // core ring
    if (this.coreRing) this.coreRing.rotation.z = this.time * 0.4;
    // dust drift
    if (this.dust && this.dustBase) {
      const attr = this.dust.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] = this.dustBase[i] + Math.sin(this.time * 0.13 + i * 0.7) * 0.4;
        arr[i + 1] = this.dustBase[i + 1] + Math.sin(this.time * 0.21 + i * 1.3) * 0.22;
      }
      attr.needsUpdate = true;
    }
  }

  dispose(): void {
    this.scene.remove(this.group);
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry?.dispose();
      }
    });
    for (const geo of this.disposables) geo.dispose();
    this.mats.dispose();
    this.interactables.clear();
    this.doors.clear();
    this.cameras.clear();
    this.lamps = [];
    this.colliders = [];
  }
}
