import * as THREE from 'three';
import type {
  FacilityMemory,
  GameMode,
  ItemId,
  Objective,
  PlayState,
  SaveData,
  SectorId,
  WorldHooks
} from '../types';
import { emptyMemory, ITEM_NAMES } from '../types';
import { settings } from './Settings';
import { Input } from './Input';
import { audio } from './Audio';
import { saves, getBestScore, setBestScore } from './Save';
import { Level } from '../world/Level';
import { Player } from '../world/Player';
import { Enemy } from '../world/Enemy';
import { preloadEnemyModels } from '../world/EnemyModel';
import { Inventory } from '../systems/Inventory';
import { Survival } from '../systems/Survival';
import { PowerSystem, MAX_POWERED } from '../systems/Power';
import { Narrative } from '../systems/Narrative';
import { UI, type MapData, type ReportLine, type StatLine } from '../ui/UI';
import { CHALLENGE_BY_ID, RADIO_CHOICES, REC_BY_ID } from '../data/lore';
import { setLanguage } from '../i18n';

const PAD = (n: number) => String(n).padStart(2, '0');

export class Game implements WorldHooks {
  canvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  clock = new THREE.Clock();
  input: Input;
  ui: UI;
  level!: Level;
  player!: Player;
  inventory = new Inventory();
  survival = new Survival();
  power = new PowerSystem();
  narrative = new Narrative();
  memory: FacilityMemory = emptyMemory();
  enemies: Enemy[] = [];
  decoys: Array<{ mesh: THREE.Mesh; age: number; noised: boolean }> = [];

  state: PlayState = 'menu';
  mode: GameMode = 'story';
  currentSector: SectorId = 'shelter';
  alarmTimer = 0;
  worldTime = 0;
  hasSave = false;
  saveInfo = '';
  private menuTime = 0;
  private camWatch: Record<string, number> = {};
  private lastCamWarn = -99;
  private feedId = '';
  private feedIndex = 0;
  private feedRestore: { pos: THREE.Vector3; quat: THREE.Quaternion; fov: number } | null = null;
  private keypadDoorId = '';
  private pendingReport: 'resume' | 'wave' | 'end' | null = null;
  private runEnded = false;
  private objectivesAnnounced = false;
  private lastInteract = 0;
  private enemyAlerted = false;
  private hitCooldown = 0;
  private freshLevel = true;
  private ambientTimer = 32;
  private appliedLanguage = '';

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.28;
    this.renderer.shadowMap.enabled = settings.data.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(Math.min(1.75, settings.pixelRatio));

    this.scene.background = new THREE.Color(0x04060a);
    this.scene.fog = new THREE.FogExp2(0x06090d, 0.022);

    this.camera = new THREE.PerspectiveCamera(settings.data.fov, window.innerWidth / window.innerHeight, 0.05, 90);

    const hemi = new THREE.HemisphereLight(0x405363, 0x0a0b0c, 0.8);
    this.scene.add(hemi);
    const amb = new THREE.AmbientLight(0x1a2024, 0.5);
    this.scene.add(amb);

    const uiRoot = document.getElementById('ui');
    if (!uiRoot) throw new Error('UI root missing');
    this.ui = new UI(uiRoot);
    this.ui.onAction = (a, v) => this.handleAction(a, v);

    this.input = new Input(canvas);
    this.input.onPauseRequest = () => this.onEscape();
    this.input.onLockChange = (locked) => this.onLockChange(locked);
    this.input.onRequestLock = () => {
      if (this.state === 'playing' && !this.ui.isModalOpen && !settings.data.touch) this.input.lock();
    };

    this.player = new Player(this.camera, this.scene);
    this.player.onFootstep = (surface, run) => audio.footstep(surface, run, 0.9);
    this.player.flashlight.visible = false;

    this.level = new Level(this.scene, this);
    void preloadEnemyModels().then(() => {
      for (const enemy of this.enemies) enemy.attachModel();
    });
    this.player.setInteractables(this.level.interactables.values());

    this.ui.bindTouchInput((root) => this.input.bindTouch(root));
    this.ui.showMenu(this.hasSave, this.saveInfo);
    this.level.setPowerPreview(true);
    this.camera.position.set(2, 1.65, 0.4);
    this.camera.lookAt(12, 1.4, 0.1);

