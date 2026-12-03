export interface SurvivalContext {
  moving: boolean;
  sprinting: boolean;
  crouching: boolean;
  flashlightOn: boolean;
  inDeep: boolean;
  deepPowered: boolean;
  safe: boolean;
}

export class Survival {
  health = 100;
  stamina = 100;
  battery = 100;
  oxygen = 100;
  hunger = 100;
  fatigue = 100;
  alive = true;
  private staminaDelay = 0;
  private oxygenWarned = false;
  private hungerWarned = false;
  private injuryTime = 0;

  reset(): void {
    this.health = 100;
    this.stamina = 100;
    this.battery = 100;
    this.oxygen = 100;
    this.hunger = 100;
    this.fatigue = 100;
    this.alive = true;
    this.staminaDelay = 0;
    this.oxygenWarned = false;
    this.hungerWarned = false;
    this.injuryTime = 0;
  }

  update(dt: number, ctx: SurvivalContext): string[] {
    const events: string[] = [];
    if (!this.alive) return events;

    // stamina
    if (ctx.sprinting && ctx.moving) {
      this.stamina = Math.max(0, this.stamina - dt * 17);
      this.staminaDelay = 1.1;
    } else {
      this.staminaDelay = Math.max(0, this.staminaDelay - dt);
      if (this.staminaDelay <= 0) {
        const regen = ctx.crouching ? 16 : 11;
        this.stamina = Math.min(100, this.stamina + dt * regen);
      }
    }

    // battery drain / passive trickle recharge from facility (very slow)
    if (ctx.flashlightOn) this.battery = Math.max(0, this.battery - dt * 0.32);
    if (ctx.safe && this.battery < 100) this.battery = Math.min(100, this.battery + dt * 0.08);

    // oxygen — deep level scrubbers need power
    if (ctx.inDeep && !ctx.deepPowered) {
      this.oxygen = Math.max(0, this.oxygen - dt * 2.2);
      if (this.oxygen < 35 && !this.oxygenWarned) {
        this.oxygenWarned = true;
        events.push('Oxygen dropping — the scrubbers are offline.');
      }
      if (this.oxygen <= 0) {
        this.health = Math.max(0, this.health - dt * 6);
        events.push('Suffocating');
      }
    } else {
      this.oxygen = Math.min(100, this.oxygen + dt * 9);
      if (this.oxygen > 60) this.oxygenWarned = false;
    }

    // hunger / fatigue
    this.hunger = Math.max(0, this.hunger - dt * 0.035);
    this.fatigue = Math.max(0, this.fatigue - dt * 0.028);
    if (this.hunger < 15 && !this.hungerWarned) {
      this.hungerWarned = true;
      events.push('You are starving. Find a ration pack.');
    }
    if (this.hunger <= 0) this.health = Math.max(0, this.health - dt * 0.8);

    // slow recovery when safe
    this.injuryTime += dt;
    if (ctx.safe && this.hunger > 35 && this.health > 0) {
      this.health = Math.min(100, this.health + dt * 0.55);
    }

    if (this.health <= 0) {
      this.alive = false;
      events.push('DEAD');
    }
    return events;
  }

  get speedFactor(): number {
    let f = 1;
    if (this.fatigue < 35) f *= 0.72 + this.fatigue * 0.008;
    if (this.health < 30) f *= 0.85;
    return Math.max(0.45, f);
  }

  damage(amount: number): void {
    this.health = Math.max(0, this.health - amount);
    this.injuryTime = 0;
    if (this.health <= 0) this.alive = false;
  }

  heal(amount: number): void {
    this.health = Math.min(100, this.health + amount);
    this.injuryTime = 0;
  }

  restoreStamina(amount: number): void {
    this.stamina = Math.min(100, this.stamina + amount);
  }

  restoreOxygen(amount: number): void {
    this.oxygen = Math.min(100, this.oxygen + amount);
  }

  eat(): void {
    this.hunger = Math.min(100, this.hunger + 38);
    this.fatigue = Math.min(100, this.fatigue + 6);
    this.hungerWarned = false;
  }

  drink(): void {
    this.hunger = Math.min(100, this.hunger + 12);
  }

  restoreBattery(amount: number): void {
    this.battery = Math.min(100, this.battery + amount);
  }

  sleep(): void {
    this.fatigue = 100;
    this.stamina = 100;
    this.health = Math.min(100, this.health + 18);
    // The shelter bunk has a charger and a ration locker: each night is a real
    // checkpoint, otherwise the 30-night campaign softlocks on battery/hunger.
    this.battery = 100;
    this.hunger = 100;
    this.oxygen = 100;
  }

  lowHealth(): boolean {
    return this.alive && this.health < 35;
  }
}
