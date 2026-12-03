import type { GameMode, ItemId, NightDef, Objective, SectorId } from '../types';
import { CHALLENGE_BY_ID, ENDINGS, LOW_TRUST_RADIO, NIGHTS, RADIO_CHOICES, type ChallengeDef, type RadioChoice } from '../data/lore';

export interface NarrativeContext {
  hasItem: (item: ItemId, count?: number) => boolean;
  hasCollected: (item: ItemId, count?: number) => boolean;
  hasDocument: (id: string) => boolean;
  powered: Set<SectorId>;
  trust: number;
  hiddenRoomFound: boolean;
  documents: Set<string>;
  memoryCameras: number;
}

export interface SleepResult {
  ok: boolean;
  reason?: string;
  night?: number;
  finished?: boolean;
}

export class Narrative {
  mode: GameMode = 'story';
  night = 1;
  trustVoice = 0;
  objectives: Objective[] = [];
  elapsed = 0;
  radioUsedTonight = false;
  challenge: ChallengeDef | null = null;
  challengeTimeLeft = 0;
  challengeFailed = false;
  challengeFailedReason = '';
  waveCleared = false;
  score = 0;
  private alarmCount = 0;
  private nightStartElapsed = 0;

  get currentNight(): NightDef {
    return NIGHTS[Math.max(0, Math.min(NIGHTS.length - 1, this.night - 1))];
  }

  startStory(night = 1, trust = 0): void {
    this.mode = 'story';
    this.night = Math.max(1, Math.min(30, night));
    this.trustVoice = trust;
    this.elapsed = 0;
    this.radioUsedTonight = false;
    this.challenge = null;
    this.score = 0;
    this.waveCleared = false;
    this.setNightObjectives();
  }

  private setNightObjectives(): void {
    this.objectives = this.currentNight.objectives.map((o) => ({ ...o, done: false, progress: 0 }));
    this.nightStartElapsed = this.elapsed;
    this.radioUsedTonight = false;
  }

  startChallenge(id: string): ChallengeDef | null {
    const def = CHALLENGE_BY_ID[id];
    if (!def) return null;
    this.mode = 'challenge';
    this.challenge = def;
    this.night = 1;
    this.elapsed = 0;
    this.nightStartElapsed = 0;
    this.trustVoice = 0;
    this.challengeTimeLeft = def.timeLimit;
    this.challengeFailed = false;
    this.challengeFailedReason = '';
    this.score = 0;
    this.alarmCount = 0;
    this.radioUsedTonight = true;
    this.objectives = def.objectives.map((o) => ({ ...o, done: false, progress: 0 }));
    return def;
  }

  startEndless(): void {
    this.mode = 'endless';
    this.night = 1;
    this.elapsed = 0;
    this.nightStartElapsed = 0;
    this.trustVoice = 0;
    this.score = 0;
    this.alarmCount = 0;
    this.waveCleared = false;
    this.radioUsedTonight = true;
    this.objectives = [
      {
        id: `wave-${this.night}`,
        type: 'survive',
        target: 'any',
        count: 60,
        text: `WAVE ${this.night} — survive 60 seconds`,
        done: false,
        progress: 0
      }
    ];
  }

  autoComplete(ctx: NarrativeContext): void {
    for (const o of this.objectives) {
      if (o.done) continue;
      if (o.type === 'collect' && o.target && ctx.hasCollected(o.target as ItemId, o.count ?? 1)) {
        o.done = true;
        o.progress = o.count ?? 1;
      }
      if (o.type === 'document' && o.target && ctx.hasDocument(o.target)) {
        o.done = true;
      }
      if (o.type === 'power' && o.target && o.target !== 'any' && ctx.powered.has(o.target as SectorId)) {
        o.done = true;
        o.progress = 1;
      }
      if (o.type === 'camera' && o.target === 'any' && ctx.memoryCameras >= (o.count ?? 1)) {
        o.done = true;
        o.progress = 1;
      }
    }
  }

  handleEvent(type: string, target = ''): Objective[] {
    const completed: Objective[] = [];
    for (const o of this.objectives) {
      if (o.done || o.type !== type) continue;
      if (o.target && o.target !== 'any' && o.target !== target) continue;
      o.progress = (o.progress ?? 0) + 1;
      if (o.progress >= (o.count ?? 1)) {
        o.done = true;
        completed.push(o);
      }
    }
    return completed;
  }

  tick(dt: number): void {
    this.elapsed += dt;
    for (const o of this.objectives) {
      if (o.done || o.type !== 'survive') continue;
      o.progress = (o.progress ?? 0) + dt;
      if (o.progress >= (o.count ?? 1)) o.done = true;
    }
    if (this.mode === 'challenge') {
      this.challengeTimeLeft -= dt;
      if (this.challengeTimeLeft <= 0 && !this.challengeFailed) {
        this.challengeFailed = true;
        this.challengeFailedReason = 'Time expired.';
      }
    }
    if (this.mode === 'endless' && this.objectives.every((o) => o.done) && this.night <= 5) {
      this.waveCleared = true;
    }
  }

