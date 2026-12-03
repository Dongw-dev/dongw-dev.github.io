import { World } from '../entities/World';
import { WEAPONS, ALL_ITEMS, AMMOS, ARMORS, MEDKITS, RARITY_COLORS } from '../data/index';
import { LoadoutData, PlayerData, Inventory, InventoryItem } from '../entities/PlayerData';
import { Audio } from '../core/Audio';
import { WarehouseData, loadWarehouse, saveWarehouse, hasExistingSave, resetAllProgress } from '../core/Storage';

function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, pct: number, color: string, label?: string) {
  ctx.fillStyle = '#000';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = '#222';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, pct)), h);
  if (label) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2);
  }
}

export class HUD {
  drawInfiltrate(world: World, remainingTime: number, extracting: boolean, extractProgress: number, interactHint: string | null) {
    const ctx = world['__ctx'] as CanvasRenderingContext2D;
    if (!ctx) return;
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    const smallScreen = W < 900 || H < 650;
    const scale = smallScreen ? Math.min(W / 800, H / 600) : 1;

    const p = world.player;
    const pad = smallScreen ? 12 : 20;
    const barW = smallScreen ? Math.min(200, W * 0.35) : 220;
    const barH = smallScreen ? 14 : 18;
    const fontBase = smallScreen ? 1 : 1;

    const hpY = H - (smallScreen ? 148 : 160);
    const armorY = H - (smallScreen ? 128 : 134);
    bar(ctx, pad, hpY, barW, barH, p.hp / p.maxHp, '#ef4444', `${Math.round(p.hp)}/${p.maxHp}`);
    bar(ctx, pad, armorY, barW, smallScreen ? 11 : 14, p.armor / Math.max(1, p.armorMax), '#3b82f6', p.armorMax > 0 ? `护甲 ${Math.round(p.armor)}/${p.armorMax}` : '无护甲');

    const wdef = WEAPONS[p.weaponId];
    const ammoStr = p.isReloading ? `换弹中 ${p.reloadTimer.toFixed(1)}s` : `${p.currentAmmo} / ${p.reserveAmmo}`;
    ctx.fillStyle = '#e5e7eb';
    ctx.font = `bold ${Math.round(18 * scale)}px monospace`;
    ctx.textAlign = 'left';
    ctx.fillText(wdef.name, pad, H - (smallScreen ? 95 : 95));
    ctx.font = `${Math.round(14 * scale)}px monospace`;
    ctx.fillText(ammoStr, pad, H - (smallScreen ? 78 : 75));

    const weight = world.playerInventory.getWeight();
    const speedMult = 1 - Math.min(0.35, weight / 30);
    ctx.fillStyle = '#9ca3af';
    ctx.font = `${Math.round(11 * scale)}px monospace`;
    ctx.fillText(`负重 ${weight.toFixed(1)}kg  速度 ${Math.round(speedMult * 100)}%`, pad, H - (smallScreen ? 58 : 55));

    const mmMin = Math.floor(remainingTime / 60);
    const mmSec = Math.floor(remainingTime % 60);
    const timeStr = `${mmMin.toString().padStart(2, '0')}:${mmSec.toString().padStart(2, '0')}`;
    ctx.fillStyle = remainingTime < 60 ? '#ef4444' : '#e5e7eb';
    ctx.font = `bold ${Math.round(smallScreen ? 22 : 28)}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(timeStr, W / 2, H - (smallScreen ? 120 : 140));

    ctx.fillStyle = '#9ca3af';
    ctx.font = `${Math.round(smallScreen ? 11 : 13)}px monospace`;
    ctx.fillText(`击杀 ${world.sessionKills}  战利品 ¥${world.sessionLootValue}`, W / 2, H - (smallScreen ? 98 : 110));

    if (extracting) {
      const barW2 = smallScreen ? Math.min(260, W * 0.6) : 300;
      const barH2 = smallScreen ? 20 : 24;
      const bx = W / 2 - barW2 / 2, by = H / 2 - barH2 / 2 + 40;
      ctx.fillStyle = 'rgba(0,0,0,0.8)';
      ctx.fillRect(bx - 10, by - 20, barW2 + 20, barH2 + 40);
      ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 2;
      ctx.strokeRect(bx - 10, by - 20, barW2 + 20, barH2 + 40);
      bar(ctx, bx, by, barW2, barH2, extractProgress, '#22c55e', `撤离中 ${(extractProgress * 5).toFixed(1)}s`);
    }

    if (interactHint) {
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      const hintW = smallScreen ? Math.min(280, W * 0.7) : 300;
      ctx.fillRect(W / 2 - hintW / 2, H / 2 - 80, hintW, 30);
      ctx.fillStyle = '#fbbf24';
      ctx.font = `bold ${Math.round(smallScreen ? 12 : 14)}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(interactHint, W / 2, H / 2 - 62);
    }
  }
}

export class PrepareUI {
  private warehouse: WarehouseData;
  private itemRows: { itemId: string; x: number; y: number; w: number; h: number }[] = [];
  private enterBtn = { x: 0, y: 0, w: 0, h: 0, hover: false };
  private menuBtn = { x: 0, y: 0, w: 0, h: 0, hover: false };

