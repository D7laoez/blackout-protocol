import type { GameMode, InventoryData, Objective, SectorId } from '../types';
import { CHALLENGES, DOC_BY_ID, DOCUMENTS, ENDINGS, type RadioChoice } from '../data/lore';
import { CHALLENGE_BY_ID, CHALLENGES as ALL_CHALLENGES } from '../data/lore';
import { settings } from '../core/Settings';
import { audio } from '../core/Audio';
import { setLanguage as setI18nLanguage, tr } from '../i18n';

export interface HudState {
  health: number;
  stamina: number;
  battery: number;
  oxygen: number;
  hunger: number;
  fatigue: number;
  flashlightOn: boolean;
  night: number;
  clock: string;
  sector: string;
  mode: GameMode;
  objectives: Objective[];
  objectiveText: string;
  chips: Array<{ label: string; count: number }>;
  alarms: number;
  challengeTime?: number;
  endlessWave?: number;
  score?: number;
}

export interface MapData {
  sectors: Array<{ id: SectorId; name: string; x1: number; z1: number; x2: number; z2: number; powered: boolean; current: boolean }>;
  doors: Array<{ x: number; z: number; locked: boolean; open: boolean }>;
  player: { x: number; z: number; yaw: number };
  enemies: Array<{ x: number; z: number }>;
  hidden: boolean;
}

export interface ReportLine {
  tag: string;
  text: string;
}

export interface StatLine {
  k: string;
  v: string;
}

export class UI {
  root: HTMLElement;
  onAction: (action: string, value?: string) => void = () => {};
  modalKey = '';
  private hudEl: HTMLElement | null = null;
  private modalEl: HTMLElement | null = null;
  private menuEl: HTMLElement | null = null;
  private camEl: HTMLElement | null = null;
  private promptEl: HTMLElement | null = null;
  private crosshairEl: HTMLElement | null = null;
  private subtitlesEl: HTMLElement | null = null;
  private toastStack: HTMLElement | null = null;
  private radioToastEl: HTMLElement | null = null;
  private keypadCode = '';
  private keypadDoor = '';
  private subtitleTimer: number | null = null;
  private toastTimer: number | null = null;
  private lastObjective = '';
  private lastChips = '';
  private mapData: MapData | null = null;

  private menuHasSave = false;
  private menuInfo = '';

  constructor(root: HTMLElement) {
    this.root = root;
    setI18nLanguage(settings.data.language);
    root.innerHTML = this.menuMarkup() + this.hudMarkup() + '<div class="modal hidden" id="modal"></div><div id="cam-overlay"></div>';
    this.menuEl = root.querySelector('#screen-menu');
    this.hudEl = root.querySelector('#hud');
    this.modalEl = root.querySelector('#modal');
    this.camEl = root.querySelector('#cam-overlay');
    this.promptEl = root.querySelector('#prompt');
    this.crosshairEl = root.querySelector('#crosshair');
    this.subtitlesEl = root.querySelector('#subtitles');
    this.toastStack = root.querySelector('#toast-stack');
    this.radioToastEl = root.querySelector('#radio-toast');
    this.bind();
  }

  private menuMarkup(): string {
    return `
    <div class="screen menu-screen" id="screen-menu">
      <div class="menu-top">
        <div>HALCYON-9 <span class="dot">●</span> ${tr('EMERGENCY PROTOCOL')}</div>
        <div id="menu-save-info">${tr('NO LOCAL DATA')}</div>
      </div>
      <div class="menu-main">
        <div class="kicker">${tr('SURVIVAL / MYSTERY / 30 NIGHTS')}</div>
        <h1 class="title"><span class="t1">BLACKOUT</span><span class="t2">PROTOCOL</span></h1>
        <p class="tagline">${tr('The lights went out. The facility is still awake.')}</p>
        <div class="menu-buttons">
          <button class="btn primary" data-action="continue" id="btn-continue">${tr('CONTINUE')} <span class="hint" id="continue-hint">NIGHT 01</span></button>
          <button class="btn" data-action="newgame">${tr('NEW GAME')} <span class="hint">${tr('30 NIGHTS')}</span></button>
          <button class="btn" data-action="endless">${tr('ENDLESS SURVIVAL')} <span class="hint">${tr('5 WAVES')}</span></button>
          <button class="btn" data-action="challenges">${tr('CHALLENGES')} <span class="hint">03</span></button>
          <button class="btn" data-action="settings">${tr('SETTINGS')}</button>
          <button class="btn" data-action="credits">${tr('CREDITS')}</button>
        </div>
      </div>
      <div class="menu-bottom">
        <div class="sound"><span class="bars"><i></i><i></i><i></i></span> ${tr('AUDIO RECOMMENDED')} <span style="opacity:.35">// V1.0</span></div>
        <div>${tr('CLICK TO CAPTURE MOUSE')} <span style="opacity:.35">//</span> ${tr('ESC TO PAUSE')}</div>
      </div>
    </div>`;
  }

  private hudMarkup(): string {
    return `
    <div id="hud" class="hidden">
      <div class="hud-top">
        <div class="objective-panel">
          <div class="o-label">${tr('CURRENT OBJECTIVE')}</div>
          <div id="objective-text">—</div>
          <div id="objective-list"></div>
        </div>
        <div class="night-panel">
          <div id="night-label">NIGHT 01</div>
          <div id="clock">00:00</div>
          <div id="sector-label">SHELTER</div>
          <div id="score-label"></div>
        </div>
      </div>
      <div class="crosshair" id="crosshair"></div>
      <div class="prompt" id="prompt"><span class="key" id="prompt-key">E</span><span id="prompt-text">—</span><span class="sub" id="prompt-sub"></span></div>
      <div class="hud-bottom-left">
        <div class="vitals">
          <div class="vital" data-v="health"><span class="v-label">HP</span><div class="v-track"><i id="bar-health"></i></div><span class="v-num" id="num-health">100</span></div>
          <div class="vital" data-v="stamina"><span class="v-label">STM</span><div class="v-track"><i id="bar-stamina"></i></div><span class="v-num" id="num-stamina">100</span></div>
          <div class="vital" data-v="battery"><span class="v-label">BAT</span><div class="v-track"><i id="bar-battery"></i></div><span class="v-num" id="num-battery">100</span></div>
          <div class="vital" data-v="oxygen"><span class="v-label">O2</span><div class="v-track"><i id="bar-oxygen"></i></div><span class="v-num" id="num-oxygen">100</span></div>
        </div>
        <div class="status-icons">
          <span id="status-light">LIGHT OFF</span>
          <span id="status-hunger">FED</span>
          <span id="status-alarm">QUIET</span>
          <span id="status-condition">STABLE</span>
        </div>
      </div>
      <div class="hud-bottom-right">
        <div class="inv-chips" id="inv-chips"></div>
        <div class="controls-hint">${tr('WASD MOVE · E USE · F LIGHT · G DECOY · H MEDKIT · O FILTER · I INV · Q DOCS · M MAP · ESC PAUSE')}</div>
      </div>
      <div id="subtitles"></div>
      <div id="radio-toast"><div class="r-label">${tr('CHANNEL 3')}</div><div id="radio-toast-text"></div></div>
      <div id="toast-stack"></div>
      <div id="damage-vignette"></div>
      <div class="touch-ui" id="touch-ui">
        <div class="joy" id="joy"><div class="joy-knob" id="joy-knob"></div></div>
        <div class="look-zone" id="look-zone"></div>
        <div class="touch-buttons">
          <button class="tbtn" data-t="interact" aria-label="Interact">USE</button>
          <button class="tbtn small" data-t="flash">LIGHT</button>
          <button class="tbtn small" data-t="map">MAP</button>
          <button class="tbtn small" data-t="crouch">CROUCH</button>
          <button class="tbtn small" data-t="sprint">RUN</button>
          <button class="tbtn small" data-t="jump">JUMP</button>
          <button class="tbtn small" data-t="inventory">INV</button>
          <button class="tbtn small" data-t="docs">DOCS</button>
        </div>
      </div>
    </div>`;
  }

