import { World } from '../entities/World';
import { TILE, MAP_W, MAP_H } from '../map/Map';
import { WEAPONS } from '../data/index';

export class Renderer {
  private fogCanvas: HTMLCanvasElement | null = null;

  constructor(private ctx: CanvasRenderingContext2D, private canvas: HTMLCanvasElement) {}

  draw(world: World) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;

    const shakeX = world.camera.shake > 0 ? (Math.random() * 2 - 1) * world.camera.shake * 6 : 0;
    const shakeY = world.camera.shake > 0 ? (Math.random() * 2 - 1) * world.camera.shake * 6 : 0;
    const cx = world.camera.x + shakeX;
    const cy = world.camera.y + shakeY;

    ctx.fillStyle = '#1a1d24';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();

    ctx.setTransform(1, 0, 0, 1, Math.round(W / 2 - cx), Math.round(H / 2 - cy));

    this.drawMapClipped(world, cx, cy, W, H);

    this.drawExitsWorld(world);
    this.drawContainersWorld(world);
    this.drawEnemiesWorld(world);
    this.drawBulletsWorld(world);
    this.drawPlayerWorld(world);
    this.drawParticlesWorld(world);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();

    ctx.setTransform(1, 0, 0, 1, Math.round(W / 2 - cx), Math.round(H / 2 - cy));
    this.drawExitArrowsWorld(world, cx, cy, W, H);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.restore();
  }

  private drawMapClipped(world: World, cx: number, cy: number, W: number, H: number) {
    const pre = world.map.preRendered;
    if (!pre) return;
    const ctx = this.ctx;
    ctx.drawImage(pre, 0, 0);
  }

  private drawPlayerWorld(world: World) {
    const ctx = this.ctx;
    const x = world.pX, y = world.pY;

    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.005);
    const haloR = 28 + pulse * 4;
    const halo = ctx.createRadialGradient(x, y, 6, x, y, haloR);
    halo.addColorStop(0.0, 'rgba(255,240,120,0.35)');
    halo.addColorStop(0.5, 'rgba(255,220,60,0.12)');
    halo.addColorStop(1.0, 'rgba(255,200,40,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(x, y, haloR, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath(); ctx.ellipse(x, y + 5, 16, 5, 0, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(world.pFacing);
    const wdef = WEAPONS[world.player.weaponId];
    if (world.firingThisFrame) {
      ctx.fillStyle = '#ffcc33';
      ctx.beginPath();
      ctx.moveTo(wdef.muzzleLen + 6, 0);
      ctx.lineTo(wdef.muzzleLen + 16, -7);
      ctx.lineTo(wdef.muzzleLen + 16, 7);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(wdef.muzzleLen + 2, 0);
      ctx.lineTo(wdef.muzzleLen + 12, -4);
      ctx.lineTo(wdef.muzzleLen + 12, 4);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#666';
    ctx.fillRect(6, -3, wdef.muzzleLen - 4, 6);
    ctx.fillStyle = '#333';
    ctx.fillRect(2, -4, 6, 8);
    ctx.restore();

    ctx.save();
    ctx.translate(x, y);
    if (world.player.armor > 0) {
      ctx.strokeStyle = 'rgba(59,130,246,0.7)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath(); ctx.arc(0, -1, 4, 0, Math.PI * 2); ctx.fill();

    const bw = 36;
    const hpPct = Math.max(0, world.player.hp / world.player.maxHp);
    const armPct = world.player.armorMax > 0 ? Math.max(0, world.player.armor / world.player.armorMax) : 0;

    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(-bw / 2 - 1, -36, bw + 2, 6);
    ctx.fillStyle = hpPct > 0.5 ? '#22c55e' : hpPct > 0.25 ? '#eab308' : '#ef4444';
    ctx.fillRect(-bw / 2, -35, bw * hpPct, 4);

    if (armPct > 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(-bw / 2 - 1, -44, bw + 2, 5);
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(-bw / 2, -43, bw * armPct, 3);
    }
    ctx.restore();
  }

  private drawEnemiesWorld(world: World) {
    const ctx = this.ctx;
    for (const e of world.enemies) {
      if (!e.alive) continue;

      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath(); ctx.ellipse(e.x, e.y + 4, 14, 4, 0, 0, Math.PI * 2); ctx.fill();

      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(e.facing);
      const wdef = WEAPONS[e.def.weaponId];
      if (e.muzzleFlash > 0) {
        ctx.fillStyle = '#ff6644';
        ctx.beginPath();
        ctx.moveTo(wdef.muzzleLen + 4, 0);
        ctx.lineTo(wdef.muzzleLen + 14, -5);
        ctx.lineTo(wdef.muzzleLen + 14, 5);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#888';
      ctx.fillRect(6, -2.5, wdef.muzzleLen - 3, 5);
      ctx.restore();

      let ringColor: string;
      if (e.def.botKind === 'rusher') ringColor = '#ef4444';
      else if (e.def.botKind === 'rifleman') ringColor = '#22c55e';
      else ringColor = '#fbbf24';

      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.strokeStyle = ringColor; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = ringColor;
      ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath(); ctx.arc(0, -1, 4, 0, Math.PI * 2); ctx.fill();

      const hpPct = e.hp / e.maxHp;
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(-18, -28, 36, 5);
      ctx.fillStyle = hpPct > 0.5 ? '#22c55e' : hpPct > 0.25 ? '#eab308' : '#ef4444';
      ctx.fillRect(-17, -27, 34 * hpPct, 3);

      if (e.state === 'alert') {
        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('?', 0, -30);
      } else if (e.state === 'engage') {
        ctx.fillStyle = '#ef4444';
        ctx.font = 'bold 16px monospace';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('!', 0, -30);
      }
      ctx.restore();
    }
  }

  private drawBulletsWorld(world: World) {
    const ctx = this.ctx;
    for (const b of world.bullets) {
      ctx.strokeStyle = b.fromPlayer ? '#fde047' : '#fca5a5';
      ctx.lineWidth = 2;
      const nx = b.vx * 0.01, ny = b.vy * 0.01;
      ctx.beginPath();
      ctx.moveTo(b.x - nx, b.y - ny);
      ctx.lineTo(b.x + nx, b.y + ny);
      ctx.stroke();
    }
  }

  private drawParticlesWorld(world: World) {
    const ctx = this.ctx;
    for (const p of world.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawContainersWorld(world: World) {
    const ctx = this.ctx;
    for (const c of world.containers) {
      if (c.opened) continue;
      ctx.save();
      ctx.translate(c.x, c.y);
      if (c.kind === 'crate') {
        ctx.fillStyle = '#8b5a2b';
        ctx.fillRect(-10, -10, 20, 20);
        ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 2;
        ctx.strokeRect(-10, -10, 20, 20);
        ctx.strokeStyle = '#3a2410';
        ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(10, 0); ctx.moveTo(0, -10); ctx.lineTo(0, 10); ctx.stroke();
      } else if (c.kind === 'cabinet') {
        ctx.fillStyle = '#4b5563';
        ctx.fillRect(-8, -12, 16, 24);
        ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 2;
        ctx.strokeRect(-8, -12, 16, 24);
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath(); ctx.arc(0, 2, 2, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#6b2020';
        ctx.beginPath(); ctx.ellipse(0, 2, 12, 8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#3a1010';
        ctx.beginPath(); ctx.ellipse(-2, -4, 5, 4, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawExitsWorld(world: World) {
    const ctx = this.ctx;
    const t = performance.now() / 1000;
    for (const e of world.map.exits) {
      if (!e.active) continue;
      const x = e.tileX * TILE + TILE / 2;
      const y = e.tileY * TILE + TILE / 2;
      const pulse = 0.5 + 0.5 * Math.sin(t * 4);
      ctx.save();
      ctx.strokeStyle = `rgba(34,197,94,${0.5 + pulse * 0.5})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, 24 + pulse * 8, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('⬆', x, y);
      ctx.restore();
    }
  }

  private drawExitArrowsWorld(world: World, cx: number, cy: number, W: number, H: number) {
    const ctx = this.ctx;
    for (const e of world.map.exits) {
      if (!e.active) continue;
      const ex = e.tileX * TILE + TILE / 2;
      const ey = e.tileY * TILE + TILE / 2;
      if (Math.abs(ex - cx) < W / 2 - 40 && Math.abs(ey - cy) < H / 2 - 40) continue;
      const ang = Math.atan2(ey - cy, ex - cx);
      const edge = Math.min(W / 2 - 50, H / 2 - 50);
      const ax = cx + Math.cos(ang) * edge;
      const ay = cy + Math.sin(ang) * edge;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.moveTo(14, 0); ctx.lineTo(-8, -8); ctx.lineTo(-8, 8);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  private drawFogOverlay(world: World, cx: number, cy: number, W: number, H: number) {
    const ctx = this.ctx;
    if (!this.fogCanvas || this.fogCanvas.width !== W || this.fogCanvas.height !== H) {
      this.fogCanvas = document.createElement('canvas');
      this.fogCanvas.width = W;
      this.fogCanvas.height = H;
    }
    const fctx = this.fogCanvas.getContext('2d')!;
    fctx.save();
    fctx.setTransform(1, 0, 0, 1, 0, 0);
    fctx.clearRect(0, 0, W, H);
    fctx.restore();

    const tileCX = Math.floor(cx / TILE);
    const tileCY = Math.floor(cy / TILE);
    const tw = Math.ceil(W / TILE) + 2;
    const th = Math.ceil(H / TILE) + 2;

    fctx.fillStyle = 'rgba(0,0,0,0.88)';
    for (let ty = tileCY; ty < tileCY + th; ty++) {
      for (let tx = tileCX; tx < tileCX + tw; tx++) {
        if (tx < 0 || tx >= MAP_W || ty < 0 || ty >= MAP_H) continue;
        if (!world.exploredTiles[ty * MAP_W + tx]) {
          fctx.fillRect(tx * TILE - cx + W / 2, ty * TILE - cy + H / 2, TILE, TILE);
        }
      }
    }

    ctx.drawImage(this.fogCanvas, 0, 0);
  }

  drawMinimap(world: World, x: number, y: number, size: number) {
    const ctx = this.ctx;
    const worldW = MAP_W * TILE;
    const worldH = MAP_H * TILE;
    const scale = Math.min(size / worldW, size / worldH);
    const miniW = worldW * scale;
    const miniH = worldH * scale;
    const offX = x + (size - miniW) / 2;
    const offY = y + (size - miniH) / 2;

    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(x - 4, y - 4, size + 8, size + 8);
    ctx.strokeStyle = '#4b5563'; ctx.lineWidth = 2;
    ctx.strokeRect(x - 4, y - 4, size + 8, size + 8);
    ctx.fillStyle = '#0f1420';
    ctx.fillRect(offX, offY, miniW, miniH);

    for (let ty = 0; ty < MAP_H; ty++) {
      for (let tx = 0; tx < MAP_W; tx++) {
        const idx = ty * MAP_W + tx;
        if (!world.exploredTiles[idx]) continue;
        ctx.fillStyle = world.map.tiles[idx] === 1 ? '#2a2f3a' : '#6e7a8a';
        ctx.fillRect(offX + tx * TILE * scale, offY + ty * TILE * scale, TILE * scale + 0.5, TILE * scale + 0.5);
      }
    }

    for (const e of world.map.exits) {
      if (!e.active) continue;
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(offX + e.tileX * TILE * scale - 2, offY + e.tileY * TILE * scale - 2, 4, 4);
    }
    for (const e of world.enemies) {
      if (!e.alive) continue;
      if (!world.exploredTiles[Math.floor(e.y / TILE) * MAP_W + Math.floor(e.x / TILE)]) continue;
      let c: string;
      if (e.def.botKind === 'rusher') c = '#ef4444';
      else if (e.def.botKind === 'rifleman') c = '#22c55e';
      else c = '#fbbf24';
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(offX + e.x * scale, offY + e.y * scale, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    const px = offX + world.pX * scale;
    const py = offY + world.pY * scale;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(world.pFacing) * 10, py + Math.sin(world.pFacing) * 10);
    ctx.stroke();
    ctx.restore();
  }
}