  constructor(private audio: Audio) {
    this.warehouse = loadWarehouse();
  }

  getWarehouse() { return this.warehouse; }

  draw(ctx: CanvasRenderingContext2D, W: number, H: number, loadout: LoadoutData, mx = 0, my = 0) {
    this.itemRows = [];

    const smallScreen = W < 960 || H < 600;
    const grad = smallScreen ? '#0f1115' : '#0f1115';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#fbbf24';
    ctx.font = smallScreen ? 'bold 26px monospace' : 'bold 36px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('准备配装 · 仓库', W / 2, smallScreen ? 30 : 60);

    ctx.fillStyle = '#9ca3af';
    ctx.font = smallScreen ? '11px monospace' : '14px monospace';
    if (smallScreen) {
      ctx.fillText(`点击仓库物品选装备  |  点击右下按钮突入  |  ¥${this.warehouse.cash}`, W / 2, 60);
    } else {
      ctx.fillText(`按 [数字键] 选装备  |  按 [ENTER] 突入  |  当前资金 ¥${this.warehouse.cash}`, W / 2, 90);
    }

    const colW = smallScreen ? Math.min(W - 32, 320) : 420;
    const colX = smallScreen ? 16 : 40;
    const col2X = W - colW - (smallScreen ? 16 : 40);
    const startY = smallScreen ? 90 : 140;
    const rowH = smallScreen ? 28 : 32;

    ctx.textAlign = 'left';
    ctx.fillStyle = '#e5e7eb';
    ctx.font = smallScreen ? 'bold 15px monospace' : 'bold 18px monospace';
    ctx.fillText('仓库物品', colX, startY);
    ctx.font = smallScreen ? '12px monospace' : '14px monospace';

    let y = startY + 24;
    let idx = 1;
    const rowY0 = y;
    for (const item of this.warehouse.items) {
      const def = ALL_ITEMS[item.itemId];
      if (!def) continue;
      const rowH2 = smallScreen ? 26 : 26;
      ctx.fillStyle = '#222';
      ctx.fillRect(colX, y - 16, colW, rowH2);

      const hoverRow = mx >= colX && mx <= colX + colW && my >= y - 16 && my <= y + 10;
      if (hoverRow) {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.15)';
        ctx.fillRect(colX, y - 16, colW, rowH2);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1;
        ctx.strokeRect(colX + 0.5, y - 15.5, colW - 1, rowH2 - 1);
      }

      ctx.fillStyle = def.rarity === 'legendary' ? '#f59e0b' : def.rarity === 'epic' ? '#a855f7' : def.rarity === 'rare' ? '#3b82f6' : '#9ca3af';
      ctx.font = smallScreen ? '12px monospace' : '13px monospace';
      ctx.fillText(`[${idx}] ${def.icon} ${def.name} × ${item.qty}`, colX + 10, y + 3);
      ctx.fillStyle = '#9ca3af';
      ctx.textAlign = 'right';
      ctx.fillText(`¥${def.value}`, colX + colW - 8, y + 3);
      ctx.textAlign = 'left';

      this.itemRows.push({ itemId: item.itemId, x: colX, y: y - 16, w: colW, h: rowH2 });
      y += rowH;
      idx++;
    }

    ctx.fillStyle = '#e5e7eb';
    ctx.font = smallScreen ? 'bold 15px monospace' : 'bold 18px monospace';
    ctx.fillText('当前配装', col2X, startY);
    ctx.font = smallScreen ? '12px monospace' : '14px monospace';

    const wdef = WEAPONS[loadout.weaponId];
    const loadRowH = smallScreen ? 28 : 30;
    let ly = startY + 24;
    ctx.fillStyle = '#222';
    ctx.fillRect(col2X, ly, colW, loadRowH);
    ctx.fillStyle = '#fde047';
    ctx.fillText(`武器: ${wdef.name}  弹匣 ${wdef.magSize}  备弹 ${loadout.ammo[wdef.ammoType] ?? 0}`, col2X + 8, ly + 19);
    ly += loadRowH + 4;

    if (loadout.armorIds.length > 0) {
      for (const aid of loadout.armorIds) {
        const def = ALL_ITEMS[aid];
        if (!def) continue;
        ctx.fillStyle = '#222';
        ctx.fillRect(col2X, ly, colW, loadRowH);
        ctx.fillStyle = '#60a5fa';
        ctx.fillText(`护甲: ${def.name}`, col2X + 8, ly + 19);
        ly += loadRowH + 4;
      }
    } else {
      ctx.fillStyle = '#6b7280';
      ctx.fillText('护甲: 无', col2X + 8, ly + 19);
      ly += loadRowH + 4;
    }

    if (loadout.medkitIds.length > 0) {
      ctx.fillStyle = '#222';
      ctx.fillRect(col2X, ly, colW, loadRowH);
      ctx.fillStyle = '#f87171';
      ctx.fillText(`医疗: ${loadout.medkitIds.map(id => ALL_ITEMS[id]?.name).join(', ')}`, col2X + 8, ly + 19);
      ly += loadRowH + 4;
    }

