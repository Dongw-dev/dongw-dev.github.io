import { World } from '../entities/World';
import { WEAPONS, ALL_ITEMS, AMMOS, ARMORS, MEDKITS, RARITY_COLORS } from '../data/index';
import { LoadoutData, PlayerData, Inventory, InventoryItem } from '../entities/PlayerData';
import { Audio } from '../core/Audio';
import { WarehouseData, loadWarehouse, saveWarehouse } from '../core/Storage';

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

  constructor(private audio: Audio) {
    this.warehouse = loadWarehouse();
  }

  getWarehouse() { return this.warehouse; }

  draw(ctx: CanvasRenderingContext2D, W: number, H: number, loadout: LoadoutData) {
    ctx.fillStyle = '#0f1115';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 36px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('准备配装 · 仓库', W / 2, 60);

    ctx.fillStyle = '#9ca3af';
    ctx.font = '14px monospace';
    ctx.fillText(`按 [数字键] 选装备  |  按 [ENTER] 突入  |  当前资金 ¥${this.warehouse.cash}`, W / 2, 90);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#e5e7eb';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('仓库物品', 40, 140);
    ctx.font = '14px monospace';

    let y = 170;
    let idx = 1;
    for (const item of this.warehouse.items) {
      const def = ALL_ITEMS[item.itemId];
      if (!def) continue;
      ctx.fillStyle = '#222';
      ctx.fillRect(40, y - 16, 420, 26);
      ctx.fillStyle = def.rarity === 'legendary' ? '#f59e0b' : def.rarity === 'epic' ? '#a855f7' : def.rarity === 'rare' ? '#3b82f6' : '#9ca3af';
      ctx.font = '13px monospace';
      ctx.fillText(`[${idx}] ${def.icon} ${def.name} × ${item.qty}`, 50, y + 3);
      ctx.fillStyle = '#9ca3af';
      ctx.fillText(`¥${def.value}`, 360, y + 3);
      y += 32;
      idx++;
    }

    ctx.fillStyle = '#e5e7eb';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('当前配装', W - 420, 140);
    ctx.font = '14px monospace';

    const wdef = WEAPONS[loadout.weaponId];
    ctx.fillStyle = '#222';
    ctx.fillRect(W - 420, 160, 380, 30);
    ctx.fillStyle = '#fde047';
    ctx.fillText(`武器: ${wdef.name}  弹匣 ${wdef.magSize}  备弹 ${loadout.ammo[wdef.ammoType] ?? 0}`, W - 410, 180);

    let aY = 210;
    if (loadout.armorIds.length > 0) {
      for (const aid of loadout.armorIds) {
        const def = ALL_ITEMS[aid];
        if (!def) continue;
        ctx.fillStyle = '#222';
        ctx.fillRect(W - 420, aY - 12, 380, 26);
        ctx.fillStyle = '#60a5fa';
        ctx.fillText(`护甲: ${def.name}`, W - 410, aY + 4);
        aY += 30;
      }
    } else {
      ctx.fillStyle = '#6b7280';
      ctx.fillText('护甲: 无', W - 410, aY);
      aY += 30;
    }

    if (loadout.medkitIds.length > 0) {
      ctx.fillStyle = '#222';
      ctx.fillRect(W - 420, aY - 12, 380, 26);
      ctx.fillStyle = '#f87171';
      ctx.fillText(`医疗: ${loadout.medkitIds.map(id => ALL_ITEMS[id]?.name).join(', ')}`, W - 410, aY + 4);
      aY += 30;
    }

    ctx.fillStyle = '#374151';
    ctx.font = '12px monospace';
    ctx.fillText('提示: 仓库中必须有对应物品才能选装。安全箱物品局局保留。', 40, H - 30);
  }

  selectLoadout(loadout: LoadoutData, key: string): LoadoutData {
    const num = parseInt(key, 10);
    if (isNaN(num) || num < 1) return loadout;
    let idx = 0;
    for (const item of this.warehouse.items) {
      const def = ALL_ITEMS[item.itemId];
      if (!def) continue;
      idx++;
      if (idx === num) {
        if (def.kind === 'weapon') {
          loadout.weaponId = item.itemId;
        } else if (def.kind === 'armor') {
          if (!loadout.armorIds.includes(item.itemId)) {
            loadout.armorIds.push(item.itemId);
          } else {
            loadout.armorIds = loadout.armorIds.filter(x => x !== item.itemId);
          }
        } else if (def.kind === 'ammo') {
          const need = 30;
          loadout.ammo[def.ammoType] = (loadout.ammo[def.ammoType] || 0) + need;
        } else if (def.kind === 'medkit') {
          loadout.medkitIds.push(item.itemId);
        }
        this.audio.pickup();
        break;
      }
    }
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
  draw(ctx: CanvasRenderingContext2D, W: number, H: number, success: boolean, lootValue: number, kills: number, survivedTime: number, keptItems: { itemId: string; qty: number }[], lostItems: { itemId: string; qty: number }[]) {
    ctx.fillStyle = 'rgba(0,0,0,0.9)';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = success ? '#22c55e' : '#ef4444';
    ctx.font = 'bold 48px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(success ? '撤离成功' : '行动失败', W / 2, 120);

    ctx.fillStyle = '#e5e7eb';
    ctx.font = '18px monospace';
    ctx.fillText(`存活时长: ${Math.floor(survivedTime)}s   击杀: ${kills}   战利品价值: ¥${lootValue}`, W / 2, 170);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#22c55e';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('保留/带回的物品:', 60, 230);
    ctx.font = '14px monospace';
    let y = 260;
    for (const e of keptItems) {
      const def = ALL_ITEMS[e.itemId];
      if (!def) continue;
      ctx.fillStyle = '#9ca3af';
      ctx.fillText(`  ${def.icon} ${def.name} × ${e.qty}  (¥${def.value * e.qty})`, 70, y);
      y += 22;
    }

    if (lostItems.length > 0) {
      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 18px monospace';
      ctx.fillText('丢失的物品:', W / 2 + 60, 230);
      ctx.font = '14px monospace';
      y = 260;
      for (const e of lostItems) {
        const def = ALL_ITEMS[e.itemId];
        if (!def) continue;
        ctx.fillStyle = '#9ca3af';
        ctx.fillText(`  ${def.icon} ${def.name} × ${e.qty}`, W / 2 + 70, y);
        y += 22;
      }
    }

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('按 [ENTER] 返回准备界面', W / 2, H - 80);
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
    ctx.fillText('背包 · 按 [TAB] 关闭', W / 2, by + 14);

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

  handleClick(world: World, mx: number, my: number): boolean {
    const inv = world.playerInventory;
    const cell = this.cellSize;
    const { x: gx, y: gy } = this.gridRect;
    if (gx === 0 && gy === 0) return false;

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
          return true;
        } else if (def.kind === 'armor' && this.actions) {
          this.actions.onSwitchArmor(e.itemId);
          return true;
        } else if (def.kind === 'medkit' && this.actions) {
          this.actions.onUseMedkit();
          return true;
        }
      }
    }
    return false;
  }
}
