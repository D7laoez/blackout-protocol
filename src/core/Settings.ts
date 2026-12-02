export type Quality = 'low' | 'medium' | 'high';
export type Language = 'en' | 'ar';

export interface SettingsData {
  sensitivity: number;
  volume: number;
  quality: Quality;
  shadows: boolean;
  resolutionScale: number;
  fov: number;
  invertY: boolean;
  touch: boolean;
  subtitles: boolean;
  headBob: boolean;
  language: Language;
}

const KEY = 'blackout_protocol_settings_v1';

const DEFAULTS: SettingsData = {
  sensitivity: 1,
  volume: 0.8,
  quality: 'high',
  shadows: true,
  resolutionScale: 1,
  fov: 72,
  invertY: false,
  touch: false,
  subtitles: true,
  headBob: true,
  language: 'en'
};

export class Settings {
  data: SettingsData = { ...DEFAULTS };
  private listeners = new Set<(s: SettingsData) => void>();

  constructor() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SettingsData>;
        this.data = { ...DEFAULTS, ...parsed };
        if (!['low', 'medium', 'high'].includes(this.data.quality)) this.data.quality = 'high';
        if (this.data.language !== 'ar' && this.data.language !== 'en') this.data.language = 'en';
        if (typeof navigator !== 'undefined' && /Mobi|Android/i.test(navigator.userAgent)) this.data.touch = true;
      } else if (typeof navigator !== 'undefined' && /Mobi|Android/i.test(navigator.userAgent)) {
        this.data.touch = true;
        this.data.quality = 'low';
      }
    } catch {
      this.data = { ...DEFAULTS };
    }
  }

  save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* storage unavailable */
    }
    for (const fn of this.listeners) fn(this.data);
  }

  onChange(fn: (s: SettingsData) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  get qualityCost(): number {
    return this.data.quality === 'low' ? 0.55 : this.data.quality === 'medium' ? 0.8 : 1;
  }

  get pixelRatio(): number {
    const base = Math.min(window.devicePixelRatio || 1, 2);
    return Math.max(0.6, base * this.data.resolutionScale * this.qualityCost);
  }
}

export const settings = new Settings();
