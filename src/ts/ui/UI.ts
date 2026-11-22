import { World } from '../entities/World';
import { WEAPONS, ALL_ITEMS } from '../data/index';
import { LoadoutData, PlayerData, Inventory } from '../entities/PlayerData';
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

    const p = world.player;
    bar(ctx, 20, W - 160, 220, 18, p.hp / p.maxHp, '#ef4444', `${Math.round(p.hp)}/${p.maxHp}`);
    bar(ctx, 20, W - 134, 220, 14, p.armor / Math.max(1, p.armorMax), '#3b82f6', p.armorMax > 0 ? `护甲 ${Math.round(p.armor)}/${p.armorMax}` : '无护甲');

    const wdef = WEAPONS[p.weaponId];
    const ammoStr = p.isReloading ? `换弹中 ${p.reloadTimer.toFixed(1)}s` : `${p.currentAmmo} / ${p.reserveAmmo}`;
    ctx.fillStyle = '#e5e7eb';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(wdef.name, 20, W - 95);
    ctx.font = '16px monospace';
    ctx.fillText(ammoStr, 20, W - 75);

    const weight = world.playerInventory.getWeight();
    const speedMult = 1 - Math.min(0.35, weight / 30);
    ctx.fillStyle = '#9ca3af';
    ctx.font = '12px monospace';
    ctx.fillText(`负重 ${weight.toFixed(1)}kg  速度 ${Math.round(speedMult * 100)}%`, 20, W - 55);

    const mmMin = Math.floor(remainingTime / 60);
    const mmSec = Math.floor(remainingTime % 60);
    const timeStr = `${mmMin.toString().padStart(2, '0')}:${mmSec.toString().padStart(2, '0')}`;
    ctx.fillStyle = remainingTime < 60 ? '#ef4444' : '#e5e7eb';
    ctx.font = 'bold 28px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(timeStr, W / 2, W - 140);

    ctx.fillStyle = '#9ca3af';
    ctx.font = '13px monospace';
    ctx.fillText(`击杀 ${world.sessionKills}  战利品 ¥${world.sessionLootValue}`, W / 2, W - 110);

    if (extracting) {
      const barW = 300, barH = 24;
      const bx = W / 2 - barW / 2, by = W / 2 - barH / 2 + 40;
      ctx.fillStyle = 'rgba(0,0,0,0.8)';
      ctx.fillRect(bx - 10, by - 20, barW + 20, barH + 40);
      ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 2;
      ctx.strokeRect(bx - 10, by - 20, barW + 20, barH + 40);
      bar(ctx, bx, by, barW, barH, extractProgress, '#22c55e', `撤离中 ${(extractProgress * 5).toFixed(1)}s`);
    }

    if (interactHint) {
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(W / 2 - 150, W / 2 - 80, 300, 30);
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(interactHint, W / 2, W / 2 - 62);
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
