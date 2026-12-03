import * as THREE from 'three';
import type { SectorId } from '../types';
import { FLOOR_ROUGHNESS_DATA } from '../data/textureBank';

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function grain(ctx: CanvasRenderingContext2D, size: number, amount: number, rand: () => number): void {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * amount;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

function stains(ctx: CanvasRenderingContext2D, size: number, count: number, rand: () => number, dark = true): void {
  for (let i = 0; i < count; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 8 + rand() * 46;
    const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    const a = 0.04 + rand() * 0.1;
    g.addColorStop(0, dark ? `rgba(10,9,7,${a})` : `rgba(210,200,180,${a})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function cracks(ctx: CanvasRenderingContext2D, size: number, count: number, rand: () => number): void {
  ctx.strokeStyle = 'rgba(12,12,12,0.32)';
  for (let i = 0; i < count; i++) {
    let x = rand() * size;
    let y = rand() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    const segs = 3 + Math.floor(rand() * 6);
    for (let s = 0; s < segs; s++) {
      x += (rand() - 0.5) * 26;
      y += (rand() - 0.2) * 22;
      ctx.lineTo(x, y);
    }
    ctx.lineWidth = 0.4 + rand() * 0.8;
    ctx.stroke();
  }
}

function toTexture(c: HTMLCanvasElement, rx = 1, ry = 1): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function concreteCanvas(seed: number, base = '#5a5c56', size = 256): HTMLCanvasElement {
  const rand = seeded(seed);
  const [c, ctx] = canvas(size);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  const seam = size / 4;
  ctx.strokeStyle = 'rgba(0,0,0,0.2)';
  ctx.lineWidth = Math.max(2, size / 150);
  for (let y = seam; y < size; y += seam) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }
  for (let x = 0; x < size; x += size / 2) {
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  }
  stains(ctx, size, 32, rand, true);
  stains(ctx, size, 10, rand, false);
  cracks(ctx, size, 8, rand);
  grain(ctx, size, 26, rand);
  // bolt holes
  for (let i = 0; i < 18; i++) {
    const x = size * 0.08 + rand() * size * 0.84;
    const y = size * 0.08 + rand() * size * 0.84;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2, size / 100), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.stroke();
  }
  return c;
}

function floorCanvas(seed: number, base: string, tile: string, size = 256): HTMLCanvasElement {
  const rand = seeded(seed);
  const [c, ctx] = canvas(size);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  const s = size / 4;
  const gap = Math.max(2, size / 128);
  for (let y = 0; y < size; y += s) {
    for (let x = 0; x < size; x += s) {
      const v = 0.88 + rand() * 0.2;
      const col = new THREE.Color(tile).multiplyScalar(v);
      ctx.fillStyle = `#${col.getHexString()}`;
      ctx.fillRect(x + gap, y + gap, s - gap * 2, s - gap * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = Math.max(1, size / 512);
      ctx.strokeRect(x + gap + 1, y + gap + 1, s - gap * 2 - 2, s - gap * 2 - 2);
      ctx.strokeStyle = 'rgba(0,0,0,0.3)';
      ctx.strokeRect(x + gap - 1, y + gap - 1, s - gap * 2 + 2, s - gap * 2 + 2);
    }
  }
  stains(ctx, size, 24, rand, true);
  grain(ctx, size, 20, rand);
  for (let i = 0; i < 28; i++) {
    ctx.strokeStyle = `rgba(10,10,10,${0.05 + rand() * 0.1})`;
    ctx.lineWidth = 0.6 + rand() * (size / 256);
    const x = rand() * size;
    const y = rand() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (20 + rand() * 40) * (size / 256), y + (rand() - 0.5) * 10);
    ctx.stroke();
  }
  return c;
}

function metalCanvas(seed: number, base = '#4a4f52', rusty = false, size = 256): HTMLCanvasElement {
  const rand = seeded(seed);
  const [c, ctx] = canvas(size);
  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0, base);
  grad.addColorStop(0.5, '#5c6265');
  grad.addColorStop(1, base);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    ctx.strokeStyle = `rgba(${rand() > 0.5 ? '255,255,255' : '0,0,0'},${0.012 + rand() * 0.045})`;
    ctx.lineWidth = 0.5 + rand() * (size / 256);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (rand() - 0.5) * 5, size);
    ctx.stroke();
  }
  const edge = size * 0.015;
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = Math.max(2, size / 120);
  ctx.strokeRect(edge, edge, size - edge * 2, size - edge * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = Math.max(1, size / 256);
  ctx.strokeRect(edge * 2, edge * 2, size - edge * 4, size - edge * 4);
  // rivets
  const rivetCount = 8;
  for (let i = 0; i < rivetCount; i++) {
    const x = edge * 2.2 + (i % 2) * (size - edge * 4.4);
    const y = edge * 2.2 + (i / rivetCount) * (size - edge * 4.4);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2, size / 120), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath();
    ctx.arc(x - 1, y - 1, Math.max(1, size / 240), 0, Math.PI * 2);
    ctx.fill();
  }
  if (rusty) {
    for (let i = 0; i < 70; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = (3 + rand() * 24) * (size / 256);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(120,62,26,${0.35 + rand() * 0.4})`);
      g.addColorStop(0.6, `rgba(85,45,20,${0.18})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }
  grain(ctx, size, 16, rand);
  return c;
}

