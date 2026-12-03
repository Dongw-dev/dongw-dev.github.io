export interface StoredInstance {
  itemId: string;
  qty: number;
  width: number;
  height: number;
}

export interface SafeLoadout {
  weaponId: string;
  armorIds: string[];
  ammo: Record<string, number>;
  medkitIds: string[];
}

export interface WarehouseData {
  version: number;
  cash: number;
  items: StoredInstance[];
  lastLoadout: SafeLoadout;
  safeBox: StoredInstance[];
}

const KEY = 'tarkov-lite-v1';
const FIRST_RUN_KEY = 'tarkov-lite-first-run';

export function hasExistingSave(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch { return false; }
}

export function hasPlayedBefore(): boolean {
  try {
    return localStorage.getItem(FIRST_RUN_KEY) !== null;
  } catch { return false; }
}

export function markPlayed(): void {
  try { localStorage.setItem(FIRST_RUN_KEY, '1'); } catch { /* ignore */ }
}

const DEFAULT_LOADOUT: SafeLoadout = {
  weaponId: 'pistol',
  armorIds: [],
  ammo: { ammo_9mm: 24 },
  medkitIds: ['medkit_basic'],
};

export function loadWarehouse(): WarehouseData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  const fresh: WarehouseData = {
    version: 1,
    cash: 0,
    items: [
      { itemId: 'pistol', qty: 1, width: 2, height: 1 },
      { itemId: 'ammo_9mm', qty: 60, width: 1, height: 1 },
      { itemId: 'medkit_basic', qty: 1, width: 2, height: 1 },
    ],
    lastLoadout: DEFAULT_LOADOUT,
    safeBox: [
      { itemId: 'ammo_9mm', qty: 30, width: 1, height: 1 },
    ],
  };
  saveWarehouse(fresh);
  return fresh;
}

export function saveWarehouse(data: WarehouseData) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* ignore */ }
}

export function resetWarehouse() {
  localStorage.removeItem(KEY);
}

export function resetAllProgress() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(FIRST_RUN_KEY);
}
