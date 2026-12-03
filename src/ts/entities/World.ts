import { WEAPONS, ARMORS, ALL_ITEMS, RARITY_WEIGHTS, Rarity, ENEMIES, EnemyDef, AMMOS, MEDKITS } from '../data/index';
import { GameMap, TILE, WORLD_W, WORLD_H, MAP_W, MAP_H } from '../map/Map';
import { Bullet, Particle, LootContainer } from './Bullet';
import { PlayerData, Inventory, LoadoutData } from './PlayerData';
import { Enemy, AStar } from './Enemy';
import { Input } from '../core/Input';
import { Audio } from '../core/Audio';
import { GameLoop } from '../core/GameLoop';
import { SpatialGrid } from './SpatialGrid';
import { lineOfSight } from '../ai/vision';

function rollRarity(): Rarity {
  const total = Object.values(RARITY_WEIGHTS).reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (const [k, v] of Object.entries(RARITY_WEIGHTS)) {
    r -= v;
    if (r <= 0) return k as Rarity;
  }
  return 'common';
}

const WEIGHTED_WEAPONS: Record<Rarity, string[]> = {
  common: ['pistol'],
  rare: ['smg', 'shotgun'],
  epic: ['rifle'],
  legendary: ['sniper'],
};
const WEIGHTED_AMMOS = ['ammo_9mm', 'ammo_556', 'ammo_12g', 'ammo_762'];
const WEIGHTED_MEDKITS = ['medkit_basic', 'medkit_large'];
const WEIGHTED_ARMORS: Record<Rarity, string[]> = {
  common: ['body_kevlar', 'helmet_basic'],
  rare: ['body_ceramic'],
  epic: ['helmet_combat'],
  legendary: [],
};

export interface SessionResult {
  success: boolean;
  lootValue: number;
  kills: number;
  survivedTime: number;
  keptItems: { itemId: string; qty: number }[];
  lostItems: { itemId: string; qty: number }[];
}

export class World {
  map!: GameMap;
  player!: PlayerData;
  pX = 0; pY = 0;
  pVelX = 0; pVelY = 0;
  pFacing = 0;
  enemies: Enemy[] = [];
  bullets: Bullet[] = [];
  particles: Particle[] = [];
  containers: LootContainer[] = [];
  playerGrid = new SpatialGrid<{ x: number; y: number; r: number }>();
  containerGrid = new SpatialGrid<{ x: number; y: number; r: number }>();
  aimLockEnabled = false;

  camera = { x: 0, y: 0, shake: 0 };
  dead = false;
  sessionKills = 0;
  sessionLootValue = 0;
  sessionTime = 0;
  playerInventory = new Inventory();
  safeBoxInventory = new Inventory();

  visibleTiles: boolean[] = [];
  exploredTiles: boolean[] = [];

  firingThisFrame = false;
  footstepAccum = 0;
  footstepTimer = 0;

  constructor(private audio: Audio, private loop: GameLoop) {}

