import { GameLoop } from './core/GameLoop';
import { Input } from './core/Input';
import { Audio } from './core/Audio';
import { World } from './entities/World';
import { Renderer } from './render/Renderer';
import { HUD, PrepareUI, ResultUI, InventoryPanel, MainMenu } from './ui/UI';
import { MobileControls } from './ui/MobileControls';
import { WEAPONS, ALL_ITEMS } from './data/index';
import { LoadoutData } from './entities/PlayerData';
import { lineOfSight } from './ai/vision';
import { loadWarehouse, markPlayed, resetWarehouse } from './core/Storage';

type Phase = 'menu' | 'prepare' | 'infiltrate' | 'result';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  if (mobileControls) mobileControls.repositionButtons(canvas.width, canvas.height);
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 100));

const audio = new Audio();
audio.resume();
const input = new Input(canvas);
const mobileControls = input.isTouchDevice ? new MobileControls(canvas, input) : null;
if (mobileControls) mobileControls.setVisible(false);

let phase: Phase = 'menu';
let world: World | null = null;
const renderer = new Renderer(ctx, canvas);
const hud = new HUD();
const mainMenu = new MainMenu(audio);
const prepareUI = new PrepareUI(audio);
const resultUI = new ResultUI();
const inventoryPanel = new InventoryPanel();
let bagOpen = false;

let currentLoadout: LoadoutData = {
  weaponId: 'pistol',
  armorIds: ['body_kevlar'],
  ammo: { '9mm': 60, '5.56': 0, '12g': 0, '7.62': 0 },
  medkitIds: ['medkit_basic', 'medkit_basic'],
};

let remainingTime = 360;
let extractProgress = 0;
let isExtracting = false;
let interactHoldTime = 0;
let interactingContainer: any = null;

let lastResult: { success: boolean; lootValue: number; kills: number; survivedTime: number; kept: { itemId: string; qty: number }[]; lost: { itemId: string; qty: number }[] } | null = null;

function enterPrepare(newRun: boolean) {
  phase = 'prepare';
  bagOpen = false;
  world = null;
  if (mobileControls) mobileControls.setVisible(false);

  const warehouse = loadWarehouse();
  const wId = warehouse.items.find(i => {
    const d: any = ALL_ITEMS[i.itemId];
    return d && d.kind === 'weapon';
  })?.itemId ?? 'pistol';
  const armIds = warehouse.items.filter(i => {
    const d: any = ALL_ITEMS[i.itemId];
    return d && d.kind === 'armor';
  }).map(i => i.itemId);
  const meds = warehouse.items.filter(i => {
    const d: any = ALL_ITEMS[i.itemId];
    return d && d.kind === 'medkit';
  }).map(i => i.itemId);

  currentLoadout = {
    weaponId: wId,
    armorIds: armIds.slice(0, 2),
    ammo: {},
    medkitIds: meds.slice(0, 2),
  };

  markPlayed();
}

function startSession() {
  world = new World(audio, loop);
  world.startNewSession(currentLoadout);
  ctx.canvas.width = window.innerWidth;
  ctx.canvas.height = window.innerHeight;
  if (mobileControls) mobileControls.repositionButtons(canvas.width, canvas.height);
  (world as any).__ctx = ctx;
  remainingTime = 360;
  extractProgress = 0;
  isExtracting = false;
  bagOpen = false;
  prepareUI.consumeForSession(currentLoadout);
  phase = 'infiltrate';
  if (mobileControls) mobileControls.setVisible(true);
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
  if (mobileControls) mobileControls.setVisible(false);
}

