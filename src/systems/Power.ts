import type { SectorId } from '../types';

export const POWERABLE: SectorId[] = ['corridor', 'medical', 'security', 'bio', 'power', 'deep'];
export const MAX_POWERED = 3;

export class PowerSystem {
  powered = new Set<SectorId>();
  fuel = 42;
  offlineTimer = 0;

  reset(): void {
    this.powered = new Set<SectorId>();
    this.fuel = 42;
    this.offlineTimer = 0;
  }

  resetForChallenge(fuel: number, powered: SectorId[] = []): void {
    this.powered = new Set(powered);
    this.fuel = fuel;
    this.offlineTimer = 0;
  }

  addFuel(amount: number): void {
    this.fuel = Math.min(100, this.fuel + amount);
    this.offlineTimer = 0;
  }

  routedCount(): number {
    return [...this.powered].length;
  }

  canPower(sector: SectorId): { ok: boolean; reason?: string } {
    if (!POWERABLE.includes(sector)) return { ok: false, reason: 'This sector has no distribution line.' };
    if (this.powered.has(sector)) return { ok: false, reason: 'Already powered.' };
    if (this.routedCount() >= MAX_POWERED) return { ok: false, reason: `Grid capacity reached (${MAX_POWERED} sectors).` };
    if (this.fuel <= 6) return { ok: false, reason: 'Generator has no usable fuel.' };
    return { ok: true };
  }

  toggle(sector: SectorId): { ok: boolean; reason?: string; on?: boolean } {
    if (this.powered.has(sector)) {
      this.powered.delete(sector);
      return { ok: true, on: false };
    }
    const check = this.canPower(sector);
    if (!check.ok) return { ok: false, reason: check.reason };
    this.powered.add(sector);
    this.fuel = Math.max(0, this.fuel - 6);
    return { ok: true, on: true };
  }

  update(dt: number): void {
    if (this.powered.size === 0) return;
    this.fuel = Math.max(0, this.fuel - dt * 0.012 * this.powered.size);
    if (this.fuel <= 0) {
      this.powered.clear();
      this.offlineTimer = 2;
    }
    if (this.offlineTimer > 0) this.offlineTimer -= dt;
  }

  get fuelPct(): number {
    return Math.max(0, Math.min(100, this.fuel));
  }
}