  startNewSession(loadout: LoadoutData) {
    this.map = new GameMap();
    this.map.generate();
    this.player = new PlayerData();
    this.player.useLoadout(loadout);
    this.pX = this.map.startPos.x;
    this.pY = this.map.startPos.y;
    this.enemies = [];
    this.bullets = [];
    this.particles = [];
    this.containers = [];
    this.camera = { x: this.pX, y: this.pY, shake: 0 };
    this.dead = false;
    this.sessionKills = 0;
    this.sessionLootValue = 0;
    this.sessionTime = 0;
    this.firingThisFrame = false;

    this.playerInventory = new Inventory();
    for (const mid of loadout.medkitIds) this.playerInventory.add(mid, 1);
    this.player.equipArmor(loadout.armorIds[0] ?? '');

    const enemyCount = 8 + Math.floor(Math.random() * 6);
    const enemyPools = ['rusher', 'rifleman', 'sniper'] as const;
    for (let i = 0; i < enemyCount; i++) {
      let tries = 0;
      while (tries < 50) {
        const room = this.map.rooms[Math.floor(Math.random() * this.map.rooms.length)];
        const ex = room.cx * TILE + TILE / 2 + (Math.random() - 0.5) * TILE * 2;
        const ey = room.cy * TILE + TILE / 2 + (Math.random() - 0.5) * TILE * 2;
        if (Math.hypot(ex - this.pX, ey - this.pY) > 300) {
          const kind = enemyPools[Math.floor(Math.random() * enemyPools.length)];
          this.enemies.push(new Enemy(ex, ey, kind));
          break;
        }
        tries++;
      }
    }

    for (const spot of this.map.lootSpots) {
      const cx = spot.tx * TILE + TILE / 2;
      const cy = spot.ty * TILE + TILE / 2;
      const c = new LootContainer(spot.tx, spot.ty, spot.kind, cx, cy);
      const roll = Math.random();
      let rar: Rarity;
      if (roll < 0.55) rar = 'common';
      else if (roll < 0.85) rar = 'rare';
      else if (roll < 0.98) rar = 'epic';
      else rar = 'legendary';

      const entries: { itemId: string; qty: number }[] = [];
      const itemRoll = Math.random();
      if (itemRoll < 0.35) {
        const pool = WEIGHTED_WEAPONS[rar];
        if (pool.length > 0) entries.push({ itemId: pool[Math.floor(Math.random() * pool.length)], qty: 1 });
      } else if (itemRoll < 0.55) {
        const pool = WEIGHTED_ARMORS[rar];
        if (pool.length > 0) entries.push({ itemId: pool[Math.floor(Math.random() * pool.length)], qty: 1 });
      } else if (itemRoll < 0.7) {
        const a = WEIGHTED_AMMOS[Math.floor(Math.random() * WEIGHTED_AMMOS.length)];
        entries.push({ itemId: a, qty: 10 + Math.floor(Math.random() * 20) });
      } else {
        const m = WEIGHTED_MEDKITS[Math.floor(Math.random() * WEIGHTED_MEDKITS.length)];
        entries.push({ itemId: m, qty: 1 });
      }
      const extra = Math.random();
      if (extra < 0.4) {
        const a = WEIGHTED_AMMOS[Math.floor(Math.random() * WEIGHTED_AMMOS.length)];
        entries.push({ itemId: a, qty: 5 + Math.floor(Math.random() * 10) });
      }
      c.inventory = entries;
      this.containers.push(c);
    }

    this.visibleTiles = new Array(MAP_W * MAP_H).fill(false);
    this.exploredTiles = new Array(MAP_W * MAP_H).fill(false);
  }

  update(dt: number, input: Input, remainingTime: number) {
    if (this.dead) return;
    this.sessionTime += dt;

    this.updatePlayer(dt, input);
    this.updateEnemies(dt);
    this.updateBullets(dt);
    this.updateParticles(dt);
    this.updateExploration();

    this.camera.x += (this.pX - this.camera.x) * Math.min(1, dt * 6);
    this.camera.y += (this.pY - this.camera.y) * Math.min(1, dt * 6);
    if (this.camera.shake > 0) this.camera.shake = Math.max(0, this.camera.shake - dt * 10);

    this.firingThisFrame = false;

    if (remainingTime <= 0) {
      this.dead = true;
    }
  }

