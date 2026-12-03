import { AMMOS, ARMORS, ArmorDef, ItemDef, MEDKITS, WEAPONS } from '../data/index';

export interface InventoryEntry {
  itemId: string;
  qty: number;
}

export interface LoadoutData {
  weaponId: string;
  armorIds: string[];
  ammo: Record<string, number>;
  medkitIds: string[];
}

export interface InventoryItem {
  itemId: string;
  qty: number;
  x: number;
  y: number;
}

export class PlayerData {
  hp = 100;
  maxHp = 100;
  armor = 0;
  armorMax = 0;
  armorReduction = 0;
  armorHeadReduction = 0;
  currentArmorId: string = '';
  currentAmmo = 0;
  reserveAmmo = 0;
  weaponId = '';
  ammoType = '';
  reloadTimer = 0;
  fireCooldown = 0;
  isReloading = false;
  speed = 180;
  r = 12;
  invulnAfterHit = 0;
  useMedkitTimer = 0;

  useLoadout(loadout: LoadoutData) {
    this.weaponId = loadout.weaponId;
    const wdef = WEAPONS[loadout.weaponId];
    this.currentAmmo = wdef.magSize;
    this.ammoType = wdef.ammoType;
    const needed = (loadout.ammo[wdef.ammoType] ?? 0) - wdef.magSize;
    this.reserveAmmo = Math.max(0, needed);

    let maxArmor = 0, redBody = 0, redHead = 0;
    const primaryArmorId = loadout.armorIds.length > 0 ? loadout.armorIds[0] : '';
    this.currentArmorId = primaryArmorId;
    for (const aid of loadout.armorIds) {
      const a = (WEAPONS as any)[aid] || ARMORS[aid];
      if (!a) continue;
      const armorDef = a as ArmorDef;
      maxArmor += armorDef.durability;
      redBody = Math.max(redBody, armorDef.bodyReduction);
      redHead = Math.max(redHead, armorDef.headReduction);
    }
    this.armorMax = maxArmor;
    this.armor = maxArmor;
    this.armorReduction = redBody;
    this.armorHeadReduction = redHead;
    this.hp = this.maxHp;
  }

  equipArmor(armorId: string) {
    const def = ARMORS[armorId];
    if (!def) return;
    this.currentArmorId = armorId;
    this.armorMax = def.durability;
    this.armor = def.durability;
    this.armorReduction = def.bodyReduction;
    this.armorHeadReduction = def.headReduction;
  }

  unequipArmor() {
    this.currentArmorId = '';
    this.armorMax = 0;
    this.armor = 0;
    this.armorReduction = 0;
    this.armorHeadReduction = 0;
  }
}

export class Inventory {
  entries: InventoryItem[] = [];
  w = 6; h = 4;

  private getItem(id: string): ItemDef | null {
    return WEAPONS[id] || (ARMORS as any)[id] || AMMOS[id] || MEDKITS[id] || null;
  }

  findFirstEmptySlot(w: number, h: number): { x: number; y: number } | null {
    for (let y = 0; y + h <= this.h; y++) {
      for (let x = 0; x + w <= this.w; x++) {
        if (this.fitsAt(x, y, w, h)) return { x, y };
      }
    }
    return null;
  }

  fitsAt(x: number, y: number, w: number, h: number): boolean {
    if (x + w > this.w || y + h > this.h) return false;
    for (const e of this.entries) {
      const def = this.getItem(e.itemId);
      if (!def) continue;
      const iw = def.width, ih = def.height;
      if (x < e.x + iw && x + w > e.x && y < e.y + ih && y + h > e.y) return false;
    }
    return true;
  }

  add(itemId: string, qty = 1): boolean {
    const def = this.getItem(itemId);
    if (!def) return false;
    if (def.kind === 'ammo' || def.kind === 'medkit') {
      for (const e of this.entries) {
        if (e.itemId === itemId) {
          e.qty += qty;
          return true;
        }
      }
    }
    const slot = this.findFirstEmptySlot(def.width, def.height);
    if (!slot) return false;
    this.entries.push({ itemId, qty, x: slot.x, y: slot.y });
    return true;
  }

  removeItem(itemId: string, qty = 1): boolean {
    for (let i = 0; i < this.entries.length; i++) {
      const e = this.entries[i];
      if (e.itemId === itemId) {
        e.qty -= qty;
        if (e.qty <= 0) this.entries.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  countItem(itemId: string): number {
    let total = 0;
    for (const e of this.entries) if (e.itemId === itemId) total += e.qty;
    return total;
  }

  countAmmoByType(ammoType: string): number {
    let total = 0;
    for (const e of this.entries) {
      const def = this.getItem(e.itemId);
      if (def && def.kind === 'ammo' && (def as any).ammoType === ammoType) {
        total += e.qty;
      }
    }
    return total;
  }

  findWeaponEntry(weaponId: string): InventoryItem | null {
    for (const e of this.entries) if (e.itemId === weaponId) return e;
    return null;
  }

  hasWeapon(weaponId: string): boolean {
    return this.findWeaponEntry(weaponId) !== null;
  }

  removeWeapon(weaponId: string): boolean {
    for (let i = 0; i < this.entries.length; i++) {
      const def = this.getItem(this.entries[i].itemId);
      if (def && def.kind === 'weapon') {
        this.entries.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  removeAllWeapons(): string[] {
    const removed: string[] = [];
    for (let i = this.entries.length - 1; i >= 0; i--) {
      const def = this.getItem(this.entries[i].itemId);
      if (def && def.kind === 'weapon') {
        removed.push(this.entries[i].itemId);
        this.entries.splice(i, 1);
      }
    }
    return removed;
  }

  getWeight(): number {
    let w = 0;
    for (const e of this.entries) {
      const def = this.getItem(e.itemId);
      if (!def) continue;
      if (def.kind === 'armor') w += (def as ArmorDef).weight * e.qty;
      else if (def.kind === 'ammo') w += 0.3 * e.qty;
      else if (def.kind === 'weapon') w += 1.2;
      else w += 0.4;
    }
    return w;
  }
}
