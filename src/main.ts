import './style.css';
import { Game } from './core/Game';

declare global {
  interface Window {
    __errs: string[];
    __game: Game;
  }
}

window.__errs = window.__errs ?? [];
window.addEventListener('error', (e) => {
  const msg = `ERROR: ${e.message} @ ${e.filename}:${e.lineno}`;
  window.__errs.push(msg);
  console.error(msg);
});
window.addEventListener('unhandledrejection', (e) => {
  const msg = `PROMISE REJECTION: ${String(e.reason)}`;
  window.__errs.push(msg);
  console.error(msg);
});

const boot = document.getElementById('boot');
const bootFill = document.getElementById('boot-fill');
const bootStatus = document.getElementById('boot-status');

function setProgress(pct: number, text?: string): void {
  if (bootFill) bootFill.style.width = `${pct}%`;
  if (text && bootStatus) bootStatus.textContent = text;
}

async function bootGame(): Promise<void> {
  if (!boot || !bootStatus) return;
  try {
    setProgress(12, 'INITIALIZING FACILITY SYSTEMS…');
    await new Promise((r) => setTimeout(r, 60));
    setProgress(28, 'GENERATING ARCHITECTURE…');
    await new Promise((r) => setTimeout(r, 50));

    const canvas = document.getElementById('game') as HTMLCanvasElement | null;
    if (!canvas) throw new Error('Game canvas missing');

    const game = new Game(canvas);
    window.__game = game;
    setProgress(72, 'CALIBRATING SENSORY ARRAY…');
    game.start();
    setProgress(100, 'FACILITY ONLINE');
    // hide immediately; do not depend on timers that may be throttled in background tabs
    boot.classList.add('done');
    boot.style.pointerEvents = 'none';
    window.setTimeout(() => {
      if (boot.isConnected) boot.remove();
    }, 700);
  } catch (err) {
    console.error(err);
    window.__errs.push(`BOOT: ${String(err)}`);
    bootStatus.textContent = 'FACILITY FAILED TO START — CHECK CONSOLE';
    bootStatus.style.color = '#ff3b30';
    setProgress(0, 'FACILITY FAILED TO START — CHECK CONSOLE');
  }
}

void bootGame();
