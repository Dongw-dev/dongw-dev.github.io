export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export const RARITY_COLORS: Record<Rarity, string> = {
  common: '#9ca3af',
  rare: '#3b82f6',
  epic: '#a855f7',
  legendary: '#f59e0b',
};

export const RARITY_WEIGHTS: Record<Rarity, number> = {
  common: 60,
  rare: 30,
  epic: 9,
  legendary: 1,
};

export interface ItemBase {
  id: string;
  name: string;
  rarity: Rarity;
  value: number;
  icon: string;
}

export interface WeaponDef extends ItemBase {
  kind: 'weapon';
  width: number;
  height: number;
  damage: number;
  rpm: number;
  magSize: number;
  reloadTime: number;
  spreadDeg: number;
  bulletSpeed: number;
  pelletCount: number;
  muzzleLen: number;
  color: string;
  ammoType: string;
}

export interface ArmorDef extends ItemBase {
  kind: 'armor';
  width: number;
  height: number;
  headReduction: number;
  bodyReduction: number;
  durability: number;
  weight: number;
}

export interface AmmoDef extends ItemBase {
  kind: 'ammo';
  width: number;
  height: number;
  stackSize: number;
  ammoType: string;
}

export interface MedkitDef extends ItemBase {
  kind: 'medkit';
  width: number;
  height: number;
  healAmount: number;
  useTime: number;
}

export type ItemDef = WeaponDef | ArmorDef | AmmoDef | MedkitDef;

export const WEAPONS: Record<string, WeaponDef> = {
  pistol: {
    id: 'pistol', name: '手枪', rarity: 'common', value: 120, icon: '🔫',
    kind: 'weapon', width: 2, height: 1, damage: 18, rpm: 360, magSize: 12,
    reloadTime: 1.4, spreadDeg: 4, bulletSpeed: 780, pelletCount: 1,
    muzzleLen: 14, color: '#d1d5db', ammoType: '9mm',
  },
  smg: {
    id: 'smg', name: '冲锋枪', rarity: 'rare', value: 380, icon: '🔫',
    kind: 'weapon', width: 3, height: 1, damage: 14, rpm: 780, magSize: 30,
    reloadTime: 1.8, spreadDeg: 5.5, bulletSpeed: 720, pelletCount: 1,
    muzzleLen: 16, color: '#60a5fa', ammoType: '9mm',
  },
  rifle: {
    id: 'rifle', name: '突击步枪', rarity: 'epic', value: 820, icon: '🔫',
    kind: 'weapon', width: 3, height: 2, damage: 22, rpm: 650, magSize: 30,
    reloadTime: 2.2, spreadDeg: 3.2, bulletSpeed: 920, pelletCount: 1,
    muzzleLen: 22, color: '#a855f7', ammoType: '5.56',
  },
  shotgun: {
    id: 'shotgun', name: '霰弹枪', rarity: 'rare', value: 460, icon: '🔫',
    kind: 'weapon', width: 3, height: 2, damage: 14, rpm: 80, magSize: 6,
    reloadTime: 2.6, spreadDeg: 14, bulletSpeed: 700, pelletCount: 7,
    muzzleLen: 18, color: '#f97316', ammoType: '12g',
  },
  sniper: {
    id: 'sniper', name: '狙击枪', rarity: 'legendary', value: 1800, icon: '🎯',
    kind: 'weapon', width: 4, height: 1, damage: 95, rpm: 40, magSize: 5,
    reloadTime: 3.0, spreadDeg: 0.8, bulletSpeed: 1400, pelletCount: 1,
    muzzleLen: 30, color: '#fbbf24', ammoType: '7.62',
  },
};