    const unlockAudio = () => {
      audio.init();
      audio.setVolume(settings.data.volume);
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });

    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.pauseGame();
    });

    settings.onChange(() => this.applySettings());
    this.applySettings();
    void this.refreshSaveInfo();
    this.exposeDebug();
  }

  /* ---------- boot / loop ---------- */

  start(): void {
    this.clock.start();
    const loop = () => {
      const dt = Math.min(0.05, Math.max(0.0001, this.clock.getDelta()));
      try {
        this.frame(dt);
      } catch (err) {
        console.error('[frame]', err);
        const errs = (window as unknown as { __errs?: string[] }).__errs;
        if (errs) errs.push(String(err));
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  private frame(dt: number): void {
    this.worldTime += dt;
    switch (this.state) {
      case 'menu':
        this.updateMenu(dt);
        this.level.update(dt, this.camera.position);
        break;
      case 'playing':
        this.updatePlaying(dt);
        break;
      case 'camera':
        this.updateFeed(dt);
        this.level.update(dt, this.player.pos);
        break;
      case 'paused':
      case 'dead':
      case 'ending':
        this.level.update(dt, this.player.pos);
        break;
      default:
        break;
    }
    this.renderer.render(this.scene, this.camera);
    this.input.endFrame();
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(1.75, settings.pixelRatio));
    this.renderer.setSize(w, h);
  }

  private applySettings(): void {
    this.camera.fov = settings.data.fov;
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(1.75, settings.pixelRatio));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    const shadows = settings.data.shadows && settings.data.quality !== 'low';
    this.renderer.shadowMap.enabled = shadows;
    if (this.player) this.player.flashlight.castShadow = shadows;
    this.input.setTouchEnabled(settings.data.touch);
    this.ui.refreshTouch();
    audio.setVolume(settings.data.volume);
    if (this.appliedLanguage !== settings.data.language) {
      this.appliedLanguage = settings.data.language;
      setLanguage(settings.data.language);
      this.ui.applyLanguage();
    }
    this.level?.setQuality(settings.data.quality);
    this.player?.setShadowQuality(settings.data.quality === 'low' ? 512 : 1024);
  }

  /* ---------- menu ---------- */

  private updateMenu(dt: number): void {
    this.menuTime += dt;
    const t = this.menuTime * 0.12;
    const phase = (Math.sin(t - Math.PI / 2) + 1) / 2;
    const x = -1 + phase * 38;
    const dir = Math.cos(t - Math.PI / 2) >= 0 ? 1 : -1;
    this.camera.position.set(x, 1.62 + Math.sin(this.menuTime * 0.7) * 0.012, 0.45);
    this.camera.lookAt(x + dir * 9, 1.36, 0.05);
  }

  /* ---------- gameplay ---------- */

  private updatePlaying(dt: number): void {
    if (this.runEnded) return;

    this.player.staminaFactor = Math.min(1, this.survival.stamina / 100) * this.survival.speedFactor;
    this.player.flashlightLevel = this.survival.battery / 100;
    this.player.surface = this.surfaceFor(this.currentSector);
    this.player.update(dt, this.input, this.level.colliders);
    const sector = this.level.getSectorAt(this.player.pos.x, this.player.pos.z);
    if (sector !== this.currentSector) {
      this.currentSector = sector;
      this.onSectorEntered(sector);
    }

    this.power.update(dt);
    if (this.power.fuel <= 0 && this.power.powered.size > 0) {
      // handled by PowerSystem's clear
    }
    if (this.power.offlineTimer > 1.9) {
      audio.powerDown();
      this.ui.toast('GENERATOR OFFLINE — GRID COLLAPSED', 'danger');
      this.applyPower();
    }

    this.level.update(dt, this.player.pos);

    const events = this.survival.update(dt, {
      moving: this.player.moving,
      sprinting: this.player.sprinting,
      crouching: this.player.crouching,
      flashlightOn: this.player.flashlightOn,
      inDeep: sector === 'deep',
      deepPowered: this.power.powered.has('deep'),
      safe: sector === 'shelter' && this.alarmTimer <= 0
    });
    for (const ev of events) {
      if (ev === 'DEAD') {
        this.die();
        return;
      }
      if (ev !== 'Suffocating' && ev !== 'You are starving. Find a ration pack.') this.ui.toast(ev, 'warn');
    }
    if (this.survival.battery <= 0 && this.player.flashlightOn) {
      this.player.flashlightOn = false;
      this.ui.toast('FLASHLIGHT DEAD — battery exhausted', 'danger');
    }
    audio.startHeartbeatIfLow(this.survival.lowHealth());
    this.ambientTimer -= dt;
    if (this.ambientTimer <= 0) {
      this.ambientTimer = 32 + Math.random() * 48;
      this.triggerAmbientEvent();
    }

    this.updateEnemies(dt);
    this.updateCameras(dt);
    this.updateCorridorMemory(dt);
    this.updateAlarm(dt);
    this.updateInteraction(dt);
    this.updateHotkeys();
    this.updateDecoys(dt);
    if (this.hitCooldown > 0) this.hitCooldown -= dt;
    this.narrative.tick(dt);
    this.evaluateObjectives(false);
    this.updateHud();

    if (this.narrative.mode === 'challenge' && this.narrative.challengeFailed && !this.runEnded) {
      this.finishChallenge(false, this.narrative.challengeFailedReason || 'Time expired.');
      return;
    }
    if (this.narrative.mode === 'endless' && this.narrative.waveCleared && !this.runEnded) {
      this.showWaveReport();
    }
  }

  private triggerAmbientEvent(): void {
    const roll = Math.random();
    if (roll < 0.42) {
      this.level.triggerFlicker(this.currentSector, 0.9);
      audio.spark();
    } else if (roll < 0.68) {
      audio.radioStatic(0.9);
    } else if (roll < 0.86) {
      audio.creak();
    } else {
      this.level.triggerFlicker(this.currentSector, 0.35);
      audio.doorCreak();
    }
  }

  private surfaceFor(sector: SectorId): 'concrete' | 'metal' | 'tile' {
    switch (sector) {
      case 'medical':
      case 'bio':
      case 'security':
        return 'tile';
      case 'power':
      case 'maintenance':
      case 'deep':
        return 'metal';
      default:
        return 'concrete';
    }
  }

  private onSectorEntered(sector: SectorId): void {
    this.handleObjectiveEvent('goto', sector);
    if (sector === 'hidden' && !this.memory.hiddenRoomFound) {
      this.memory.hiddenRoomFound = true;
      this.ui.toast('FACILITY REMEMBERS — observation room logged', 'warn');
    }
    const def = this.level.getSector(sector);
    this.ui.subtitle('', def.name, 1800);
  }

  private updateEnemies(dt: number): void {
    const target = {
      pos: this.player.pos,
      crouching: this.player.crouching,
      noiseRadius: this.player.noiseRadius,
      flashlight: this.player.flashlightOn && this.player.flashlightLevel > 0
    };
    let chasing = false;
    for (const e of this.enemies) {
      e.update(dt, target, this.level.colliders, this.power.powered.has(e.sector));
      if (e.state === 'chase') chasing = true;
    }
    if (chasing && !this.enemyAlerted) {
      this.enemyAlerted = true;
      audio.enemyAlert();
      this.ui.toast('WARDEN — PURSUIT', 'danger');
    }
    if (!chasing) this.enemyAlerted = false;
  }

  private updateCameras(dt: number): void {
    for (const cam of this.level.cameras.values()) {
      if (cam.broken) continue;
      const powered = cam.sector === 'shelter' || this.power.powered.has(cam.sector);
      if (!powered) continue;
      const sweep = cam.yaw + Math.sin(this.worldTime * 0.35 + cam.pos.x) * 0.5;
      const fx = Math.sin(sweep);
      const fz = Math.cos(sweep);
      const dx = this.player.pos.x - cam.pos.x;
      const dz = this.player.pos.z - cam.pos.z;
      const dist = Math.hypot(dx, dz);
      let seen = false;
      if (dist < cam.range && dist > 0.5) {
        const dot = (dx / dist) * fx + (dz / dist) * fz;
        if (dot > Math.cos(cam.fov)) {
          seen = this.lineOfSight(cam.pos.x, cam.pos.z, this.player.pos.x, this.player.pos.z);
        }
      }
      this.camWatch[cam.id] = seen ? (this.camWatch[cam.id] ?? 0) + dt : Math.max(0, (this.camWatch[cam.id] ?? 0) - dt * 2);
      if (seen && (this.camWatch[cam.id] ?? 0) > 0.45 && this.worldTime - this.lastCamWarn > 6) {
        this.lastCamWarn = this.worldTime;
        this.ui.toast('SURVEILLANCE — camera tracking you', 'warn');
      }
      if ((this.camWatch[cam.id] ?? 0) > 1.15 && this.alarmTimer <= 0) {
        this.raiseAlarm(this.player.pos.x, this.player.pos.z, 'SURVEILLANCE CONTACT');
      }
    }
  }

  private updateCorridorMemory(dt: number): void {
    if (this.currentSector !== 'corridor') return;
    const seg = Math.floor((this.player.pos.x + 6) / 8);
    if (seg < 0 || seg > 6) return;
    const key = `seg${seg}`;
    this.memory.corridorHeat[key] = (this.memory.corridorHeat[key] ?? 0) + dt;
    if ((this.memory.corridorHeat[key] ?? 0) > 20 && !this.memory.camerasSpawned.includes(key)) {
      this.memory.camerasSpawned.push(key);
      this.level.addCamera(`CAM_X${seg}`, -6 + seg * 8 + 4, 2.7, 3.0, Math.PI / 2, 'corridor');
      this.ui.toast('FACILITY ADAPTING — surveillance extended', 'warn');
      audio.spark();
    }
  }

  private updateAlarm(dt: number): void {
    if (this.alarmTimer > 0) {
      this.alarmTimer -= dt;
      if (this.alarmTimer <= 0) {
        this.ui.toast('ALERT CLEARED', 'info');
        audio.stopAlarm();
      }
    }
  }

  private updateInteraction(_dt: number): void {
    const target = this.player.currentTarget;
    if (target && this.state === 'playing') {
      this.ui.setPrompt(target.label, target.sub, 'E');
      if (this.input.wasPressed('interact') || this.input.wasPressed('KeyE')) {
        const now = performance.now();
        if (now - this.lastInteract > 260) {
          this.lastInteract = now;
          target.onUse?.();
        }
      }
    } else {
      this.ui.setPrompt(null);
    }
  }

  private updateHotkeys(): void {
    if (this.ui.isModalOpen) return;
    if (this.input.wasPressed('KeyF')) this.toggleFlashlight();
    if (this.input.wasPressed('KeyG')) this.throwDecoy();
    if (this.input.wasPressed('KeyH')) this.useMedkit();
    if (this.input.wasPressed('KeyO')) this.useFilter();
    if (this.input.wasPressed('Digit1')) this.eatRation();
    if (this.input.wasPressed('KeyI') || this.input.wasPressed('Tab') || this.input.wasPressed('inventory')) this.openInventory();
    if (this.input.wasPressed('KeyQ') || this.input.wasPressed('docs')) this.openArchive();
    if (this.input.wasPressed('KeyM')) this.openMap();
    if (this.input.wasPressed('jump') && this.player.onGround) {
      this.player.vel.y = 5.4;
      this.player.onGround = false;
    }
  }

  private updateDecoys(dt: number): void {
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const d = this.decoys[i];
      d.age += dt;
      d.mesh.rotation.y += dt * 3;
      const mat = d.mesh.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 1.5 + Math.sin(this.worldTime * 12) * 1.3;
      if (!d.noised && d.age > 0.55) {
        d.noised = true;
        this.noiseAt(d.mesh.position.x, d.mesh.position.z, 14, 'decoy');
        this.ui.toast('DECOY PING', 'info');
      }
      if (d.age > 3.2) {
        this.scene.remove(d.mesh);
        (d.mesh.material as THREE.Material).dispose();
        d.mesh.geometry.dispose();
        this.decoys.splice(i, 1);
      }
    }
  }

  private updateHud(): void {
    const rem = this.narrative.remaining();
    let text = rem.length ? rem[0].text : 'ALL OBJECTIVES COMPLETE';
    if (this.narrative.mode === 'story' && !rem.length) {
      text = this.narrative.night >= 30 ? 'FINAL PROTOCOL — choose reactor, core or elevator' : 'All objectives complete — return to the shelter and sleep';
    }
    if (this.narrative.mode === 'challenge') {
      text = rem.length ? rem[0].text : 'Scenario complete';
    }
    if (this.narrative.mode === 'endless') {
      const wave = this.narrative.objectives[0];
      text = wave && !wave.done ? `WAVE ${this.narrative.night} — survive the hunt` : 'WAVE CLEARED';
    }
    const minutes = (22 * 60 + 40 + Math.floor(this.narrative.elapsed * 1.2)) % (24 * 60);
    const clock = `${PAD(Math.floor(minutes / 60))}:${PAD(minutes % 60)}`;
    const chips = this.inventoryChips();
    this.ui.updateHud({
      health: this.survival.health,
      stamina: this.survival.stamina,
      battery: this.survival.battery,
      oxygen: this.survival.oxygen,
      hunger: this.survival.hunger,
      fatigue: this.survival.fatigue,
      flashlightOn: this.player.flashlightOn,
      night: this.narrative.night,
      clock,
      sector: this.level.getSector(this.currentSector).name,
      mode: this.narrative.mode,
      objectives: this.narrative.objectives,
      objectiveText: text,
      chips,
      alarms: this.alarmTimer > 0 ? 1 : 0,
      challengeTime: this.narrative.mode === 'challenge' ? this.narrative.challengeTimeLeft : undefined,
      endlessWave: this.narrative.mode === 'endless' ? this.narrative.night : undefined,
      score: this.narrative.mode === 'challenge' ? this.narrative.computeChallengeScore() : this.narrative.mode === 'endless' ? this.narrative.score : undefined
    });
  }

  private inventoryChips(): Array<{ label: string; count: number }> {
    const chips: Array<{ label: string; count: number }> = [];
    const push = (label: string, item: ItemId) => {
      const c = this.inventory.count(item);
      if (c > 0) chips.push({ label, count: c });
    };
    push('KC-A', 'keycardA');
    push('KC-B', 'keycardB');
    push('KC-C', 'keycardC');
    push('MED', 'medkit');
    push('BAT', 'battery');
    push('RAT', 'ration');
    push('FUEL', 'fuel');
    push('DEC', 'decoy');
    return chips;
  }

  /* ---------- interaction actions ---------- */

  private toggleFlashlight(): void {
    if (this.player.flashlightOn) {
      this.player.flashlightOn = false;
      audio.uiClick();
      this.ui.toast('FLASHLIGHT OFF');
      return;
    }
    if (this.survival.battery <= 1) {
      if (this.inventory.has('battery')) {
        this.inventory.remove('battery', 1);
        this.survival.restoreBattery(55);
        this.player.flashlightOn = true;
        this.player.flashlightLevel = 1;
        audio.pickup();
        this.ui.toast('BATTERY SWAPPED — +55%');
      } else {
        this.ui.toast('BATTERY DEAD — find a cell', 'warn');
        audio.denied();
      }
      return;
    }
    this.player.flashlightOn = true;
    audio.uiClick();
    this.ui.toast('FLASHLIGHT ON');
  }

  private throwDecoy(): void {
    if (!this.inventory.has('decoy')) {
      this.ui.toast('NO DECOYS', 'warn');
      audio.denied();
      return;
    }
    this.inventory.remove('decoy', 1);
    const dir = this.camera.getWorldDirection(new THREE.Vector3());
    dir.y = 0;
    dir.normalize();
    const pos = this.player.pos.clone().add(dir.clone().multiplyScalar(4.5));
    pos.y = 0.12;
    const geo = new THREE.SphereGeometry(0.1, 10, 8);
    const mat = new THREE.MeshStandardMaterial({ color: 0x1a1c1f, emissive: 0x6fe3ff, emissiveIntensity: 1.5, metalness: 0.6, roughness: 0.3 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.decoys.push({ mesh, age: 0, noised: false });
    audio.pickup();
    this.ui.toast('DECOY THROWN');
  }

  private useMedkit(): void {
    if (!this.inventory.has('medkit')) {
      this.ui.toast('NO MEDICAL KITS', 'warn');
      audio.denied();
      return;
    }
    if (this.survival.health >= 99) {
      this.ui.toast('HEALTH ALREADY FULL');
      return;
    }
    this.inventory.remove('medkit', 1);
    this.survival.heal(45);
    audio.pickup();
    this.ui.toast('MEDICAL KIT USED — +45 HP');
  }

  private eatRation(): void {
    if (!this.inventory.has('ration')) {
      this.ui.toast('NO RATIONS', 'warn');
      audio.denied();
      return;
    }
    this.inventory.remove('ration', 1);
    this.survival.eat();
    audio.pickup();
    this.ui.toast('RATION CONSUMED');
  }

  private useFilter(): void {
    if (!this.inventory.has('filter')) {
      this.ui.toast('NO OXYGEN FILTERS', 'warn');
      audio.denied();
      return;
    }
    this.inventory.remove('filter', 1);
    this.survival.restoreOxygen(65);
    audio.pickup();
    this.ui.toast('OXYGEN FILTER USED — O2 RESTORED');
  }

  private openInventory(): void {
    this.pauseForPanel();
    this.ui.showInventory(this.inventory.items, [...this.inventory.documents], [...this.inventory.recordings]);
  }

  private openArchive(): void {
    this.pauseForPanel();
    this.ui.showDocuments(this.inventory.documents);
  }

  private openMap(): void {
    this.pauseForPanel();
    const poweredSet = this.power.powered;
    const data: MapData = {
      sectors: this.level.sectorList.map((s) => ({
        id: s.id,
        name: s.name,
        x1: s.x1,
        z1: s.z1,
        x2: s.x2,
        z2: s.z2,
        powered: poweredSet.has(s.id),
        current: s.id === this.currentSector
      })),
      doors: [...this.level.doors.values()].map((d) => ({
        x: d.pivot.position.x,
        z: d.pivot.position.z,
        locked: d.locked,
        open: d.open
      })),
      player: { x: this.player.pos.x, z: this.player.pos.z, yaw: this.player.yaw },
      enemies: this.enemies.map((e) => ({ x: e.pos.x, z: e.pos.z })),
      hidden: this.memory.hiddenRoomFound
    };
    this.ui.showMap(data);
  }

  private pauseForPanel(): void {
    this.state = 'paused';
    this.input.unlock();
  }

  /* ---------- WorldHooks ---------- */

  message(text: string, kind: 'info' | 'warn' | 'danger' = 'info'): void {
    this.ui.toast(text, kind);
    if (kind === 'danger') audio.denied();
  }

  radioToast(text: string): void {
    this.ui.radioToast(text);
  }

  openDoc(id: string): void {
    const isNew = this.inventory.markDoc(id);
    if (isNew) audio.radioBeep();
    this.pauseForPanel();
    this.ui.showDocument(id);
    this.handleObjectiveEvent('document', id);
  }

  openRecording(id: string): void {
    const rec = REC_BY_ID[id];
    if (!rec) return;
    const isNew = this.inventory.markRecording(id);
    if (isNew) audio.radioStatic(0.7);
    this.pauseForPanel();
    this.ui.showRecording(rec.body, rec.title, rec.meta);
    this.handleObjectiveEvent('use', `rec:${id}`);
  }

  openTerminal(type: string): void {
    this.handleObjectiveEvent('use', `terminal:${type}`);
    this.pauseForPanel();
    const cams = [...this.level.cameras.values()].map((c) => ({
      id: c.id,
      sector: c.sector,
      powered: c.sector === 'shelter' || this.power.powered.has(c.sector),
      broken: c.broken
    }));
    this.ui.showTerminal(cams, this.alarmTimer > 0 ? 1 : 0, this.narrative.night);
  }

  openPowerPanel(): void {
    this.pauseForPanel();
    this.refreshPowerPanel();
  }

  private refreshPowerPanel(): void {
    const labels = this.level.sectorList
      .filter((s) => s.powerable)
      .map((s) => ({ id: s.id, name: s.name }));
    this.ui.showPower(this.power.powered, this.power.fuel, labels, MAX_POWERED);
  }

  openKeypad(doorId: string): void {
    const door = this.level.getDoor(doorId);
    if (!door) return;
    this.keypadDoorId = doorId;
    this.pauseForPanel();
    this.ui.showKeypad(doorId, `LOCKED — ${door.label}`);
  }

  openRadio(): void {
    if (this.narrative.mode !== 'story') {
      this.message('The channel is dead.', 'warn');
      return;
    }
    if (this.narrative.radioUsedTonight) {
      this.message('Only static on Channel 3. Try again tomorrow night.', 'info');
      return;
    }
    this.pauseForPanel();
    this.ui.showRadio('CHANNEL 3 — UNKNOWN', this.narrative.radioLine(), RADIO_CHOICES, this.narrative.trustVoice);
  }

  sleepNight(): void {
    if (this.state !== 'playing') return;
    const res = this.narrative.sleepResult();
    if (!res.ok) {
      this.message(res.reason ?? 'You cannot sleep yet.', 'warn');
      return;
    }
    this.memory.nightsSurvived = Math.max(this.memory.nightsSurvived, this.narrative.night);
    this.survival.sleep();
    this.narrative.advanceNight();
    this.power.fuel = Math.min(100, this.power.fuel + 10);
    this.player.setSpawn(this.level.playerSpawn.x, this.level.playerSpawn.z, this.level.playerYaw);
    this.currentSector = 'shelter';
    this.spawnEnemiesForStory();
    this.applyPower();
    this.alarmTimer = 0;
    this.camWatch = {};
    this.objectivesAnnounced = false;
    this.narrative.autoComplete(this.narrativeContext());
    this.autoSave();
    audio.sleepFade();
    this.state = 'paused';
    this.input.unlock();
    this.showNightReport();
  }

  private showNightReport(): void {
    const def = this.narrative.currentNight;
    const lines: ReportLine[] = [
      { tag: 'BRIEFING', text: def.briefing },
      {
        tag: 'FACILITY',
        text: `Grid: ${this.power.powered.size ? [...this.power.powered].join(', ') : 'dark'} · Fuel ${Math.round(this.power.fuel)}% · Trust ${this.narrative.trustVoice >= 2 ? 'cooperative' : this.narrative.trustVoice <= -2 ? 'hostile' : 'uncertain'}`
      },
      { tag: 'REMEMBERS', text: `${this.memory.alarms} alarms · ${this.memory.camerasDestroyed} cameras destroyed · ${this.memory.doorsLeftOpen} doors left open` }
    ];
    this.pendingReport = 'resume';
    this.ui.showReport(`NIGHT ${PAD(this.narrative.night)} — ${def.title}`, 'HALCYON-9 // CYCLE START', lines, this.runStats(), 'BEGIN NIGHT');
  }

  useElevator(): void {
    this.finalChoice('elevator');
  }

  finalChoice(kind: 'reactor' | 'core' | 'elevator'): void {
    this.handleObjectiveEvent('use', kind);
    this.handleObjectiveEvent('use', 'decision');
    const result = this.narrative.chooseEnding(kind, this.narrativeContext());
    if (result.ending) {
      this.triggerEnding(result.ending);
      return;
    }
    this.message(result.message ?? 'Nothing happens.', 'warn');
  }

  pickupItem(item: ItemId, count: number): boolean {
    if (item.startsWith('keycard') && this.inventory.has(item as ItemId)) {
      this.message('You already carry that clearance.', 'info');
      return true;
    }
    const ok = this.inventory.add(item, count);
    if (!ok) return false;
    audio.pickup();
    this.ui.toast(`PICKED UP — ${ITEM_NAMES[item]}`);
    this.handleObjectiveEvent('collect', item);
    return true;
  }

  consumeItem(item: ItemId, count = 1): boolean {
    const ok = this.inventory.remove(item, count);
    if (ok) this.ui.toast(`USED — ${ITEM_NAMES[item]}`);
    return ok;
  }

  hasItem(item: ItemId, count = 1): boolean {
    return this.inventory.has(item, count);
  }

  addFuel(amount: number): void {
    this.power.addFuel(amount);
  }

  getFuel(): number {
    return this.power.fuel;
  }

  addMemory(kind: 'doorsLeftOpen' | 'powerRestores' | 'camerasDestroyed' | 'radioIgnored' | 'radioAnswered' | 'alarms'): void {
    this.memory[kind] += 1;
    if (kind === 'doorsLeftOpen' && this.memory.doorsLeftOpen % 3 === 0) {
      this.ui.toast('FACILITY ADAPTING — Wardens sweep your shelter', 'danger');
      for (const e of this.enemies) {
        if (e.sector === 'shelter' || e.sector === 'corridor') e.forceSearch(this.level.playerSpawn.x, this.level.playerSpawn.z);
      }
    }
    if (kind === 'powerRestores' && this.memory.powerRestores % 3 === 0) {
      for (const e of this.enemies) e.speedScale = Math.min(1.4, e.speedScale + 0.06);
      this.ui.toast('FACILITY ADAPTING — Wardens are faster', 'warn');
    }
    if (kind === 'radioIgnored' && this.memory.radioIgnored % 2 === 0) {
      this.ui.toast('CHANNEL 3 — SIGNAL DEGRADING', 'warn');
    }
  }

  sabotageCamera(id: string): void {
    const cam = this.level.cameras.get(id);
    if (!cam || cam.broken) return;
    this.level.breakCamera(id);
    this.memory.camerasDestroyed += 1;
    audio.spark();
    this.ui.toast('CAMERA DISABLED — the facility noticed', 'warn');
    this.raiseAlarm(cam.pos.x, cam.pos.z, 'CAMERA SABOTAGE');
  }

  saveCheckpoint(): void {
    if (this.narrative.mode !== 'story') {
      this.message('Checkpoints are only available in the campaign.', 'warn');
      return;
    }
    this.handleObjectiveEvent('use', 'terminal:save');
    const data = this.buildSave();
    void saves.save(data).then((ok) => {
      if (ok) {
        this.hasSave = true;
        this.saveInfo = `NIGHT ${PAD(data.night)}`;
        audio.success();
        this.ui.toast('CHECKPOINT SAVED');
      } else {
        this.ui.toast('SAVE FAILED — STORAGE UNAVAILABLE', 'danger');
      }
    });
  }

  noiseAt(x: number, z: number, radius: number, _kind: string): void {
    for (const e of this.enemies) {
      const d = Math.hypot(e.pos.x - x, e.pos.z - z);
      if (d < radius) e.forceSearch(x, z);
    }
  }

  getTrust(): number {
    return this.narrative.trustVoice;
  }

  getNight(): number {
    return this.narrative.night;
  }

  isPowered(sector: SectorId): boolean {
    return sector === 'shelter' || this.power.powered.has(sector);
  }

  setObjectiveEvent(type: string, target?: string): void {
    this.handleObjectiveEvent(type, target ?? '');
  }

  /* ---------- objectives / alarm / death ---------- */

  private handleObjectiveEvent(type: string, target: string): void {
    if (this.state !== 'playing' && this.state !== 'paused') return;
    const completed = this.narrative.handleEvent(type, target);
    for (const o of completed) {
      this.ui.toast(`OBJECTIVE COMPLETE — ${o.text}`, 'info');
      audio.success();
      if (this.narrative.mode === 'story') this.autoSave();
    }
    if (completed.length) this.evaluateObjectives(true);
  }

  private evaluateObjectives(_announce: boolean): void {
    const all = this.narrative.allDone();
    if (all && !this.objectivesAnnounced) {
      this.objectivesAnnounced = true;
      if (this.narrative.mode === 'story') {
        this.ui.toast(this.narrative.night >= 30 ? 'FINAL PROTOCOL READY — DEEP LEVEL' : 'ALL OBJECTIVES COMPLETE — RETURN TO SHELTER', 'info');
        audio.success();
      } else if (this.narrative.mode === 'challenge') {
        this.finishChallenge(true);
      }
    }
    if (!all) this.objectivesAnnounced = false;
  }

  private raiseAlarm(x: number, z: number, reason: string): void {
    this.alarmTimer = 9;
    this.memory.alarms += 1;
    this.narrative.registerAlarm();
    audio.alarm(3.2);
    this.ui.toast(`ALERT — ${reason}`, 'danger');
    for (const e of this.enemies) {
      if (Math.hypot(e.pos.x - x, e.pos.z - z) < 32) e.forceSearch(x, z);
    }
    if (this.narrative.mode === 'challenge' && this.narrative.challenge?.failOnAlarm) {
      this.finishChallenge(false, 'Surveillance alarm triggered. Run compromised.');
    }
  }

  private die(): void {
    if (this.runEnded) return;
    this.runEnded = true;
    this.state = 'dead';
    this.input.unlock();
    this.ui.setPrompt(null);
    this.ui.closeModal();
    this.ui.damageFlash();
    audio.death();
    this.ui.showDeath(this.runStats(), this.hasSave && this.narrative.mode === 'story');
  }

  private triggerEnding(id: 'ascent' | 'containment' | 'truth'): void {
    if (this.runEnded) return;
    this.runEnded = true;
    this.state = 'ending';
    this.input.unlock();
    this.ui.closeModal();
    this.ui.setPrompt(null);
    this.memory.nightsSurvived = Math.max(this.memory.nightsSurvived, 30);
    audio.stopAlarm();
    audio.success();
    this.ui.showEnding(id, [
      { k: 'NIGHTS', v: '30 / 30' },
      { k: 'DOCUMENTS', v: `${this.inventory.documents.size} / 10` },
      { k: 'TRUST', v: this.narrative.trustVoice >= 2 ? 'COOPERATIVE' : this.narrative.trustVoice <= -2 ? 'HOSTILE' : 'UNCERTAIN' },
      { k: 'ALARMS', v: String(this.memory.alarms) }
    ]);
  }

  private runStats(): StatLine[] {
    return [
      { k: this.narrative.mode === 'story' ? 'NIGHT' : 'WAVE', v: `${PAD(this.narrative.night)}` },
      { k: 'HEALTH', v: `${Math.round(this.survival.health)}%` },
      { k: 'FUEL', v: `${Math.round(this.power.fuel)}%` },
      { k: 'DOCS', v: `${this.inventory.documents.size}` },
      { k: 'ALARMS', v: `${this.memory.alarms}` }
    ];
  }

  /* ---------- power ---------- */

  private togglePower(sector: SectorId): void {
    const res = this.power.toggle(sector);
    if (!res.ok) {
      this.ui.toast(res.reason ?? 'Cannot route power.', 'warn');
      audio.denied();
      return;
    }
    if (res.on) {
      audio.powerOn();
      this.memory.powerRestores += 1;
      if (this.memory.powerRestores % 3 === 0) {
        for (const e of this.enemies) e.speedScale = Math.min(1.45, e.speedScale + 0.05);
        this.ui.toast('FACILITY ADAPTING — Wardens are faster', 'warn');
      }
      this.handleObjectiveEvent('power', sector);
    } else {
      audio.powerDown();
    }
    this.applyPower();
    if (this.runEnded) return;
    this.refreshPowerPanel();
  }

  private applyPower(): void {
    this.level.setPowered(new Set([...this.power.powered, 'shelter']));
  }

  /* ---------- radio ---------- */

  private handleRadioChoice(choiceId: string): void {
    const choice = RADIO_CHOICES.find((c) => c.id === choiceId);
    if (!choice) return;
    const reply = this.narrative.applyRadio(choice, choice.answer);
    this.handleObjectiveEvent('radio', 'any');
    if (choice.answer) this.memory.radioAnswered += 1;
    else this.memory.radioIgnored += 1;
    if (choice.trust > 0 && this.narrative.trustVoice >= 2) {
      this.ui.toast('CHANNEL 3 — access hints unlocked', 'info');
    }
    this.ui.showRadioReply(reply);
    this.evaluateObjectives(true);
  }

  /* ---------- keypad ---------- */

  private handleKeypadSubmit(code: string): void {
    const door = this.level.getDoor(this.keypadDoorId);
    if (!door) {
      this.ui.keypadFeedback(false, 'NO RESPONSE');
      return;
    }
    if (door.code && code === door.code) {
      this.level.unlockDoor(this.keypadDoorId);
      this.level.openDoor(this.keypadDoorId);
      audio.keypadBeep(true);
      this.ui.keypadFeedback(true, 'ACCESS GRANTED');
      this.ui.toast('ACCESS GRANTED — door unlocked', 'info');
      this.memory.hiddenRoomFound = true;
      this.ui.closeModal();
      this.resumeGame();
      this.autoSave();
    } else {
      this.ui.keypadFeedback(false, 'ACCESS DENIED');
      audio.locked();
    }
  }

  /* ---------- camera feed ---------- */

  private enterCameraFeed(id: string): void {
    const cam = this.level.cameras.get(id);
    if (!cam) return;
    if (cam.broken) {
      this.message('Camera signal lost.', 'warn');
      return;
    }
    if (cam.sector !== 'shelter' && !this.power.powered.has(cam.sector)) {
      this.message('Camera has no power.', 'warn');
      return;
    }
    this.feedRestore = {
      pos: this.camera.position.clone(),
      quat: this.camera.quaternion.clone(),
      fov: this.camera.fov
    };
    this.feedId = id;
    const cams = [...this.level.cameras.values()];
    this.feedIndex = Math.max(0, cams.findIndex((c) => c.id === id));
    this.state = 'camera';
    this.input.unlock();
    this.ui.closeModal();
    this.ui.setPrompt(null);
    this.positionFeedCamera(cam.pos, cam.yaw);
    this.ui.setCameraFeed(true, cam.id, this.camList(), this.feedIndex);
    audio.cameraSwitch();
  }

  private camList(): Array<{ id: string; sector: string; powered: boolean; broken: boolean }> {
    return [...this.level.cameras.values()].map((c) => ({
      id: c.id,
      sector: c.sector,
      powered: c.sector === 'shelter' || this.power.powered.has(c.sector),
      broken: c.broken
    }));
  }

  private positionFeedCamera(pos: THREE.Vector3, yaw: number): void {
    this.camera.position.set(pos.x, pos.y, pos.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(-0.16, yaw + Math.PI, 0);
  }

  private updateFeed(dt: number): void {
    this.worldTime += dt;
    const cams = [...this.level.cameras.values()];
    const cam = this.level.cameras.get(this.feedId);
    if (!cam || cam.broken) {
      this.exitFeed();
      return;
    }
    const sweep = cam.yaw + Math.sin(this.worldTime * 0.35 + cam.pos.x) * 0.5;
    this.positionFeedCamera(cam.pos, sweep);
    if (this.input.wasPressed('Escape') || this.input.wasPressed('KeyE') || this.input.wasPressed('interact')) {
      this.exitFeed();
      return;
    }
    for (let i = 0; i < cams.length; i++) {
      if (this.input.wasPressed(`Digit${i + 1}`) && cams[i] && !cams[i].broken) {
        this.feedId = cams[i].id;
        this.feedIndex = i;
        this.ui.setCameraFeed(true, cams[i].id, this.camList(), i);
        audio.cameraSwitch();
      }
    }
  }

  private exitFeed(): void {
    if (this.feedRestore) {
      this.camera.position.copy(this.feedRestore.pos);
      this.camera.quaternion.copy(this.feedRestore.quat);
      this.camera.fov = this.feedRestore.fov;
      this.camera.updateProjectionMatrix();
    }
    this.ui.setCameraFeed(false);
    this.state = 'playing';
    this.feedRestore = null;
    audio.cameraSwitch();
    this.input.lock();
  }

  /* ---------- modes ---------- */

  startNewStory(): void {
    this.mode = 'story';
    this.resetRun();
    this.narrative.startStory(1);
    this.memory = emptyMemory();
    this.rebuildLevel();
    this.player.setSpawn(this.level.playerSpawn.x, this.level.playerSpawn.z, this.level.playerYaw);
    this.currentSector = 'shelter';
    this.applyPower();
    this.spawnEnemiesForStory();
    this.narrative.autoComplete(this.narrativeContext());
    this.objectivesAnnounced = false;
    this.state = 'playing';
    this.ui.hideMenu();
    this.ui.closeModal();
    this.ui.showHud();
    this.ui.toast('NIGHT 01 — WAKE', 'info');
    this.ui.subtitle('', 'The shelter is silent. The corridor door is open.', 4200);
    this.player.flashlightOn = true;
    this.autoSave();
    this.input.lock();
  }

  private startEndless(): void {
    this.mode = 'endless';
    this.resetRun();
    this.narrative.startEndless();
    this.inventory.reset();
    this.inventory.add('medkit', 2);
    this.inventory.add('battery', 2);
    this.inventory.add('fuel', 2);
    this.inventory.add('decoy', 2);
    this.inventory.add('ration', 2);
    this.memory = emptyMemory();
    this.power.resetForChallenge(80, ['corridor']);
    this.rebuildLevel();
    this.player.setSpawn(this.level.playerSpawn.x, this.level.playerSpawn.z, this.level.playerYaw);
    this.currentSector = 'shelter';
    this.applyPower();
    this.spawnEndlessWave();
    this.state = 'playing';
    this.ui.hideMenu();
    this.ui.closeModal();
    this.ui.showHud();
    this.ui.toast('ENDLESS — WAVE 01', 'info');
    this.input.lock();
  }

  startChallenge(id: string): void {
    const def = CHALLENGE_BY_ID[id];
    if (!def) return;
    this.mode = 'challenge';
    this.resetRun();
    const defObj = this.narrative.startChallenge(id);
    if (!defObj) return;
    this.inventory.reset();
    def.prep?.(this.inventory);
    this.memory = emptyMemory();
    const fuel = id === 'coldstart' ? 28 : id === 'ghostwing' ? 45 : 0;
    const powered: SectorId[] = id === 'ghostwing' ? ['corridor', 'security'] : id === 'coldstart' ? [] : [];
    this.power.resetForChallenge(fuel, powered);
    this.rebuildLevel();
    this.player.setSpawn(def.startPos[0], def.startPos[1], def.yaw);
    this.player.flashlightOn = true;
    this.survival.reset();
    this.applyPower();
    this.spawnChallengeEnemies(def.spawns, id === 'lastsignal' ? 3 : 2);
    this.narrative.autoComplete(this.narrativeContext());
    this.objectivesAnnounced = false;
    this.state = 'playing';
    this.ui.hideMenu();
    this.ui.closeModal();
    this.ui.showHud();
    this.ui.toast(`CHALLENGE — ${def.title}`, 'info');
    this.ui.subtitle('', def.desc, 5000);
    audio.powerOn();
    this.input.lock();
  }

  private finishChallenge(success: boolean, reason = ''): void {
    if (this.runEnded) return;
    this.runEnded = true;
    this.state = 'paused';
    this.input.unlock();
    const def = this.narrative.challenge;
    if (!def) return;
    const score = success ? this.narrative.computeChallengeScore() : 0;
    const best = getBestScore(def.id);
    if (success && score > best) setBestScore(def.id, score);
    const lines: string[] = [];
    lines.push(success ? `All objectives met with ${this.formatTime(this.narrative.challengeTimeLeft)} remaining.` : reason || 'Scenario aborted.');
    lines.push(`Alarms: ${this.narrative.getAlarms()} · Time elapsed: ${this.formatTime(this.narrative.elapsed)}`);
    lines.push(`Final score: ${score}`);
    this.ui.showChallengeResult(success, score, Math.max(best, score), lines);
    if (success) audio.success();
    else audio.death();
  }

  private formatTime(sec: number): string {
    const m = Math.floor(Math.max(0, sec) / 60);
    const s = Math.floor(Math.max(0, sec) % 60);
    return `${PAD(m)}:${PAD(s)}`;
  }

  private showWaveReport(): void {
    if (this.runEnded) return;
    this.state = 'paused';
    this.input.unlock();
    this.pendingReport = 'wave';
    const lines: ReportLine[] = [
      { tag: 'WAVE', text: `Wave ${PAD(this.narrative.night)} survived.` },
      { tag: 'SCORE', text: `${this.narrative.score + 250 * this.narrative.night} points banked.` },
      { tag: 'SUPPLIES', text: `${this.inventory.count('medkit')} medkits · ${this.inventory.count('fuel')} fuel · ${this.inventory.count('decoy')} decoys` }
    ];
    this.ui.showReport(`WAVE ${PAD(this.narrative.night)} CLEARED`, 'ENDLESS SURVIVAL', lines, this.runStats(), 'NEXT WAVE');
  }

  private continueEndless(): void {
    const done = this.narrative.completeEndlessWave();
    if (done) {
      this.pendingReport = 'end';
      const lines: ReportLine[] = [
        { tag: 'EXTRACTION', text: 'Five waves survived. The service elevator opens without clearance. You step in.' },
        { tag: 'SCORE', text: `${this.narrative.score} points.` },
        { tag: 'FACILITY', text: `The facility remembers ${this.memory.alarms} alarms and ${this.memory.camerasDestroyed} broken cameras.` }
      ];
      this.ui.showReport('EXTRACTION COMPLETE', 'ENDLESS SURVIVAL', lines, [{ k: 'SCORE', v: String(this.narrative.score) }], 'RETURN TO MENU');
      return;
    }
    this.pendingReport = null;
    this.spawnEndlessWave();
    this.resumeGame();
    this.ui.toast(`WAVE ${PAD(this.narrative.night)}`, 'warn');
    audio.enemyAlert();
  }

  /* ---------- spawning ---------- */

  private clearEnemies(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.group);
      e.group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && !mesh.userData.modelAsset) {
          mesh.geometry?.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) m?.dispose();
        }
      });
    }
    this.enemies = [];
  }

  private spawnEnemiesForStory(): void {
    this.clearEnemies();
    if (this.narrative.night <= 2) return;
    const def = this.narrative.currentNight;
    const sectors = def.spawns.length ? def.spawns : ['corridor' as SectorId];
    const count = Math.min(6, 1 + Math.floor(this.narrative.night / 4));
    for (let i = 0; i < count; i++) {
      const sector = sectors[i % sectors.length];
      this.spawnEnemy(sector, i);
    }
    const speed = 1 + Math.min(0.3, this.memory.powerRestores * 0.025);
    for (const e of this.enemies) e.speedScale = speed;
  }

  private spawnChallengeEnemies(sectors: SectorId[], count: number): void {
    this.clearEnemies();
    for (let i = 0; i < count; i++) {
      this.spawnEnemy(sectors[i % sectors.length], i);
    }
    for (const e of this.enemies) e.speedScale = 1;
  }

  private spawnEndlessWave(): void {
    this.clearEnemies();
    const sectors: SectorId[] = ['corridor', 'security', 'bio', 'power'];
    const count = Math.min(6, 2 + this.narrative.night);
    for (let i = 0; i < count; i++) {
      this.spawnEnemy(sectors[i % sectors.length], i);
    }
    for (const e of this.enemies) e.speedScale = 1 + this.narrative.night * 0.035;
  }

  private spawnEnemy(sector: SectorId, index: number): void {
    const route = this.level.patrols[sector] ?? this.level.patrols.corridor;
    const kind = index % 2 === 0 ? 'brute' : 'stalker';
    const enemy = new Enemy(`W-${String(index + 1).padStart(2, '0')}`, sector, route, kind);
    const start = route[index % route.length];
    const x = start[0] + (Math.random() - 0.5) * 1.2;
    const z = start[1] + (Math.random() - 0.5) * 1.2;
    enemy.spawnAt(x, z);
    enemy.group.position.set(x, 0, z);
    enemy.onAlert = (e) => {
      audio.enemyGrowl(Math.hypot(e.pos.x - this.player.pos.x, e.pos.z - this.player.pos.z));
    };
    enemy.onStep = (e) => {
      const d = Math.hypot(e.pos.x - this.player.pos.x, e.pos.z - this.player.pos.z);
      if (d < 24) audio.footstep('metal', true, d < 10 ? 0.5 : 0.18);
    };
    enemy.onTelegraph = (e) => {
      const d = Math.hypot(e.pos.x - this.player.pos.x, e.pos.z - this.player.pos.z);
      if (d < 14) audio.enemyWindup(d);
    };
    enemy.onAttack = (e) => {
      if (this.state !== 'playing') return;
      if (this.hitCooldown > 0) return;
      this.hitCooldown = 1.15;
      const dmg = 14 + Math.random() * 6;
      audio.enemySwing();
      this.survival.damage(dmg);
      this.player.damageKnockback(e.pos.x, e.pos.z);
      this.ui.damageFlash();
      audio.hurt();
      this.raiseAlarm(this.player.pos.x, this.player.pos.z, 'WARDEN CONTACT');
      this.ui.toast(`WARDEN STRIKE — ${Math.round(this.survival.health)}% HEALTH`, 'danger');
      if (!this.survival.alive) this.die();
    };
    this.scene.add(enemy.group);
    enemy.attachModel(kind);
    this.enemies.push(enemy);
  }

  /* ---------- level rebuild / power ---------- */

  private rebuildLevel(): void {
    this.clearEnemies();
    if (this.freshLevel) {
      this.freshLevel = false;
      this.level.setPowerPreview(false);
      this.player.setInteractables(this.level.interactables.values());
      this.player.flashlight.visible = false;
      this.level.setQuality(settings.data.quality);
      return;
    }
    // reuse the level: reset doors, cameras and pickups instead of paying a full rebuild
    this.level.resetForRun();
    this.player.setInteractables(this.level.interactables.values());
    this.player.flashlight.visible = false;
    this.level.setQuality(settings.data.quality);
    for (const key of this.memory.camerasSpawned) {
      const seg = Number(key.replace('seg', ''));
      if (Number.isFinite(seg) && !this.level.cameras.has(`CAM_X${seg}`)) {
        this.level.addCamera(`CAM_X${seg}`, -6 + seg * 8 + 4, 2.7, 3.0, Math.PI / 2, 'corridor');
      }
    }
    if (this.memory.hiddenRoomFound) this.level.unlockDoor('door:hidden');
  }

  /* ---------- menu / pause / reports ---------- */

  private resetRun(): void {
    this.inventory.reset();
    this.survival.reset();
    this.power.reset();
    this.memory = emptyMemory();
    this.enemies = [];
    this.decoys = [];
    this.alarmTimer = 0;
    this.camWatch = {};
    this.feedRestore = null;
    this.feedId = '';
    this.pendingReport = null;
    this.runEnded = false;
    this.objectivesAnnounced = false;
    this.enemyAlerted = false;
    this.hitCooldown = 0;
    this.ambientTimer = 24;
    this.currentSector = 'shelter';
    this.player.flashlightOn = true;
  }

  private resumeGame(): void {
    if (this.state !== 'paused') return;
    this.ui.closeModal();
    this.ui.showHud();
    this.state = 'playing';
    this.input.lock();
  }

  private pauseGame(): void {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.input.unlock();
    this.ui.setPrompt(null);
    this.ui.showPause(this.narrative.mode === 'story');
  }

  private onLockChange(locked: boolean): void {
    if (!locked && this.state === 'playing' && !this.ui.isModalOpen) {
      this.pauseGame();
    }
  }

  private onEscape(): void {
    if (this.state === 'camera') {
      this.exitFeed();
      return;
    }
    if (this.state === 'playing') {
      this.pauseGame();
      return;
    }
    if (this.state === 'paused') {
      this.resumeGame();
      return;
    }
    if (this.state === 'menu') {
      if (this.ui.isModalOpen) this.ui.closeModal();
      return;
    }
    if (this.state === 'dead' || this.state === 'ending') {
      this.toMenu();
    }
  }

  private toMenu(): void {
    this.state = 'menu';
    this.runEnded = true;
    this.clearEnemies();
    this.decoys = [];
    this.ui.closeModal();
    this.ui.hideHud();
    this.ui.setCameraFeed(false);
    document.body.classList.remove('alarm');
    this.input.unlock();
    this.player.flashlight.visible = false;
    this.level.setPowerPreview(true);
    this.ui.showMenu(this.hasSave, this.saveInfo);
    this.pendingReport = null;
    this.menuTime = 0;
    void this.refreshSaveInfo();
  }

  private handleReportContinue(): void {
    if (this.pendingReport === 'resume') {
      this.pendingReport = null;
      this.resumeGame();
      if (this.narrative.night >= 30) {
        this.ui.toast('FINAL PROTOCOL — the Deep Level decision', 'warn');
      }
      return;
    }
    if (this.pendingReport === 'wave') {
      this.continueEndless();
      return;
    }
    if (this.pendingReport === 'end') {
      this.pendingReport = null;
      this.toMenu();
      return;
    }
    this.resumeGame();
  }

  /* ---------- save / load ---------- */

  private buildSave(): SaveData {
    return {
      version: 1,
      timestamp: Date.now(),
      mode: 'story',
      night: this.narrative.night,
      player: { x: this.player.pos.x, z: this.player.pos.z, yaw: this.player.yaw, pitch: this.player.pitch },
      inventory: { ...this.inventory.items },
      memory: JSON.parse(JSON.stringify(this.memory)) as FacilityMemory,
      powered: [...this.power.powered],
      fuel: this.power.fuel,
      trustVoice: this.narrative.trustVoice,
      flags: { hiddenRoomFound: this.memory.hiddenRoomFound },
      documentsRead: [...this.inventory.documents],
      recordingsHeard: [...this.inventory.recordings],
      objectives: this.narrative.objectives.map((o) => ({ ...o })),
      survival: {
        health: this.survival.health,
        stamina: this.survival.stamina,
        battery: this.survival.battery,
        oxygen: this.survival.oxygen,
        hunger: this.survival.hunger,
        fatigue: this.survival.fatigue
      },
      alarming: this.alarmTimer > 0,
      elapsed: this.narrative.elapsed,
      score: this.narrative.score,
      doorStates: Object.fromEntries([...this.level.doors.values()].map((d) => [d.id, { open: d.open, locked: d.locked }])),
      camerasBroken: [...this.level.cameras.values()].filter((c) => c.broken).map((c) => c.id),
      collected: { ...this.inventory.collected }
    };
  }

  private autoSave(): void {
    if (this.narrative.mode !== 'story') return;
    const data = this.buildSave();
    void saves.save(data);
    this.hasSave = true;
    this.saveInfo = `NIGHT ${PAD(this.narrative.night)}`;
  }

  /** Re-applies door and camera state stored in a save after the level was reset. */
  private applySavedWorldState(data: SaveData): void {
    if (data.doorStates && typeof data.doorStates === 'object') {
      for (const [id, state] of Object.entries(data.doorStates)) {
        if (!state || typeof state.open !== 'boolean' || typeof state.locked !== 'boolean') continue;
        this.level.applyDoorState(id, state.open, state.locked);
      }
    }
    if (Array.isArray(data.camerasBroken)) {
      for (const id of data.camerasBroken) {
        if (typeof id === 'string') this.level.breakCamera(id, true);
      }
    }
  }

  private async refreshSaveInfo(): Promise<void> {
    const data = await saves.load();
    this.hasSave = data !== null;
    this.saveInfo = data ? `NIGHT ${PAD(data.night)} · ${new Date(data.timestamp).toLocaleDateString()}` : '';
    if (this.state === 'menu' && !this.ui.isModalOpen) {
      this.ui.showMenu(this.hasSave, this.saveInfo);
    }
  }

  private async loadGame(): Promise<void> {
    const data = await saves.load();
    if (!data) {
      this.ui.toast('NO CHECKPOINT FOUND', 'warn');
      return;
    }
    this.mode = 'story';
    this.resetRun();
    this.inventory.load(data.inventory, data.documentsRead, data.recordingsHeard, data.collected);
    this.memory = { ...emptyMemory(), ...data.memory };
    this.power.powered = new Set(data.powered);
    this.power.fuel = data.fuel;
    this.survival.health = data.survival.health;
    this.survival.stamina = data.survival.stamina;
    this.survival.battery = data.survival.battery;
    this.survival.oxygen = data.survival.oxygen;
    this.survival.hunger = data.survival.hunger;
    this.survival.fatigue = data.survival.fatigue;
    this.survival.alive = this.survival.health > 0;
    this.narrative.startStory(data.night, data.trustVoice);
    this.narrative.objectives = data.objectives.map((o) => ({ ...o }));
    this.narrative.elapsed = data.elapsed;
    this.narrative.score = data.score;
    this.rebuildLevel();
    this.applySavedWorldState(data);
    this.applyPower();
    this.spawnEnemiesForStory();
    this.player.setSpawn(data.player.x, data.player.z, data.player.yaw);
    this.player.pitch = data.player.pitch ?? 0;
    this.player.flashlightOn = true;
    this.currentSector = this.level.getSectorAt(data.player.x, data.player.z);
    this.alarmTimer = data.alarming ? 6 : 0;
    this.state = 'playing';
    this.runEnded = false;
    this.objectivesAnnounced = false;
    this.ui.hideMenu();
    this.ui.closeModal();
    this.ui.showHud();
    this.ui.toast(`CHECKPOINT RESTORED — NIGHT ${PAD(this.narrative.night)}`, 'info');
    this.narrative.autoComplete(this.narrativeContext());
    this.hasSave = true;
    this.input.lock();
  }

  private handleAction(action: string, value?: string): void {
    switch (action) {
      case 'continue':
        void this.loadGame();
        break;
      case 'newgame':
        if (this.hasSave) {
          this.ui.showConfirm('NEW CAMPAIGN', 'EXISTING LOCAL DATA WILL BE OVERWRITTEN', 'Beginning a new campaign replaces the current checkpoint. The facility remembers only the latest version of you.', 'newgame-confirm', 'BEGIN NEW CAMPAIGN');
        } else {
          this.startNewStory();
        }
        break;
      case 'newgame-confirm':
        void saves.clear();
        this.startNewStory();
        break;
      case 'endless':
        this.startEndless();
        break;
      case 'challenges':
        this.ui.showChallenges(this.bestScores());
        break;
      case 'start-challenge':
        if (value) this.startChallenge(value);
        break;
      case 'settings':
        this.ui.showSettings();
        break;
      case 'credits':
        this.ui.showCredits();
        break;
      case 'controls':
        this.ui.showControls();
        break;
      case 'close-modal':
        this.closeTopModal();
        break;
      case 'resume':
        this.resumeGame();
        break;
      case 'manual-save':
        this.saveCheckpoint();
        break;
      case 'abandon':
        this.toMenu();
        break;
      case 'retry':
        void this.loadGame();
        break;
      case 'menu':
        this.toMenu();
        break;
      case 'report-continue':
        this.handleReportContinue();
        break;
      case 'power-toggle':
        if (value) this.togglePower(value as SectorId);
        break;
      case 'camera-feed':
        if (value) this.enterCameraFeed(value);
        break;
      case 'radio-choice':
        if (value) this.handleRadioChoice(value);
        break;
      case 'keypad-submit':
        this.handleKeypadSubmit(value ?? '');
        break;
      case 'doc-select':
        break;
      default:
        break;
    }
  }

  private closeTopModal(): void {
    if (this.state === 'menu') {
      this.ui.closeModal();
      return;
    }
    if (this.state === 'paused') {
      if (this.runEnded) {
        this.toMenu();
        return;
      }
      this.resumeGame();
      return;
    }
    if (this.state === 'dead' || this.state === 'ending') {
      this.toMenu();
      return;
    }
    this.ui.closeModal();
  }

  private bestScores(): Record<string, number> {
    const scores: Record<string, number> = {};
    for (const id of Object.keys(CHALLENGE_BY_ID)) scores[id] = getBestScore(id);
    return scores;
  }

  private narrativeContext() {
    return {
      hasItem: (item: ItemId, count = 1) => this.inventory.has(item, count),
      hasCollected: (item: ItemId, count = 1) => this.inventory.hasCollected(item, count),
      hasDocument: (id: string) => this.inventory.documents.has(id),
      powered: this.power.powered,
      trust: this.narrative.trustVoice,
      hiddenRoomFound: this.memory.hiddenRoomFound,
      documents: this.inventory.documents,
      memoryCameras: this.memory.camerasDestroyed
    };
  }

  private lineOfSight(x1: number, z1: number, x2: number, z2: number): boolean {
    const dx = x2 - x1;
    const dz = z2 - z1;
    for (const c of this.level.colliders) {
      if (!c.active || c.maxY < 1.2) continue;
      // ignore a collider that contains the ray origin (e.g. a camera mounted in a wall)
      if (x1 >= c.minX - 0.06 && x1 <= c.maxX + 0.06 && z1 >= c.minZ - 0.06 && z1 <= c.maxZ + 0.06) continue;
      let tmin = 0;
      let tmax = 1;
      let blocked = false;
      for (const axis of [0, 1] as const) {
        const p = axis === 0 ? x1 : z1;
        const d = axis === 0 ? dx : dz;
        const min = axis === 0 ? c.minX : c.minZ;
        const max = axis === 0 ? c.maxX : c.maxZ;
        if (Math.abs(d) < 1e-8) {
          if (p < min || p > max) {
            blocked = true;
            break;
          }
        } else {
          let t1 = (min - p) / d;
          let t2 = (max - p) / d;
          if (t1 > t2) [t1, t2] = [t2, t1];
          tmin = Math.max(tmin, t1);
          tmax = Math.min(tmax, t2);
          if (tmin > tmax) {
            blocked = true;
            break;
          }
        }
      }
      if (!blocked) return false;
    }
    return true;
  }

  /* ---------- QA / debug ---------- */

  private exposeDebug(): void {
    const api = {
      state: () => this.state,
      mode: () => this.mode,
      startStory: (night = 1) => {
        this.startNewStory();
        if (night > 1) {
          this.narrative.startStory(night);
          this.spawnEnemiesForStory();
          this.autoSave();
        }
      },
      load: () => void this.loadGame(),
      menu: () => this.toMenu(),
      save: () => this.saveCheckpoint(),
      teleport: (x: number, z: number, yaw = 0) => {
        this.player.teleport(x, z);
        this.player.yaw = yaw;
      },
      teleportTo: (id: string) => this.debugTeleportTo(id),
      use: (id: string) => {
        const spec = this.level.interactables.get(id);
        if (!spec) return 'missing interactable';
        spec.onUse?.();
        return 'used ' + id;
      },
      give: (item: ItemId, n = 1) => this.inventory.add(item, n),
      power: () => [...this.power.powered],
      setPower: (sector: SectorId) => this.togglePower(sector),
      objectives: () => this.narrative.objectives.map((o) => ({ id: o.id, text: o.text, done: o.done, progress: o.progress })),
      night: () => this.narrative.night,
      trust: () => this.narrative.trustVoice,
      player: () => ({ x: this.player.pos.x, z: this.player.pos.z, yaw: this.player.yaw, sector: this.currentSector, health: this.survival.health }),
      enemies: () => this.enemies.map((e) => ({ id: e.id, x: e.pos.x, z: e.pos.z, state: e.state, suspicion: e.suspicion })),
      cameras: () => [...this.level.cameras.values()].map((c) => ({ id: c.id, sector: c.sector, broken: c.broken })),
      doors: () => [...this.level.doors.values()].map((d) => ({ id: d.id, open: d.open, locked: d.locked })),
      docs: () => [...this.inventory.documents],
      collected: () => ({ ...this.inventory.collected }),
      audio: () => ({ state: audio.ctx?.state ?? 'none', volume: settings.data.volume, samples: audio.sampleCount }),
      audioInit: () => {
        audio.init();
        return { state: audio.ctx?.state ?? 'none', samples: audio.sampleCount };
      },
      state_: () => ({
        night: this.narrative.night,
        mode: this.mode,
        state: this.state,
        objectives: this.narrative.objectives,
        power: [...this.power.powered],
        fuel: this.power.fuel,
        trust: this.narrative.trustVoice,
        health: this.survival.health,
        memory: this.memory,
        docs: [...this.inventory.documents],
        enemies: this.enemies.length,
        alarm: this.alarmTimer
      }),
      addDoc: (id: string) => this.inventory.markDoc(id),
      hud: () => document.getElementById('hud')?.className,
      click: (action: string, value?: string) => this.handleAction(action, value),
      setState: (s: PlayState) => {
        this.state = s;
      }
    };
    (window as unknown as { __bp: typeof api }).__bp = api;
  }

  private debugTeleportTo(id: string): string {
    const spec = this.level.interactables.get(id);
    if (!spec) return 'missing';
    const dx = -0.9;
    const dz = -1.1;
    this.player.teleport(spec.pos.x + dx, spec.pos.z + dz);
    const vx = spec.pos.x - this.player.pos.x;
    const vz = spec.pos.z - this.player.pos.z;
    this.player.yaw = Math.atan2(-vx, -vz);
    this.player.pitch = 0;
    return `at ${spec.pos.x.toFixed(1)},${spec.pos.z.toFixed(1)}`;
  }
}
