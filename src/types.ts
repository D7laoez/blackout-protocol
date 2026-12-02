import type * as THREE from 'three';

export type SectorId =
  | 'shelter'
  | 'corridor'
  | 'medical'
  | 'security'
  | 'bio'
  | 'power'
  | 'deep'
  | 'maintenance'
  | 'hidden';

export type GameMode = 'story' | 'endless' | 'challenge';

export type PlayState = 'boot' | 'menu' | 'playing' | 'paused' | 'camera' | 'dead' | 'ending';

export interface SectorDef {
  id: SectorId;
  name: string;
  code: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  color: number;
  accent: string;
  powerable: boolean;
}

export interface Collider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  active: boolean;
  tag?: string;
}

export type ItemId =
  | 'keycardA'
  | 'keycardB'
  | 'keycardC'
  | 'medkit'
  | 'battery'
  | 'ration'
  | 'fuel'
  | 'decoy'
  | 'filter';

export const ITEM_NAMES: Record<ItemId, string> = {
  keycardA: 'KEYCARD — LEVEL A',
  keycardB: 'KEYCARD — LEVEL B',
  keycardC: 'KEYCARD — LEVEL C',
  medkit: 'MEDICAL KIT',
  battery: 'BATTERY CELL',
  ration: 'RATION PACK',
  fuel: 'FUEL CANISTER',
  decoy: 'NOISE DECOY',
  filter: 'OXYGEN FILTER'
};

export const ITEM_DESCRIPTIONS: Record<ItemId, string> = {
  keycardA: 'Standard lab access. Opens medical and maintenance locks.',
  keycardB: 'Security clearance. Opens security and power-plant locks.',
  keycardC: 'Black-level clearance. Required for the deep core.',
  medkit: 'Restores health. Single use.',
  battery: 'Recharges the flashlight cell by 55%.',
  ration: 'Reduces hunger. Eat with [1].',
  fuel: 'Adds 30 fuel units to a generator.',
  decoy: 'Throw with [G]. Creates a noise distraction.',
  filter: 'Emergency oxygen filter. Restores oxygen reserves.'
};

export type InventoryData = Record<ItemId, number>;

export interface FacilityMemory {
  corridorHeat: Record<string, number>;
  powerRestores: number;
  camerasDestroyed: number;
  doorsLeftOpen: number;
  radioIgnored: number;
  radioAnswered: number;
  nightsSurvived: number;
  alarms: number;
  deaths: number;
  camerasSpawned: string[];
  hiddenRoomFound: boolean;
}

export function emptyMemory(): FacilityMemory {
  return {
    corridorHeat: {},
    powerRestores: 0,
    camerasDestroyed: 0,
    doorsLeftOpen: 0,
    radioIgnored: 0,
    radioAnswered: 0,
    nightsSurvived: 0,
    alarms: 0,
    deaths: 0,
    camerasSpawned: [],
    hiddenRoomFound: false
  };
}

export interface Objective {
  id: string;
  text: string;
  type: 'goto' | 'use' | 'collect' | 'power' | 'document' | 'camera' | 'radio' | 'survive' | 'sleep' | 'objective';
  target?: string;
  count?: number;
  progress?: number;
  done: boolean;
}

export interface NightDef {
  night: number;
  title: string;
  briefing: string;
  radioWho: string;
  radioLine: string;
  objectives: Omit<Objective, 'done'>[];
  spawns: SectorId[];
  powerSectors?: SectorId[];
}

export interface GameDocument {
  id: string;
  title: string;
  meta: string;
  sector: SectorId;
  body: string;
}

export interface RecordingDef {
  id: string;
  title: string;
  meta: string;
  body: string;
}

export interface SaveData {
  version: number;
  timestamp: number;
  mode: GameMode;
  night: number;
  player: { x: number; z: number; yaw: number; pitch: number };
  inventory: InventoryData;
  memory: FacilityMemory;
  powered: SectorId[];
  fuel: number;
  trustVoice: number;
  flags: Record<string, boolean>;
  documentsRead: string[];
  recordingsHeard: string[];
  objectives: Objective[];
  survival: { health: number; stamina: number; battery: number; oxygen: number; hunger: number; fatigue: number };
  alarming: boolean;
  elapsed: number;
  score: number;
  /** Optional in v1 saves — added for door/camera persistence. */
  doorStates?: Record<string, { open: boolean; locked: boolean }>;
  camerasBroken?: string[];
  /** Lifetime pickups, so "collect N" objectives survive consuming the item. */
  collected?: Partial<Record<ItemId, number>>;
}

export interface InteractSpec {
  id: string;
  kind:
    | 'door'
    | 'terminal'
    | 'save'
    | 'document'
    | 'recording'
    | 'pickup'
    | 'panel'
    | 'radio'
    | 'bed'
    | 'generator'
    | 'camera'
    | 'elevator'
    | 'breach'
    | 'core'
    | 'container'
    | 'note';
  mesh: THREE.Object3D;
  label: string;
  sub?: string;
  pos: THREE.Vector3;
  radius: number;
  enabled: boolean;
  data?: Record<string, unknown>;
  onUse?: () => void;
}

export interface WorldHooks {
  message(text: string, kind?: 'info' | 'warn' | 'danger'): void;
  radioToast(text: string): void;
  openDoc(id: string): void;
  openRecording(id: string): void;
  openTerminal(type: string): void;
  openPowerPanel(): void;
  openKeypad(doorId: string): void;
  openRadio(): void;
  sleepNight(): void;
  useElevator(): void;
  finalChoice(kind: 'reactor' | 'core' | 'elevator'): void;
  pickupItem(item: ItemId, count: number): boolean;
  consumeItem(item: ItemId, count?: number): boolean;
  hasItem(item: ItemId, count?: number): boolean;
  addFuel(amount: number): void;
  getFuel(): number;
  addMemory(kind: 'doorsLeftOpen' | 'powerRestores' | 'camerasDestroyed' | 'radioIgnored' | 'radioAnswered' | 'alarms'): void;
  sabotageCamera(id: string): void;
  saveCheckpoint(): void;
  noiseAt(x: number, z: number, radius: number, kind: string): void;
  getTrust(): number;
  getNight(): number;
  isPowered(sector: SectorId): boolean;
  setObjectiveEvent(type: string, target?: string): void;
}