  private updatePlayer(dt: number, input: Input) {
    const p = this.player;
    const base = p.speed;
    const weight = this.playerInventory.getWeight();
    let speedMult = 1 - Math.min(0.35, weight / 30);
    let dx = 0, dy = 0;
    if (input.isDown('w')) dy -= 1;
    if (input.isDown('s')) dy += 1;
    if (input.isDown('a')) dx -= 1;
    if (input.isDown('d')) dx += 1;
    const len = Math.hypot(dx, dy);
    if (len > 0) { dx /= len; dy /= len; }
    const step = base * speedMult * dt;
    this.tryMove(dx * step, dy * step);

    let mx = input.mouseX, my = input.mouseY;
    if (this.aimLockEnabled) {
      const nearest = this.findNearestEnemy();
      if (nearest) {
        mx = nearest.x - this.camera.x + window.innerWidth / 2;
        my = nearest.y - this.camera.y + window.innerHeight / 2;
      }
    }
    const targetWX = mx + this.camera.x - window.innerWidth / 2;
    const targetWY = my + this.camera.y - window.innerHeight / 2;
    this.pFacing = Math.atan2(targetWY - this.pY, targetWX - this.pX);

    p.invulnAfterHit = Math.max(0, p.invulnAfterHit - dt);
    p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    if (p.isReloading) {
      p.reloadTimer -= dt;
      if (p.reloadTimer <= 0) {
        const wdef = WEAPONS[p.weaponId];
        const needed = wdef.magSize - p.currentAmmo;
        const take = Math.min(needed, p.reserveAmmo);
        p.currentAmmo += take;
        p.reserveAmmo -= take;
        p.isReloading = false;
      }
    } else {
      if (input.isDown('r')) this.tryReload();
    }

    if (input.mouseDown && !p.isReloading && p.fireCooldown <= 0) {
      this.fire();
    }

    if (len > 0) {
      this.footstepTimer -= dt;
      const stepInt = 0.32 / speedMult;
      if (this.footstepTimer <= 0) {
        this.footstepTimer = stepInt;
        this.audio.footstep();
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const d = Math.hypot(e.x - this.pX, e.y - this.pY);
          if (d < e.def.hearingDist) {
            e.state = e.state === 'patrol' ? 'alert' : e.state;
            e.lastKnownPlayer = { x: this.pX, y: this.pY, t: 3 };
            e.alertTimer = 3;
          }
        }
      }
    }
  }

  private tryMove(dx: number, dy: number) {
    const r = this.player.r;
    let nx = this.pX + dx;
    let ny = this.pY + dy;
    if (!this.map.circleHitsWall(nx, this.pY, r)) this.pX = nx;
    if (!this.map.circleHitsWall(this.pX, ny, r)) this.pY = ny;
    this.pX = Math.max(r, Math.min(WORLD_W - r, this.pX));
    this.pY = Math.max(r, Math.min(WORLD_H - r, this.pY));
  }

  findNearestEnemy(maxDist = 1200): Enemy | null {
    let best: Enemy | null = null;
    let bestD = Infinity;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - this.pX, e.y - this.pY);
      if (d < bestD && d <= maxDist) { bestD = d; best = e; }
    }
    return best;
  }

  private tryReload() {
    const p = this.player;
    const wdef = WEAPONS[p.weaponId];
    if (p.currentAmmo >= wdef.magSize) return;
    if (p.reserveAmmo <= 0) { this.audio.empty(); return; }
    p.isReloading = true;
    p.reloadTimer = wdef.reloadTime;
    this.audio.reload();
  }

  switchWeapon(newWeaponId: string): boolean {
    const p = this.player;
    if (p.weaponId === newWeaponId) return false;
    if (!WEAPONS[newWeaponId]) return false;
    if (!this.playerInventory.hasWeapon(newWeaponId)) return false;

    const newWdef = WEAPONS[newWeaponId];
    const oldWdef = WEAPONS[p.weaponId];

    this.playerInventory.removeItem(newWeaponId, 1);
    if (!this.playerInventory.add(p.weaponId, 1)) {
      this.playerInventory.add(newWeaponId, 1);
      return false;
    }

    const newReserveFromBag = this.playerInventory.countAmmoByType(newWdef.ammoType);

    p.weaponId = newWeaponId;
    p.ammoType = newWdef.ammoType;
    p.isReloading = false;
    p.reloadTimer = 0;
    p.fireCooldown = 0.25;

    p.currentAmmo = newWdef.magSize;

    const carryOver = Math.min(p.reserveAmmo, newReserveFromBag);
    p.reserveAmmo = newReserveFromBag - carryOver;
    if (carryOver > 0) {
      const ammoId = Object.keys(AMMOS).find(k => (AMMOS as any)[k].ammoType === newWdef.ammoType);
      if (ammoId) this.playerInventory.removeItem(ammoId, carryOver);
    }

    return true;
  }

  switchArmor(newArmorId: string): boolean {
    const p = this.player;
    if (!newArmorId) {
      if (p.currentArmorId) {
        const oldId = p.currentArmorId;
        p.unequipArmor();
        this.playerInventory.add(oldId, 1);
        return true;
      }
      return false;
    }
    if (p.currentArmorId === newArmorId) return false;
    if (!ARMORS[newArmorId]) return false;

    const oldId = p.currentArmorId;

    p.unequipArmor();
    if (!this.playerInventory.removeItem(newArmorId, 1)) {
      return false;
    }
    if (oldId) this.playerInventory.add(oldId, 1);

    p.equipArmor(newArmorId);
    return true;
  }

  useMedkit(): boolean {
    const p = this.player;
    if (p.hp >= p.maxHp) return false;
    const medkitEntry = this.playerInventory.entries.find(e => MEDKITS[e.itemId]);
    if (!medkitEntry) return false;
    const def = MEDKITS[medkitEntry.itemId];
    medkitEntry.qty -= 1;
    if (medkitEntry.qty <= 0) {
      const idx = this.playerInventory.entries.indexOf(medkitEntry);
      this.playerInventory.entries.splice(idx, 1);
    }
    p.hp = Math.min(p.maxHp, p.hp + def.healAmount);
    return true;
  }

  private fire() {
    const p = this.player;
    const wdef = WEAPONS[p.weaponId];
    if (p.currentAmmo <= 0) {
      this.audio.empty();
      p.fireCooldown = 0.3;
      this.tryReload();
      return;
    }
    p.currentAmmo -= 1;
    p.fireCooldown = 60 / wdef.rpm;
    this.firingThisFrame = true;

    const muzzleX = this.pX + Math.cos(this.pFacing) * wdef.muzzleLen;
    const muzzleY = this.pY + Math.sin(this.pFacing) * wdef.muzzleLen;
    const spreadRad = (wdef.spreadDeg * Math.PI) / 180;
    for (let i = 0; i < wdef.pelletCount; i++) {
      const ang = this.pFacing + (Math.random() * 2 - 1) * spreadRad;
      const vx = Math.cos(ang) * wdef.bulletSpeed;
      const vy = Math.sin(ang) * wdef.bulletSpeed;
      this.bullets.push(new Bullet(muzzleX, muzzleY, vx, vy, 0.6, wdef.damage, true));
    }

    this.particles.push(new Particle(
      muzzleX, muzzleY,
      Math.cos(this.pFacing) * 80 + (Math.random() - 0.5) * 60,
      Math.sin(this.pFacing) * 80 + (Math.random() - 0.5) * 60,
      0.12, '#ffcc33', 4,
    ));
    this.camera.shake = Math.max(this.camera.shake, wdef.damage > 60 ? 0.8 : 0.35);
    this.audio.shoot(wdef.id as any);

    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - this.pX, e.y - this.pY);
      if (d < e.def.hearingDist * 2) {
        e.state = e.state === 'patrol' ? 'alert' : e.state;
        e.lastKnownPlayer = { x: this.pX, y: this.pY, t: 5 };
        e.alertTimer = 5;
      }
    }
  }

  private updateEnemies(dt: number) {
    const player = this.player;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.fireCooldown = Math.max(0, e.fireCooldown - dt);
      e.muzzleFlash = Math.max(0, e.muzzleFlash - dt);
      e.alertTimer = Math.max(0, e.alertTimer - dt);
      e.engageTimer = Math.max(0, e.engageTimer - dt);
      e.pathCooldown = Math.max(0, e.pathCooldown - dt);
      e.footstepTimer -= dt;

      const distToPlayer = Math.hypot(e.x - this.pX, e.y - this.pY);
      const canSee = distToPlayer < e.def.viewDist && lineOfSight(this.map, e.x, e.y, this.pX, this.pY);

      if (canSee) {
        e.lastKnownPlayer = { x: this.pX, y: this.pY, t: 1 };
        if (e.state !== 'engage' && e.state !== 'retreat') {
          e.state = 'engage';
          this.audio.enemyAlert();
        }
        if (e.hp < e.maxHp * 0.3) e.state = 'retreat';
      } else {
        if (e.lastKnownPlayer && e.alertTimer > 0) {
          e.state = 'alert';
        } else if (e.state === 'alert' && e.alertTimer <= 0) {
          e.state = 'patrol';
        } else if (e.state === 'engage' && e.lastKnownPlayer && distToPlayer < 600) {
          // continue engage via last known pos
        } else if (e.state !== 'retreat') {
          e.state = 'patrol';
        }
      }

      let targetX = e.x, targetY = e.y;
      let moving = false;

      if (e.state === 'retreat') {
        const dx = e.x - this.pX, dy = e.y - this.pY;
        const l = Math.hypot(dx, dy) || 1;
        targetX = e.x + (dx / l) * 220;
        targetY = e.y + (dy / l) * 220;
        moving = true;
      } else if (e.state === 'engage') {
        const lk = e.lastKnownPlayer;
        if (lk && distToPlayer > 0) {
          const prefer = e.def.preferredRange;
          const dx = lk.x - e.x, dy = lk.y - e.y;
          const curDist = Math.hypot(dx, dy);
          if (curDist > prefer + 50) {
            targetX = lk.x; targetY = lk.y; moving = true;
          } else if (curDist < prefer - 50) {
            targetX = e.x - (dx / curDist) * 60;
            targetY = e.y - (dy / curDist) * 60;
            moving = true;
          } else {
            e.strafeTimer -= dt;
            if (e.strafeTimer <= 0) { e.strafeDir *= -1; e.strafeTimer = 1.2 + Math.random() * 0.6; }
            const perpX = -dy / curDist, perpY = dx / curDist;
            targetX = e.x + perpX * e.strafeDir * 120;
            targetY = e.y + perpY * e.strafeDir * 120;
            moving = true;
          }
          e.facing = Math.atan2(lk.y - e.y, lk.x - e.x);
        }

        if (canSee && e.fireCooldown <= 0 && e.state === 'engage') {
          this.enemyFire(e);
        }
      } else if (e.state === 'alert') {
        const lk = e.lastKnownPlayer;
        if (lk) {
          targetX = lk.x; targetY = lk.y;
          moving = true;
          e.facing = Math.atan2(lk.y - e.y, lk.x - e.x);
        }
      } else if (e.state === 'patrol') {
        if (e.pathCooldown <= 0) {
          const room = this.map.rooms[Math.floor(Math.random() * this.map.rooms.length)];
          const rx = room.cx * TILE + TILE / 2;
          const ry = room.cy * TILE + TILE / 2;
          e.path = AStar.findPath(this.map, e.x, e.y, rx, ry).slice(1);
          e.pathCooldown = 3 + Math.random() * 3;
        }
        if (e.path.length > 0) {
          const next = e.path[0];
          targetX = next.x; targetY = next.y;
          moving = true;
          if (Math.hypot(e.x - targetX, e.y - targetY) < 10) e.path.shift();
          e.facing = Math.atan2(targetY - e.y, targetX - e.x);
        }
      }

      if (moving) {
        const dx = targetX - e.x, dy = targetY - e.y;
        const len = Math.hypot(dx, dy);
        if (len > 1) {
          const step = e.def.speed * dt;
          const vx = (dx / len) * step;
          const vy = (dy / len) * step;
          let nx = e.x + vx, ny = e.y + vy;
          if (!this.map.circleHitsWall(nx, e.y, e.r)) e.x = nx;
          if (!this.map.circleHitsWall(e.x, ny, e.r)) e.y = ny;
          if (e.footstepTimer <= 0) {
            e.footstepTimer = 0.45;
            this.audio.footstep();
          }
        }
      }
    }
  }

  private enemyFire(e: Enemy) {
    const wdef = WEAPONS[e.def.weaponId];
    e.fireCooldown = e.def.fireInterval / (e.def.accuracy * 1.5);
    e.muzzleFlash = 0.08;
    const muzzleX = e.x + Math.cos(e.facing) * wdef.muzzleLen;
    const muzzleY = e.y + Math.sin(e.facing) * wdef.muzzleLen;
    const spread = (wdef.spreadDeg * Math.PI / 180) / e.def.accuracy;
    for (let i = 0; i < wdef.pelletCount; i++) {
      const ang = e.facing + (Math.random() * 2 - 1) * spread;
      const vx = Math.cos(ang) * wdef.bulletSpeed;
      const vy = Math.sin(ang) * wdef.bulletSpeed;
      this.bullets.push(new Bullet(muzzleX, muzzleY, vx, vy, 0.6, wdef.damage, false));
    }
    this.audio.shoot(wdef.id as any);
  }

  private updateBullets(dt: number) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.update(dt);
      b.life -= dt;
      if (b.life <= 0) { this.bullets.splice(i, 1); continue; }

      const tx = Math.floor(b.x / TILE);
      const ty = Math.floor(b.y / TILE);
      if (this.map.isWall(tx, ty)) {
        this.particles.push(new Particle(b.x, b.y, (Math.random() - 0.5) * 120, (Math.random() - 0.5) * 120, 0.35, '#cccccc', 2));
        this.bullets.splice(i, 1); continue;
      }

      let hit = false;
      if (b.fromPlayer) {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          if (Math.hypot(b.x - e.x, b.y - e.y) < e.r + b.radius) {
            e.takeDamage(b.damage, { x: b.x, y: b.y });
            this.particles.push(new Particle(b.x, b.y, (Math.random() - 0.5) * 180, (Math.random() - 0.5) * 180, 0.5, '#8b0000', 3));
            this.particles.push(new Particle(b.x, b.y, (Math.random() - 0.5) * 100, (Math.random() - 0.5) * 100 - 40, 0.5, '#aa1111', 3));
            this.audio.bodyHit();
            this.audio.hit();
            this.loop.triggerHitstop(2);
            this.camera.shake = Math.max(this.camera.shake, 0.4);
            hit = true;
            if (!e.alive) this.sessionKills++;
            break;
          }
        }
      } else {
        if (this.player.invulnAfterHit <= 0 && Math.hypot(b.x - this.pX, b.y - this.pY) < this.player.r + b.radius) {
          this.damagePlayer(b.damage, { x: b.x, y: b.y });
          hit = true;
        }
      }
      if (hit) this.bullets.splice(i, 1);
    }
  }

  private damagePlayer(dmg: number, pos: { x: number; y: number }) {
    const p = this.player;
    p.invulnAfterHit = 0.12;
    let finalDmg = dmg;
    const headHit = Math.hypot(pos.x - this.pX, pos.y - this.pY) < p.r * 0.6;
    if (headHit && p.armorHeadReduction > 0 && p.armor > 0) {
      const absorbed = finalDmg * p.armorHeadReduction;
      const use = Math.min(p.armor, absorbed);
      p.armor -= use;
      finalDmg -= use;
    } else if (p.armorReduction > 0 && p.armor > 0) {
      const absorbed = finalDmg * p.armorReduction;
      const use = Math.min(p.armor, absorbed);
      p.armor -= use;
      finalDmg -= use;
    }
    p.hp -= finalDmg;
    this.particles.push(new Particle(pos.x, pos.y, (Math.random() - 0.5) * 180, (Math.random() - 0.5) * 180, 0.5, '#ff1111', 3));
    this.audio.bodyHit();
    this.loop.triggerHitstop(3);
    this.camera.shake = Math.max(this.camera.shake, 0.6);
    if (p.hp <= 0) {
      p.hp = 0;
      this.dead = true;
      this.audio.death();
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.update(dt);
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  private updateExploration() {
    const range = 720;
    const tileRange = Math.ceil(range / TILE);
    const cx = Math.floor(this.pX / TILE);
    const cy = Math.floor(this.pY / TILE);
    this.visibleTiles.fill(false);
    for (let ty = cy - tileRange; ty <= cy + tileRange; ty++) {
      for (let tx = cx - tileRange; tx <= cx + tileRange; tx++) {
        if (tx < 0 || tx >= MAP_W || ty < 0 || ty >= MAP_H) continue;
        const dx = (tx * TILE + TILE / 2) - this.pX;
        const dy = (ty * TILE + TILE / 2) - this.pY;
        if (dx * dx + dy * dy > range * range) continue;
        if (lineOfSight(this.map, this.pX, this.pY, tx * TILE + TILE / 2, ty * TILE + TILE / 2)) {
          const idx = ty * MAP_W + tx;
          this.visibleTiles[idx] = true;
          this.exploredTiles[idx] = true;
        }
      }
    }
  }

  pickupContainer(container: LootContainer) {
    if (container.opened) return;
    container.opened = true;
    this.audio.lootOpen();
    for (const entry of container.inventory) {
      const qty = entry.qty;
      for (let i = 0; i < qty; i++) {
        if (!this.playerInventory.add(entry.itemId, 1)) break;
      }
      const def = ALL_ITEMS[entry.itemId];
      this.sessionLootValue += def.value * qty;
    }
  }

  getNearbyContainer(): LootContainer | null {
    let closest: LootContainer | null = null;
    let bestD = 80 * 80;
    for (const c of this.containers) {
      if (c.opened) continue;
      const d = Math.hypot(c.x - this.pX, c.y - this.pY);
      if (d * d < bestD) { bestD = d * d; closest = c; }
    }
    return closest;
  }

  isOnActiveExit(): boolean {
    for (const e of this.map.exits) {
      if (!e.active) continue;
      const ex = e.tileX * TILE + TILE / 2;
      const ey = e.tileY * TILE + TILE / 2;
      if (Math.hypot(ex - this.pX, ey - this.pY) < 40) return true;
    }
    return false;
  }
}