    const btnW = smallScreen ? Math.min(220, colW) : 200;
    const btnH = smallScreen ? 50 : 54;
    const btnX = col2X;
    const btnY = Math.min(H - btnH - 20, ly + 24);
    this.enterBtn = { x: btnX, y: btnY, w: btnW, h: btnH, hover: mx >= btnX && mx <= btnX + btnW && my >= btnY && my <= btnY + btnH };

    ctx.fillStyle = this.enterBtn.hover ? '#fbbf24' : '#22c55e';
    ctx.fillRect(btnX, btnY, btnW, btnH);
    ctx.strokeStyle = this.enterBtn.hover ? '#fde047' : '#4ade80';
    ctx.lineWidth = 2;
    ctx.strokeRect(btnX + 0.5, btnY + 0.5, btnW - 1, btnH - 1);
    ctx.fillStyle = this.enterBtn.hover ? '#0a0a0a' : '#ffffff';
    ctx.font = `bold ${smallScreen ? 18 : 20}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('▶ 突入战场', btnX + btnW / 2, btnY + btnH / 2);

    if (smallScreen) {
      const mbW = 100, mbH = 38;
      const mbX = colX;
      const mbY = H - mbH - 16;
      this.menuBtn = { x: mbX, y: mbY, w: mbW, h: mbH, hover: mx >= mbX && mx <= mbX + mbW && my >= mbY && my <= mbY + mbH };
      ctx.fillStyle = this.menuBtn.hover ? '#6b7280' : '#374151';
      ctx.fillRect(mbX, mbY, mbW, mbH);
      ctx.strokeStyle = '#6b7280';
      ctx.lineWidth = 1;
      ctx.strokeRect(mbX + 0.5, mbY + 0.5, mbW - 1, mbH - 1);
      ctx.fillStyle = '#e5e7eb';
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('← 主菜单', mbX + mbW / 2, mbY + mbH / 2);
    }

    ctx.fillStyle = '#374151';
    ctx.font = '12px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('提示: 武器只能选一把，护甲可叠加，医疗包多选。', colX, H - 6);
  }

  handleClick(loadout: LoadoutData, mx: number, my: number): 'enter' | 'menu' | null {
    if (this.enterBtn.hover && mx >= this.enterBtn.x && mx <= this.enterBtn.x + this.enterBtn.w
        && my >= this.enterBtn.y && my <= this.enterBtn.y + this.enterBtn.h) {
      return 'enter';
    }
    if (this.menuBtn.w > 0 && mx >= this.menuBtn.x && mx <= this.menuBtn.x + this.menuBtn.w
        && my >= this.menuBtn.y && my <= this.menuBtn.y + this.menuBtn.h) {
      return 'menu';
    }
    for (const row of this.itemRows) {
      if (mx >= row.x && mx <= row.x + row.w && my >= row.y && my <= row.y + row.h) {
        this.selectLoadout(loadout, row.itemId);
        return null;
      }
    }
    return null;
  }

  selectLoadout(loadout: LoadoutData, keyOrId: string): LoadoutData {
    const num = parseInt(keyOrId, 10);
    let itemId: string | null = null;
    if (!isNaN(num) && num >= 1) {
      let idx = 0;
      for (const item of this.warehouse.items) {
        const def = ALL_ITEMS[item.itemId];
        if (!def) continue;
        idx++;
        if (idx === num) { itemId = item.itemId; break; }
      }
    } else if (ALL_ITEMS[keyOrId]) {
      itemId = keyOrId;
    }
    if (!itemId) return loadout;
    const def = ALL_ITEMS[itemId];
    if (!def) return loadout;
    if (def.kind === 'weapon') {
      loadout.weaponId = itemId;
    } else if (def.kind === 'armor') {
      if (!loadout.armorIds.includes(itemId)) {
        loadout.armorIds.push(itemId);
      } else {
        loadout.armorIds = loadout.armorIds.filter(x => x !== itemId);
      }
    } else if (def.kind === 'ammo') {
      const need = 30;
      loadout.ammo[def.ammoType] = (loadout.ammo[def.ammoType] || 0) + need;
    } else if (def.kind === 'medkit') {
      loadout.medkitIds.push(itemId);
    }
    this.audio.pickup();
    return loadout;
  }

  consumeForSession(loadout: LoadoutData) {
    for (const [ammoType, qty] of Object.entries(loadout.ammo)) {
      const id = Object.keys(ALL_ITEMS).find(k => {
        const d = ALL_ITEMS[k];
        return d.kind === 'ammo' && (d as any).ammoType === ammoType;
      });
      if (id) this.consume(id, qty);
    }
    for (const aid of loadout.armorIds) this.consume(aid, 1);
    for (const mid of loadout.medkitIds) this.consume(mid, 1);
    this.save();
  }

  private consume(itemId: string, qty: number) {
    const entry = this.warehouse.items.find(x => x.itemId === itemId);
    if (!entry) return;
    entry.qty -= qty;
    if (entry.qty <= 0) this.warehouse.items = this.warehouse.items.filter(x => x !== entry);
  }

  save() {
    saveWarehouse(this.warehouse);
  }

  applyResult(success: boolean, kept: { itemId: string; qty: number }[], lost: { itemId: string; qty: number }[], lootValue: number) {
    if (success) {
      for (const e of kept) {
        this.addToWarehouse(e.itemId, e.qty);
      }
      this.warehouse.cash += lootValue;
    } else {
      // lost 就是没带回来的，不操作
      for (const e of kept) this.addToWarehouse(e.itemId, e.qty);
    }
    this.save();
  }

  private addToWarehouse(itemId: string, qty: number) {
    const existing = this.warehouse.items.find(x => x.itemId === itemId);
    if (existing) existing.qty += qty;
    else {
      const def = ALL_ITEMS[itemId];
      this.warehouse.items.push({ itemId, qty, width: def.width, height: def.height });
    }
  }
}

export class ResultUI {
  private backBtn = { x: 0, y: 0, w: 0, h: 0 };

  draw(ctx: CanvasRenderingContext2D, W: number, H: number, success: boolean, lootValue: number, kills: number, survivedTime: number, keptItems: { itemId: string; qty: number }[], lostItems: { itemId: string; qty: number }[], mx = 0, my = 0) {
    const smallScreen = W < 960 || H < 600;

    ctx.fillStyle = 'rgba(0,0,0,0.92)';
    ctx.fillRect(0, 0, W, H);

    const titleY = smallScreen ? 70 : 120;
    const titleSize = smallScreen ? 32 : 48;
    ctx.fillStyle = success ? '#22c55e' : '#ef4444';
    ctx.font = `bold ${titleSize}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(success ? '撤离成功' : '行动失败', W / 2, titleY);