  private bind(): void {
    this.root.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const actionEl = target.closest<HTMLElement>('[data-action]');
      if (actionEl) {
        audio.uiClick();
        const action = actionEl.dataset.action!;
        const value = actionEl.dataset.value;
        if (action === 'close-modal') {
          this.closeModal();
          this.onAction('close-modal');
        } else if (action === 'keypad-digit') {
          this.keypadDigit(actionEl.dataset.key ?? '');
        } else if (action === 'keypad-clear') {
          this.keypadCode = '';
          this.updateKeypadDisplay();
        } else if (action === 'keypad-submit') {
          this.onAction('keypad-submit', this.keypadCode);
        } else if (action === 'keypad-cancel') {
          this.closeModal();
          this.onAction('close-modal');
        } else if (action.startsWith('set-quality')) {
          settings.data.quality = action.replace('set-quality-', '') as 'low' | 'medium' | 'high';
          settings.save();
          this.refreshSettings();
        } else if (action.startsWith('set-language-')) {
          settings.data.language = action.endsWith('-ar') ? 'ar' : 'en';
          settings.save();
          this.applyLanguage();
          this.showSettings();
        } else if (action === 'settings-reset') {
          settings.data.sensitivity = 1;
          settings.data.volume = 0.8;
          settings.data.quality = 'high';
          settings.data.shadows = true;
          settings.data.resolutionScale = 1;
          settings.data.fov = 72;
          settings.data.invertY = false;
          settings.data.headBob = true;
          settings.data.subtitles = true;
          settings.save();
          this.refreshSettings();
        } else {
          this.onAction(action, value);
        }
        return;
      }
      const keyEl = target.closest<HTMLElement>('[data-key]');
      if (keyEl) {
        this.keypadDigit(keyEl.dataset.key ?? '');
        return;
      }
      const camEl = target.closest<HTMLElement>('[data-cam]');
      if (camEl) {
        this.onAction('camera-feed', camEl.dataset.cam);
        return;
      }
      const sectorEl = target.closest<HTMLElement>('[data-sector]');
      if (sectorEl) {
        this.onAction('power-toggle', sectorEl.dataset.sector);
        return;
      }
      const docEl = target.closest<HTMLElement>('[data-doc]');
      if (docEl) {
        this.openDocById(docEl.dataset.doc!);
      }
    });

    this.root.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement;
      const key = el.dataset.setting;
      if (!key) return;
      if (key === 'sensitivity') settings.data.sensitivity = Number(el.value);
      if (key === 'volume') settings.data.volume = Number(el.value);
      if (key === 'resolution') settings.data.resolutionScale = Number(el.value);
      if (key === 'fov') settings.data.fov = Number(el.value);
      settings.save();
      this.refreshSettingLabels();
    });

    this.root.addEventListener('change', (e) => {
      const el = e.target as HTMLInputElement;
      const key = el.dataset.setting;
      if (!key) return;
      if (key === 'shadows') settings.data.shadows = el.checked;
      if (key === 'invertY') settings.data.invertY = el.checked;
      if (key === 'headBob') settings.data.headBob = el.checked;
      if (key === 'subtitles') settings.data.subtitles = el.checked;
      if (key === 'touch') settings.data.touch = el.checked;
      settings.save();
    });

    document.addEventListener('keydown', (e) => {
      if (!this.modalEl || this.modalEl.classList.contains('hidden')) return;
      if (this.modalKey !== 'keypad') return;
      if (/^[0-9]$/.test(e.key)) {
        this.keypadDigit(e.key);
        e.preventDefault();
      } else if (e.key === 'Enter') {
        this.onAction('keypad-submit', this.keypadCode);
        e.preventDefault();
      } else if (e.key === 'Backspace') {
        this.keypadCode = this.keypadCode.slice(0, -1);
        this.updateKeypadDisplay();
      } else if (e.key === 'Escape') {
        this.closeModal();
        this.onAction('close-modal');
        e.preventDefault();
        e.stopPropagation();
      } else {
        e.stopPropagation();
      }
    });
  }

  /* ---------- menu / screens ---------- */

  showMenu(hasSave: boolean, info = ''): void {
    this.hideHud();
    this.closeModal();
    this.setCameraFeed(false);
    this.menuHasSave = hasSave;
    this.menuInfo = info;
    this.menuEl?.classList.remove('hidden');
    this.applyMenuState();
  }

  private applyMenuState(): void {
    const cont = this.root.querySelector('#btn-continue') as HTMLButtonElement | null;
    if (cont) cont.disabled = !this.menuHasSave;
    const infoEl = this.root.querySelector('#menu-save-info');
    if (infoEl) infoEl.textContent = this.menuHasSave ? this.menuInfo : tr('NO LOCAL DATA');
    const hint = this.root.querySelector('#continue-hint');
    if (hint) hint.textContent = this.menuHasSave ? this.menuInfo : tr('NO SAVE');
  }

  /** Applies the saved language to the document, menu and static HUD labels. */
  applyLanguage(): void {
    setI18nLanguage(settings.data.language);
    if (this.menuEl) {
      const wasHidden = this.menuEl.classList.contains('hidden');
      this.menuEl.outerHTML = this.menuMarkup();
      this.menuEl = this.root.querySelector('#screen-menu');
      if (wasHidden) this.menuEl?.classList.add('hidden');
      this.applyMenuState();
    }
    const oLabel = this.root.querySelector('.o-label');
    if (oLabel) oLabel.textContent = tr('CURRENT OBJECTIVE');
    const controls = this.root.querySelector('.controls-hint');
    if (controls) controls.textContent = tr('WASD MOVE · E USE · F LIGHT · G DECOY · H MEDKIT · O FILTER · I INV · Q DOCS · M MAP · ESC PAUSE');
    const radio = this.root.querySelector('#radio-toast .r-label');
    if (radio) radio.textContent = tr('CHANNEL 3');
  }

  hideMenu(): void {
    this.menuEl?.classList.add('hidden');
  }

  showHud(): void {
    this.hudEl?.classList.remove('hidden');
    this.applyTouch();
  }

  hideHud(): void {
    this.hudEl?.classList.add('hidden');
  }

  private applyTouch(): void {
    const touch = this.root.querySelector('#touch-ui');
    if (!touch) return;
    touch.classList.toggle('enabled', settings.data.touch);
  }

  setTouchEnabled(on: boolean): void {
    settings.data.touch = on;
    settings.save();
    this.applyTouch();
  }

  bindTouchInput(bind: (root: HTMLElement) => void): void {
    const el = this.root.querySelector('#touch-ui') as HTMLElement | null;
    if (el) bind(el);
  }

  updateHud(s: HudState): void {
    this.setBar('health', s.health);
    this.setBar('stamina', s.stamina);
    this.setBar('battery', s.battery);
    this.setBar('oxygen', s.oxygen);
    const light = this.root.querySelector('#status-light');
    if (light) {
      light.textContent = tr(s.flashlightOn ? 'LIGHT ON' : 'LIGHT OFF');
      light.classList.toggle('on', s.flashlightOn);
    }
    const hunger = this.root.querySelector<HTMLElement>('#status-hunger');
    if (hunger) {
      hunger.textContent = s.hunger < 25 ? tr('STARVING') : s.hunger < 60 ? tr('HUNGRY') : tr('FED');
      hunger.style.color = s.hunger < 25 ? 'var(--danger)' : '';
    }
    const alarm = this.root.querySelector<HTMLElement>('#status-alarm');
    if (alarm) {
      alarm.textContent = s.alarms > 0 ? tr('ALERT') : tr('QUIET');
      alarm.style.color = s.alarms > 0 ? 'var(--danger)' : '';
    }
    const nightLabel = this.root.querySelector('#night-label');
    if (nightLabel) {
      if (s.mode === 'story') nightLabel.textContent = `${tr('NIGHT')} ${String(s.night).padStart(2, '0')} / 30`;
      else if (s.mode === 'endless') nightLabel.textContent = `${tr('WAVE')} ${String(s.night).padStart(2, '0')} / 05`;
      else nightLabel.textContent = tr('CHALLENGE');
    }
    const clock = this.root.querySelector<HTMLElement>('#clock');
    if (clock) {
      clock.textContent = s.challengeTime !== undefined ? this.formatTime(s.challengeTime) : s.clock;
      clock.style.color = s.challengeTime !== undefined && s.challengeTime < 30 ? 'var(--danger)' : '';
    }
    const sector = this.root.querySelector('#sector-label');
    if (sector) sector.textContent = tr(s.sector);
    const score = this.root.querySelector<HTMLElement>('#score-label');
    if (score) {
      if (s.mode !== 'story' && s.score !== undefined) {
        score.textContent = `${tr('SCORE')} ${String(Math.max(0, Math.round(s.score))).padStart(5, '0')}`;
        score.style.display = 'block';
      } else {
        score.textContent = '';
        score.style.display = 'none';
      }
    }
    const objText = this.root.querySelector('#objective-text');
    if (objText) objText.textContent = tr(s.objectiveText);
    const list = this.root.querySelector('#objective-list');
    if (list) {
      const html = s.objectives
        .map((o) => {
          const progress = o.count && o.count > 1 && o.type === 'survive' ? ` (${Math.floor(o.progress ?? 0)}/${o.count}s)` : o.count && o.count > 1 ? ` (${Math.min(o.progress ?? 0, o.count)}/${o.count})` : '';
          return `<div class="${o.done ? 'done' : ''}">${o.done ? '✓' : '›'} ${this.escape(tr(o.text))}${progress}</div>`;
        })
        .join('');
      if (html !== this.lastObjective) {
        list.innerHTML = html;
        this.lastObjective = html;
      }
    }
    const chips = this.root.querySelector('#inv-chips');
    if (chips) {
      const html = s.chips.map((c) => `<span class="chip">${this.escape(c.label)} <b>${c.count}</b></span>`).join('');
      if (html !== this.lastChips) {
        chips.innerHTML = html;
        this.lastChips = html;
      }
    }
    document.body.classList.toggle('alarm', s.alarms > 0);
    const vig = this.root.querySelector('#damage-vignette');
    if (vig) vig.classList.toggle('critical', s.health < 30);
    const condition = this.root.querySelector('#status-condition');
    if (condition) {
      condition.textContent = tr(s.health < 30 ? 'CRITICAL' : 'STABLE');
      condition.classList.toggle('critical', s.health < 30);
    }
  }

  private formatTime(sec: number): string {
    const m = Math.floor(Math.max(0, sec) / 60);
    const s = Math.floor(Math.max(0, sec) % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  private setBar(name: string, value: number): void {
    const bar = this.root.querySelector(`#bar-${name}`) as HTMLElement | null;
    if (bar) bar.style.width = `${Math.max(0, Math.min(100, value))}%`;
    const num = this.root.querySelector(`#num-${name}`);
    if (num) num.textContent = String(Math.round(value));
    const row = this.root.querySelector(`.vital[data-v="${name}"]`);
    if (row) row.classList.toggle('low', value < 25);
  }

  setPrompt(text: string | null, sub = '', key = 'E'): void {
    if (!this.promptEl) return;
    if (!text) {
      this.promptEl.classList.remove('show');
      this.crosshairEl?.classList.remove('active');
      return;
    }
    const t = this.root.querySelector('#prompt-text');
    const sEl = this.root.querySelector('#prompt-sub');
    const k = this.root.querySelector('#prompt-key');
    if (t) t.textContent = text;
    if (sEl) sEl.textContent = sub ? `— ${sub}` : '';
    if (k) k.textContent = key;
    this.promptEl.classList.add('show');
    this.crosshairEl?.classList.add('active');
  }

  subtitle(speaker: string, text: string, duration = 4200): void {
    if (!this.subtitlesEl) return;
    if (!settings.data.subtitles) return;
    this.subtitlesEl.innerHTML = `${speaker ? `<span class="who">${this.escape(speaker)}</span>` : ''}${this.escape(text)}`;
    this.subtitlesEl.classList.add('show');
    if (this.subtitleTimer) window.clearTimeout(this.subtitleTimer);
    this.subtitleTimer = window.setTimeout(() => this.subtitlesEl?.classList.remove('show'), duration);
  }

  toast(text: string, kind: 'info' | 'warn' | 'danger' = 'info'): void {
    if (!this.toastStack) return;
    const div = document.createElement('div');
    div.className = `toast ${kind === 'info' ? '' : kind}`;
    div.textContent = text;
    this.toastStack.appendChild(div);
    window.setTimeout(() => div.remove(), 4200);
  }

  radioToast(text: string): void {
    if (!this.radioToastEl) return;
    const t = this.root.querySelector('#radio-toast-text');
    if (t) t.textContent = text;
    this.radioToastEl.classList.add('show');
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.radioToastEl?.classList.remove('show'), 5600);
  }

  damageFlash(): void {
    const el = this.root.querySelector('#damage-vignette');
    if (!el) return;
    el.classList.add('hit');
    window.setTimeout(() => el.classList.remove('hit'), 160);
  }

  /* ---------- modal plumbing ---------- */

  private modal(title: string, sub: string, body: string, foot: string, cls = ''): void {
    if (!this.modalEl) return;
    this.modalEl.className = `modal ${cls}`;
    this.modalEl.innerHTML = `
      <div class="modal-panel">
        <div class="modal-head">
          <div><h2>${this.escape(title)}</h2>${sub ? `<div class="sub">${this.escape(sub)}</div>` : ''}</div>
          <button class="x" data-action="close-modal" aria-label="Close">✕</button>
        </div>
        <div class="modal-body">${body}</div>
        ${foot ? `<div class="modal-foot">${foot}</div>` : ''}
      </div>`;
    this.modalEl.classList.remove('hidden');
    this.modalKey = title.toLowerCase();
  }

  closeModal(): void {
    if (!this.modalEl) return;
    this.modalEl.classList.add('hidden');
    this.modalKey = '';
    this.keypadCode = '';
  }

  get isModalOpen(): boolean {
    return this.modalEl !== null && !this.modalEl.classList.contains('hidden');
  }

  private escape(s: string): string {
    return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] ?? c));
  }

  /* ---------- pause / settings / credits ---------- */

  showPause(canSave: boolean): void {
    const body = `
      <div class="pause-wrap">
        <button class="btn primary" data-action="resume">${tr('RESUME')}</button>
        <button class="btn" data-action="manual-save" ${canSave ? '' : 'disabled'}>${tr('SAVE STATE')} <span class="hint">${tr('CHECKPOINT')}</span></button>
        <button class="btn" data-action="settings">${tr('SETTINGS')}</button>
        <button class="btn" data-action="controls">${tr('CONTROLS')}</button>
        <button class="btn" data-action="abandon">${tr('ABANDON RUN')}</button>
      </div>
      <div class="divider"></div>
      <div class="panel-note">${tr('The facility remembers. Doors you leave open, cameras you break and conversations you ignore are stored in the facility state and change how it hunts you.')}</div>`;
    this.modal(tr('PAUSED'), tr('HALCYON-9 // SIMULATION SUSPENDED'), body, '');
    this.modalKey = 'pause';
  }

  showControls(): void {
    const rows: Array<[string, string]> = [
      ['W A S D', 'Move'],
      ['MOUSE', 'Look around'],
      ['SHIFT', 'Sprint'],
      ['CTRL / C', 'Crouch (quieter, slower)'],
      ['SPACE', 'Jump'],
      ['E', 'Interact / use'],
      ['F', 'Toggle flashlight'],
      ['G', 'Throw noise decoy'],
      ['H', 'Use medical kit'],
      ['1', 'Eat ration'],
      ['I / TAB', 'Inventory'],
      ['Q', 'Documents'],
      ['M', 'Facility map'],
      ['ESC', 'Pause / exit camera feed'],
      ['POINTER LOCK', 'Click the game view to capture the mouse']
    ];
    this.modal(
      tr('CONTROLS'),
      tr('FIELD MANUAL'),
      `<div class="stat-grid">${rows.map(([k, v]) => `<div class="stat-cell"><div class="k">${this.escape(tr(k))}</div><div class="v" style="font-size:12px">${this.escape(tr(v))}</div></div>`).join('')}</div>`,
      `<button class="btn" data-action="resume">${tr('BACK')}</button>`
    );
    this.modalKey = 'controls';
  }

  showSettings(): void {
    const s = settings.data;
    const body = `
      <div class="setting-row">
        <div class="lab">${tr('MOUSE SENSITIVITY')} <span class="hint">${tr('Camera speed')}</span></div>
        <div><input type="range" min="0.2" max="2.4" step="0.05" value="${s.sensitivity}" data-setting="sensitivity" /><div class="panel-note" id="lbl-sensitivity">${s.sensitivity.toFixed(2)}×</div></div>
      </div>
      <div class="setting-row">
        <div class="lab">${tr('MASTER VOLUME')} <span class="hint">${tr('Ambient, effects and radio')}</span></div>
        <div><input type="range" min="0" max="1" step="0.05" value="${s.volume}" data-setting="volume" /><div class="panel-note" id="lbl-volume">${Math.round(s.volume * 100)}%</div></div>
      </div>
      <div class="setting-row">
        <div class="lab">${tr('GRAPHICS QUALITY')} <span class="hint">${tr('Render resolution and effects')}</span></div>
        <div class="seg">
          ${(['low', 'medium', 'high'] as const).map((q) => `<button class="${s.quality === q ? 'on' : ''}" data-action="set-quality-${q}">${q.toUpperCase()}</button>`).join('')}
        </div>
      </div>
      <div class="setting-row">
        <div class="lab">${tr('RESOLUTION SCALE')} <span class="hint">${tr('Lower for weak GPUs')}</span></div>
        <div><input type="range" min="0.5" max="1" step="0.05" value="${s.resolutionScale}" data-setting="resolution" /><div class="panel-note" id="lbl-resolution">${Math.round(s.resolutionScale * 100)}%</div></div>
      </div>
      <div class="setting-row">
        <div class="lab">${tr('FIELD OF VIEW')} <span class="hint">${tr('Camera lens')}</span></div>
        <div><input type="range" min="60" max="90" step="1" value="${s.fov}" data-setting="fov" /><div class="panel-note" id="lbl-fov">${s.fov}°</div></div>
      </div>
      <div class="setting-row">
        <div class="lab">${tr('DYNAMIC SHADOWS')} <span class="hint">${tr('Flashlight shadows')}</span></div>
        <div><input type="checkbox" data-setting="shadows" ${s.shadows ? 'checked' : ''} /></div>
      </div>
      <div class="setting-row">
        <div class="lab">${tr('INVERT Y')} <span class="hint">${tr('Mouse look')}</span></div>
        <div><input type="checkbox" data-setting="invertY" ${s.invertY ? 'checked' : ''} /></div>
      </div>
      <div class="setting-row">
        <div class="lab">${tr('HEAD BOB')} <span class="hint">${tr('Camera movement')}</span></div>
        <div><input type="checkbox" data-setting="headBob" ${s.headBob ? 'checked' : ''} /></div>
      </div>
      <div class="setting-row">
        <div class="lab">${tr('SUBTITLES')} <span class="hint">${tr('Radio and voice')}</span></div>
        <div><input type="checkbox" data-setting="subtitles" ${s.subtitles ? 'checked' : ''} /></div>
      </div>
      <div class="setting-row">
        <div class="lab">${tr('TOUCH CONTROLS')} <span class="hint">${tr('Virtual joystick')}</span></div>
        <div><input type="checkbox" data-setting="touch" ${s.touch ? 'checked' : ''} /></div>
      </div>
      <div class="setting-row">
        <div class="lab">${tr('LANGUAGE')} <span class="hint">${tr('Interface language')}</span></div>
        <div class="seg">
          <button class="${s.language === 'en' ? 'on' : ''}" data-action="set-language-en">ENGLISH</button>
          <button class="${s.language === 'ar' ? 'on' : ''}" data-action="set-language-ar">العربية</button>
        </div>
      </div>`;
    this.modal(tr('SETTINGS'), tr('SYSTEM CONFIGURATION'), body, `<button class="btn" data-action="settings-reset">${tr('RESET DEFAULTS')}</button><button class="btn primary" data-action="close-modal">${tr('CLOSE')}</button>`);
    this.modalKey = 'settings';
  }

  private refreshSettings(): void {
    if (this.modalKey === 'settings') this.showSettings();
  }

  private refreshSettingLabels(): void {
    const set = (id: string, text: string) => {
      const el = this.root.querySelector(`#${id}`);
      if (el) el.textContent = text;
    };
    set('lbl-sensitivity', `${settings.data.sensitivity.toFixed(2)}×`);
    set('lbl-volume', `${Math.round(settings.data.volume * 100)}%`);
    set('lbl-resolution', `${Math.round(settings.data.resolutionScale * 100)}%`);
    set('lbl-fov', `${settings.data.fov}°`);
  }

  showConfirm(title: string, sub: string, text: string, action: string, label: string): void {
    const body = `<div class="panel-note" style="font-size:14px;line-height:1.6">${this.escape(text)}</div>`;
    this.modal(title, sub, body, `<button class="btn" data-action="close-modal">CANCEL</button><button class="btn primary" data-action="${action}">${this.escape(label)}</button>`);
    this.modalKey = 'confirm';
  }

  showCredits(): void {    const body = `
      <div class="credits-body">
        <h3>BLACKOUT PROTOCOL</h3>
        <p>A browser survival thriller. Built with Three.js and TypeScript.<br/>Facility geometry, textures and UI are generated in code. Footstep, door and impact sounds are CC0 recordings by Kenney (kenney.nl).</p>
        <h3>DESIGN & ENGINEERING</h3>
        <p>Procedural facility architecture<br/>Facility-memory system<br/>Stealth AI with hearing, sight and investigation<br/>Web Audio synthesis</p>
        <h3>CONTENT</h3>
        <p>HALCYON-9, the Wardens, MARA and ECHO are fictional.<br/>Any resemblance to real research programmes is a coincidence you should probably report to security.</p>
        <h3>THANKS</h3>
        <p>To everyone who kept the lights on long enough to build this.</p>
      </div>`;
    this.modal('CREDITS', 'HALCYON-9 // ARCHIVE', body, `<button class="btn primary" data-action="close-modal">CLOSE</button>`);
    this.modalKey = 'credits';
  }

  showChallenges(bests: Record<string, number>): void {
    const body = `<div class="challenge-grid">${CHALLENGES.map((c, i) => `
      <button class="challenge-card" data-action="start-challenge" data-value="${c.id}">
        <div class="idx">CHALLENGE ${String(i + 1).padStart(2, '0')}</div>
        <h3>${this.escape(c.title)}</h3>
        <p>${this.escape(c.desc)}</p>
        <div class="meta"><span>${Math.floor(c.timeLimit / 60)}:${String(c.timeLimit % 60).padStart(2, '0')} LIMIT</span><span>${c.spawns.length} HOSTILES</span></div>
        ${bests[c.id] ? `<div class="best">BEST ${bests[c.id]}</div>` : ''}
      </button>`).join('')}</div>`;
    this.modal('CHALLENGES', 'SIMULATION SCENARIOS', body, `<button class="btn" data-action="close-modal">BACK</button>`);
    this.modalKey = 'challenges';
  }

  /* ---------- gameplay panels ---------- */

  showInventory(inv: InventoryData, docs: string[], recordings: string[]): void {
    const names: Array<[keyof InventoryData, string, string]> = [
      ['keycardA', 'KEYCARD — LEVEL A', 'Medical / maintenance clearance'],
      ['keycardB', 'KEYCARD — LEVEL B', 'Security / deep level clearance'],
      ['keycardC', 'KEYCARD — LEVEL C', 'Surface lift + core uplink'],
      ['medkit', 'MEDICAL KIT', 'Restores health'],
      ['battery', 'BATTERY CELL', 'Recharges flashlight (+55%)'],
      ['ration', 'RATION PACK', 'Reduces hunger'],
      ['fuel', 'FUEL CANISTER', 'Generator fuel (+30)'],
      ['decoy', 'NOISE DECOY', 'Throwable distraction'],
      ['filter', 'OXYGEN FILTER', 'Restores oxygen']
    ];
    const body = `
      <div class="panel-note" style="margin-bottom:10px">Carrying <b>${Object.values(inv).reduce((a, b) => a + b, 0)}</b> items · <b>${docs.length}</b> documents · <b>${recordings.length}</b> recordings</div>
      <div class="inv-grid">
        ${names.map(([key, label, desc]) => {
          const count = inv[key];
          return `<div class="inv-card ${count === 0 ? 'empty' : ''} ${key.startsWith('keycard') ? 'keycard' : ''}">
            <div class="n">${label}</div><div class="q">${String(count).padStart(2, '0')}</div><div class="d">${desc}</div>
          </div>`;
        }).join('')}
      </div>`;
    this.modal('INVENTORY', 'PERSONAL EFFECTS', body, `<button class="btn primary" data-action="resume">CLOSE</button>`);
    this.modalKey = 'inventory';
  }

  showDocuments(read: Set<string>, selectedId?: string): void {
    if (read.size === 0) {
      this.modal('DOCUMENTS', 'RECOVERED FILES', `<div class="doc-empty">No documents recovered yet. Search desks, cabinets and observation rooms.</div>`, `<button class="btn" data-action="resume">CLOSE</button>`);
      this.modalKey = 'documents';
      return;
    }
    const list = DOCUMENTS.filter((d) => read.has(d.id));
    const sel = selectedId && read.has(selectedId) ? DOC_BY_ID[selectedId] : list[0];
    const body = `
      <div class="doc-layout">
        <div class="doc-list">
          ${list.map((d) => `<button class="doc-item ${d.id === sel.id ? 'active' : ''}" data-doc="${d.id}"><span class="t">${this.escape(d.title)}</span><span class="m">${this.escape(d.meta)}</span></button>`).join('')}
        </div>
        <div class="doc-reader" id="doc-reader"><div class="doc-title">${this.escape(sel.title)}</div><div class="doc-meta">${this.escape(sel.meta)}</div>${this.escape(sel.body)}</div>
      </div>`;
    this.modal('DOCUMENTS', `${read.size} / ${DOCUMENTS.length} RECOVERED`, body, `<button class="btn" data-action="resume">CLOSE</button>`);
    this.modalKey = 'documents';
  }

  private openDocById(id: string): void {
    const d = DOC_BY_ID[id];
    if (!d) return;
    const reader = this.root.querySelector('#doc-reader');
    if (reader) {
      reader.innerHTML = `<div class="doc-title">${this.escape(d.title)}</div><div class="doc-meta">${this.escape(d.meta)}</div>${this.escape(d.body)}`;
      this.root.querySelectorAll('.doc-item').forEach((el) => el.classList.toggle('active', (el as HTMLElement).dataset.doc === id));
    }
    this.onAction('doc-select', id);
  }

  showDocument(docId: string): void {
    const d = DOC_BY_ID[docId];
    if (!d) return;
    const body = `<div class="doc-reader"><div class="doc-title">${this.escape(d.title)}</div><div class="doc-meta">${this.escape(d.meta)}</div>${this.escape(d.body)}</div>`;
    this.modal('DOCUMENT', 'RECOVERED FILE', body, `<button class="btn primary" data-action="resume">CLOSE</button>`);
    this.modalKey = 'document';
  }

  showRecording(bodyText: string, title: string, meta: string): void {
    const body = `<div class="radio-box"><div class="radio-who">AUDIO LOG</div><div class="radio-line" style="white-space:pre-wrap;font-family:var(--font-body)">${this.escape(bodyText)}</div><div class="radio-static">[TAPE ENDS]</div></div>
      <div class="divider"></div><div class="panel-note"><b>${this.escape(title)}</b><br/>${this.escape(meta)}</div>`;
    this.modal('RECORDING', 'RECOVERED AUDIO', body, `<button class="btn primary" data-action="resume">CLOSE</button>`);
    this.modalKey = 'recording';
  }

  showMap(data: MapData): void {
    this.mapData = data;
    const body = `
      <div class="map-wrap">
        <canvas id="map-canvas" width="960" height="600"></canvas>
        <div class="map-legend">
          <div class="row"><span class="sw you"></span> YOU</div>
          <div class="row"><span class="sw enemy"></span> WARDEN</div>
          <div class="row"><span class="sw door"></span> DOOR / LOCK</div>
          <div class="row"><span class="sw sector"></span> POWERED SECTOR</div>
          <div class="map-note">Schematics are approximate. The facility does not appear on satellite records.</div>
        </div>
      </div>`;
    this.modal('FACILITY MAP', 'HALCYON-9 — B1 / B4', body, `<button class="btn" data-action="resume">CLOSE</button>`);
    this.modalKey = 'map';
    requestAnimationFrame(() => this.drawMap());
  }

  private drawMap(): void {
    const canvas = this.root.querySelector('#map-canvas') as HTMLCanvasElement | null;
    const data = this.mapData;
    if (!canvas || !data) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#05090d';
    ctx.fillRect(0, 0, W, H);
    const minX = -20;
    const maxX = 52;
    const minZ = -19;
    const maxZ = 21;
    const pad = 26;
    const sx = (x: number) => pad + ((x - minX) / (maxX - minX)) * (W - pad * 2);
    const sz = (z: number) => pad + ((z - minZ) / (maxZ - minZ)) * (H - pad * 2);
    // grid
    ctx.strokeStyle = 'rgba(111,227,255,0.06)';
    ctx.lineWidth = 1;
    for (let x = minX; x <= maxX; x += 6) {
      ctx.beginPath(); ctx.moveTo(sx(x), pad); ctx.lineTo(sx(x), H - pad); ctx.stroke();
    }
    for (let z = minZ; z <= maxZ; z += 6) {
      ctx.beginPath(); ctx.moveTo(pad, sz(z)); ctx.lineTo(W - pad, sz(z)); ctx.stroke();
    }
    for (const s of data.sectors) {
      if (s.id === 'hidden' && !data.hidden) continue;
      const x = sx(s.x1);
      const y = sz(s.z1);
      const w = sx(s.x2) - x;
      const h = sz(s.z2) - y;
      ctx.fillStyle = s.powered ? 'rgba(255,179,71,0.10)' : 'rgba(111,227,255,0.035)';
      if (s.current) ctx.fillStyle = 'rgba(255,179,71,0.18)';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = s.current ? 'rgba(255,179,71,0.9)' : 'rgba(111,227,255,0.28)';
      ctx.lineWidth = s.current ? 2 : 1;
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = s.current ? '#ffb347' : '#6f8b96';
      ctx.font = '600 11px Rajdhani, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(s.name, x + w / 2, y + h / 2 + 4);
    }
    for (const d of data.doors) {
      ctx.fillStyle = d.locked ? '#ff5a4a' : d.open ? 'rgba(111,227,255,0.15)' : '#6fe3ff';
      ctx.fillRect(sx(d.x) - 3, sz(d.z) - 3, 6, 6);
    }
    // enemies
    for (const e of data.enemies) {
      ctx.fillStyle = '#ff5a4a';
      ctx.beginPath();
      ctx.arc(sx(e.x), sz(e.z), 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // player
    const px = sx(data.player.x);
    const pz = sz(data.player.z);
    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(-data.player.yaw);
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6, 7);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(77,95,104,0.9)';
    ctx.font = '10px Rajdhani, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('N ↑', pad, H - 8);
  }

  showTerminal(cameras: Array<{ id: string; sector: string; powered: boolean; broken: boolean }>, alarms: number, night: number): void {
    const body = `
      <div class="term-grid">
        <div class="term-screen">
          <div class="term-line">HALCYON-9 SECURITY NETWORK v4.0.1</div>
          <div class="term-line dim">OPERATOR: R. SABLE [archived]</div>
          <div class="term-line dim">CLEARANCE: B1 / LOCAL</div>
          <div class="term-line">-------------------------------</div>
          <div class="term-line">UPLINK ........ <span class="warn">DEGRADED</span></div>
          <div class="term-line">SECTOR ALERTS . <span class="warn">${alarms > 0 ? 'ACTIVE' : '0'}</span></div>
          <div class="term-line">WARDEN LINKS .. <span class="bad">${night > 2 ? '3 ACTIVE' : '2 ACTIVE'}</span></div>
          <div class="term-line">AUTOMATED DEFENCE . <span class="warn">NONE</span></div>
          <div class="term-line">-------------------------------</div>
          <div class="term-line dim">CAMERA CHANNELS:</div>
          ${cameras.map((c) => `<div class="term-line ${c.broken || !c.powered ? 'dim' : ''}">&gt; ${c.id} ${c.sector.toUpperCase()} — ${c.broken ? 'SIGNAL LOST' : c.powered ? 'LIVE' : 'NO POWER'}</div>`).join('')}
          <div class="term-line dim" style="margin-top:12px">A tap on a camera opens a live feed.<br/>Cameras are powered by their sector.</div>
        </div>
        <div class="term-cam-list">
          ${cameras.map((c) => `<button data-cam="${c.id}" class="${c.broken || !c.powered ? 'off' : ''}"><span>CAM ${c.id.replace('CAM_', '')} / ${c.sector.toUpperCase()}</span><span class="st">${c.broken ? 'LOST' : c.powered ? 'LIVE' : 'OFF'}</span></button>`).join('')}
        </div>
      </div>`;
    this.modal('SECURITY TERMINAL', 'SURVEILLANCE CONTROL', body, `<button class="btn" data-action="resume">DISCONNECT</button>`);
    this.modalKey = 'terminal';
  }

  showPower(powered: Set<SectorId>, fuel: number, labels: Array<{ id: SectorId; name: string }>, routedMax: number): void {
    const body = `
      <div class="panel-note">Generator fuel <b>${Math.round(fuel)}</b> / 100 · routed sectors <b>${powered.size}</b> / ${routedMax}</div>
      <div class="fuel-bar"><i style="width:${Math.max(3, fuel)}%"></i></div>
      <div class="divider"></div>
      <div class="power-grid">
        ${labels.map((l) => `<div class="power-row ${powered.has(l.id) ? 'on' : ''}"><div><div class="nm">${this.escape(l.name)}</div><div class="sub">${l.id.toUpperCase()} DISTRIBUTION</div></div><button class="btn" data-sector="${l.id}">${powered.has(l.id) ? 'ONLINE' : 'OFFLINE'}</button></div>`).join('')}
      </div>
      <div class="panel-note" style="margin-top:12px">Three sectors maximum. Lights, doors and cameras in a powered sector come alive — and so does everything watching it.</div>`;
    this.modal('POWER DISTRIBUTION', 'B1 GENERATOR CONTROL', body, `<button class="btn primary" data-action="resume">CLOSE</button>`);
    this.modalKey = 'power';
  }

  showKeypad(doorId: string, label: string): void {
    this.keypadCode = '';
    this.keypadDoor = doorId;
    const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];
    const body = `
      <div class="keypad">
        <div class="panel-note" style="text-align:center;margin-bottom:10px">${this.escape(label)}</div>
        <div class="keypad-display" id="keypad-display">____</div>
        <div class="keypad-keys">
          ${digits.slice(0, 9).map((d) => `<button data-key="${d}">${d}</button>`).join('')}
          <button data-action="keypad-clear">CLR</button>
          <button data-key="0">0</button>
          <button data-action="keypad-submit">OK</button>
        </div>
        <div class="keypad-msg" id="keypad-msg"></div>
      </div>`;
    this.modal('KEYPAD', 'LOCKED — ACCESS CODE', body, `<button class="btn" data-action="keypad-cancel">CANCEL</button>`);
    this.modalKey = 'keypad';
  }

  private keypadDigit(d: string): void {
    if (this.modalKey !== 'keypad') return;
    if (this.keypadCode.length >= 4) return;
    this.keypadCode += d;
    this.keypadDoor = this.keypadDoor;
    audio.keypadBeep(false);
    this.updateKeypadDisplay();
  }

  private updateKeypadDisplay(): void {
    const el = this.root.querySelector('#keypad-display');
    if (el) el.textContent = (this.keypadCode + '____').slice(0, 4).split('').map((c) => (c === '_' ? '_' : c)).join('');
  }

  keypadFeedback(ok: boolean, msg: string): void {
    const el = this.root.querySelector<HTMLElement>('#keypad-msg');
    if (el) {
      el.textContent = msg;
      el.style.color = ok ? 'var(--ok)' : 'var(--danger)';
    }
    if (!ok) {
      this.keypadCode = '';
      this.updateKeypadDisplay();
      audio.denied();
    }
  }

  showRadio(who: string, line: string, choices: RadioChoice[], trust: number): void {
    const body = `
      <div class="radio-box">
        <div class="radio-who">${this.escape(who)}</div>
        <div class="radio-line">“${this.escape(line)}”</div>
        <div class="radio-static">SIGNAL ${trust >= 2 ? 'STRONG' : trust <= -2 ? 'DEGRADING' : 'UNSTABLE'} · CH 3.07 MHz</div>
      </div>
      <div class="choice-list">
        ${choices.map((c) => `<button class="btn" data-action="radio-choice" data-value="${c.id}">${this.escape(c.label)}</button>`).join('')}
      </div>`;
    this.modal('CHANNEL 3', 'INCOMING TRANSMISSION', body, '');
    this.modalKey = 'radio';
  }

  showRadioReply(text: string): void {
    const body = `<div class="radio-box"><div class="radio-who">${tr('CHANNEL 3')}</div><div class="radio-line" style="white-space:pre-wrap">${this.escape(text)}</div></div>`;
    this.modal(tr('CHANNEL 3'), tr('REPLY RECEIVED'), body, `<button class="btn primary" data-action="resume">${tr('SIGN OFF')}</button>`);
    this.modalKey = 'radio-reply';
  }

  showReport(title: string, sub: string, lines: ReportLine[], stats: StatLine[], buttonLabel = 'CONTINUE'): void {
    const body = `
      <div class="report-title">${this.escape(title)}</div>
      <div class="report-sub">${this.escape(sub)}</div>
      <div class="report-list">${lines.map((l) => `<div class="report-line"><span class="tag">${this.escape(l.tag)}</span><span>${this.escape(l.text)}</span></div>`).join('')}</div>
      ${stats.length ? `<div class="divider"></div><div class="stat-grid">${stats.map((s) => `<div class="stat-cell"><div class="k">${this.escape(s.k)}</div><div class="v">${this.escape(s.v)}</div></div>`).join('')}</div>` : ''}`;
    this.modal(title, sub, body, `<button class="btn primary" data-action="report-continue">${this.escape(buttonLabel)}</button>`);
    this.modalKey = 'report';
  }

  showDeath(stats: StatLine[], canRetry: boolean): void {
    const body = `<div class="death-screen">
      <div class="death-title">${tr('SIGNAL LOST')}</div>
      <div class="death-sub">${tr('HALCYON-9 // SUBJECT TERMINATED')}</div>
      <div class="divider"></div>
      <div class="stat-grid" style="max-width:520px;margin:0 auto">${stats.map((s) => `<div class="stat-cell"><div class="k">${this.escape(s.k)}</div><div class="v">${this.escape(s.v)}</div></div>`).join('')}</div>
      <p class="panel-note" style="margin-top:18px">${tr('The facility logs your death. It does not mourn.')}</p>
    </div>`;
    this.modal(
      tr('DEAD'),
      tr('SIGNAL LOST'),
      body,
      `${canRetry ? `<button class="btn primary" data-action="retry">${tr('LOAD CHECKPOINT')}</button>` : ''}<button class="btn" data-action="menu">${tr('RETURN TO MENU')}</button>`
    );
    this.modalKey = 'death';
  }

  showEnding(id: 'ascent' | 'containment' | 'truth', stats: StatLine[]): void {
    const e = ENDINGS[id];
    const body = `<div class="ending-kicker">${this.escape(e.kicker)}</div>
      <div class="ending-title">${this.escape(e.title)}</div>
      <div class="ending-text">${this.escape(e.text)}</div>
      <div class="ending-stats stat-grid">${stats.map((s) => `<div class="stat-cell"><div class="k">${this.escape(s.k)}</div><div class="v">${this.escape(s.v)}</div></div>`).join('')}</div>`;
    this.modal(tr('ENDING'), tr('HALCYON-9 // FINAL RECORD'), body, `<button class="btn primary" data-action="menu">${tr('CLOSE FILE')}</button>`);
    this.modalKey = 'ending';
    this.hideHud();
  }

  showChallengeResult(success: boolean, score: number, best: number, lines: string[]): void {
    const body = `<div class="report-title" style="color:${success ? 'var(--ok)' : 'var(--danger)'}">${tr(success ? 'SCENARIO COMPLETE' : 'SCENARIO FAILED')}</div>
      <div class="report-sub">${tr(success ? 'ALL OBJECTIVES MET' : 'OBJECTIVE TIMED OUT OR COMPROMISED')}</div>
      <div class="report-list">${lines.map((l) => `<div class="report-line"><span class="tag">${tr('RUN')}</span><span>${this.escape(l)}</span></div>`).join('')}</div>
      <div class="divider"></div>
      <div class="stat-grid">
        <div class="stat-cell"><div class="k">${tr('SCORE')}</div><div class="v">${score}</div></div>
        <div class="stat-cell"><div class="k">${tr('BEST')}</div><div class="v">${best}</div></div>
      </div>`;
    this.modal(tr('CHALLENGE'), tr('SIMULATION RESULT'), body, `<button class="btn primary" data-action="menu">${tr('RETURN TO MENU')}</button>`);
    this.modalKey = 'challenge-result';
  }

  /* ---------- camera feed ---------- */

  setCameraFeed(active: boolean, camId?: string, cams?: Array<{ id: string; sector: string; powered: boolean; broken: boolean }>, index = 0): void {
    if (!this.camEl) return;
    document.body.classList.toggle('camfeed', active);
    this.camEl.classList.toggle('show', active);
    if (!active) {
      this.camEl.innerHTML = '';
      return;
    }
    this.camEl.innerHTML = `
      <div class="cam-lines"></div>
      <div class="cam-frame"></div>
      <div class="cam-hud"><span class="rec">● REC</span> &nbsp; ${this.escape(camId ?? 'CAM_01')} &nbsp; SECTOR ${this.escape((cams?.[index]?.sector ?? '').toUpperCase())} &nbsp; ${new Date().toISOString().slice(11, 19)}</div>
      <div class="cam-list">${(cams ?? []).map((c, i) => `<div class="cam-item ${i === index ? 'active' : ''}">${i + 1}. ${this.escape(c.id)} ${c.broken ? 'LOST' : c.powered ? '' : '[OFF]'}</div>`).join('')}</div>
      <div class="cam-exit">ESC / E — DISCONNECT &nbsp;·&nbsp; 1-6 — SWITCH CAMERA</div>`;
  }

  /* ---------- touch ---------- */

  refreshTouch(): void {
    this.applyTouch();
  }

  objectiveBanner(text: string): void {
    this.toast(text, 'info');
  }

  setModeBadge(mode: GameMode): void {
    void mode;
  }
}

export { CHALLENGE_BY_ID, ALL_CHALLENGES };