function update(dt: number) {
  if (mobileControls) mobileControls.update(dt);

  if (mobileControls) {
    const vx = input.virtualMoveX;
    const vy = input.virtualMoveY;
    if (vy < -0.3) input.pressVirtualKey('w'); else input.releaseVirtualKey('w');
    if (vy > 0.3) input.pressVirtualKey('s'); else input.releaseVirtualKey('s');
    if (vx < -0.3) input.pressVirtualKey('a'); else input.releaseVirtualKey('a');
    if (vx > 0.3) input.pressVirtualKey('d'); else input.releaseVirtualKey('d');
  }

  if (phase === 'menu') {
    if (input.mouseJustPressed) {
      const action = mainMenu.handleClick(input.mouseX, input.mouseY);
      if (action === 'start' || action === 'continue') {
        enterPrepare(action === 'start');
      }
    }
  } else if (phase === 'prepare') {
    for (let i = 1; i <= 9; i++) {
      if (input.wasPressed(String(i))) {
        prepareUI.selectLoadout(currentLoadout, String(i));
      }
    }
    if (input.wasPressed('enter')) {
      startSession();
    }
    if (input.mouseJustPressed) {
      const action = prepareUI.handleClick(currentLoadout, input.mouseX, input.mouseY);
      if (action === 'enter') startSession();
      else if (action === 'menu') { phase = 'menu'; world = null; if (mobileControls) mobileControls.setVisible(false); }
    }
  } else if (phase === 'infiltrate' && world) {
    if (input.wasPressed('tab') || input.wasPressed('escape')) {
      bagOpen = !bagOpen;
      if (mobileControls) mobileControls.setVisible(!bagOpen);
    }
    if (bagOpen) {
      if (input.mouseJustPressed) {
        const action = inventoryPanel.handleClick(world, input.mouseX, input.mouseY);
        if (action === 'close') {
          bagOpen = false;
          if (mobileControls) mobileControls.setVisible(true);
        }
      }
      input.endFrame();
      return;
    }

    if (input.wasPressed('medkit')) {
      world.useMedkit();
    }

    remainingTime -= dt;
    if (remainingTime <= 0) {
      remainingTime = 0;
      finishSession(false);
      input.endFrame();
      return;
    }
    if (mobileControls) world.aimLockEnabled = mobileControls.aimLockEnabled;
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
      phase = 'menu';
      world = null;
      if (mobileControls) mobileControls.setVisible(false);
    }
    if (input.mouseJustPressed) {
      const action = resultUI.handleClick(input.mouseX, input.mouseY);
      if (action === 'menu') { phase = 'menu'; world = null; if (mobileControls) mobileControls.setVisible(false); }
    }
  }

  input.endFrame();
}

function render(alpha: number) {
  ctx.fillStyle = '#0a0a0a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (phase === 'menu') {
    mainMenu.draw(ctx, canvas.width, canvas.height, input.mouseX, input.mouseY);
  } else if (phase === 'prepare') {
    prepareUI.draw(ctx, canvas.width, canvas.height, currentLoadout, input.mouseX, input.mouseY);
  } else if (phase === 'infiltrate' && world) {
    renderer.draw(world);

    const W = canvas.width;
    const H = canvas.height;
    const miniSize = Math.min(150, Math.max(100, Math.min(W, H) * 0.2));
    renderer.drawMinimap(world, W - miniSize - 16, Math.max(20, H * 0.12), miniSize);

    let hint: string | null = null;
    if (interactingContainer) {
      const pct = Math.min(1, interactHoldTime / 0.5);
      hint = `[F] 搜刮... ${(pct * 100).toFixed(0)}%`;
    } else if (world.isOnActiveExit()) {
      hint = '撤离区 · 保持不动持续读条';
    }
    hud.drawInfiltrate(world, remainingTime, isExtracting, extractProgress, hint);

    if (bagOpen) {
      inventoryPanel.draw(ctx, canvas.width, canvas.height, world, input.mouseX, input.mouseY, {
        onSwitchWeapon: (wid: string) => world!.switchWeapon(wid),
        onSwitchArmor: (aid: string) => world!.switchArmor(aid),
        onUseMedkit: () => world!.useMedkit(),
      });
    }

    if (mobileControls && !bagOpen) {
      mobileControls.draw(ctx);
    }
  } else if (phase === 'result' && lastResult) {
    resultUI.draw(ctx, canvas.width, canvas.height, lastResult.success, lastResult.lootValue, lastResult.kills, lastResult.survivedTime, lastResult.kept, lastResult.lost, input.mouseX, input.mouseY);
  }

  ctx.fillStyle = bagOpen ? '#fbbf24' : '#444';
  ctx.font = '11px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`${loop.fps} FPS  |  步长 60Hz`, 10, 16);
  if (bagOpen) {
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'right';
    ctx.fillText('⏸ 游戏暂停中', canvas.width - 12, 16);
  }
}

const loop = new GameLoop(update, render);
loop.start();