    const statY = titleY + (smallScreen ? 30 : 50);
    ctx.fillStyle = '#e5e7eb';
    ctx.font = smallScreen ? '13px monospace' : '18px monospace';
    ctx.fillText(`存活 ${Math.floor(survivedTime)}s  击杀 ${kills}  战利品 ¥${lootValue}`, W / 2, statY);

    const listStartY = statY + (smallScreen ? 28 : 60);
    const rowH = smallScreen ? 18 : 22;

    if (smallScreen) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#22c55e';
      ctx.font = 'bold 14px monospace';
      ctx.fillText('保留的:', 16, listStartY);
      ctx.font = '12px monospace';
      let y = listStartY + 16;
      for (const e of keptItems) {
        const def = ALL_ITEMS[e.itemId];
        if (!def) continue;
        ctx.fillStyle = '#9ca3af';
        ctx.fillText(`  ${def.icon} ${def.name} × ${e.qty}  ¥${def.value * e.qty}`, 20, y);
        y += rowH;
      }
      if (lostItems.length > 0) {
        ctx.fillStyle = '#ef4444';
        ctx.font = 'bold 14px monospace';
        ctx.fillText('丢失的:', 16, y + 8);
        y += 22;
        ctx.font = '12px monospace';
        for (const e of lostItems) {
          const def = ALL_ITEMS[e.itemId];
          if (!def) continue;
          ctx.fillStyle = '#9ca3af';
          ctx.fillText(`  ${def.icon} ${def.name} × ${e.qty}`, 20, y);
          y += rowH;
        }
      }
    } else {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#22c55e';
      ctx.font = 'bold 18px monospace';
      ctx.fillText('保留/带回的物品:', 60, listStartY);
      ctx.font = '14px monospace';
      let y = listStartY + 30;
      for (const e of keptItems) {
        const def = ALL_ITEMS[e.itemId];
        if (!def) continue;
        ctx.fillStyle = '#9ca3af';
        ctx.fillText(`  ${def.icon} ${def.name} × ${e.qty}  (¥${def.value * e.qty})`, 70, y);
        y += rowH;
      }
      if (lostItems.length > 0) {
        ctx.fillStyle = '#ef4444';
        ctx.font = 'bold 18px monospace';
        ctx.fillText('丢失的物品:', W / 2 + 60, listStartY);
        ctx.font = '14px monospace';
        y = listStartY + 30;
        for (const e of lostItems) {
          const def = ALL_ITEMS[e.itemId];
          if (!def) continue;
          ctx.fillStyle = '#9ca3af';
          ctx.fillText(`  ${def.icon} ${def.name} × ${e.qty}`, W / 2 + 70, y);
          y += rowH;
        }
      }
    }

    const btnW = smallScreen ? Math.min(260, W - 48) : 240;
    const btnH = smallScreen ? 50 : 54;
    const btnX = W / 2 - btnW / 2;
    const btnY = H - btnH - (smallScreen ? 24 : 40);
    this.backBtn = { x: btnX, y: btnY, w: btnW, h: btnH };
    const hover = mx >= btnX && mx <= btnX + btnW && my >= btnY && my <= btnY + btnH;

    ctx.fillStyle = hover ? '#fbbf24' : '#1f2937';
    ctx.fillRect(btnX, btnY, btnW, btnH);
    ctx.strokeStyle = hover ? '#fde047' : '#4b5563';
    ctx.lineWidth = 2;
    ctx.strokeRect(btnX + 0.5, btnY + 0.5, btnW - 1, btnH - 1);
    ctx.fillStyle = hover ? '#0a0a0a' : '#fbbf24';
    ctx.font = `bold ${smallScreen ? 18 : 20}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('← 返回主菜单', btnX + btnW / 2, btnY + btnH / 2);

    ctx.fillStyle = '#6b7280';
    ctx.font = smallScreen ? '10px monospace' : '12px monospace';
    ctx.textBaseline = 'top';
    ctx.fillText('(或按 [ENTER])', W / 2, btnY + btnH + (smallScreen ? 4 : 8));
  }

  handleClick(mx: number, my: number): 'menu' | null {
    if (mx >= this.backBtn.x && mx <= this.backBtn.x + this.backBtn.w
      && my >= this.backBtn.y && my <= this.backBtn.y + this.backBtn.h) {
      return 'menu';
    }
    return null;
  }
}

interface InventoryActions {
  onSwitchWeapon: (weaponId: string) => boolean;
  onSwitchArmor: (armorId: string) => boolean;
  onUseMedkit: () => boolean;
}

export class InventoryPanel {
  hoveredEntry: InventoryItem | null = null;
  panelRect = { x: 0, y: 0, w: 0, h: 0 };
  gridRect = { x: 0, y: 0, cell: 0 };
  actions: InventoryActions | null = null;
  private cellSize = 64;
  private padding = 8;
  private closeBtn = { x: 0, y: 0, w: 0, h: 0 };

  draw(ctx: CanvasRenderingContext2D, W: number, H: number, world: World, mouseX: number, mouseY: number, actions: InventoryActions) {
    this.actions = actions;
    const inv = world.playerInventory;
    const p = world.player;
    const wdef = WEAPONS[p.weaponId];

    const smallScreen = W < 960 || H < 600;
    const maxPanelW = Math.min(W - 20, smallScreen ? W - 16 : 960);
    const maxPanelH = Math.min(H - 20, smallScreen ? H - 16 : 560);

    const equipPanelW = smallScreen ? Math.min(200, maxPanelW * 0.32) : 320;
    const availForGridW = maxPanelW - equipPanelW - 40;
    const availForGridH = maxPanelH - 130;
    const cellW = Math.floor(availForGridW / inv.w);
    const cellH = Math.floor(availForGridH / inv.h);
    const cellSize = Math.max(36, Math.min(64, Math.min(cellW, cellH)));
    this.cellSize = cellSize;

    const gridW = inv.w * cellSize + this.padding * 2;
    const gridH = inv.h * cellSize + this.padding * 2;
    const gridPanelW = gridW + 20;
    const bw = Math.min(maxPanelW, equipPanelW + gridPanelW + 20);
    const bh = Math.min(maxPanelH, 70 + Math.max(240, gridH) + 60);

    const bx = (W - bw) / 2, by = (H - bh) / 2;
    this.panelRect = { x: bx, y: by, w: bw, h: bh };

    ctx.fillStyle = 'rgba(0,0,0,0.78)';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#1a1d24';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.strokeRect(bx + 1.5, by + 1.5, bw - 3, bh - 3);

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText('背包', W / 2, by + 14);

    const closeSize = 40;
    this.closeBtn = { x: bx + bw - closeSize - 14, y: by + 12, w: closeSize, h: closeSize };
    const closeHover = mouseX >= this.closeBtn.x && mouseX <= this.closeBtn.x + this.closeBtn.w
      && mouseY >= this.closeBtn.y && mouseY <= this.closeBtn.y + this.closeBtn.h;
    ctx.fillStyle = closeHover ? '#ef4444' : '#374151';
    ctx.fillRect(this.closeBtn.x, this.closeBtn.y, this.closeBtn.w, this.closeBtn.h);
    ctx.strokeStyle = closeHover ? '#fde047' : '#6b7280';
    ctx.lineWidth = 2;
    ctx.strokeRect(this.closeBtn.x + 0.5, this.closeBtn.y + 0.5, this.closeBtn.w - 1, this.closeBtn.h - 1);
    ctx.fillStyle = closeHover ? '#ffffff' : '#e5e7eb';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✕', this.closeBtn.x + this.closeBtn.w / 2, this.closeBtn.y + this.closeBtn.h / 2);

    this.drawEquipped(ctx, bx + 20, by + 60, p, wdef, inv);
    const gridX = bx + 20 + equipPanelW + 20;
    const gridY = by + 60;
    this.drawGrid(ctx, gridX, gridY, inv, p, mouseX, mouseY);
    this.drawFooter(ctx, bx, by, bw, bh, world, wdef);
  }

  private drawEquipped(ctx: CanvasRenderingContext2D, x: number, y: number, p: PlayerData, wdef: any, inv: Inventory) {
    const panelW = 320;
    const armorId = p.currentArmorId;
    const armorDef = armorId ? ARMORS[armorId] : null;

    ctx.fillStyle = '#242830';
    ctx.fillRect(x, y, panelW, 240);
    ctx.strokeStyle = '#3b4252'; ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, panelW - 2, 238);

    ctx.fillStyle = '#e5e7eb';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText('当前装备', x + 12, y + 10);

    ctx.fillStyle = '#9ca3af';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('武器', x + 12, y + 44);

    ctx.fillStyle = '#0b0d12';
    ctx.fillRect(x + 12, y + 62, 90, 60);
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2;
    ctx.strokeRect(x + 12, y + 62, 90, 60);
    ctx.fillStyle = wdef.color;
    ctx.font = '28px monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(wdef.icon, x + 57, y + 92);

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(wdef.name, x + 112, y + 62);

    ctx.fillStyle = '#9ca3af';
    ctx.font = '12px monospace';
    ctx.fillText(`弹药 ${wdef.magSize}/${wdef.magSize}  伤害 ${wdef.damage}`, x + 112, y + 84);
    ctx.fillText(`射速 ${wdef.rpm} RPM  换弹 ${wdef.reloadTime}s`, x + 112, y + 102);

    const curStr = `弹匣 ${p.currentAmmo}  备弹 ${p.reserveAmmo}  |  类型 ${p.ammoType}`;
    ctx.fillStyle = p.reserveAmmo === 0 && p.currentAmmo === 0 ? '#ef4444' : '#22c55e';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(curStr, x + 112, y + 122);

    ctx.fillStyle = '#9ca3af';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('护甲', x + 12, y + 138);

    if (armorDef) {
      ctx.fillStyle = '#0b0d12';
      ctx.fillRect(x + 12, y + 154, 90, 60);
      ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 2;
      ctx.strokeRect(x + 12, y + 154, 90, 60);
      ctx.fillStyle = RARITY_COLORS[armorDef.rarity];
      ctx.font = '28px monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(armorDef.icon, x + 57, y + 184);

      ctx.fillStyle = '#3b82f6';
      ctx.font = 'bold 15px monospace';
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText(armorDef.name, x + 112, y + 156);

      ctx.fillStyle = '#9ca3af';
      ctx.font = '12px monospace';
      ctx.fillText(`耐久 ${armorDef.durability}  身体减伤 ${Math.round(armorDef.bodyReduction * 100)}%`, x + 112, y + 180);
      ctx.fillText(`头部减伤 ${Math.round(armorDef.headReduction * 100)}%  重量 ${armorDef.weight}kg`, x + 112, y + 198);
    } else {
      ctx.fillStyle = '#1a1d24';
      ctx.fillRect(x + 12, y + 154, 90, 60);
      ctx.strokeStyle = '#2a2f3a'; ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(x + 12, y + 154, 90, 60);
      ctx.setLineDash([]);
      ctx.fillStyle = '#6b7280';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('无护甲', x + 57, y + 184);
    }

    ctx.fillStyle = '#9ca3af';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText('状态', x + 12, y + 218);
    bar(ctx, x + 12, y + 232, 145, 10, p.hp / p.maxHp, '#ef4444', `${Math.round(p.hp)}`);
    bar(ctx, x + 169, y + 232, 138, 10, p.armorMax > 0 ? p.armor / p.armorMax : 0, '#3b82f6', p.armorMax > 0 ? `${Math.round(p.armor)}` : '无甲');
  }

  private drawGrid(ctx: CanvasRenderingContext2D, x: number, y: number, inv: Inventory, p: PlayerData, mx: number, my: number) {
    const cell = this.cellSize;
    this.gridRect = { x, y, cell };

    ctx.fillStyle = '#242830';
    ctx.fillRect(x - this.padding, y - this.padding, inv.w * cell + this.padding * 2, inv.h * cell + this.padding * 2);
    ctx.strokeStyle = '#3b4252'; ctx.lineWidth = 2;
    ctx.strokeRect(x - this.padding + 1, y - this.padding + 1, inv.w * cell + this.padding * 2 - 2, inv.h * cell + this.padding * 2 - 2);

    for (let gy = 0; gy < inv.h; gy++) {
      for (let gx = 0; gx < inv.w; gx++) {
        ctx.fillStyle = '#1a1d24';
        ctx.fillRect(x + gx * cell + 1, y + gy * cell + 1, cell - 2, cell - 2);
        ctx.strokeStyle = '#2a2f3a'; ctx.lineWidth = 1;
        ctx.strokeRect(x + gx * cell + 1.5, y + gy * cell + 1.5, cell - 3, cell - 3);
      }
    }

    this.hoveredEntry = null;
    for (const e of inv.entries) {
      const def = ALL_ITEMS[e.itemId];
      if (!def) continue;
      const ex = x + e.x * cell + 2;
      const ey = y + e.y * cell + 2;
      const ew = def.width * cell - 4;
      const eh = def.height * cell - 4;

      const isHover = mx >= ex && mx <= ex + ew && my >= ey && my <= ey + eh;
      if (isHover) this.hoveredEntry = e;

      let fillBg = '#2a2f3a';
      let borderColor = RARITY_COLORS[def.rarity];
      if (isHover) { fillBg = '#3b4252'; borderColor = '#fbbf24'; }

      ctx.fillStyle = fillBg;
      ctx.fillRect(ex, ey, ew, eh);

      ctx.strokeStyle = borderColor;
      ctx.lineWidth = isHover ? 2.5 : 2;
      ctx.strokeRect(ex + 1, ey + 1, ew - 2, eh - 2);

      ctx.fillStyle = RARITY_COLORS[def.rarity];
      ctx.font = `${Math.min(28, Math.floor(ew / Math.max(def.width, 2)))}px monospace`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(def.icon, ex + ew / 2, ey + eh / 2 - (def.kind === 'ammo' && ew > cell ? 0 : 4));

      if (e.qty > 1 || def.kind === 'ammo' || def.kind === 'medkit') {
        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
        ctx.fillText(`${e.qty}`, ex + ew - 4, ey + eh - 2);
      }
    }
  }

  private drawFooter(ctx: CanvasRenderingContext2D, bx: number, by: number, bw: number, bh: number, world: World, wdef: any) {
    const y = by + bh - 60;
    ctx.fillStyle = '#11151c';
    ctx.fillRect(bx + 10, y, bw - 20, 50);
    ctx.strokeStyle = '#2a2f3a'; ctx.lineWidth = 1;
    ctx.strokeRect(bx + 10.5, y + 0.5, bw - 21, 49);

    ctx.fillStyle = '#9ca3af';
    ctx.font = '12px monospace';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';

    const totalWeight = world.playerInventory.getWeight();
    const hint = [
      `负重 ${totalWeight.toFixed(1)}kg`,
      `  |  鼠标点击武器 → 切换`,
      `  |  鼠标点击医疗包 → 使用`,
      `  |  [R] 换弹  [TAB] 关闭`,
    ].join('');
    ctx.fillText(hint, bx + 22, y + 18);

    if (this.hoveredEntry) {
      const def = ALL_ITEMS[this.hoveredEntry.itemId];
      if (def) {
        ctx.fillStyle = RARITY_COLORS[def.rarity];
        ctx.font = 'bold 13px monospace';
        ctx.fillText(`${def.icon} ${def.name}`, bx + 22, y + 37);
        ctx.fillStyle = '#6b7280';
        ctx.font = '11px monospace';
        const kindName = { weapon: '武器', armor: '护甲', ammo: '弹药', medkit: '医疗' }[def.kind];
        ctx.fillText(`  ${kindName}`, bx + 22 + ctx.measureText(`${def.icon} ${def.name}`).width + 4, y + 37);

        const e = this.hoveredEntry;
        let action = '';
        if (def.kind === 'weapon') {
          action = '点击切换装备';
        } else if (def.kind === 'armor') {
          action = e.itemId === world.player.currentArmorId ? '(已装备)' : '点击穿上';
        } else if (def.kind === 'medkit') {
          action = world.player.hp < world.player.maxHp ? `点击治疗 +${(def as any).healAmount}` : '(满血)';
        }
        if (action) {
          ctx.fillStyle = '#22c55e';
          ctx.font = 'bold 11px monospace';
          ctx.fillText(action, bx + 220, y + 37);
        }
      }
    }
  }

  handleClick(world: World, mx: number, my: number): 'close' | 'item' | null {
    if (mx >= this.closeBtn.x && mx <= this.closeBtn.x + this.closeBtn.w
      && my >= this.closeBtn.y && my <= this.closeBtn.y + this.closeBtn.h) {
      return 'close';
    }
    const inv = world.playerInventory;
    const cell = this.cellSize;
    const { x: gx, y: gy } = this.gridRect;
    if (gx === 0 && gy === 0) return null;

    for (const e of inv.entries) {
      const def = ALL_ITEMS[e.itemId];
      if (!def) continue;
      const ex = gx + e.x * cell + 2;
      const ey = gy + e.y * cell + 2;
      const ew = def.width * cell - 4;
      const eh = def.height * cell - 4;
      if (mx >= ex && mx <= ex + ew && my >= ey && my <= ey + eh) {
        if (def.kind === 'weapon' && this.actions) {
          this.actions.onSwitchWeapon(e.itemId);
          return 'item';
        } else if (def.kind === 'armor' && this.actions) {
          this.actions.onSwitchArmor(e.itemId);
          return 'item';
        } else if (def.kind === 'medkit' && this.actions) {
          this.actions.onUseMedkit();
          return 'item';
        }
      }
    }
    return null;
  }
}

interface MenuAction {
  label: string;
  hint?: string;
  enabled: boolean;
  hoverColor: string;
  hover: boolean;
}

export class MainMenu {
  private buttons: { label: string; key: string; enabled: boolean; x: number; y: number; w: number; h: number; hover: boolean }[] = [];
  private showResetConfirm = false;
  private confirmButtons: { label: string; key: string; x: number; y: number; w: number; h: number; hover: boolean }[] = [];
  private animTime = 0;

  constructor(private audio: Audio) {}

  draw(ctx: CanvasRenderingContext2D, W: number, H: number, mx: number, my: number) {
    this.animTime += 1 / 60;
    this.updateButtons(W, H, mx, my);

    const grad = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7);
    grad.addColorStop(0, '#1a1d24');
    grad.addColorStop(1, '#0a0a0a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const t = this.animTime;
    ctx.save();
    ctx.globalAlpha = 0.15;
    for (let i = 0; i < 40; i++) {
      const px = ((i * 137.5 + t * 20) % W);
      const py = ((i * 73.3 + t * 15) % H);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(px, py, 2, 2);
    }
    ctx.restore();

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 56px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('搜 · 打 · 撤', W / 2, H * 0.28);

    ctx.fillStyle = '#e5e7eb';
    ctx.font = '16px monospace';
    ctx.fillText('Top-Down 战术撤离 Demo', W / 2, H * 0.28 + 46);

    ctx.fillStyle = '#6b7280';
    ctx.font = '12px monospace';
    ctx.fillText('在危险区域搜刮物资  ·  击退敌人  ·  携带战利品撤离', W / 2, H * 0.28 + 72);

    for (const b of this.buttons) {
      if (!b.enabled) {
        ctx.globalAlpha = 0.4;
      }
      ctx.fillStyle = b.hover && b.enabled ? '#fbbf24' : '#1f2937';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = b.hover && b.enabled ? '#fde047' : '#374151';
      ctx.lineWidth = b.hover && b.enabled ? 2 : 1;
      ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);

      ctx.fillStyle = b.hover && b.enabled ? '#0a0a0a' : (b.enabled ? '#e5e7eb' : '#4b5563');
      ctx.font = 'bold 18px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 - 8);

      if (b.enabled) {
        ctx.fillStyle = b.hover ? '#1f2937' : '#6b7280';
        ctx.font = '11px monospace';
        const hint = b.key === 'start' ? '开启新一局行动'
          : b.key === 'continue' ? '继续上次的仓库进度'
          : '清除所有数据重新开始';
        ctx.fillText(hint, b.x + b.w / 2, b.y + b.h / 2 + 14);
      }
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = '#4b5563';
    ctx.font = '11px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('WASD 移动 · 鼠标瞄准射击 · F 搜刮 · TAB 背包 · R 换弹', W / 2, H - 16);

    if (this.showResetConfirm) {
      ctx.fillStyle = 'rgba(0,0,0,0.85)';
      ctx.fillRect(0, 0, W, H);

      const boxW = Math.min(420, W - 40);
      const boxH = 220;
      const bx = (W - boxW) / 2;
      const by = (H - boxH) / 2;
      ctx.fillStyle = '#1a1d24';
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx + 1, by + 1, boxW - 2, boxH - 2);

      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 22px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('确认重置所有存档？', W / 2, by + 36);

      ctx.fillStyle = '#9ca3af';
      ctx.font = '13px monospace';
      ctx.fillText('仓库物品、资金、配装都将被清除，', W / 2, by + 78);
      ctx.fillText('恢复到初始状态。此操作无法撤销。', W / 2, by + 100);

      for (const b of this.confirmButtons) {
        ctx.fillStyle = b.hover ? (b.key === 'yes' ? '#ef4444' : '#6b7280') : '#1f2937';
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.strokeStyle = b.hover ? '#fde047' : '#374151';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
        ctx.fillStyle = b.hover ? '#ffffff' : '#e5e7eb';
        ctx.font = 'bold 15px monospace';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2);
      }
    }
  }

  private updateButtons(W: number, H: number, mx: number, my: number) {
    const hasSave = hasExistingSave();
    const bw = Math.min(280, W * 0.6);
    const bh = 72;
    const gap = 18;
    const totalH = bh * 3 + gap * 2;
    const startY = H * 0.42;
    const bx = (W - bw) / 2;

    this.buttons = [
      { label: '▶  开始游戏', key: 'start', enabled: true, x: bx, y: startY, w: bw, h: bh, hover: false },
      { label: '↻  继续游戏', key: 'continue', enabled: hasSave, x: bx, y: startY + bh + gap, w: bw, h: bh, hover: false },
      { label: '✕  重置存档', key: 'reset', enabled: hasSave, x: bx, y: startY + (bh + gap) * 2, w: bw, h: bh, hover: false },
    ];

    for (const b of this.buttons) {
      b.hover = b.enabled && mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h;
    }

    if (this.showResetConfirm) {
      const boxW = Math.min(420, W - 40);
      const boxH = 220;
      const bx = (W - boxW) / 2;
      const by = (H - boxH) / 2;
      const btnW = 150, btnH = 44;
      const btnY = by + boxH - 70;
      this.confirmButtons = [
        { label: '确认重置', key: 'yes', x: bx + boxW / 2 - btnW - 10, y: btnY, w: btnW, h: btnH, hover: false },
        { label: '取消', key: 'no', x: bx + boxW / 2 + 10, y: btnY, w: btnW, h: btnH, hover: false },
      ];
      for (const b of this.confirmButtons) {
        b.hover = mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h;
      }
    }
  }

  handleClick(mx: number, my: number): string | null {
    if (this.showResetConfirm) {
      for (const b of this.confirmButtons) {
        if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
          if (b.key === 'yes') {
            resetAllProgress();
            this.showResetConfirm = false;
            this.audio.pickup();
            return 'start';
          } else {
            this.showResetConfirm = false;
            this.audio.empty();
            return null;
          }
        }
      }
      return null;
    }

    for (const b of this.buttons) {
      if (!b.enabled) continue;
      if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
        if (b.key === 'reset') {
          this.showResetConfirm = true;
          return null;
        }
        this.audio.pickup();
        return b.key;
      }
    }
    return null;
  }
}
