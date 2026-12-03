import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { ENEMY_MODELS, type EnemyModelKind } from '../data/modelBank';

interface LoadedModel {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

const cache = new Map<EnemyModelKind, LoadedModel>();
let loaderPromise: Promise<void> | null = null;

function base64Buffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

/** Parses the embedded GLBs once. Call at boot; falls back to procedural enemies on failure. */
export function preloadEnemyModels(): Promise<void> {
  if (loaderPromise) return loaderPromise;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const jobs = (Object.keys(ENEMY_MODELS) as EnemyModelKind[]).map((kind) => {
    return new Promise<void>((resolve) => {
      try {
        loader.parse(
          base64Buffer(ENEMY_MODELS[kind].data),
          '',
          (gltf) => {
            cache.set(kind, { scene: gltf.scene, animations: gltf.animations });
            resolve();
          },
          () => resolve()
        );
      } catch {
        resolve();
      }
    });
  });
  loaderPromise = Promise.all(jobs).then(() => undefined);
  return loaderPromise;
}

export function isEnemyModelsReady(): boolean {
  return cache.size > 0;
}

export class EnemyModelInstance {
  readonly root: THREE.Group;
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;
  private currentName = '';
  private wasWindingUp = false;

  constructor(kind: EnemyModelKind) {
    const loaded = cache.get(kind);
    if (!loaded) throw new Error(`Model ${kind} is not loaded`);
    const def = ENEMY_MODELS[kind];
    this.root = cloneSkeleton(loaded.scene) as THREE.Group;

    const box = new THREE.Box3().setFromObject(this.root);
    const size = box.getSize(new THREE.Vector3());
    const scale = size.y > 0.1 ? def.height / size.y : 1;
    const center = box.getCenter(new THREE.Vector3());
    this.root.scale.setScalar(scale);
    this.root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

    this.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        mesh.userData.modelAsset = true;
        const source = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const cloned = source.map((m) => {
          const mat = m.clone() as THREE.MeshStandardMaterial;
          if (mat.color) mat.color.multiplyScalar(def.tint ?? 0.58);
          if (mat.name.toLowerCase().includes('eye') || mat.name.toLowerCase().includes('sensor')) {
            mat.emissive = new THREE.Color(0xff2a1a);
            mat.emissiveIntensity = 2.2;
          }
          if (typeof mat.roughness === 'number') mat.roughness = Math.max(0.72, mat.roughness);
          return mat;
        });
        mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
      }
    });

    this.mixer = new THREE.AnimationMixer(this.root);
    for (const clip of loaded.animations) {
      this.actions.set(clip.name, this.mixer.clipAction(clip));
    }
  }

  update(dt: number, state: string, speed: number, windingUp: boolean): void {
    if (windingUp) {
      if (!this.wasWindingUp) this.play('attack', true);
      this.wasWindingUp = true;
    } else {
      this.wasWindingUp = false;
      let clip = 'idle';
      if (state === 'chase') clip = speed > 2.2 ? 'run' : 'walk';
      else if (state === 'patrol' || state === 'investigate' || state === 'return') clip = 'walk';
      this.play(clip, false);
    }
    this.mixer.update(dt);
  }

  private play(name: string, once: boolean): void {
    const action = this.actions.get(name) ?? this.actions.get('idle');
    if (!action) return;
    if (this.current === action && !once) return;
    action.reset();
    action.setEffectiveTimeScale(1);
    action.setEffectiveWeight(1);
    if (once) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    } else {
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.clampWhenFinished = false;
    }
    action.fadeIn(0.16).play();
    if (this.current && this.current !== action) this.current.fadeOut(0.16);
    this.current = action;
    this.currentName = name;
  }
}

export function createEnemyModel(kind: EnemyModelKind): EnemyModelInstance | null {
  try {
    return new EnemyModelInstance(kind);
  } catch {
    return null;
  }
}