function hazardCanvas(): HTMLCanvasElement {
  const [c, ctx] = canvas(128);
  ctx.fillStyle = '#c79a32';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#141311';
  ctx.lineWidth = 22;
  for (let i = -128; i < 256; i += 44) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
  }
  const rand = seeded(9);
  stains(ctx, 128, 8, rand, true);
  grain(ctx, 128, 20, rand);
  return c;
}

function screenCanvas(): HTMLCanvasElement {
  const [c, ctx] = canvas(256);
  const rand = seeded(31);
  ctx.fillStyle = '#05100f';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(90,255,190,0.08)';
  ctx.lineWidth = 1;
  for (let y = 0; y < 256; y += 8) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(110,255,200,${0.1 + rand() * 0.5})`;
    const w = 10 + rand() * 70;
    ctx.fillRect(10 + rand() * 170, 12 + rand() * 220, w, 2 + rand() * 2);
  }
  ctx.fillStyle = 'rgba(110,255,200,0.45)';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('HALCYON', 14, 30);
  ctx.font = '11px monospace';
  ctx.fillStyle = 'rgba(110,255,200,0.3)';
  ctx.fillText('SYS: OFFLINE', 14, 48);
  return c;
}

function grateCanvas(): HTMLCanvasElement {
  const [c, ctx] = canvas(128);
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(40,44,44,0.9)';
  for (let x = 0; x < 128; x += 16) ctx.fillRect(x, 0, 8, 128);
  for (let y = 0; y < 128; y += 16) ctx.fillRect(0, y, 128, 8);
  return c;
}

export class Materials {
  concrete: THREE.MeshStandardMaterial;
  concreteDark: THREE.MeshStandardMaterial;
  floorDefault: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  metalDark: THREE.MeshStandardMaterial;
  rust: THREE.MeshStandardMaterial;
  hazard: THREE.MeshStandardMaterial;
  ceiling: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  pipe: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  paper: THREE.MeshStandardMaterial;
  screen: THREE.MeshBasicMaterial;
  glowCyan: THREE.MeshStandardMaterial;
  glowAmber: THREE.MeshStandardMaterial;
  glowRed: THREE.MeshStandardMaterial;
  glowGreen: THREE.MeshStandardMaterial;
  black: THREE.MeshStandardMaterial;
  blood: THREE.MeshBasicMaterial;
  shadow: THREE.MeshBasicMaterial;
  sectorFloor: Record<string, THREE.MeshStandardMaterial> = {};
  sectorWall: Record<string, THREE.MeshStandardMaterial> = {};
  grateMat: THREE.MeshBasicMaterial;
  private signCache = new Map<string, THREE.MeshBasicMaterial>();
  private textures: THREE.Texture[] = [];
  private mats: THREE.Material[] = [];

  constructor() {
    const concreteTex = toTexture(concreteCanvas(11, '#575952'), 3, 1.6);
    const concreteDarkTex = toTexture(concreteCanvas(17, '#3b3e3b'), 3, 1.6);
    const metalTex = toTexture(metalCanvas(23, '#4a4f52'), 2, 2);
    const rustTex = toTexture(metalCanvas(29, '#423a30', true), 2, 2);
    const hazardTex = toTexture(hazardCanvas(), 3, 1);
    const screenTex = toTexture(screenCanvas());
    const grateTex = toTexture(grateCanvas());
    const floorRoughness = new THREE.TextureLoader().load(FLOOR_ROUGHNESS_DATA);
    floorRoughness.wrapS = THREE.RepeatWrapping;
    floorRoughness.wrapT = THREE.RepeatWrapping;
    floorRoughness.colorSpace = THREE.NoColorSpace;
    floorRoughness.anisotropy = 4;
    this.textures.push(floorRoughness);

    const floorTexs: Record<string, THREE.Texture> = {
      concrete: toTexture(floorCanvas(41, '#2c302c', '#454a45'), 1, 1),
      medical: toTexture(floorCanvas(47, '#3f4b48', '#7e8d85'), 1, 1),
      security: toTexture(floorCanvas(53, '#24313b', '#3c4c59'), 1, 1),
      bio: toTexture(floorCanvas(59, '#2a3a32', '#5b7466'), 1, 1),
      power: toTexture(floorCanvas(61, '#332d28', '#594b3d'), 1, 1),
      deep: toTexture(floorCanvas(67, '#1d2023', '#353a40'), 1, 1)
    };

    // wall textures need their own repeat=1 copies because UVs are scaled per wall segment
    const wallConcreteTex = concreteTex.clone();
    wallConcreteTex.repeat.set(1, 1);
    wallConcreteTex.needsUpdate = true;
    const wallConcreteDarkTex = concreteDarkTex.clone();
    wallConcreteDarkTex.repeat.set(1, 1);
    wallConcreteDarkTex.needsUpdate = true;
    const wallMetalTex = metalTex.clone();
    wallMetalTex.repeat.set(1, 1);
    wallMetalTex.needsUpdate = true;
    const wallRustTex = rustTex.clone();
    wallRustTex.repeat.set(1, 1);
    wallRustTex.needsUpdate = true;

    this.textures.push(concreteTex, concreteDarkTex, metalTex, rustTex, hazardTex, screenTex, grateTex, wallConcreteTex, wallConcreteDarkTex, wallMetalTex, wallRustTex, ...Object.values(floorTexs));

    this.concrete = this.track(new THREE.MeshStandardMaterial({ map: concreteTex, bumpMap: concreteTex, bumpScale: 0.035, roughness: 0.94, metalness: 0.04, color: 0xffffff }));
    this.concreteDark = this.track(new THREE.MeshStandardMaterial({ map: concreteDarkTex, bumpMap: concreteDarkTex, bumpScale: 0.03, roughness: 0.96, metalness: 0.04, color: 0xffffff }));
    this.floorDefault = this.track(new THREE.MeshStandardMaterial({ map: floorTexs.concrete, bumpMap: floorTexs.concrete, bumpScale: 0.02, roughnessMap: floorRoughness, roughness: 0.9, metalness: 0.08 }));
    this.metal = this.track(new THREE.MeshStandardMaterial({ map: metalTex, bumpMap: metalTex, bumpScale: 0.012, roughness: 0.42, metalness: 0.75, color: 0xffffff }));
    this.metalDark = this.track(new THREE.MeshStandardMaterial({ map: metalTex, bumpMap: metalTex, bumpScale: 0.012, roughness: 0.5, metalness: 0.68, color: 0x6a7073 }));
    this.rust = this.track(new THREE.MeshStandardMaterial({ map: rustTex, bumpMap: rustTex, bumpScale: 0.02, roughness: 0.8, metalness: 0.45, color: 0xd8b49a }));
    this.hazard = this.track(new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.6, metalness: 0.35 }));
    this.ceiling = this.track(new THREE.MeshStandardMaterial({ color: 0x232528, roughness: 0.98, metalness: 0.02 }));
    this.trim = this.track(new THREE.MeshStandardMaterial({ color: 0x212528, roughness: 0.5, metalness: 0.6 }));
    this.glass = this.track(
      new THREE.MeshStandardMaterial({ color: 0x88b8c0, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
    );
    this.pipe = this.track(new THREE.MeshStandardMaterial({ color: 0x4a4f4c, roughness: 0.55, metalness: 0.65 }));
    this.rubber = this.track(new THREE.MeshStandardMaterial({ color: 0x111314, roughness: 0.95, metalness: 0.05 }));
    this.paper = this.track(new THREE.MeshStandardMaterial({ color: 0xcfc7ae, roughness: 0.9, metalness: 0, side: THREE.DoubleSide }));
    this.screen = this.track(new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
    this.glowCyan = this.track(new THREE.MeshStandardMaterial({ color: 0x071016, emissive: 0x3fd8ff, emissiveIntensity: 1.8, roughness: 0.4 }));
    this.glowAmber = this.track(new THREE.MeshStandardMaterial({ color: 0x110c04, emissive: 0xffb347, emissiveIntensity: 1.6, roughness: 0.4 }));
    this.glowRed = this.track(new THREE.MeshStandardMaterial({ color: 0x140403, emissive: 0xff2a1a, emissiveIntensity: 1.7, roughness: 0.4 }));
    this.glowGreen = this.track(new THREE.MeshStandardMaterial({ color: 0x03140a, emissive: 0x44ff88, emissiveIntensity: 1.4, roughness: 0.4 }));
    this.black = this.track(new THREE.MeshStandardMaterial({ color: 0x080a0b, roughness: 0.7, metalness: 0.2 }));
    this.blood = this.track(new THREE.MeshBasicMaterial({ color: 0x5a0a05, transparent: true, opacity: 0.5, depthWrite: false }));

    // soft contact shadow used beneath props
    const [shadowCanvas, shadowCtx] = canvas(256);
    const grad = shadowCtx.createRadialGradient(128, 128, 8, 128, 128, 124);
    grad.addColorStop(0, 'rgba(0,0,0,0.62)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.32)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    shadowCtx.fillStyle = grad;
    shadowCtx.fillRect(0, 0, 256, 256);
    const shadowTex = toTexture(shadowCanvas);
    shadowTex.colorSpace = THREE.NoColorSpace;
    this.textures.push(shadowTex);
    this.shadow = this.track(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1
      })
    );

    const floorFor: Record<string, keyof typeof floorTexs> = {
      shelter: 'concrete',
      medical: 'medical',
      security: 'security',
      bio: 'bio',
      power: 'power',
      deep: 'deep',
      maintenance: 'power',
      hidden: 'deep'
    };
    for (const sector of Object.keys(floorFor)) {
      this.sectorFloor[sector] = this.track(
        new THREE.MeshStandardMaterial({ map: floorTexs[floorFor[sector]], bumpMap: floorTexs[floorFor[sector]], bumpScale: 0.02, roughnessMap: floorRoughness, roughness: 0.9, metalness: 0.12, color: 0xffffff })
      );
      const wallTex = sector === 'power' || sector === 'maintenance' ? wallRustTex : sector === 'security' || sector === 'deep' ? wallMetalTex : wallConcreteTex;
      this.sectorWall[sector] = this.track(
        new THREE.MeshStandardMaterial({
          map: wallTex,
          bumpMap: wallTex,
          bumpScale: 0.03,
          roughness: sector === 'security' || sector === 'deep' ? 0.55 : 0.9,
          metalness: sector === 'security' || sector === 'deep' ? 0.5 : 0.06,
          color: sector === 'power' || sector === 'maintenance' ? 0xd0aa90 : 0xffffff
        })
      );
    }
    // secret hatch look — dark grate
    this.grateMat = this.track(new THREE.MeshBasicMaterial({ map: grateTex, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide }));
  }

  private track<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }

  sign(text: string, color = '#ffb347', w = 512, h = 128): THREE.MeshBasicMaterial {
    const key = `${text}|${color}|${w}x${h}`;
    const hit = this.signCache.get(key);
    if (hit) return hit;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(6,8,9,0.85)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = color;
    ctx.font = `bold ${Math.floor(h * 0.34)}px Rajdhani, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '6px';
    ctx.fillText(text, w / 2, h / 2 + 2);
    // wear
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    for (let i = 0; i < 30; i++) {
      ctx.fillRect(Math.random() * w, Math.random() * h, Math.random() * 20, 1 + Math.random() * 2);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false });
    this.signCache.set(key, mat);
    this.mats.push(mat);
    this.textures.push(t);
    return mat;
  }

  grate(): THREE.Material {
    return this.grateMat;
  }

  dispose(): void {
    for (const t of this.textures) t.dispose();
    for (const m of this.mats) m.dispose();
    this.textures = [];
    this.mats = [];
    this.signCache.clear();
  }
}

export const SECTOR_TINTS: Record<SectorId, number> = {
  shelter: 0xffd9a0,
  corridor: 0xff5a4a,
  medical: 0xcfe9ff,
  security: 0x7fb8ff,
  bio: 0x9dffc6,
  power: 0xffb26a,
  deep: 0xff6a5a,
  maintenance: 0xffa45a,
  hidden: 0xff6a5a
};
