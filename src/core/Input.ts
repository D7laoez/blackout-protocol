export class Input {
  keys = new Set<string>();
  pressed = new Set<string>();
  mouseDX = 0;
  mouseDY = 0;
  wheel = 0;
  pointerLocked = false;
  touchEnabled = false;
  joy = { x: 0, y: 0 };
  lookDX = 0;
  lookDY = 0;
  sprintHeld = false;
  crouchHeld = false;
  onPauseRequest: (() => void) | null = null;
  onLockChange: ((locked: boolean) => void) | null = null;
  onRequestLock: (() => void) | null = null;

  private canvas: HTMLCanvasElement;
  private joyEl: HTMLElement | null = null;
  private knobEl: HTMLElement | null = null;
  private joyId: number | null = null;
  private lookId: number | null = null;
  private lookLast = { x: 0, y: 0 };
  private touchButtons = new Map<string, boolean>();
  private handlers: Array<[string, EventListener]> = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.bind();
  }

  private bind(): void {
    const kd = ((e: KeyboardEvent) => {
      if (e.code === 'Tab' || e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown') e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      this.pressed.add(e.code);
      if (e.code === 'Escape') this.onPauseRequest?.();
    }) as EventListener;
    const ku = ((e: KeyboardEvent) => {
      this.keys.delete(e.code);
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.sprintHeld = false;
      if (e.code === 'ControlLeft' || e.code === 'KeyC') this.crouchHeld = false;
    }) as EventListener;
    const mm = ((e: MouseEvent) => {
      if (this.pointerLocked) {
        this.mouseDX += e.movementX;
        this.mouseDY += e.movementY;
      }
    }) as EventListener;
    const wheel = ((e: WheelEvent) => {
      this.wheel += Math.sign(e.deltaY);
    }) as EventListener;
    const plc = (() => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      this.onLockChange?.(this.pointerLocked);
    }) as EventListener;
    const click = (() => {
      if (this.touchEnabled) return;
      this.onRequestLock?.();
    }) as EventListener;

    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('mousemove', mm);
    window.addEventListener('wheel', wheel, { passive: true });
    document.addEventListener('pointerlockchange', plc);
    this.canvas.addEventListener('mousedown', click);
    this.handlers.push(['keydown', kd], ['keyup', ku], ['mousemove', mm], ['wheel', wheel], ['pointerlockchange', plc], ['mousedown', click]);
  }

  lock(): void {
    if (this.touchEnabled) return;
    try {
      const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (p && typeof p.catch === 'function') p.catch(() => undefined);
    } catch {
      /* pointer lock unsupported */
    }
  }

  unlock(): void {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  isDown(code: string): boolean {
    if (code === 'ShiftLeft') return this.sprintHeld || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    if (code === 'ControlLeft' || code === 'KeyC') return this.crouchHeld || this.keys.has('ControlLeft') || this.keys.has('ControlRight') || this.keys.has('KeyC');
    if (code === 'KeyE') return this.keys.has('KeyE') || (this.touchButtons.get('interact') ?? false);
    if (code === 'KeyF') return this.keys.has('KeyF') || (this.touchButtons.get('flash') ?? false);
    if (code === 'KeyM') return this.keys.has('KeyM') || (this.touchButtons.get('map') ?? false);
    if (code === 'ShiftRight') return this.sprintHeld;
    return this.keys.has(code) || (this.touchButtons.get(code) ?? false);
  }

  wasPressed(code: string): boolean {
    return this.pressed.has(code) || this.pressed.has(`touch:${code}`);
  }

  get moveX(): number {
    const kx = (this.isDown('KeyD') ? 1 : 0) - (this.isDown('KeyA') ? 1 : 0);
    const t = this.touchEnabled ? (this.touchButtons.get('sprint') ? 1.7 : 1) : 1;
    return Math.max(-1, Math.min(1, kx + this.joy.x * t));
  }

  get moveZ(): number {
    const kz = (this.isDown('KeyS') ? 1 : 0) - (this.isDown('KeyW') ? 1 : 0);
    return Math.max(-1, Math.min(1, kz + this.joy.y));
  }

  get isSprinting(): boolean {
    return this.isDown('ShiftLeft') || (this.touchButtons.get('sprint') ?? false);
  }

  get isCrouching(): boolean {
    return this.isDown('ControlLeft') || (this.touchButtons.get('crouch') ?? false);
  }

  consumeLook(): { x: number; y: number } {
    const x = this.mouseDX + this.lookDX;
    const y = this.mouseDY + this.lookDY;
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.lookDX = 0;
    this.lookDY = 0;
    return { x, y };
  }

  endFrame(): void {
    this.pressed.clear();
    for (const k of [...this.touchButtons.keys()]) {
      if (this.touchButtons.get(k)) this.touchButtons.set(k, false);
    }
  }

  setTouchEnabled(on: boolean): void {
    this.touchEnabled = on;
    if (on) this.unlock();
  }

  bindTouch(root: HTMLElement): void {
    this.joyEl = root.querySelector('#joy');
    this.knobEl = root.querySelector('#joy-knob');
    const look = root.querySelector('#look-zone') as HTMLElement | null;
    if (!this.joyEl) return;

    const joyStart = (e: PointerEvent) => {
      this.joyId = e.pointerId;
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
      this.updateJoy(e);
    };
    const joyMove = (e: PointerEvent) => {
      if (this.joyId !== e.pointerId) return;
      this.updateJoy(e);
    };
    const joyEnd = (e: PointerEvent) => {
      if (this.joyId !== e.pointerId) return;
      this.joyId = null;
      this.joy = { x: 0, y: 0 };
      if (this.knobEl) this.knobEl.style.transform = 'translate(-50%, -50%)';
    };
    this.joyEl.addEventListener('pointerdown', joyStart as EventListener);
    this.joyEl.addEventListener('pointermove', joyMove as EventListener);
    this.joyEl.addEventListener('pointerup', joyEnd as EventListener);
    this.joyEl.addEventListener('pointercancel', joyEnd as EventListener);

    if (look) {
      const lookStart = (e: PointerEvent) => {
        this.lookId = e.pointerId;
        this.lookLast = { x: e.clientX, y: e.clientY };
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
      };
      const lookMove = (e: PointerEvent) => {
        if (this.lookId !== e.pointerId) return;
        this.lookDX += (e.clientX - this.lookLast.x) * 1.1;
        this.lookDY += (e.clientY - this.lookLast.y) * 1.1;
        this.lookLast = { x: e.clientX, y: e.clientY };
      };
      const lookEnd = (e: PointerEvent) => {
        if (this.lookId === e.pointerId) this.lookId = null;
      };
      look.addEventListener('pointerdown', lookStart as EventListener);
      look.addEventListener('pointermove', lookMove as EventListener);
      look.addEventListener('pointerup', lookEnd as EventListener);
      look.addEventListener('pointercancel', lookEnd as EventListener);
    }

    root.querySelectorAll<HTMLElement>('[data-t]').forEach((btn) => {
      const key = btn.dataset.t!;
      const down = (e: PointerEvent) => {
        e.preventDefault();
        e.stopPropagation();
        this.touchButtons.set(key, true);
        this.pressed.add(`touch:${key}`);
        if (key === 'sprint') this.sprintHeld = !this.sprintHeld;
        if (key === 'crouch') this.crouchHeld = !this.crouchHeld;
        btn.classList.add('on');
      };
      const up = (e: PointerEvent) => {
        e.preventDefault();
        this.touchButtons.set(key, false);
        btn.classList.remove('on');
      };
      btn.addEventListener('pointerdown', down as EventListener);
      btn.addEventListener('pointerup', up as EventListener);
      btn.addEventListener('pointercancel', up as EventListener);
    });
  }

  private updateJoy(e: PointerEvent): void {
    if (!this.joyEl) return;
    const r = this.joyEl.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    const max = r.width / 2;
    const len = Math.hypot(dx, dy) || 1;
    const cl = Math.min(len, max);
    const nx = (dx / len) * (cl / max);
    const ny = (dy / len) * (cl / max);
    this.joy = { x: nx, y: ny };
    if (this.knobEl) this.knobEl.style.transform = `translate(calc(-50% + ${nx * max * 0.6}px), calc(-50% + ${ny * max * 0.6}px))`;
  }

  dispose(): void {
    for (const [name, fn] of this.handlers) window.removeEventListener(name, fn);
    this.handlers = [];
    this.unlock();
  }
}
