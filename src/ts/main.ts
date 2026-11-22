import { GameLoop } from './core/GameLoop';
import { Input } from './core/Input';
import { Audio } from './core/Audio';
import { World } from './entities/World';
import { Renderer } from './render/Renderer';
import { HUD, PrepareUI, ResultUI } from './ui/UI';
import { WEAPONS, ALL_ITEMS } from './data/index';
import { LoadoutData } from './entities/PlayerData';
import { lineOfSight } from './ai/vision';

type Phase = 'prepare' | 'infiltrate' | 'result';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
canvas.width = window.innerWidth;
canvas.height = window.innerHeight;
window.addEventListener('resize', () => {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
});

const audio = new Audio();
audio.resume();
const input = new Input(canvas);

let phase: Phase = 'prepare';
let world: World | null = null;
const renderer = new Renderer(ctx, canvas);
const hud = new HUD();
const prepareUI = new PrepareUI(audio);
const resultUI = new ResultUI();

let currentLoadout: LoadoutData = {
  weaponId: 'pistol',
  armorIds: [],
  ammo: { '9mm': 36 },
  medkitIds: ['medkit_basic'],
};

let remainingTime = 360;
let extractProgress = 0;
let isExtracting = false;
let interactHoldTime = 0;
let interactingContainer: any = null;

let lastResult: { success: boolean; lootValue: number; kills: number; survivedTime: number; kept: { itemId: string; qty: number }[]; lost: { itemId: string; qty: number }[] } | null = null;

function startSession() {
  world = new World(audio, loop);
  world.startNewSession(currentLoadout);
  ctx.canvas.width = window.innerWidth;
  ctx.canvas.height = window.innerHeight;
  (world as any).__ctx = ctx;
  remainingTime = 360;
  extractProgress = 0;
  isExtracting = false;
  prepareUI.consumeForSession(currentLoadout);
  phase = 'infiltrate';
  audio.extractionStart();
}

function finishSession(success: boolean) {
  if (!world) return;
  const kept: { itemId: string; qty: number }[] = [];
  const lost: { itemId: string; qty: number }[] = [];

  for (const e of world.playerInventory.entries) kept.push({ itemId: e.itemId, qty: e.qty });

  if (success) {
    kept.push({ itemId: currentLoadout.weaponId, qty: 1 });
    for (const aid of currentLoadout.armorIds) kept.push({ itemId: aid, qty: 1 });
    for (const mid of currentLoadout.medkitIds) kept.push({ itemId: mid, qty: 1 });
    const wdef = WEAPONS[currentLoadout.weaponId];
    const ammoType = wdef.ammoType;
    const ammoId = Object.keys(ALL_ITEMS).find(k => {
      const d: any = ALL_ITEMS[k];
      return d.kind === 'ammo' && d.ammoType === ammoType;
    });
    if (ammoId) kept.push({ itemId: ammoId, qty: (currentLoadout.ammo[ammoType] ?? 0) });
    prepareUI.applyResult(true, kept, [], world.sessionLootValue);
    audio.extractionDone();
  } else {
    for (const e of kept) lost.push(e);
    prepareUI.applyResult(false, [], lost, 0);
    audio.death();
  }

  lastResult = {
    success,
    lootValue: world.sessionLootValue,
    kills: world.sessionKills,
    survivedTime: world.sessionTime,
    kept,
    lost,
  };
  phase = 'result';
}

function update(dt: number) {
  if (phase === 'prepare') {
    // handle keys
    // 1-9 to select
    for (let i = 1; i <= 9; i++) {
      if (input.wasPressed(String(i))) {
        prepareUI.selectLoadout(currentLoadout, String(i));
      }
    }
    if (input.wasPressed('enter')) {
      startSession();
    }
  } else if (phase === 'infiltrate' && world) {
    remainingTime -= dt;
    if (remainingTime <= 0) {
      remainingTime = 0;
      finishSession(false);
      input.endFrame();
      return;
    }
    world.update(dt, input, remainingTime);

    if (world.dead) {
      finishSession(false);
      input.endFrame();
      return;
    }

    const onExit = world.isOnActiveExit();
    if (onExit) {
      isExtracting = true;
      extractProgress += dt / 5.0;
      if (extractProgress >= 1.0) {
        finishSession(true);
        input.endFrame();
        return;
      }
    } else {
      isExtracting = false;
      extractProgress = 0;
    }

    const container = world.getNearbyContainer();
    if (container && input.isDown('f')) {
      interactHoldTime += dt;
      if (interactHoldTime >= 0.5) {
        world.pickupContainer(container);
        interactHoldTime = 0;
      }
    } else {
      interactHoldTime = 0;
    }
    interactingContainer = container;
  } else if (phase === 'result') {
    if (input.wasPressed('enter')) {
      phase = 'prepare';
      world = null;
    }
  }

  input.endFrame();
}

function render(alpha: number) {
  ctx.fillStyle = '#0a0a0a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (phase === 'prepare') {
    prepareUI.draw(ctx, canvas.width, canvas.height, currentLoadout);
  } else if (phase === 'infiltrate' && world) {
    renderer.draw(world);
    renderer.drawMinimap(world, canvas.width - 170, canvas.height - 200, 150);

    let hint: string | null = null;
    if (interactingContainer) {
      const pct = Math.min(1, interactHoldTime / 0.5);
      hint = `[F] 搜刮... ${(pct * 100).toFixed(0)}%`;
    } else if (world.isOnActiveExit()) {
      hint = '撤离区 · 保持不动持续读条';
    }
    hud.drawInfiltrate(world, remainingTime, isExtracting, extractProgress, hint);
  } else if (phase === 'result' && lastResult) {
    resultUI.draw(ctx, canvas.width, canvas.height, lastResult.success, lastResult.lootValue, lastResult.kills, lastResult.survivedTime, lastResult.kept, lastResult.lost);
  }

  // FPS
  ctx.fillStyle = '#444';
  ctx.font = '11px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`${loop.fps} FPS  |  步长 60Hz`, 10, 16);
}

const loop = new GameLoop(update, render);
loop.start();