  allDone(): boolean {
    return this.objectives.every((o) => o.done);
  }

  remaining(): Objective[] {
    return this.objectives.filter((o) => !o.done);
  }

  sleepResult(): SleepResult {
    if (this.mode !== 'story') return { ok: false, reason: 'Rest is only available in the campaign.' };
    if (this.night >= 30) return { ok: false, reason: 'There is no time left to sleep.' };
    if (!this.allDone()) return { ok: false, reason: 'Unfinished business. Check your objectives.' };
    return { ok: true, night: this.night + 1 };
  }

  advanceNight(): void {
    if (this.night >= 30) return;
    this.night += 1;
    this.setNightObjectives();
    this.waveCleared = false;
  }

  resetRadioTonight(): void {
    this.radioUsedTonight = false;
  }

  radioLine(): string {
    if (this.mode === 'challenge' || this.mode === 'endless') return 'The channel is dead.';
    if (this.night % 9 === 0 && this.trustVoice < 0) {
      return LOW_TRUST_RADIO[Math.min(LOW_TRUST_RADIO.length - 1, Math.abs(this.trustVoice) % LOW_TRUST_RADIO.length)];
    }
    return this.currentNight.radioLine;
  }

  applyRadio(choice: RadioChoice, answer: boolean): string {
    this.radioUsedTonight = true;
    this.trustVoice += choice.trust;
    if (!answer) {
      return choice.reply;
    }
    if (this.trustVoice >= 2) {
      return `${choice.reply}\n\n[The voice softens.] Trust me a little longer. I can get you out of this.`;
    }
    if (this.trustVoice <= -2) {
      return `${choice.reply}\n\n[The channel hisses.] You are making this harder than it needs to be.`;
    }
    return choice.reply;
  }

  radioChoices(): RadioChoice[] {
    return RADIO_CHOICES;
  }

  getAlarms(): number {
    return this.alarmCount;
  }

  registerAlarm(): void {
    this.alarmCount += 1;
  }

  challengeSuccess(): boolean {
    return this.mode === 'challenge' && this.allDone() && !this.challengeFailed;
  }

  computeChallengeScore(): number {
    if (!this.challenge) return 0;
    const time = Math.max(0, this.challengeTimeLeft);
    const penalty = this.alarmCount * 130 + this.elapsed * 0.5;
    return Math.max(0, Math.round(this.challenge.scoreBase + time * 4 - penalty));
  }

  completeEndlessWave(): boolean {
    this.score += 250 * this.night;
    if (this.night >= 5) return true;
    this.night += 1;
    this.objectives = [
      {
        id: `wave-${this.night}`,
        type: 'survive',
        target: 'any',
        count: 60,
        text: `WAVE ${this.night} — survive 60 seconds`,
        done: false,
        progress: 0
      }
    ];
    this.waveCleared = false;
    return false;
  }

  endingAvailability(ctx: NarrativeContext): { ascent: boolean; containment: boolean; truth: boolean } {
    const deepPower = ctx.powered.has('deep');
    const cardC = ctx.hasItem('keycardC', 1);
    const evidence = ctx.documents.has('DOC_09') && ctx.documents.has('DOC_10');
    return {
      ascent: cardC && deepPower,
      containment: this.trustVoice >= 2,
      truth: cardC && deepPower && ctx.hiddenRoomFound && evidence
    };
  }

  chooseEnding(kind: 'elevator' | 'reactor' | 'core', ctx: NarrativeContext): { ending?: 'ascent' | 'containment' | 'truth'; message?: string } {
    if (this.mode !== 'story' || this.night < 30) {
      if (kind === 'elevator') return { message: 'The lift display reads: LEVEL C CLEARANCE REQUIRED. The call button does nothing.' };
      if (kind === 'reactor') return { message: 'The reactor console is cycling. A purge sequence is required, and you do not have it yet.' };
      return { message: 'The core is warm to the touch. A single line of text: "UPLINK LOCKED — FINAL PROTOCOL ONLY."' };
    }
    const avail = this.endingAvailability(ctx);
    if (kind === 'elevator') {
      if (!avail.ascent) {
        return { message: 'The lift refuses. Level C clearance and Deep Level power are required.' };
      }
      return { ending: 'ascent' };
    }
    if (kind === 'reactor') {
      if (!avail.containment) {
        return { message: 'PURGE SEQUENCE LOCKED. Authorisation must come from Channel 3. You never earned it.' };
      }
      return { ending: 'containment' };
    }
    if (!avail.truth) {
      return { message: 'UPLINK LOCKED. The broadcast requires Level C clearance and the observation archive.' };
    }
    return { ending: 'truth' };
  }

  endingText(id: 'ascent' | 'containment' | 'truth') {
    return ENDINGS[id];
  }
}