export const ARMORS: Record<string, ArmorDef> = {
  body_kevlar: {
    id: 'body_kevlar', name: '凯夫拉防弹衣', rarity: 'common', value: 180, icon: '🛡',
    kind: 'armor', width: 2, height: 2, headReduction: 0.0, bodyReduction: 0.35,
    durability: 100, weight: 1.8,
  },
  body_ceramic: {
    id: 'body_ceramic', name: '陶瓷复合甲', rarity: 'rare', value: 520, icon: '🛡',
    kind: 'armor', width: 2, height: 2, headReduction: 0.0, bodyReduction: 0.55,
    durability: 140, weight: 2.6,
  },
  helmet_basic: {
    id: 'helmet_basic', name: '基础头盔', rarity: 'common', value: 140, icon: '⛑',
    kind: 'armor', width: 2, height: 1, headReduction: 0.3, bodyReduction: 0.0,
    durability: 80, weight: 0.8,
  },
  helmet_combat: {
    id: 'helmet_combat', name: '战术头盔', rarity: 'epic', value: 760, icon: '⛑',
    kind: 'armor', width: 2, height: 1, headReduction: 0.55, bodyReduction: 0.0,
    durability: 120, weight: 1.2,
  },
};

export const AMMOS: Record<string, AmmoDef> = {
  ammo_9mm: {
    id: 'ammo_9mm', name: '9mm 子弹', rarity: 'common', value: 20, icon: '●',
    kind: 'ammo', width: 1, height: 1, stackSize: 60, ammoType: '9mm',
  },
  ammo_556: {
    id: 'ammo_556', name: '5.56 子弹', rarity: 'common', value: 35, icon: '●',
    kind: 'ammo', width: 1, height: 1, stackSize: 50, ammoType: '5.56',
  },
  ammo_12g: {
    id: 'ammo_12g', name: '12g 霰弹', rarity: 'common', value: 45, icon: '●',
    kind: 'ammo', width: 1, height: 1, stackSize: 24, ammoType: '12g',
  },
  ammo_762: {
    id: 'ammo_762', name: '7.62 狙击弹', rarity: 'rare', value: 80, icon: '●',
    kind: 'ammo', width: 1, height: 1, stackSize: 20, ammoType: '7.62',
  },
};

export const MEDKITS: Record<string, MedkitDef> = {
  medkit_basic: {
    id: 'medkit_basic', name: '急救包', rarity: 'common', value: 110, icon: '+',
    kind: 'medkit', width: 2, height: 1, healAmount: 60, useTime: 2.5,
  },
  medkit_large: {
    id: 'medkit_large', name: '军用医疗包', rarity: 'rare', value: 320, icon: '+',
    kind: 'medkit', width: 2, height: 2, healAmount: 120, useTime: 3.0,
  },
};

export const ALL_ITEMS: Record<string, ItemDef> = {
  ...WEAPONS, ...ARMORS, ...AMMOS, ...MEDKITS,
};

export interface EnemyDef {
  id: string;
  name: string;
  botKind: 'rusher' | 'rifleman' | 'sniper';
  hp: number;
  speed: number;
  viewDist: number;
  hearingDist: number;
  preferredRange: number;
  accuracy: number;
  fireInterval: number;
  weaponId: string;
  color: string;
  dropLoot: string[];
  killValue: number;
}

export const ENEMIES: Record<string, EnemyDef> = {
  rusher: {
    id: 'rusher', name: '冲锋近战', botKind: 'rusher',
    hp: 80, speed: 155, viewDist: 320, hearingDist: 380,
    preferredRange: 120, accuracy: 0.85, fireInterval: 0.28,
    weaponId: 'shotgun', color: '#ef4444',
    dropLoot: ['ammo_12g', 'medkit_basic'], killValue: 150,
  },
  rifleman: {
    id: 'rifleman', name: '步枪手', botKind: 'rifleman',
    hp: 110, speed: 115, viewDist: 500, hearingDist: 420,
    preferredRange: 280, accuracy: 0.7, fireInterval: 0.18,
    weaponId: 'rifle', color: '#22c55e',
    dropLoot: ['ammo_556', 'ammo_9mm', 'medkit_basic'], killValue: 280,
  },
  sniper: {
    id: 'sniper', name: '狙击手', botKind: 'sniper',
    hp: 70, speed: 80, viewDist: 750, hearingDist: 300,
    preferredRange: 480, accuracy: 0.55, fireInterval: 1.6,
    weaponId: 'sniper', color: '#fbbf24',
    dropLoot: ['ammo_762', 'helmet_combat'], killValue: 520,
  },
};
