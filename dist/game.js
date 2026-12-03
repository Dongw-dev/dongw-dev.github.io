// src/ts/core/GameLoop.ts
var FIXED_DT = 1 / 60;
var GameLoop = class {
  constructor(update2, render2) {
    this.update = update2;
    this.render = render2;
    this.running = false;
    this.rafId = 0;
    this.lastTime = 0;
    this.accumulator = 0;
    this.MAX_SUBSTEPS = 5;
    this.fps = 60;
    this.frameCount = 0;
    this.fpsTimer = 0;
    this.hitstopFrames = 0;
    this.tick = (now) => {
      if (!this.running) return;
      let frameTime = (now - this.lastTime) / 1e3;
      this.lastTime = now;
      if (frameTime > 0.25) frameTime = 0.25;
      this.fpsTimer += frameTime;
      this.frameCount++;
      if (this.fpsTimer >= 0.5) {
        this.fps = Math.round(this.frameCount / this.fpsTimer);
        this.frameCount = 0;
        this.fpsTimer = 0;
      }
      if (this.hitstopFrames > 0) {
        this.hitstopFrames--;
        this.render(0);
        this.rafId = requestAnimationFrame(this.tick);
        return;
      }
      this.accumulator += frameTime;
      let steps = 0;
      while (this.accumulator >= FIXED_DT && steps < this.MAX_SUBSTEPS) {
        this.update(FIXED_DT);
        this.accumulator -= FIXED_DT;
        steps++;
      }
      if (steps >= this.MAX_SUBSTEPS) {
        this.accumulator = 0;
      }
      const alpha = this.accumulator / FIXED_DT;
      this.render(alpha);
      this.rafId = requestAnimationFrame(this.tick);
    };
  }
  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }
  stop() {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }
  triggerHitstop(frames) {
    this.hitstopFrames = Math.max(this.hitstopFrames, frames);
  }
};

// src/ts/core/Input.ts
var Input = class {
  constructor(canvas2) {
    this.keys = /* @__PURE__ */ new Set();
    this.prevKeys = /* @__PURE__ */ new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseDown = false;
    this.mouseJustPressed = false;
    this.mouseJustReleased = false;
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.isTouchDevice = false;
    this.justPressedSet = /* @__PURE__ */ new Set();
    this.justReleasedSet = /* @__PURE__ */ new Set();
    this.isTouchDevice = "ontouchstart" in window || navigator.maxTouchPoints > 0;
    window.addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      if (!this.keys.has(k)) this.justPressedSet.add(k);
      this.keys.add(k);
      if (["w", "a", "s", "d", "e", "f", "r", "1", "2", "3", "4", "5", " ", "shift", "tab", "escape"].includes(k)) {
        e.preventDefault();
      }
    });
    window.addEventListener("keyup", (e) => {
      const k = e.key.toLowerCase();
      this.keys.delete(k);
      this.justReleasedSet.add(k);
    });
    if (!this.isTouchDevice) {
      canvas2.addEventListener("mousemove", (e) => {
        const r = canvas2.getBoundingClientRect();
        this.mouseX = e.clientX - r.left;
        this.mouseY = e.clientY - r.top;
      });
      canvas2.addEventListener("mousedown", (e) => {
        if (e.button === 0) {
          this.mouseDown = true;
          this.mouseJustPressed = true;
        }
      });
      window.addEventListener("mouseup", (e) => {
        if (e.button === 0) {
          this.mouseDown = false;
          this.mouseJustReleased = true;
        }
      });
      canvas2.addEventListener("contextmenu", (e) => e.preventDefault());
    }
  }
  pressVirtualKey(key) {
    if (!this.keys.has(key)) {
      this.justPressedSet.add(key);
    }
    this.keys.add(key);
  }
  releaseVirtualKey(key) {
    this.keys.delete(key);
    this.justReleasedSet.add(key);
  }
  endFrame() {
    this.justPressedSet.clear();
    this.justReleasedSet.clear();
    this.mouseJustPressed = false;
    this.mouseJustReleased = false;
    this.prevKeys = new Set(this.keys);
  }
  isDown(k) {
    return this.keys.has(k);
  }
  wasPressed(k) {
    return this.justPressedSet.has(k);
  }
  wasReleased(k) {
    return this.justReleasedSet.has(k);
  }
};

// src/ts/core/Audio.ts
var Audio = class {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = false;
  }
  ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.5;
    this.masterGain.connect(this.ctx.destination);
    return this.ctx;
  }
  resume() {
    const c = this.ensure();
    if (c && c.state === "suspended") c.resume();
  }
  setMuted(m) {
    this.muted = m;
    if (this.masterGain) this.masterGain.gain.value = m ? 0 : 0.5;
  }
  beep(freq, dur, type = "square", vol = 0.3, sweepTo) {
    const c = this.ensure();
    if (!c || !this.masterGain) return;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, c.currentTime);
    if (sweepTo !== void 0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, sweepTo), c.currentTime + dur);
    }
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(1e-4, c.currentTime + dur);
    osc.connect(g).connect(this.masterGain);
    osc.start();
    osc.stop(c.currentTime + dur + 0.02);
  }
  noise(dur, vol = 0.3, filterFreq = 1200) {
    const c = this.ensure();
    if (!c || !this.masterGain) return;
    const bufSize = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, bufSize, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    const filt = c.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = filterFreq;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(1e-4, c.currentTime + dur);
    src.connect(filt).connect(g).connect(this.masterGain);
    src.start();
    src.stop(c.currentTime + dur + 0.02);
  }
  shoot(kind) {
    const cfg = {
      pistol: [700, 0.08, "square", 0.35, 220, 900],
      smg: [520, 0.06, "square", 0.28, 180, 1100],
      rifle: [620, 0.1, "sawtooth", 0.4, 140, 1600],
      shotgun: [180, 0.18, "triangle", 0.45, 60, 800],
      sniper: [320, 0.22, "sawtooth", 0.55, 80, 2200]
    };
    const [f, d, t, v, s, nf] = cfg[kind];
    this.beep(f, d, t, v, s);
    this.noise(d * 0.6, v * 0.8, nf);
  }
  hit() {
    this.beep(260, 0.05, "square", 0.25, 120);
  }
  bodyHit() {
    this.noise(0.08, 0.3, 800);
    this.beep(180, 0.06, "triangle", 0.15, 80);
  }
  reload() {
    this.beep(380, 0.08, "square", 0.2);
    setTimeout(() => this.beep(280, 0.06, "square", 0.18), 120);
  }
  empty() {
    this.beep(1200, 0.03, "square", 0.18);
  }
  pickup() {
    this.beep(760, 0.08, "triangle", 0.25, 1200);
  }
  lootOpen() {
    this.beep(520, 0.12, "sine", 0.2, 320);
  }
  death() {
    this.beep(220, 0.6, "sawtooth", 0.35, 60);
  }
  extractionStart() {
    this.beep(880, 0.12, "sine", 0.25);
    setTimeout(() => this.beep(1320, 0.15, "sine", 0.25), 120);
  }
  extractionDone() {
    this.beep(660, 0.1, "sine", 0.3);
    setTimeout(() => this.beep(880, 0.1, "sine", 0.3), 100);
    setTimeout(() => this.beep(1320, 0.2, "sine", 0.3), 200);
  }
  enemyAlert() {
    this.beep(440, 0.18, "square", 0.15, 330);
  }
  footstep() {
    this.noise(0.04, 0.08, 400);
  }
};

// src/ts/data/index.ts
var RARITY_COLORS = {
  common: "#9ca3af",
  rare: "#3b82f6",
  epic: "#a855f7",
  legendary: "#f59e0b"
};
var WEAPONS = {
  pistol: {
    id: "pistol",
    name: "\u624B\u67AA",
    rarity: "common",
    value: 120,
    icon: "\u{1F52B}",
    kind: "weapon",
    width: 2,
    height: 1,
    damage: 18,
    rpm: 360,
    magSize: 12,
    reloadTime: 1.4,
    spreadDeg: 4,
    bulletSpeed: 780,
    pelletCount: 1,
    muzzleLen: 14,
    color: "#d1d5db",
    ammoType: "9mm"
  },
  smg: {
    id: "smg",
    name: "\u51B2\u950B\u67AA",
    rarity: "rare",
    value: 380,
    icon: "\u{1F52B}",
    kind: "weapon",
    width: 3,
    height: 1,
    damage: 14,
    rpm: 780,
    magSize: 30,
    reloadTime: 1.8,
    spreadDeg: 5.5,
    bulletSpeed: 720,
    pelletCount: 1,
    muzzleLen: 16,
    color: "#60a5fa",
    ammoType: "9mm"
  },
  rifle: {
    id: "rifle",
    name: "\u7A81\u51FB\u6B65\u67AA",
    rarity: "epic",
    value: 820,
    icon: "\u{1F52B}",
    kind: "weapon",
    width: 3,
    height: 2,
    damage: 22,
    rpm: 650,
    magSize: 30,
    reloadTime: 2.2,
    spreadDeg: 3.2,
    bulletSpeed: 920,
    pelletCount: 1,
    muzzleLen: 22,
    color: "#a855f7",
    ammoType: "5.56"
  },
  shotgun: {
    id: "shotgun",
    name: "\u9730\u5F39\u67AA",
    rarity: "rare",
    value: 460,
    icon: "\u{1F52B}",
    kind: "weapon",
    width: 3,
    height: 2,
    damage: 14,
    rpm: 80,
    magSize: 6,
    reloadTime: 2.6,
    spreadDeg: 14,
    bulletSpeed: 700,
    pelletCount: 7,
    muzzleLen: 18,
    color: "#f97316",
    ammoType: "12g"
  },
  sniper: {
    id: "sniper",
    name: "\u72D9\u51FB\u67AA",
    rarity: "legendary",
    value: 1800,
    icon: "\u{1F3AF}",
    kind: "weapon",
    width: 4,
    height: 1,
    damage: 95,
    rpm: 40,
    magSize: 5,
    reloadTime: 3,
    spreadDeg: 0.8,
    bulletSpeed: 1400,
    pelletCount: 1,
    muzzleLen: 30,
    color: "#fbbf24",
    ammoType: "7.62"
  }
};
var ARMORS = {
  body_kevlar: {
    id: "body_kevlar",
    name: "\u51EF\u592B\u62C9\u9632\u5F39\u8863",
    rarity: "common",
    value: 180,
    icon: "\u{1F6E1}",
    kind: "armor",
    width: 2,
    height: 2,
    headReduction: 0,
    bodyReduction: 0.35,
    durability: 100,
    weight: 1.8
  },
  body_ceramic: {
    id: "body_ceramic",
    name: "\u9676\u74F7\u590D\u5408\u7532",
    rarity: "rare",
    value: 520,
    icon: "\u{1F6E1}",
    kind: "armor",
    width: 2,
    height: 2,
    headReduction: 0,
    bodyReduction: 0.55,
    durability: 140,
    weight: 2.6
  },
  helmet_basic: {
    id: "helmet_basic",
    name: "\u57FA\u7840\u5934\u76D4",
    rarity: "common",
    value: 140,
    icon: "\u26D1",
    kind: "armor",
    width: 2,
    height: 1,
    headReduction: 0.3,
    bodyReduction: 0,
    durability: 80,
    weight: 0.8
  },
  helmet_combat: {
    id: "helmet_combat",
    name: "\u6218\u672F\u5934\u76D4",
    rarity: "epic",
    value: 760,
    icon: "\u26D1",
    kind: "armor",
    width: 2,
    height: 1,
    headReduction: 0.55,
    bodyReduction: 0,
    durability: 120,
    weight: 1.2
  }
};
var AMMOS = {
  ammo_9mm: {
    id: "ammo_9mm",
    name: "9mm \u5B50\u5F39",
    rarity: "common",
    value: 20,
    icon: "\u25CF",
    kind: "ammo",
    width: 1,
    height: 1,
    stackSize: 60,
    ammoType: "9mm"
  },
  ammo_556: {
    id: "ammo_556",
    name: "5.56 \u5B50\u5F39",
    rarity: "common",
    value: 35,
    icon: "\u25CF",
    kind: "ammo",
    width: 1,
    height: 1,
    stackSize: 50,
    ammoType: "5.56"
  },
  ammo_12g: {
    id: "ammo_12g",
    name: "12g \u9730\u5F39",
    rarity: "common",
    value: 45,
    icon: "\u25CF",
    kind: "ammo",
    width: 1,
    height: 1,
    stackSize: 24,
    ammoType: "12g"
  },
  ammo_762: {
    id: "ammo_762",
    name: "7.62 \u72D9\u51FB\u5F39",
    rarity: "rare",
    value: 80,
    icon: "\u25CF",
    kind: "ammo",
    width: 1,
    height: 1,
    stackSize: 20,
    ammoType: "7.62"
  }
};
var MEDKITS = {
  medkit_basic: {
    id: "medkit_basic",
    name: "\u6025\u6551\u5305",
    rarity: "common",
    value: 110,
    icon: "+",
    kind: "medkit",
    width: 2,
    height: 1,
    healAmount: 60,
    useTime: 2.5
  },
  medkit_large: {
    id: "medkit_large",
    name: "\u519B\u7528\u533B\u7597\u5305",
    rarity: "rare",
    value: 320,
    icon: "+",
    kind: "medkit",
    width: 2,
    height: 2,
    healAmount: 120,
    useTime: 3
  }
};
var ALL_ITEMS = {
  ...WEAPONS,
  ...ARMORS,
  ...AMMOS,
  ...MEDKITS
};
var ENEMIES = {
  rusher: {
    id: "rusher",
    name: "\u51B2\u950B\u8FD1\u6218",
    botKind: "rusher",
    hp: 80,
    speed: 155,
    viewDist: 320,
    hearingDist: 380,
    preferredRange: 120,
    accuracy: 0.85,
    fireInterval: 0.28,
    weaponId: "shotgun",
    color: "#ef4444",
    dropLoot: ["ammo_12g", "medkit_basic"],
    killValue: 150
  },
  rifleman: {
    id: "rifleman",
    name: "\u6B65\u67AA\u624B",
    botKind: "rifleman",
    hp: 110,
    speed: 115,
    viewDist: 500,
    hearingDist: 420,
    preferredRange: 280,
    accuracy: 0.7,
    fireInterval: 0.18,
    weaponId: "rifle",
    color: "#22c55e",
    dropLoot: ["ammo_556", "ammo_9mm", "medkit_basic"],
    killValue: 280
  },
  sniper: {
    id: "sniper",
    name: "\u72D9\u51FB\u624B",
    botKind: "sniper",
    hp: 70,
    speed: 80,
    viewDist: 750,
    hearingDist: 300,
    preferredRange: 480,
    accuracy: 0.55,
    fireInterval: 1.6,
    weaponId: "sniper",
    color: "#fbbf24",
    dropLoot: ["ammo_762", "helmet_combat"],
    killValue: 520
  }
};

// src/ts/map/Map.ts
var TILE = 32;
var MAP_W = 50;
var MAP_H = 38;
var WORLD_W = TILE * MAP_W;
var WORLD_H = TILE * MAP_H;
var GameMap = class {
  constructor() {
    this.tiles = [];
    this.rooms = [];
    this.exits = [];
    this.lootSpots = [];
    this.startPos = { x: TILE * 2, y: TILE * 2 };
    this.preRendered = null;
    this.preRenderedMinimap = null;
  }
  generate(seed = Date.now()) {
    let s = seed >>> 0;
    const rng = () => {
      s = s * 1664525 + 1013904223 >>> 0;
      return s / 4294967295;
    };
    this.tiles = new Array(MAP_W * MAP_H).fill(1);
    this.rooms = [];
    const roomCount = 8 + Math.floor(rng() * 4);
    const minSize = 5, maxSize = 9;
    let attempts = 0;
    while (this.rooms.length < roomCount && attempts < 400) {
      attempts++;
      const w = minSize + Math.floor(rng() * (maxSize - minSize + 1));
      const h = minSize + Math.floor(rng() * (maxSize - minSize + 1));
      const x = 2 + Math.floor(rng() * (MAP_W - w - 4));
      const y = 2 + Math.floor(rng() * (MAP_H - h - 4));
      const rect = { x, y, w, h, cx: Math.floor(x + w / 2), cy: Math.floor(y + h / 2) };
      let overlap = false;
      for (const r of this.rooms) {
        if (x < r.x + r.w + 1 && x + w + 1 > r.x && y < r.y + r.h + 1 && y + h + 1 > r.y) {
          overlap = true;
          break;
        }
      }
      if (!overlap) this.rooms.push(rect);
    }
    for (const r of this.rooms) {
      for (let y = r.y; y < r.y + r.h; y++) {
        for (let x = r.x; x < r.x + r.w; x++) {
          this.tiles[y * MAP_W + x] = 0;
        }
      }
    }
    for (let i = 1; i < this.rooms.length; i++) {
      const a = this.rooms[i - 1];
      const b = this.rooms[i];
      this.carveCorridor(a.cx, a.cy, b.cx, b.cy, rng);
    }
    for (let i = 0; i < 3; i++) {
      const a = this.rooms[Math.floor(rng() * this.rooms.length)];
      const b = this.rooms[Math.floor(rng() * this.rooms.length)];
      if (a !== b) this.carveCorridor(a.cx, a.cy, b.cx, b.cy, rng);
    }
    this.exits = [];
    const exitRooms = [];
    const picks = /* @__PURE__ */ new Set();
    while (exitRooms.length < 3 && picks.size < this.rooms.length) {
      const idx = Math.floor(rng() * this.rooms.length);
      if (picks.has(idx)) continue;
      picks.add(idx);
      exitRooms.push(this.rooms[idx]);
    }
    for (let i = 0; i < exitRooms.length; i++) {
      const r = exitRooms[i];
      this.exits.push({ tileX: r.cx, tileY: r.cy, active: false });
    }
    const activeCount = 1 + Math.floor(rng() * 2);
    const shuffled = [...this.exits].sort(() => rng() - 0.5);
    for (let i = 0; i < activeCount && i < shuffled.length; i++) shuffled[i].active = true;
    this.lootSpots = [];
    for (let i = 0; i < this.rooms.length; i++) {
      const r = this.rooms[i];
      const n = 2 + Math.floor(rng() * 3);
      for (let j = 0; j < n; j++) {
        const tx = r.x + 1 + Math.floor(rng() * (r.w - 2));
        const ty = r.y + 1 + Math.floor(rng() * (r.h - 2));
        if (this.tiles[ty * MAP_W + tx] !== 0) continue;
        const kinds = ["crate", "cabinet", "corpse"];
        const kind = kinds[Math.floor(rng() * kinds.length)];
        if (!this.lootSpots.find((s2) => s2.tx === tx && s2.ty === ty)) {
          this.lootSpots.push({ tx, ty, kind, roomIdx: i });
        }
      }
    }
    if (this.rooms.length > 0) {
      const start = this.rooms[0];
      this.startPos = {
        x: start.cx * TILE + TILE / 2,
        y: start.cy * TILE + TILE / 2
      };
    }
    this.buildPreRender();
  }
  carveCorridor(x1, y1, x2, y2, rng) {
    let x = x1, y = y1;
    const horizFirst = rng() < 0.5;
    const carve = (cx, cy) => {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const tx = cx + dx, ty = cy + dy;
          if (tx < 1 || tx >= MAP_W - 1 || ty < 1 || ty >= MAP_H - 1) continue;
          if (Math.abs(dx) === 1 && Math.abs(dy) === 1) continue;
          this.tiles[ty * MAP_W + tx] = 0;
        }
      }
    };
    const stepX = () => {
      while (x !== x2) {
        x += x < x2 ? 1 : -1;
        carve(x, y);
      }
    };
    const stepY = () => {
      while (y !== y2) {
        y += y < y2 ? 1 : -1;
        carve(x, y);
      }
    };
    if (horizFirst) {
      stepX();
      stepY();
    } else {
      stepY();
      stepX();
    }
  }
  isWall(tx, ty) {
    if (tx < 0 || tx >= MAP_W || ty < 0 || ty >= MAP_H) return true;
    return this.tiles[ty * MAP_W + tx] === 1;
  }
  circleHitsWall(px, py, radius) {
    const txMin = Math.floor((px - radius) / TILE);
    const txMax = Math.floor((px + radius) / TILE);
    const tyMin = Math.floor((py - radius) / TILE);
    const tyMax = Math.floor((py + radius) / TILE);
    for (let ty = tyMin; ty <= tyMax; ty++) {
      for (let tx = txMin; tx <= txMax; tx++) {
        if (!this.isWall(tx, ty)) continue;
        const cx = tx * TILE + TILE / 2;
        const cy = ty * TILE + TILE / 2;
        const dx = Math.max(Math.abs(px - cx) - TILE / 2, 0);
        const dy = Math.max(Math.abs(py - cy) - TILE / 2, 0);
        if (dx * dx + dy * dy < radius * radius) return true;
      }
    }
    return false;
  }
  buildPreRender() {
    const cvs = document.createElement("canvas");
    cvs.width = MAP_W * TILE;
    cvs.height = MAP_H * TILE;
    const ctx2 = cvs.getContext("2d");
    ctx2.fillStyle = "#1a1d24";
    ctx2.fillRect(0, 0, MAP_W * TILE, MAP_H * TILE);
    const floorA = "#6e7a8a";
    const floorB = "#626d7b";
    for (let ty = 0; ty < MAP_H; ty++) {
      for (let tx = 0; tx < MAP_W; tx++) {
        const t = this.tiles[ty * MAP_W + tx];
        if (t === 1) continue;
        const x = tx * TILE, y = ty * TILE;
        ctx2.fillStyle = (tx + ty) % 2 === 0 ? floorA : floorB;
        ctx2.fillRect(x, y, TILE, TILE);
      }
    }
    for (let ty = 0; ty < MAP_H; ty++) {
      for (let tx = 0; tx < MAP_W; tx++) {
        const t = this.tiles[ty * MAP_W + tx];
        if (t === 1) {
          this.drawWall(ctx2, tx, ty);
        }
      }
    }
    this.preRendered = cvs;
    const mini = document.createElement("canvas");
    mini.width = MAP_W;
    mini.height = MAP_H;
    const mctx = mini.getContext("2d");
    for (let ty = 0; ty < MAP_H; ty++) {
      for (let tx = 0; tx < MAP_W; tx++) {
        mctx.fillStyle = this.tiles[ty * MAP_W + tx] === 1 ? "#1a1d24" : "#d0d4db";
        mctx.fillRect(tx, ty, 1, 1);
      }
    }
    this.preRenderedMinimap = mini;
  }
  drawWall(ctx2, tx, ty) {
    const x = tx * TILE, y = ty * TILE;
    ctx2.fillStyle = "#2a2f3a";
    ctx2.fillRect(x, y, TILE, TILE);
  }
};

// src/ts/entities/Bullet.ts
var Bullet = class {
  constructor(x, y, vx, vy, life, damage, fromPlayer) {
    this.radius = 2;
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.life = life;
    this.damage = damage;
    this.fromPlayer = fromPlayer;
  }
  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;
  }
};
var Particle = class {
  constructor(x, y, vx, vy, life, color, size) {
    this.gravity = 0;
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.life = life;
    this.maxLife = life;
    this.color = color;
    this.size = size;
  }
  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vx *= 0.92;
    this.vy *= 0.92;
    this.vy += this.gravity * dt;
    this.life -= dt;
  }
};
var LootContainer = class {
  constructor(tx, ty, kind, x, y) {
    this.opened = false;
    this.inventory = [];
    this.r = 14;
    this.interactProgress = 0;
    this.tx = tx;
    this.ty = ty;
    this.kind = kind;
    this.x = x;
    this.y = y;
  }
};

// src/ts/entities/PlayerData.ts
var PlayerData = class {
  constructor() {
    this.hp = 100;
    this.maxHp = 100;
    this.armor = 0;
    this.armorMax = 0;
    this.armorReduction = 0;
    this.armorHeadReduction = 0;
    this.currentArmorId = "";
    this.currentAmmo = 0;
    this.reserveAmmo = 0;
    this.weaponId = "";
    this.ammoType = "";
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.isReloading = false;
    this.speed = 180;
    this.r = 12;
    this.invulnAfterHit = 0;
    this.useMedkitTimer = 0;
  }
  useLoadout(loadout) {
    this.weaponId = loadout.weaponId;
    const wdef = WEAPONS[loadout.weaponId];
    this.currentAmmo = wdef.magSize;
    this.ammoType = wdef.ammoType;
    const needed = (loadout.ammo[wdef.ammoType] ?? 0) - wdef.magSize;
    this.reserveAmmo = Math.max(0, needed);
    let maxArmor = 0, redBody = 0, redHead = 0;
    const primaryArmorId = loadout.armorIds.length > 0 ? loadout.armorIds[0] : "";
    this.currentArmorId = primaryArmorId;
    for (const aid of loadout.armorIds) {
      const a = WEAPONS[aid] || ARMORS[aid];
      if (!a) continue;
      const armorDef = a;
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
  equipArmor(armorId) {
    const def = ARMORS[armorId];
    if (!def) return;
    this.currentArmorId = armorId;
    this.armorMax = def.durability;
    this.armor = def.durability;
    this.armorReduction = def.bodyReduction;
    this.armorHeadReduction = def.headReduction;
  }
  unequipArmor() {
    this.currentArmorId = "";
    this.armorMax = 0;
    this.armor = 0;
    this.armorReduction = 0;
    this.armorHeadReduction = 0;
  }
};
var Inventory = class {
  constructor() {
    this.entries = [];
    this.w = 6;
    this.h = 4;
  }
  getItem(id) {
    return WEAPONS[id] || ARMORS[id] || AMMOS[id] || MEDKITS[id] || null;
  }
  findFirstEmptySlot(w, h) {
    for (let y = 0; y + h <= this.h; y++) {
      for (let x = 0; x + w <= this.w; x++) {
        if (this.fitsAt(x, y, w, h)) return { x, y };
      }
    }
    return null;
  }
  fitsAt(x, y, w, h) {
    if (x + w > this.w || y + h > this.h) return false;
    for (const e of this.entries) {
      const def = this.getItem(e.itemId);
      if (!def) continue;
      const iw = def.width, ih = def.height;
      if (x < e.x + iw && x + w > e.x && y < e.y + ih && y + h > e.y) return false;
    }
    return true;
  }
  add(itemId, qty = 1) {
    const def = this.getItem(itemId);
    if (!def) return false;
    if (def.kind === "ammo" || def.kind === "medkit") {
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
  removeItem(itemId, qty = 1) {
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
  countItem(itemId) {
    let total = 0;
    for (const e of this.entries) if (e.itemId === itemId) total += e.qty;
    return total;
  }
  countAmmoByType(ammoType) {
    let total = 0;
    for (const e of this.entries) {
      const def = this.getItem(e.itemId);
      if (def && def.kind === "ammo" && def.ammoType === ammoType) {
        total += e.qty;
      }
    }
    return total;
  }
  findWeaponEntry(weaponId) {
    for (const e of this.entries) if (e.itemId === weaponId) return e;
    return null;
  }
  hasWeapon(weaponId) {
    return this.findWeaponEntry(weaponId) !== null;
  }
  removeWeapon(weaponId) {
    for (let i = 0; i < this.entries.length; i++) {
      const def = this.getItem(this.entries[i].itemId);
      if (def && def.kind === "weapon") {
        this.entries.splice(i, 1);
        return true;
      }
    }
    return false;
  }
  removeAllWeapons() {
    const removed = [];
    for (let i = this.entries.length - 1; i >= 0; i--) {
      const def = this.getItem(this.entries[i].itemId);
      if (def && def.kind === "weapon") {
        removed.push(this.entries[i].itemId);
        this.entries.splice(i, 1);
      }
    }
    return removed;
  }
  getWeight() {
    let w = 0;
    for (const e of this.entries) {
      const def = this.getItem(e.itemId);
      if (!def) continue;
      if (def.kind === "armor") w += def.weight * e.qty;
      else if (def.kind === "ammo") w += 0.3 * e.qty;
      else if (def.kind === "weapon") w += 1.2;
      else w += 0.4;
    }
    return w;
  }
};

// src/ts/entities/Enemy.ts
var Enemy = class {
  constructor(x, y, defId) {
    this.r = 12;
    this.alive = true;
    this.facing = 0;
    this.state = "patrol";
    this.path = [];
    this.pathCooldown = 0;
    this.alertTimer = 0;
    this.engageTimer = 0;
    this.fireCooldown = 0;
    this.strafeDir = 1;
    this.strafeTimer = 0;
    this.lastKnownPlayer = null;
    this.hearingCooldown = 0;
    this.footstepTimer = 0;
    this.muzzleFlash = 0;
    this.x = x;
    this.y = y;
    this.def = ENEMIES[defId];
    this.hp = this.def.hp;
    this.maxHp = this.def.hp;
  }
  takeDamage(dmg, hitPos) {
    const distFromHead = Math.hypot(hitPos.x - this.x, hitPos.y - this.y);
    let mult = 1;
    if (distFromHead < this.r * 0.6) mult = 1.8;
    this.hp -= dmg * mult;
    this.lastKnownPlayer = { x: hitPos.x, y: hitPos.y, t: 3 };
    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
    }
  }
  updateStats() {
    return this.def;
  }
};
var AStar = class {
  static heuristic(a, b) {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  }
  static findPath(map, sx, sy, tx, ty, maxIter = 800) {
    const startTx = Math.max(1, Math.min(MAP_W - 2, Math.floor(sx / TILE)));
    const startTy = Math.max(1, Math.min(MAP_H - 2, Math.floor(sy / TILE)));
    const endTx = Math.max(1, Math.min(MAP_W - 2, Math.floor(tx / TILE)));
    const endTy = Math.max(1, Math.min(MAP_H - 2, Math.floor(ty / TILE)));
    if (map.isWall(endTx, endTy)) return [];
    const open = [];
    const closed = /* @__PURE__ */ new Set();
    const makeKey = (x, y) => y * MAP_W + x;
    const all = [];
    const startNode = { x: startTx, y: startTy, g: 0, f: this.heuristic({ x: startTx, y: startTy }, { x: endTx, y: endTy }), parent: null };
    open.push(startNode);
    all.push(startNode);
    let iter = 0;
    while (open.length > 0 && iter < maxIter) {
      iter++;
      let minIdx = 0;
      for (let i = 1; i < open.length; i++) if (open[i].f < open[minIdx].f) minIdx = i;
      const current = open.splice(minIdx, 1)[0];
      closed.add(makeKey(current.x, current.y));
      if (current.x === endTx && current.y === endTy) {
        const path = [];
        let c = current;
        while (c) {
          path.unshift({ x: c.x * TILE + TILE / 2, y: c.y * TILE + TILE / 2 });
          c = c.parent;
        }
        return path;
      }
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
      for (const [dx, dy] of dirs) {
        const nx = current.x + dx, ny = current.y + dy;
        if (nx < 1 || nx >= MAP_W - 1 || ny < 1 || ny >= MAP_H - 1) continue;
        if (closed.has(makeKey(nx, ny))) continue;
        if (map.isWall(nx, ny)) continue;
        if (dx !== 0 && dy !== 0) {
          if (map.isWall(current.x + dx, current.y) || map.isWall(current.x, current.y + dy)) continue;
        }
        const g = current.g + (dx !== 0 && dy !== 0 ? 1.414 : 1);
        const f = g + this.heuristic({ x: nx, y: ny }, { x: endTx, y: endTy });
        let existing = open.find((n) => n.x === nx && n.y === ny);
        if (!existing) {
          const node = { x: nx, y: ny, g, f, parent: current };
          open.push(node);
          all.push(node);
        } else if (g < existing.g) {
          existing.g = g;
          existing.f = f;
          existing.parent = current;
        }
      }
    }
    return [];
  }
};

// src/ts/entities/SpatialGrid.ts
var SpatialGrid = class {
  constructor(cellSize = 128) {
    this.cells = /* @__PURE__ */ new Map();
    this.cellSize = cellSize;
  }
  key(cx, cy) {
    return cy * 1e5 + cx;
  }
  clear() {
    this.cells.clear();
  }
  insert(obj) {
    const cs = this.cellSize;
    const cxMin = Math.floor((obj.x - obj.r) / cs);
    const cxMax = Math.floor((obj.x + obj.r) / cs);
    const cyMin = Math.floor((obj.y - obj.r) / cs);
    const cyMax = Math.floor((obj.y + obj.r) / cs);
    for (let cy = cyMin; cy <= cyMax; cy++) {
      for (let cx = cxMin; cx <= cxMax; cx++) {
        const k = this.key(cx, cy);
        let arr = this.cells.get(k);
        if (!arr) {
          arr = [];
          this.cells.set(k, arr);
        }
        arr.push(obj);
      }
    }
  }
  queryCircle(x, y, r) {
    const result = /* @__PURE__ */ new Set();
    const cs = this.cellSize;
    const cxMin = Math.floor((x - r) / cs);
    const cxMax = Math.floor((x + r) / cs);
    const cyMin = Math.floor((y - r) / cs);
    const cyMax = Math.floor((y + r) / cs);
    for (let cy = cyMin; cy <= cyMax; cy++) {
      for (let cx = cxMin; cx <= cxMax; cx++) {
        const arr = this.cells.get(this.key(cx, cy));
        if (!arr) continue;
        for (const o of arr) {
          const dx = o.x - x, dy = o.y - y;
          if (dx * dx + dy * dy <= (r + o.r) * (r + o.r)) result.add(o);
        }
      }
    }
    return [...result];
  }
};

// src/ts/ai/vision.ts
function lineOfSight(map, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const steps = Math.ceil(dist / 8);
  if (steps === 0) return true;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = x1 + dx * t;
    const y = y1 + dy * t;
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    if (map.isWall(tx, ty)) return false;
  }
  return true;
}

// src/ts/entities/World.ts
var WEIGHTED_WEAPONS = {
  common: ["pistol"],
  rare: ["smg", "shotgun"],
  epic: ["rifle"],
  legendary: ["sniper"]
};
var WEIGHTED_AMMOS = ["ammo_9mm", "ammo_556", "ammo_12g", "ammo_762"];
var WEIGHTED_MEDKITS = ["medkit_basic", "medkit_large"];
var WEIGHTED_ARMORS = {
  common: ["body_kevlar", "helmet_basic"],
  rare: ["body_ceramic"],
  epic: ["helmet_combat"],
  legendary: []
};
var World = class {
  constructor(audio2, loop2) {
    this.audio = audio2;
    this.loop = loop2;
    this.pX = 0;
    this.pY = 0;
    this.pVelX = 0;
    this.pVelY = 0;
    this.pFacing = 0;
    this.enemies = [];
    this.bullets = [];
    this.particles = [];
    this.containers = [];
    this.playerGrid = new SpatialGrid();
    this.containerGrid = new SpatialGrid();
    this.aimLockEnabled = false;
    this.camera = { x: 0, y: 0, shake: 0 };
    this.dead = false;
    this.sessionKills = 0;
    this.sessionLootValue = 0;
    this.sessionTime = 0;
    this.playerInventory = new Inventory();
    this.safeBoxInventory = new Inventory();
    this.visibleTiles = [];
    this.exploredTiles = [];
    this.firingThisFrame = false;
    this.footstepAccum = 0;
    this.footstepTimer = 0;
  }
  startNewSession(loadout) {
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
    this.player.equipArmor(loadout.armorIds[0] ?? "");
    const enemyCount = 8 + Math.floor(Math.random() * 6);
    const enemyPools = ["rusher", "rifleman", "sniper"];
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
      let rar;
      if (roll < 0.55) rar = "common";
      else if (roll < 0.85) rar = "rare";
      else if (roll < 0.98) rar = "epic";
      else rar = "legendary";
      const entries = [];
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
  update(dt, input2, remainingTime2) {
    if (this.dead) return;
    this.sessionTime += dt;
    this.updatePlayer(dt, input2);
    this.updateEnemies(dt);
    this.updateBullets(dt);
    this.updateParticles(dt);
    this.updateExploration();
    this.camera.x += (this.pX - this.camera.x) * Math.min(1, dt * 6);
    this.camera.y += (this.pY - this.camera.y) * Math.min(1, dt * 6);
    if (this.camera.shake > 0) this.camera.shake = Math.max(0, this.camera.shake - dt * 10);
    this.firingThisFrame = false;
    if (remainingTime2 <= 0) {
      this.dead = true;
    }
  }
  updatePlayer(dt, input2) {
    const p = this.player;
    const base = p.speed;
    const weight = this.playerInventory.getWeight();
    let speedMult = 1 - Math.min(0.35, weight / 30);
    let dx = 0, dy = 0;
    if (input2.isDown("w")) dy -= 1;
    if (input2.isDown("s")) dy += 1;
    if (input2.isDown("a")) dx -= 1;
    if (input2.isDown("d")) dx += 1;
    const len = Math.hypot(dx, dy);
    if (len > 0) {
      dx /= len;
      dy /= len;
    }
    const step = base * speedMult * dt;
    this.tryMove(dx * step, dy * step);
    let mx = input2.mouseX, my = input2.mouseY;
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
      if (input2.isDown("r")) this.tryReload();
    }
    if (input2.mouseDown && !p.isReloading && p.fireCooldown <= 0) {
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
            e.state = e.state === "patrol" ? "alert" : e.state;
            e.lastKnownPlayer = { x: this.pX, y: this.pY, t: 3 };
            e.alertTimer = 3;
          }
        }
      }
    }
  }
  tryMove(dx, dy) {
    const r = this.player.r;
    let nx = this.pX + dx;
    let ny = this.pY + dy;
    if (!this.map.circleHitsWall(nx, this.pY, r)) this.pX = nx;
    if (!this.map.circleHitsWall(this.pX, ny, r)) this.pY = ny;
    this.pX = Math.max(r, Math.min(WORLD_W - r, this.pX));
    this.pY = Math.max(r, Math.min(WORLD_H - r, this.pY));
  }
  findNearestEnemy(maxDist = 1200) {
    let best = null;
    let bestD = Infinity;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - this.pX, e.y - this.pY);
      if (d < bestD && d <= maxDist) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }
  tryReload() {
    const p = this.player;
    const wdef = WEAPONS[p.weaponId];
    if (p.currentAmmo >= wdef.magSize) return;
    if (p.reserveAmmo <= 0) {
      this.audio.empty();
      return;
    }
    p.isReloading = true;
    p.reloadTimer = wdef.reloadTime;
    this.audio.reload();
  }
  switchWeapon(newWeaponId) {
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
      const ammoId = Object.keys(AMMOS).find((k) => AMMOS[k].ammoType === newWdef.ammoType);
      if (ammoId) this.playerInventory.removeItem(ammoId, carryOver);
    }
    return true;
  }
  switchArmor(newArmorId) {
    const p = this.player;
    if (!newArmorId) {
      if (p.currentArmorId) {
        const oldId2 = p.currentArmorId;
        p.unequipArmor();
        this.playerInventory.add(oldId2, 1);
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
  useMedkit() {
    const p = this.player;
    if (p.hp >= p.maxHp) return false;
    const medkitEntry = this.playerInventory.entries.find((e) => MEDKITS[e.itemId]);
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
  fire() {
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
    const spreadRad = wdef.spreadDeg * Math.PI / 180;
    for (let i = 0; i < wdef.pelletCount; i++) {
      const ang = this.pFacing + (Math.random() * 2 - 1) * spreadRad;
      const vx = Math.cos(ang) * wdef.bulletSpeed;
      const vy = Math.sin(ang) * wdef.bulletSpeed;
      this.bullets.push(new Bullet(muzzleX, muzzleY, vx, vy, 0.6, wdef.damage, true));
    }
    this.particles.push(new Particle(
      muzzleX,
      muzzleY,
      Math.cos(this.pFacing) * 80 + (Math.random() - 0.5) * 60,
      Math.sin(this.pFacing) * 80 + (Math.random() - 0.5) * 60,
      0.12,
      "#ffcc33",
      4
    ));
    this.camera.shake = Math.max(this.camera.shake, wdef.damage > 60 ? 0.8 : 0.35);
    this.audio.shoot(wdef.id);
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - this.pX, e.y - this.pY);
      if (d < e.def.hearingDist * 2) {
        e.state = e.state === "patrol" ? "alert" : e.state;
        e.lastKnownPlayer = { x: this.pX, y: this.pY, t: 5 };
        e.alertTimer = 5;
      }
    }
  }
  updateEnemies(dt) {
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
        if (e.state !== "engage" && e.state !== "retreat") {
          e.state = "engage";
          this.audio.enemyAlert();
        }
        if (e.hp < e.maxHp * 0.3) e.state = "retreat";
      } else {
        if (e.lastKnownPlayer && e.alertTimer > 0) {
          e.state = "alert";
        } else if (e.state === "alert" && e.alertTimer <= 0) {
          e.state = "patrol";
        } else if (e.state === "engage" && e.lastKnownPlayer && distToPlayer < 600) {
        } else if (e.state !== "retreat") {
          e.state = "patrol";
        }
      }
      let targetX = e.x, targetY = e.y;
      let moving = false;
      if (e.state === "retreat") {
        const dx = e.x - this.pX, dy = e.y - this.pY;
        const l = Math.hypot(dx, dy) || 1;
        targetX = e.x + dx / l * 220;
        targetY = e.y + dy / l * 220;
        moving = true;
      } else if (e.state === "engage") {
        const lk = e.lastKnownPlayer;
        if (lk && distToPlayer > 0) {
          const prefer = e.def.preferredRange;
          const dx = lk.x - e.x, dy = lk.y - e.y;
          const curDist = Math.hypot(dx, dy);
          if (curDist > prefer + 50) {
            targetX = lk.x;
            targetY = lk.y;
            moving = true;
          } else if (curDist < prefer - 50) {
            targetX = e.x - dx / curDist * 60;
            targetY = e.y - dy / curDist * 60;
            moving = true;
          } else {
            e.strafeTimer -= dt;
            if (e.strafeTimer <= 0) {
              e.strafeDir *= -1;
              e.strafeTimer = 1.2 + Math.random() * 0.6;
            }
            const perpX = -dy / curDist, perpY = dx / curDist;
            targetX = e.x + perpX * e.strafeDir * 120;
            targetY = e.y + perpY * e.strafeDir * 120;
            moving = true;
          }
          e.facing = Math.atan2(lk.y - e.y, lk.x - e.x);
        }
        if (canSee && e.fireCooldown <= 0 && e.state === "engage") {
          this.enemyFire(e);
        }
      } else if (e.state === "alert") {
        const lk = e.lastKnownPlayer;
        if (lk) {
          targetX = lk.x;
          targetY = lk.y;
          moving = true;
          e.facing = Math.atan2(lk.y - e.y, lk.x - e.x);
        }
      } else if (e.state === "patrol") {
        if (e.pathCooldown <= 0) {
          const room = this.map.rooms[Math.floor(Math.random() * this.map.rooms.length)];
          const rx = room.cx * TILE + TILE / 2;
          const ry = room.cy * TILE + TILE / 2;
          e.path = AStar.findPath(this.map, e.x, e.y, rx, ry).slice(1);
          e.pathCooldown = 3 + Math.random() * 3;
        }
        if (e.path.length > 0) {
          const next = e.path[0];
          targetX = next.x;
          targetY = next.y;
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
          const vx = dx / len * step;
          const vy = dy / len * step;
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
  enemyFire(e) {
    const wdef = WEAPONS[e.def.weaponId];
    e.fireCooldown = e.def.fireInterval / (e.def.accuracy * 1.5);
    e.muzzleFlash = 0.08;
    const muzzleX = e.x + Math.cos(e.facing) * wdef.muzzleLen;
    const muzzleY = e.y + Math.sin(e.facing) * wdef.muzzleLen;
    const spread = wdef.spreadDeg * Math.PI / 180 / e.def.accuracy;
    for (let i = 0; i < wdef.pelletCount; i++) {
      const ang = e.facing + (Math.random() * 2 - 1) * spread;
      const vx = Math.cos(ang) * wdef.bulletSpeed;
      const vy = Math.sin(ang) * wdef.bulletSpeed;
      this.bullets.push(new Bullet(muzzleX, muzzleY, vx, vy, 0.6, wdef.damage, false));
    }
    this.audio.shoot(wdef.id);
  }
  updateBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.update(dt);
      b.life -= dt;
      if (b.life <= 0) {
        this.bullets.splice(i, 1);
        continue;
      }
      const tx = Math.floor(b.x / TILE);
      const ty = Math.floor(b.y / TILE);
      if (this.map.isWall(tx, ty)) {
        this.particles.push(new Particle(b.x, b.y, (Math.random() - 0.5) * 120, (Math.random() - 0.5) * 120, 0.35, "#cccccc", 2));
        this.bullets.splice(i, 1);
        continue;
      }
      let hit = false;
      if (b.fromPlayer) {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          if (Math.hypot(b.x - e.x, b.y - e.y) < e.r + b.radius) {
            e.takeDamage(b.damage, { x: b.x, y: b.y });
            this.particles.push(new Particle(b.x, b.y, (Math.random() - 0.5) * 180, (Math.random() - 0.5) * 180, 0.5, "#8b0000", 3));
            this.particles.push(new Particle(b.x, b.y, (Math.random() - 0.5) * 100, (Math.random() - 0.5) * 100 - 40, 0.5, "#aa1111", 3));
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
  damagePlayer(dmg, pos) {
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
    this.particles.push(new Particle(pos.x, pos.y, (Math.random() - 0.5) * 180, (Math.random() - 0.5) * 180, 0.5, "#ff1111", 3));
    this.audio.bodyHit();
    this.loop.triggerHitstop(3);
    this.camera.shake = Math.max(this.camera.shake, 0.6);
    if (p.hp <= 0) {
      p.hp = 0;
      this.dead = true;
      this.audio.death();
    }
  }
  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.update(dt);
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }
  updateExploration() {
    const range = 720;
    const tileRange = Math.ceil(range / TILE);
    const cx = Math.floor(this.pX / TILE);
    const cy = Math.floor(this.pY / TILE);
    this.visibleTiles.fill(false);
    for (let ty = cy - tileRange; ty <= cy + tileRange; ty++) {
      for (let tx = cx - tileRange; tx <= cx + tileRange; tx++) {
        if (tx < 0 || tx >= MAP_W || ty < 0 || ty >= MAP_H) continue;
        const dx = tx * TILE + TILE / 2 - this.pX;
        const dy = ty * TILE + TILE / 2 - this.pY;
        if (dx * dx + dy * dy > range * range) continue;
        if (lineOfSight(this.map, this.pX, this.pY, tx * TILE + TILE / 2, ty * TILE + TILE / 2)) {
          const idx = ty * MAP_W + tx;
          this.visibleTiles[idx] = true;
          this.exploredTiles[idx] = true;
        }
      }
    }
  }
  pickupContainer(container) {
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
  getNearbyContainer() {
    let closest = null;
    let bestD = 80 * 80;
    for (const c of this.containers) {
      if (c.opened) continue;
      const d = Math.hypot(c.x - this.pX, c.y - this.pY);
      if (d * d < bestD) {
        bestD = d * d;
        closest = c;
      }
    }
    return closest;
  }
  isOnActiveExit() {
    for (const e of this.map.exits) {
      if (!e.active) continue;
      const ex = e.tileX * TILE + TILE / 2;
      const ey = e.tileY * TILE + TILE / 2;
      if (Math.hypot(ex - this.pX, ey - this.pY) < 40) return true;
    }
    return false;
  }
};

// src/ts/render/Renderer.ts
var Renderer = class {
  constructor(ctx2, canvas2) {
    this.ctx = ctx2;
    this.canvas = canvas2;
    this.fogCanvas = null;
  }
  draw(world2) {
    const ctx2 = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const shakeX = world2.camera.shake > 0 ? (Math.random() * 2 - 1) * world2.camera.shake * 6 : 0;
    const shakeY = world2.camera.shake > 0 ? (Math.random() * 2 - 1) * world2.camera.shake * 6 : 0;
    const cx = world2.camera.x + shakeX;
    const cy = world2.camera.y + shakeY;
    ctx2.fillStyle = "#1a1d24";
    ctx2.fillRect(0, 0, W, H);
    ctx2.save();
    ctx2.beginPath();
    ctx2.rect(0, 0, W, H);
    ctx2.clip();
    ctx2.setTransform(1, 0, 0, 1, Math.round(W / 2 - cx), Math.round(H / 2 - cy));
    this.drawMapClipped(world2, cx, cy, W, H);
    this.drawExitsWorld(world2);
    this.drawContainersWorld(world2);
    this.drawEnemiesWorld(world2);
    this.drawBulletsWorld(world2);
    this.drawPlayerWorld(world2);
    this.drawParticlesWorld(world2);
    ctx2.setTransform(1, 0, 0, 1, 0, 0);
    ctx2.restore();
    ctx2.save();
    ctx2.beginPath();
    ctx2.rect(0, 0, W, H);
    ctx2.clip();
    ctx2.setTransform(1, 0, 0, 1, Math.round(W / 2 - cx), Math.round(H / 2 - cy));
    this.drawExitArrowsWorld(world2, cx, cy, W, H);
    ctx2.setTransform(1, 0, 0, 1, 0, 0);
    ctx2.restore();
  }
  drawMapClipped(world2, cx, cy, W, H) {
    const pre = world2.map.preRendered;
    if (!pre) return;
    const ctx2 = this.ctx;
    ctx2.drawImage(pre, 0, 0);
  }
  drawPlayerWorld(world2) {
    const ctx2 = this.ctx;
    const x = world2.pX, y = world2.pY;
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 5e-3);
    const haloR = 28 + pulse * 4;
    const halo = ctx2.createRadialGradient(x, y, 6, x, y, haloR);
    halo.addColorStop(0, "rgba(255,240,120,0.35)");
    halo.addColorStop(0.5, "rgba(255,220,60,0.12)");
    halo.addColorStop(1, "rgba(255,200,40,0)");
    ctx2.fillStyle = halo;
    ctx2.beginPath();
    ctx2.arc(x, y, haloR, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.fillStyle = "rgba(0,0,0,0.5)";
    ctx2.beginPath();
    ctx2.ellipse(x, y + 5, 16, 5, 0, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.save();
    ctx2.translate(x, y);
    ctx2.rotate(world2.pFacing);
    const wdef = WEAPONS[world2.player.weaponId];
    if (world2.firingThisFrame) {
      ctx2.fillStyle = "#ffcc33";
      ctx2.beginPath();
      ctx2.moveTo(wdef.muzzleLen + 6, 0);
      ctx2.lineTo(wdef.muzzleLen + 16, -7);
      ctx2.lineTo(wdef.muzzleLen + 16, 7);
      ctx2.closePath();
      ctx2.fill();
      ctx2.fillStyle = "#ffffff";
      ctx2.beginPath();
      ctx2.moveTo(wdef.muzzleLen + 2, 0);
      ctx2.lineTo(wdef.muzzleLen + 12, -4);
      ctx2.lineTo(wdef.muzzleLen + 12, 4);
      ctx2.closePath();
      ctx2.fill();
    }
    ctx2.fillStyle = "#666";
    ctx2.fillRect(6, -3, wdef.muzzleLen - 4, 6);
    ctx2.fillStyle = "#333";
    ctx2.fillRect(2, -4, 6, 8);
    ctx2.restore();
    ctx2.save();
    ctx2.translate(x, y);
    if (world2.player.armor > 0) {
      ctx2.strokeStyle = "rgba(59,130,246,0.7)";
      ctx2.lineWidth = 3;
      ctx2.beginPath();
      ctx2.arc(0, 0, 19, 0, Math.PI * 2);
      ctx2.stroke();
    }
    ctx2.strokeStyle = "#fbbf24";
    ctx2.lineWidth = 3;
    ctx2.beginPath();
    ctx2.arc(0, 0, 14, 0, Math.PI * 2);
    ctx2.stroke();
    ctx2.fillStyle = "#ffffff";
    ctx2.beginPath();
    ctx2.arc(0, 0, 10, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.strokeStyle = "#1a1a1a";
    ctx2.lineWidth = 2;
    ctx2.stroke();
    ctx2.fillStyle = "#1a1a1a";
    ctx2.beginPath();
    ctx2.arc(0, -1, 4, 0, Math.PI * 2);
    ctx2.fill();
    const bw = 36;
    const hpPct = Math.max(0, world2.player.hp / world2.player.maxHp);
    const armPct = world2.player.armorMax > 0 ? Math.max(0, world2.player.armor / world2.player.armorMax) : 0;
    ctx2.fillStyle = "rgba(0,0,0,0.75)";
    ctx2.fillRect(-bw / 2 - 1, -36, bw + 2, 6);
    ctx2.fillStyle = hpPct > 0.5 ? "#22c55e" : hpPct > 0.25 ? "#eab308" : "#ef4444";
    ctx2.fillRect(-bw / 2, -35, bw * hpPct, 4);
    if (armPct > 0) {
      ctx2.fillStyle = "rgba(0,0,0,0.75)";
      ctx2.fillRect(-bw / 2 - 1, -44, bw + 2, 5);
      ctx2.fillStyle = "#3b82f6";
      ctx2.fillRect(-bw / 2, -43, bw * armPct, 3);
    }
    ctx2.restore();
  }
  drawEnemiesWorld(world2) {
    const ctx2 = this.ctx;
    for (const e of world2.enemies) {
      if (!e.alive) continue;
      ctx2.fillStyle = "rgba(0,0,0,0.5)";
      ctx2.beginPath();
      ctx2.ellipse(e.x, e.y + 4, 14, 4, 0, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.save();
      ctx2.translate(e.x, e.y);
      ctx2.rotate(e.facing);
      const wdef = WEAPONS[e.def.weaponId];
      if (e.muzzleFlash > 0) {
        ctx2.fillStyle = "#ff6644";
        ctx2.beginPath();
        ctx2.moveTo(wdef.muzzleLen + 4, 0);
        ctx2.lineTo(wdef.muzzleLen + 14, -5);
        ctx2.lineTo(wdef.muzzleLen + 14, 5);
        ctx2.closePath();
        ctx2.fill();
      }
      ctx2.fillStyle = "#888";
      ctx2.fillRect(6, -2.5, wdef.muzzleLen - 3, 5);
      ctx2.restore();
      let ringColor;
      if (e.def.botKind === "rusher") ringColor = "#ef4444";
      else if (e.def.botKind === "rifleman") ringColor = "#22c55e";
      else ringColor = "#fbbf24";
      ctx2.save();
      ctx2.translate(e.x, e.y);
      ctx2.strokeStyle = ringColor;
      ctx2.lineWidth = 3;
      ctx2.beginPath();
      ctx2.arc(0, 0, 13, 0, Math.PI * 2);
      ctx2.stroke();
      ctx2.fillStyle = ringColor;
      ctx2.beginPath();
      ctx2.arc(0, 0, 10, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.fillStyle = "rgba(0,0,0,0.55)";
      ctx2.beginPath();
      ctx2.arc(0, -1, 4, 0, Math.PI * 2);
      ctx2.fill();
      const hpPct = e.hp / e.maxHp;
      ctx2.fillStyle = "rgba(0,0,0,0.75)";
      ctx2.fillRect(-18, -28, 36, 5);
      ctx2.fillStyle = hpPct > 0.5 ? "#22c55e" : hpPct > 0.25 ? "#eab308" : "#ef4444";
      ctx2.fillRect(-17, -27, 34 * hpPct, 3);
      if (e.state === "alert") {
        ctx2.fillStyle = "#fbbf24";
        ctx2.font = "bold 14px monospace";
        ctx2.textAlign = "center";
        ctx2.textBaseline = "middle";
        ctx2.fillText("?", 0, -30);
      } else if (e.state === "engage") {
        ctx2.fillStyle = "#ef4444";
        ctx2.font = "bold 16px monospace";
        ctx2.textAlign = "center";
        ctx2.textBaseline = "middle";
        ctx2.fillText("!", 0, -30);
      }
      ctx2.restore();
    }
  }
  drawBulletsWorld(world2) {
    const ctx2 = this.ctx;
    for (const b of world2.bullets) {
      ctx2.strokeStyle = b.fromPlayer ? "#fde047" : "#fca5a5";
      ctx2.lineWidth = 2;
      const nx = b.vx * 0.01, ny = b.vy * 0.01;
      ctx2.beginPath();
      ctx2.moveTo(b.x - nx, b.y - ny);
      ctx2.lineTo(b.x + nx, b.y + ny);
      ctx2.stroke();
    }
  }
  drawParticlesWorld(world2) {
    const ctx2 = this.ctx;
    for (const p of world2.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx2.globalAlpha = a;
      ctx2.fillStyle = p.color;
      ctx2.beginPath();
      ctx2.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx2.fill();
    }
    ctx2.globalAlpha = 1;
  }
  drawContainersWorld(world2) {
    const ctx2 = this.ctx;
    for (const c of world2.containers) {
      if (c.opened) continue;
      ctx2.save();
      ctx2.translate(c.x, c.y);
      if (c.kind === "crate") {
        ctx2.fillStyle = "#8b5a2b";
        ctx2.fillRect(-10, -10, 20, 20);
        ctx2.strokeStyle = "#5a3a1a";
        ctx2.lineWidth = 2;
        ctx2.strokeRect(-10, -10, 20, 20);
        ctx2.strokeStyle = "#3a2410";
        ctx2.beginPath();
        ctx2.moveTo(-10, 0);
        ctx2.lineTo(10, 0);
        ctx2.moveTo(0, -10);
        ctx2.lineTo(0, 10);
        ctx2.stroke();
      } else if (c.kind === "cabinet") {
        ctx2.fillStyle = "#4b5563";
        ctx2.fillRect(-8, -12, 16, 24);
        ctx2.strokeStyle = "#1f2937";
        ctx2.lineWidth = 2;
        ctx2.strokeRect(-8, -12, 16, 24);
        ctx2.fillStyle = "#fbbf24";
        ctx2.beginPath();
        ctx2.arc(0, 2, 2, 0, Math.PI * 2);
        ctx2.fill();
      } else {
        ctx2.fillStyle = "#6b2020";
        ctx2.beginPath();
        ctx2.ellipse(0, 2, 12, 8, 0, 0, Math.PI * 2);
        ctx2.fill();
        ctx2.fillStyle = "#3a1010";
        ctx2.beginPath();
        ctx2.ellipse(-2, -4, 5, 4, 0, 0, Math.PI * 2);
        ctx2.fill();
      }
      ctx2.restore();
    }
  }
  drawExitsWorld(world2) {
    const ctx2 = this.ctx;
    const t = performance.now() / 1e3;
    for (const e of world2.map.exits) {
      if (!e.active) continue;
      const x = e.tileX * TILE + TILE / 2;
      const y = e.tileY * TILE + TILE / 2;
      const pulse = 0.5 + 0.5 * Math.sin(t * 4);
      ctx2.save();
      ctx2.strokeStyle = `rgba(34,197,94,${0.5 + pulse * 0.5})`;
      ctx2.lineWidth = 3;
      ctx2.beginPath();
      ctx2.arc(x, y, 24 + pulse * 8, 0, Math.PI * 2);
      ctx2.stroke();
      ctx2.fillStyle = "#22c55e";
      ctx2.beginPath();
      ctx2.arc(x, y, 12, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.fillStyle = "#fff";
      ctx2.font = "bold 14px monospace";
      ctx2.textAlign = "center";
      ctx2.textBaseline = "middle";
      ctx2.fillText("\u2B06", x, y);
      ctx2.restore();
    }
  }
  drawExitArrowsWorld(world2, cx, cy, W, H) {
    const ctx2 = this.ctx;
    for (const e of world2.map.exits) {
      if (!e.active) continue;
      const ex = e.tileX * TILE + TILE / 2;
      const ey = e.tileY * TILE + TILE / 2;
      if (Math.abs(ex - cx) < W / 2 - 40 && Math.abs(ey - cy) < H / 2 - 40) continue;
      const ang = Math.atan2(ey - cy, ex - cx);
      const edge = Math.min(W / 2 - 50, H / 2 - 50);
      const ax = cx + Math.cos(ang) * edge;
      const ay = cy + Math.sin(ang) * edge;
      ctx2.save();
      ctx2.translate(ax, ay);
      ctx2.rotate(ang);
      ctx2.fillStyle = "#22c55e";
      ctx2.beginPath();
      ctx2.moveTo(14, 0);
      ctx2.lineTo(-8, -8);
      ctx2.lineTo(-8, 8);
      ctx2.closePath();
      ctx2.fill();
      ctx2.restore();
    }
  }
  drawFogOverlay(world2, cx, cy, W, H) {
    const ctx2 = this.ctx;
    if (!this.fogCanvas || this.fogCanvas.width !== W || this.fogCanvas.height !== H) {
      this.fogCanvas = document.createElement("canvas");
      this.fogCanvas.width = W;
      this.fogCanvas.height = H;
    }
    const fctx = this.fogCanvas.getContext("2d");
    fctx.save();
    fctx.setTransform(1, 0, 0, 1, 0, 0);
    fctx.clearRect(0, 0, W, H);
    fctx.restore();
    const tileCX = Math.floor(cx / TILE);
    const tileCY = Math.floor(cy / TILE);
    const tw = Math.ceil(W / TILE) + 2;
    const th = Math.ceil(H / TILE) + 2;
    fctx.fillStyle = "rgba(0,0,0,0.88)";
    for (let ty = tileCY; ty < tileCY + th; ty++) {
      for (let tx = tileCX; tx < tileCX + tw; tx++) {
        if (tx < 0 || tx >= MAP_W || ty < 0 || ty >= MAP_H) continue;
        if (!world2.exploredTiles[ty * MAP_W + tx]) {
          fctx.fillRect(tx * TILE - cx + W / 2, ty * TILE - cy + H / 2, TILE, TILE);
        }
      }
    }
    ctx2.drawImage(this.fogCanvas, 0, 0);
  }
  drawMinimap(world2, x, y, size) {
    const ctx2 = this.ctx;
    const worldW = MAP_W * TILE;
    const worldH = MAP_H * TILE;
    const scale = Math.min(size / worldW, size / worldH);
    const miniW = worldW * scale;
    const miniH = worldH * scale;
    const offX = x + (size - miniW) / 2;
    const offY = y + (size - miniH) / 2;
    ctx2.save();
    ctx2.fillStyle = "rgba(0,0,0,0.75)";
    ctx2.fillRect(x - 4, y - 4, size + 8, size + 8);
    ctx2.strokeStyle = "#4b5563";
    ctx2.lineWidth = 2;
    ctx2.strokeRect(x - 4, y - 4, size + 8, size + 8);
    ctx2.fillStyle = "#0f1420";
    ctx2.fillRect(offX, offY, miniW, miniH);
    for (let ty = 0; ty < MAP_H; ty++) {
      for (let tx = 0; tx < MAP_W; tx++) {
        const idx = ty * MAP_W + tx;
        if (!world2.exploredTiles[idx]) continue;
        ctx2.fillStyle = world2.map.tiles[idx] === 1 ? "#2a2f3a" : "#6e7a8a";
        ctx2.fillRect(offX + tx * TILE * scale, offY + ty * TILE * scale, TILE * scale + 0.5, TILE * scale + 0.5);
      }
    }
    for (const e of world2.map.exits) {
      if (!e.active) continue;
      ctx2.fillStyle = "#22c55e";
      ctx2.fillRect(offX + e.tileX * TILE * scale - 2, offY + e.tileY * TILE * scale - 2, 4, 4);
    }
    for (const e of world2.enemies) {
      if (!e.alive) continue;
      if (!world2.exploredTiles[Math.floor(e.y / TILE) * MAP_W + Math.floor(e.x / TILE)]) continue;
      let c;
      if (e.def.botKind === "rusher") c = "#ef4444";
      else if (e.def.botKind === "rifleman") c = "#22c55e";
      else c = "#fbbf24";
      ctx2.fillStyle = c;
      ctx2.beginPath();
      ctx2.arc(offX + e.x * scale, offY + e.y * scale, 2.5, 0, Math.PI * 2);
      ctx2.fill();
    }
    const px = offX + world2.pX * scale;
    const py = offY + world2.pY * scale;
    ctx2.fillStyle = "#ffffff";
    ctx2.beginPath();
    ctx2.arc(px, py, 3, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.strokeStyle = "#fbbf24";
    ctx2.lineWidth = 1.5;
    ctx2.beginPath();
    ctx2.arc(px, py, 5, 0, Math.PI * 2);
    ctx2.stroke();
    ctx2.strokeStyle = "#ffffff";
    ctx2.lineWidth = 2;
    ctx2.beginPath();
    ctx2.moveTo(px, py);
    ctx2.lineTo(px + Math.cos(world2.pFacing) * 10, py + Math.sin(world2.pFacing) * 10);
    ctx2.stroke();
    ctx2.restore();
  }
};

// src/ts/core/Storage.ts
var KEY = "tarkov-lite-v1";
var FIRST_RUN_KEY = "tarkov-lite-first-run";
function hasExistingSave() {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}
function markPlayed() {
  try {
    localStorage.setItem(FIRST_RUN_KEY, "1");
  } catch {
  }
}
var DEFAULT_LOADOUT = {
  weaponId: "pistol",
  armorIds: [],
  ammo: { ammo_9mm: 24 },
  medkitIds: ["medkit_basic"]
};
function loadWarehouse() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {
  }
  const fresh = {
    version: 1,
    cash: 0,
    items: [
      { itemId: "pistol", qty: 1, width: 2, height: 1 },
      { itemId: "ammo_9mm", qty: 60, width: 1, height: 1 },
      { itemId: "medkit_basic", qty: 1, width: 2, height: 1 }
    ],
    lastLoadout: DEFAULT_LOADOUT,
    safeBox: [
      { itemId: "ammo_9mm", qty: 30, width: 1, height: 1 }
    ]
  };
  saveWarehouse(fresh);
  return fresh;
}
function saveWarehouse(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
  }
}
function resetAllProgress() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(FIRST_RUN_KEY);
}

// src/ts/ui/UI.ts
function bar(ctx2, x, y, w, h, pct, color, label) {
  ctx2.fillStyle = "#000";
  ctx2.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx2.fillStyle = "#222";
  ctx2.fillRect(x, y, w, h);
  ctx2.fillStyle = color;
  ctx2.fillRect(x, y, w * Math.max(0, Math.min(1, pct)), h);
  if (label) {
    ctx2.fillStyle = "#fff";
    ctx2.font = "bold 12px monospace";
    ctx2.textAlign = "center";
    ctx2.textBaseline = "middle";
    ctx2.fillText(label, x + w / 2, y + h / 2);
  }
}
var HUD = class {
  drawInfiltrate(world2, remainingTime2, extracting, extractProgress2, interactHint) {
    const ctx2 = world2["__ctx"];
    if (!ctx2) return;
    const W = ctx2.canvas.width;
    const H = ctx2.canvas.height;
    const smallScreen = W < 900 || H < 650;
    const scale = smallScreen ? Math.min(W / 800, H / 600) : 1;
    const p = world2.player;
    const pad = smallScreen ? 12 : 20;
    const barW = smallScreen ? Math.min(200, W * 0.35) : 220;
    const barH = smallScreen ? 14 : 18;
    const fontBase = smallScreen ? 1 : 1;
    const hpY = H - (smallScreen ? 148 : 160);
    const armorY = H - (smallScreen ? 128 : 134);
    bar(ctx2, pad, hpY, barW, barH, p.hp / p.maxHp, "#ef4444", `${Math.round(p.hp)}/${p.maxHp}`);
    bar(ctx2, pad, armorY, barW, smallScreen ? 11 : 14, p.armor / Math.max(1, p.armorMax), "#3b82f6", p.armorMax > 0 ? `\u62A4\u7532 ${Math.round(p.armor)}/${p.armorMax}` : "\u65E0\u62A4\u7532");
    const wdef = WEAPONS[p.weaponId];
    const ammoStr = p.isReloading ? `\u6362\u5F39\u4E2D ${p.reloadTimer.toFixed(1)}s` : `${p.currentAmmo} / ${p.reserveAmmo}`;
    ctx2.fillStyle = "#e5e7eb";
    ctx2.font = `bold ${Math.round(18 * scale)}px monospace`;
    ctx2.textAlign = "left";
    ctx2.fillText(wdef.name, pad, H - (smallScreen ? 95 : 95));
    ctx2.font = `${Math.round(14 * scale)}px monospace`;
    ctx2.fillText(ammoStr, pad, H - (smallScreen ? 78 : 75));
    const weight = world2.playerInventory.getWeight();
    const speedMult = 1 - Math.min(0.35, weight / 30);
    ctx2.fillStyle = "#9ca3af";
    ctx2.font = `${Math.round(11 * scale)}px monospace`;
    ctx2.fillText(`\u8D1F\u91CD ${weight.toFixed(1)}kg  \u901F\u5EA6 ${Math.round(speedMult * 100)}%`, pad, H - (smallScreen ? 58 : 55));
    const mmMin = Math.floor(remainingTime2 / 60);
    const mmSec = Math.floor(remainingTime2 % 60);
    const timeStr = `${mmMin.toString().padStart(2, "0")}:${mmSec.toString().padStart(2, "0")}`;
    ctx2.fillStyle = remainingTime2 < 60 ? "#ef4444" : "#e5e7eb";
    ctx2.font = `bold ${Math.round(smallScreen ? 22 : 28)}px monospace`;
    ctx2.textAlign = "center";
    ctx2.fillText(timeStr, W / 2, H - (smallScreen ? 120 : 140));
    ctx2.fillStyle = "#9ca3af";
    ctx2.font = `${Math.round(smallScreen ? 11 : 13)}px monospace`;
    ctx2.fillText(`\u51FB\u6740 ${world2.sessionKills}  \u6218\u5229\u54C1 \xA5${world2.sessionLootValue}`, W / 2, H - (smallScreen ? 98 : 110));
    if (extracting) {
      const barW2 = smallScreen ? Math.min(260, W * 0.6) : 300;
      const barH2 = smallScreen ? 20 : 24;
      const bx = W / 2 - barW2 / 2, by = H / 2 - barH2 / 2 + 40;
      ctx2.fillStyle = "rgba(0,0,0,0.8)";
      ctx2.fillRect(bx - 10, by - 20, barW2 + 20, barH2 + 40);
      ctx2.strokeStyle = "#22c55e";
      ctx2.lineWidth = 2;
      ctx2.strokeRect(bx - 10, by - 20, barW2 + 20, barH2 + 40);
      bar(ctx2, bx, by, barW2, barH2, extractProgress2, "#22c55e", `\u64A4\u79BB\u4E2D ${(extractProgress2 * 5).toFixed(1)}s`);
    }
    if (interactHint) {
      ctx2.fillStyle = "rgba(0,0,0,0.7)";
      const hintW = smallScreen ? Math.min(280, W * 0.7) : 300;
      ctx2.fillRect(W / 2 - hintW / 2, H / 2 - 80, hintW, 30);
      ctx2.fillStyle = "#fbbf24";
      ctx2.font = `bold ${Math.round(smallScreen ? 12 : 14)}px monospace`;
      ctx2.textAlign = "center";
      ctx2.fillText(interactHint, W / 2, H / 2 - 62);
    }
  }
};
var PrepareUI = class {
  constructor(audio2) {
    this.audio = audio2;
    this.itemRows = [];
    this.enterBtn = { x: 0, y: 0, w: 0, h: 0, hover: false };
    this.menuBtn = { x: 0, y: 0, w: 0, h: 0, hover: false };
    this.warehouse = loadWarehouse();
  }
  getWarehouse() {
    return this.warehouse;
  }
  draw(ctx2, W, H, loadout, mx = 0, my = 0) {
    this.itemRows = [];
    const smallScreen = W < 960 || H < 600;
    const grad = smallScreen ? "#0f1115" : "#0f1115";
    ctx2.fillStyle = grad;
    ctx2.fillRect(0, 0, W, H);
    ctx2.fillStyle = "#fbbf24";
    ctx2.font = smallScreen ? "bold 26px monospace" : "bold 36px monospace";
    ctx2.textAlign = "center";
    ctx2.textBaseline = "top";
    ctx2.fillText("\u51C6\u5907\u914D\u88C5 \xB7 \u4ED3\u5E93", W / 2, smallScreen ? 30 : 60);
    ctx2.fillStyle = "#9ca3af";
    ctx2.font = smallScreen ? "11px monospace" : "14px monospace";
    if (smallScreen) {
      ctx2.fillText(`\u70B9\u51FB\u4ED3\u5E93\u7269\u54C1\u9009\u88C5\u5907  |  \u70B9\u51FB\u53F3\u4E0B\u6309\u94AE\u7A81\u5165  |  \xA5${this.warehouse.cash}`, W / 2, 60);
    } else {
      ctx2.fillText(`\u6309 [\u6570\u5B57\u952E] \u9009\u88C5\u5907  |  \u6309 [ENTER] \u7A81\u5165  |  \u5F53\u524D\u8D44\u91D1 \xA5${this.warehouse.cash}`, W / 2, 90);
    }
    const colW = smallScreen ? Math.min(W - 32, 320) : 420;
    const colX = smallScreen ? 16 : 40;
    const col2X = W - colW - (smallScreen ? 16 : 40);
    const startY = smallScreen ? 90 : 140;
    const rowH = smallScreen ? 28 : 32;
    ctx2.textAlign = "left";
    ctx2.fillStyle = "#e5e7eb";
    ctx2.font = smallScreen ? "bold 15px monospace" : "bold 18px monospace";
    ctx2.fillText("\u4ED3\u5E93\u7269\u54C1", colX, startY);
    ctx2.font = smallScreen ? "12px monospace" : "14px monospace";
    let y = startY + 24;
    let idx = 1;
    const rowY0 = y;
    for (const item of this.warehouse.items) {
      const def = ALL_ITEMS[item.itemId];
      if (!def) continue;
      const rowH2 = smallScreen ? 26 : 26;
      ctx2.fillStyle = "#222";
      ctx2.fillRect(colX, y - 16, colW, rowH2);
      const hoverRow = mx >= colX && mx <= colX + colW && my >= y - 16 && my <= y + 10;
      if (hoverRow) {
        ctx2.fillStyle = "rgba(251, 191, 36, 0.15)";
        ctx2.fillRect(colX, y - 16, colW, rowH2);
        ctx2.strokeStyle = "#fbbf24";
        ctx2.lineWidth = 1;
        ctx2.strokeRect(colX + 0.5, y - 15.5, colW - 1, rowH2 - 1);
      }
      ctx2.fillStyle = def.rarity === "legendary" ? "#f59e0b" : def.rarity === "epic" ? "#a855f7" : def.rarity === "rare" ? "#3b82f6" : "#9ca3af";
      ctx2.font = smallScreen ? "12px monospace" : "13px monospace";
      ctx2.fillText(`[${idx}] ${def.icon} ${def.name} \xD7 ${item.qty}`, colX + 10, y + 3);
      ctx2.fillStyle = "#9ca3af";
      ctx2.textAlign = "right";
      ctx2.fillText(`\xA5${def.value}`, colX + colW - 8, y + 3);
      ctx2.textAlign = "left";
      this.itemRows.push({ itemId: item.itemId, x: colX, y: y - 16, w: colW, h: rowH2 });
      y += rowH;
      idx++;
    }
    ctx2.fillStyle = "#e5e7eb";
    ctx2.font = smallScreen ? "bold 15px monospace" : "bold 18px monospace";
    ctx2.fillText("\u5F53\u524D\u914D\u88C5", col2X, startY);
    ctx2.font = smallScreen ? "12px monospace" : "14px monospace";
    const wdef = WEAPONS[loadout.weaponId];
    const loadRowH = smallScreen ? 28 : 30;
    let ly = startY + 24;
    ctx2.fillStyle = "#222";
    ctx2.fillRect(col2X, ly, colW, loadRowH);
    ctx2.fillStyle = "#fde047";
    ctx2.fillText(`\u6B66\u5668: ${wdef.name}  \u5F39\u5323 ${wdef.magSize}  \u5907\u5F39 ${loadout.ammo[wdef.ammoType] ?? 0}`, col2X + 8, ly + 19);
    ly += loadRowH + 4;
    if (loadout.armorIds.length > 0) {
      for (const aid of loadout.armorIds) {
        const def = ALL_ITEMS[aid];
        if (!def) continue;
        ctx2.fillStyle = "#222";
        ctx2.fillRect(col2X, ly, colW, loadRowH);
        ctx2.fillStyle = "#60a5fa";
        ctx2.fillText(`\u62A4\u7532: ${def.name}`, col2X + 8, ly + 19);
        ly += loadRowH + 4;
      }
    } else {
      ctx2.fillStyle = "#6b7280";
      ctx2.fillText("\u62A4\u7532: \u65E0", col2X + 8, ly + 19);
      ly += loadRowH + 4;
    }
    if (loadout.medkitIds.length > 0) {
      ctx2.fillStyle = "#222";
      ctx2.fillRect(col2X, ly, colW, loadRowH);
      ctx2.fillStyle = "#f87171";
      ctx2.fillText(`\u533B\u7597: ${loadout.medkitIds.map((id) => ALL_ITEMS[id]?.name).join(", ")}`, col2X + 8, ly + 19);
      ly += loadRowH + 4;
    }
    const btnW = smallScreen ? Math.min(220, colW) : 200;
    const btnH = smallScreen ? 50 : 54;
    const btnX = col2X;
    const btnY = Math.min(H - btnH - 20, ly + 24);
    this.enterBtn = { x: btnX, y: btnY, w: btnW, h: btnH, hover: mx >= btnX && mx <= btnX + btnW && my >= btnY && my <= btnY + btnH };
    ctx2.fillStyle = this.enterBtn.hover ? "#fbbf24" : "#22c55e";
    ctx2.fillRect(btnX, btnY, btnW, btnH);
    ctx2.strokeStyle = this.enterBtn.hover ? "#fde047" : "#4ade80";
    ctx2.lineWidth = 2;
    ctx2.strokeRect(btnX + 0.5, btnY + 0.5, btnW - 1, btnH - 1);
    ctx2.fillStyle = this.enterBtn.hover ? "#0a0a0a" : "#ffffff";
    ctx2.font = `bold ${smallScreen ? 18 : 20}px monospace`;
    ctx2.textAlign = "center";
    ctx2.textBaseline = "middle";
    ctx2.fillText("\u25B6 \u7A81\u5165\u6218\u573A", btnX + btnW / 2, btnY + btnH / 2);
    if (smallScreen) {
      const mbW = 100, mbH = 38;
      const mbX = colX;
      const mbY = H - mbH - 16;
      this.menuBtn = { x: mbX, y: mbY, w: mbW, h: mbH, hover: mx >= mbX && mx <= mbX + mbW && my >= mbY && my <= mbY + mbH };
      ctx2.fillStyle = this.menuBtn.hover ? "#6b7280" : "#374151";
      ctx2.fillRect(mbX, mbY, mbW, mbH);
      ctx2.strokeStyle = "#6b7280";
      ctx2.lineWidth = 1;
      ctx2.strokeRect(mbX + 0.5, mbY + 0.5, mbW - 1, mbH - 1);
      ctx2.fillStyle = "#e5e7eb";
      ctx2.font = "bold 14px monospace";
      ctx2.textAlign = "center";
      ctx2.textBaseline = "middle";
      ctx2.fillText("\u2190 \u4E3B\u83DC\u5355", mbX + mbW / 2, mbY + mbH / 2);
    }
    ctx2.fillStyle = "#374151";
    ctx2.font = "12px monospace";
    ctx2.textAlign = "left";
    ctx2.textBaseline = "bottom";
    ctx2.fillText("\u63D0\u793A: \u6B66\u5668\u53EA\u80FD\u9009\u4E00\u628A\uFF0C\u62A4\u7532\u53EF\u53E0\u52A0\uFF0C\u533B\u7597\u5305\u591A\u9009\u3002", colX, H - 6);
  }
  handleClick(loadout, mx, my) {
    if (this.enterBtn.hover && mx >= this.enterBtn.x && mx <= this.enterBtn.x + this.enterBtn.w && my >= this.enterBtn.y && my <= this.enterBtn.y + this.enterBtn.h) {
      return "enter";
    }
    if (this.menuBtn.w > 0 && mx >= this.menuBtn.x && mx <= this.menuBtn.x + this.menuBtn.w && my >= this.menuBtn.y && my <= this.menuBtn.y + this.menuBtn.h) {
      return "menu";
    }
    for (const row of this.itemRows) {
      if (mx >= row.x && mx <= row.x + row.w && my >= row.y && my <= row.y + row.h) {
        this.selectLoadout(loadout, row.itemId);
        return null;
      }
    }
    return null;
  }
  selectLoadout(loadout, keyOrId) {
    const num = parseInt(keyOrId, 10);
    let itemId = null;
    if (!isNaN(num) && num >= 1) {
      let idx = 0;
      for (const item of this.warehouse.items) {
        const def2 = ALL_ITEMS[item.itemId];
        if (!def2) continue;
        idx++;
        if (idx === num) {
          itemId = item.itemId;
          break;
        }
      }
    } else if (ALL_ITEMS[keyOrId]) {
      itemId = keyOrId;
    }
    if (!itemId) return loadout;
    const def = ALL_ITEMS[itemId];
    if (!def) return loadout;
    if (def.kind === "weapon") {
      loadout.weaponId = itemId;
    } else if (def.kind === "armor") {
      if (!loadout.armorIds.includes(itemId)) {
        loadout.armorIds.push(itemId);
      } else {
        loadout.armorIds = loadout.armorIds.filter((x) => x !== itemId);
      }
    } else if (def.kind === "ammo") {
      const need = 30;
      loadout.ammo[def.ammoType] = (loadout.ammo[def.ammoType] || 0) + need;
    } else if (def.kind === "medkit") {
      loadout.medkitIds.push(itemId);
    }
    this.audio.pickup();
    return loadout;
  }
  consumeForSession(loadout) {
    for (const [ammoType, qty] of Object.entries(loadout.ammo)) {
      const id = Object.keys(ALL_ITEMS).find((k) => {
        const d = ALL_ITEMS[k];
        return d.kind === "ammo" && d.ammoType === ammoType;
      });
      if (id) this.consume(id, qty);
    }
    for (const aid of loadout.armorIds) this.consume(aid, 1);
    for (const mid of loadout.medkitIds) this.consume(mid, 1);
    this.save();
  }
  consume(itemId, qty) {
    const entry = this.warehouse.items.find((x) => x.itemId === itemId);
    if (!entry) return;
    entry.qty -= qty;
    if (entry.qty <= 0) this.warehouse.items = this.warehouse.items.filter((x) => x !== entry);
  }
  save() {
    saveWarehouse(this.warehouse);
  }
  applyResult(success, kept, lost, lootValue) {
    if (success) {
      for (const e of kept) {
        this.addToWarehouse(e.itemId, e.qty);
      }
      this.warehouse.cash += lootValue;
    } else {
      for (const e of kept) this.addToWarehouse(e.itemId, e.qty);
    }
    this.save();
  }
  addToWarehouse(itemId, qty) {
    const existing = this.warehouse.items.find((x) => x.itemId === itemId);
    if (existing) existing.qty += qty;
    else {
      const def = ALL_ITEMS[itemId];
      this.warehouse.items.push({ itemId, qty, width: def.width, height: def.height });
    }
  }
};
var ResultUI = class {
  constructor() {
    this.backBtn = { x: 0, y: 0, w: 0, h: 0 };
  }
  draw(ctx2, W, H, success, lootValue, kills, survivedTime, keptItems, lostItems, mx = 0, my = 0) {
    const smallScreen = W < 960 || H < 600;
    ctx2.fillStyle = "rgba(0,0,0,0.92)";
    ctx2.fillRect(0, 0, W, H);
    const titleY = smallScreen ? 70 : 120;
    const titleSize = smallScreen ? 32 : 48;
    ctx2.fillStyle = success ? "#22c55e" : "#ef4444";
    ctx2.font = `bold ${titleSize}px monospace`;
    ctx2.textAlign = "center";
    ctx2.fillText(success ? "\u64A4\u79BB\u6210\u529F" : "\u884C\u52A8\u5931\u8D25", W / 2, titleY);
    const statY = titleY + (smallScreen ? 30 : 50);
    ctx2.fillStyle = "#e5e7eb";
    ctx2.font = smallScreen ? "13px monospace" : "18px monospace";
    ctx2.fillText(`\u5B58\u6D3B ${Math.floor(survivedTime)}s  \u51FB\u6740 ${kills}  \u6218\u5229\u54C1 \xA5${lootValue}`, W / 2, statY);
    const listStartY = statY + (smallScreen ? 28 : 60);
    const rowH = smallScreen ? 18 : 22;
    if (smallScreen) {
      ctx2.textAlign = "left";
      ctx2.fillStyle = "#22c55e";
      ctx2.font = "bold 14px monospace";
      ctx2.fillText("\u4FDD\u7559\u7684:", 16, listStartY);
      ctx2.font = "12px monospace";
      let y = listStartY + 16;
      for (const e of keptItems) {
        const def = ALL_ITEMS[e.itemId];
        if (!def) continue;
        ctx2.fillStyle = "#9ca3af";
        ctx2.fillText(`  ${def.icon} ${def.name} \xD7 ${e.qty}  \xA5${def.value * e.qty}`, 20, y);
        y += rowH;
      }
      if (lostItems.length > 0) {
        ctx2.fillStyle = "#ef4444";
        ctx2.font = "bold 14px monospace";
        ctx2.fillText("\u4E22\u5931\u7684:", 16, y + 8);
        y += 22;
        ctx2.font = "12px monospace";
        for (const e of lostItems) {
          const def = ALL_ITEMS[e.itemId];
          if (!def) continue;
          ctx2.fillStyle = "#9ca3af";
          ctx2.fillText(`  ${def.icon} ${def.name} \xD7 ${e.qty}`, 20, y);
          y += rowH;
        }
      }
    } else {
      ctx2.textAlign = "left";
      ctx2.fillStyle = "#22c55e";
      ctx2.font = "bold 18px monospace";
      ctx2.fillText("\u4FDD\u7559/\u5E26\u56DE\u7684\u7269\u54C1:", 60, listStartY);
      ctx2.font = "14px monospace";
      let y = listStartY + 30;
      for (const e of keptItems) {
        const def = ALL_ITEMS[e.itemId];
        if (!def) continue;
        ctx2.fillStyle = "#9ca3af";
        ctx2.fillText(`  ${def.icon} ${def.name} \xD7 ${e.qty}  (\xA5${def.value * e.qty})`, 70, y);
        y += rowH;
      }
      if (lostItems.length > 0) {
        ctx2.fillStyle = "#ef4444";
        ctx2.font = "bold 18px monospace";
        ctx2.fillText("\u4E22\u5931\u7684\u7269\u54C1:", W / 2 + 60, listStartY);
        ctx2.font = "14px monospace";
        y = listStartY + 30;
        for (const e of lostItems) {
          const def = ALL_ITEMS[e.itemId];
          if (!def) continue;
          ctx2.fillStyle = "#9ca3af";
          ctx2.fillText(`  ${def.icon} ${def.name} \xD7 ${e.qty}`, W / 2 + 70, y);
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
    ctx2.fillStyle = hover ? "#fbbf24" : "#1f2937";
    ctx2.fillRect(btnX, btnY, btnW, btnH);
    ctx2.strokeStyle = hover ? "#fde047" : "#4b5563";
    ctx2.lineWidth = 2;
    ctx2.strokeRect(btnX + 0.5, btnY + 0.5, btnW - 1, btnH - 1);
    ctx2.fillStyle = hover ? "#0a0a0a" : "#fbbf24";
    ctx2.font = `bold ${smallScreen ? 18 : 20}px monospace`;
    ctx2.textAlign = "center";
    ctx2.textBaseline = "middle";
    ctx2.fillText("\u2190 \u8FD4\u56DE\u4E3B\u83DC\u5355", btnX + btnW / 2, btnY + btnH / 2);
    ctx2.fillStyle = "#6b7280";
    ctx2.font = smallScreen ? "10px monospace" : "12px monospace";
    ctx2.textBaseline = "top";
    ctx2.fillText("(\u6216\u6309 [ENTER])", W / 2, btnY + btnH + (smallScreen ? 4 : 8));
  }
  handleClick(mx, my) {
    if (mx >= this.backBtn.x && mx <= this.backBtn.x + this.backBtn.w && my >= this.backBtn.y && my <= this.backBtn.y + this.backBtn.h) {
      return "menu";
    }
    return null;
  }
};
var InventoryPanel = class {
  constructor() {
    this.hoveredEntry = null;
    this.panelRect = { x: 0, y: 0, w: 0, h: 0 };
    this.gridRect = { x: 0, y: 0, cell: 0 };
    this.actions = null;
    this.cellSize = 64;
    this.padding = 8;
    this.closeBtn = { x: 0, y: 0, w: 0, h: 0 };
  }
  draw(ctx2, W, H, world2, mouseX, mouseY, actions) {
    this.actions = actions;
    const inv = world2.playerInventory;
    const p = world2.player;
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
    ctx2.fillStyle = "rgba(0,0,0,0.78)";
    ctx2.fillRect(0, 0, W, H);
    ctx2.fillStyle = "#1a1d24";
    ctx2.fillRect(bx, by, bw, bh);
    ctx2.strokeStyle = "#fbbf24";
    ctx2.lineWidth = 3;
    ctx2.strokeRect(bx + 1.5, by + 1.5, bw - 3, bh - 3);
    ctx2.fillStyle = "#fbbf24";
    ctx2.font = "bold 22px monospace";
    ctx2.textAlign = "center";
    ctx2.textBaseline = "top";
    ctx2.fillText("\u80CC\u5305", W / 2, by + 14);
    const closeSize = 40;
    this.closeBtn = { x: bx + bw - closeSize - 14, y: by + 12, w: closeSize, h: closeSize };
    const closeHover = mouseX >= this.closeBtn.x && mouseX <= this.closeBtn.x + this.closeBtn.w && mouseY >= this.closeBtn.y && mouseY <= this.closeBtn.y + this.closeBtn.h;
    ctx2.fillStyle = closeHover ? "#ef4444" : "#374151";
    ctx2.fillRect(this.closeBtn.x, this.closeBtn.y, this.closeBtn.w, this.closeBtn.h);
    ctx2.strokeStyle = closeHover ? "#fde047" : "#6b7280";
    ctx2.lineWidth = 2;
    ctx2.strokeRect(this.closeBtn.x + 0.5, this.closeBtn.y + 0.5, this.closeBtn.w - 1, this.closeBtn.h - 1);
    ctx2.fillStyle = closeHover ? "#ffffff" : "#e5e7eb";
    ctx2.font = "bold 24px monospace";
    ctx2.textAlign = "center";
    ctx2.textBaseline = "middle";
    ctx2.fillText("\u2715", this.closeBtn.x + this.closeBtn.w / 2, this.closeBtn.y + this.closeBtn.h / 2);
    this.drawEquipped(ctx2, bx + 20, by + 60, p, wdef, inv);
    const gridX = bx + 20 + equipPanelW + 20;
    const gridY = by + 60;
    this.drawGrid(ctx2, gridX, gridY, inv, p, mouseX, mouseY);
    this.drawFooter(ctx2, bx, by, bw, bh, world2, wdef);
  }
  drawEquipped(ctx2, x, y, p, wdef, inv) {
    const panelW = 320;
    const armorId = p.currentArmorId;
    const armorDef = armorId ? ARMORS[armorId] : null;
    ctx2.fillStyle = "#242830";
    ctx2.fillRect(x, y, panelW, 240);
    ctx2.strokeStyle = "#3b4252";
    ctx2.lineWidth = 2;
    ctx2.strokeRect(x + 1, y + 1, panelW - 2, 238);
    ctx2.fillStyle = "#e5e7eb";
    ctx2.font = "bold 16px monospace";
    ctx2.textAlign = "left";
    ctx2.textBaseline = "top";
    ctx2.fillText("\u5F53\u524D\u88C5\u5907", x + 12, y + 10);
    ctx2.fillStyle = "#9ca3af";
    ctx2.font = "bold 13px monospace";
    ctx2.fillText("\u6B66\u5668", x + 12, y + 44);
    ctx2.fillStyle = "#0b0d12";
    ctx2.fillRect(x + 12, y + 62, 90, 60);
    ctx2.strokeStyle = "#fbbf24";
    ctx2.lineWidth = 2;
    ctx2.strokeRect(x + 12, y + 62, 90, 60);
    ctx2.fillStyle = wdef.color;
    ctx2.font = "28px monospace";
    ctx2.textAlign = "center";
    ctx2.textBaseline = "middle";
    ctx2.fillText(wdef.icon, x + 57, y + 92);
    ctx2.fillStyle = "#fbbf24";
    ctx2.font = "bold 15px monospace";
    ctx2.textAlign = "left";
    ctx2.textBaseline = "top";
    ctx2.fillText(wdef.name, x + 112, y + 62);
    ctx2.fillStyle = "#9ca3af";
    ctx2.font = "12px monospace";
    ctx2.fillText(`\u5F39\u836F ${wdef.magSize}/${wdef.magSize}  \u4F24\u5BB3 ${wdef.damage}`, x + 112, y + 84);
    ctx2.fillText(`\u5C04\u901F ${wdef.rpm} RPM  \u6362\u5F39 ${wdef.reloadTime}s`, x + 112, y + 102);
    const curStr = `\u5F39\u5323 ${p.currentAmmo}  \u5907\u5F39 ${p.reserveAmmo}  |  \u7C7B\u578B ${p.ammoType}`;
    ctx2.fillStyle = p.reserveAmmo === 0 && p.currentAmmo === 0 ? "#ef4444" : "#22c55e";
    ctx2.font = "bold 12px monospace";
    ctx2.fillText(curStr, x + 112, y + 122);
    ctx2.fillStyle = "#9ca3af";
    ctx2.font = "bold 13px monospace";
    ctx2.fillText("\u62A4\u7532", x + 12, y + 138);
    if (armorDef) {
      ctx2.fillStyle = "#0b0d12";
      ctx2.fillRect(x + 12, y + 154, 90, 60);
      ctx2.strokeStyle = "#3b82f6";
      ctx2.lineWidth = 2;
      ctx2.strokeRect(x + 12, y + 154, 90, 60);
      ctx2.fillStyle = RARITY_COLORS[armorDef.rarity];
      ctx2.font = "28px monospace";
      ctx2.textAlign = "center";
      ctx2.textBaseline = "middle";
      ctx2.fillText(armorDef.icon, x + 57, y + 184);
      ctx2.fillStyle = "#3b82f6";
      ctx2.font = "bold 15px monospace";
      ctx2.textAlign = "left";
      ctx2.textBaseline = "top";
      ctx2.fillText(armorDef.name, x + 112, y + 156);
      ctx2.fillStyle = "#9ca3af";
      ctx2.font = "12px monospace";
      ctx2.fillText(`\u8010\u4E45 ${armorDef.durability}  \u8EAB\u4F53\u51CF\u4F24 ${Math.round(armorDef.bodyReduction * 100)}%`, x + 112, y + 180);
      ctx2.fillText(`\u5934\u90E8\u51CF\u4F24 ${Math.round(armorDef.headReduction * 100)}%  \u91CD\u91CF ${armorDef.weight}kg`, x + 112, y + 198);
    } else {
      ctx2.fillStyle = "#1a1d24";
      ctx2.fillRect(x + 12, y + 154, 90, 60);
      ctx2.strokeStyle = "#2a2f3a";
      ctx2.lineWidth = 2;
      ctx2.setLineDash([4, 3]);
      ctx2.strokeRect(x + 12, y + 154, 90, 60);
      ctx2.setLineDash([]);
      ctx2.fillStyle = "#6b7280";
      ctx2.font = "bold 12px monospace";
      ctx2.textAlign = "center";
      ctx2.textBaseline = "middle";
      ctx2.fillText("\u65E0\u62A4\u7532", x + 57, y + 184);
    }
    ctx2.fillStyle = "#9ca3af";
    ctx2.font = "bold 13px monospace";
    ctx2.textAlign = "left";
    ctx2.textBaseline = "top";
    ctx2.fillText("\u72B6\u6001", x + 12, y + 218);
    bar(ctx2, x + 12, y + 232, 145, 10, p.hp / p.maxHp, "#ef4444", `${Math.round(p.hp)}`);
    bar(ctx2, x + 169, y + 232, 138, 10, p.armorMax > 0 ? p.armor / p.armorMax : 0, "#3b82f6", p.armorMax > 0 ? `${Math.round(p.armor)}` : "\u65E0\u7532");
  }
  drawGrid(ctx2, x, y, inv, p, mx, my) {
    const cell = this.cellSize;
    this.gridRect = { x, y, cell };
    ctx2.fillStyle = "#242830";
    ctx2.fillRect(x - this.padding, y - this.padding, inv.w * cell + this.padding * 2, inv.h * cell + this.padding * 2);
    ctx2.strokeStyle = "#3b4252";
    ctx2.lineWidth = 2;
    ctx2.strokeRect(x - this.padding + 1, y - this.padding + 1, inv.w * cell + this.padding * 2 - 2, inv.h * cell + this.padding * 2 - 2);
    for (let gy = 0; gy < inv.h; gy++) {
      for (let gx = 0; gx < inv.w; gx++) {
        ctx2.fillStyle = "#1a1d24";
        ctx2.fillRect(x + gx * cell + 1, y + gy * cell + 1, cell - 2, cell - 2);
        ctx2.strokeStyle = "#2a2f3a";
        ctx2.lineWidth = 1;
        ctx2.strokeRect(x + gx * cell + 1.5, y + gy * cell + 1.5, cell - 3, cell - 3);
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
      let fillBg = "#2a2f3a";
      let borderColor = RARITY_COLORS[def.rarity];
      if (isHover) {
        fillBg = "#3b4252";
        borderColor = "#fbbf24";
      }
      ctx2.fillStyle = fillBg;
      ctx2.fillRect(ex, ey, ew, eh);
      ctx2.strokeStyle = borderColor;
      ctx2.lineWidth = isHover ? 2.5 : 2;
      ctx2.strokeRect(ex + 1, ey + 1, ew - 2, eh - 2);
      ctx2.fillStyle = RARITY_COLORS[def.rarity];
      ctx2.font = `${Math.min(28, Math.floor(ew / Math.max(def.width, 2)))}px monospace`;
      ctx2.textAlign = "center";
      ctx2.textBaseline = "middle";
      ctx2.fillText(def.icon, ex + ew / 2, ey + eh / 2 - (def.kind === "ammo" && ew > cell ? 0 : 4));
      if (e.qty > 1 || def.kind === "ammo" || def.kind === "medkit") {
        ctx2.fillStyle = "#fbbf24";
        ctx2.font = "bold 12px monospace";
        ctx2.textAlign = "right";
        ctx2.textBaseline = "bottom";
        ctx2.fillText(`${e.qty}`, ex + ew - 4, ey + eh - 2);
      }
    }
  }
  drawFooter(ctx2, bx, by, bw, bh, world2, wdef) {
    const y = by + bh - 60;
    ctx2.fillStyle = "#11151c";
    ctx2.fillRect(bx + 10, y, bw - 20, 50);
    ctx2.strokeStyle = "#2a2f3a";
    ctx2.lineWidth = 1;
    ctx2.strokeRect(bx + 10.5, y + 0.5, bw - 21, 49);
    ctx2.fillStyle = "#9ca3af";
    ctx2.font = "12px monospace";
    ctx2.textAlign = "left";
    ctx2.textBaseline = "middle";
    const totalWeight = world2.playerInventory.getWeight();
    const hint = [
      `\u8D1F\u91CD ${totalWeight.toFixed(1)}kg`,
      `  |  \u9F20\u6807\u70B9\u51FB\u6B66\u5668 \u2192 \u5207\u6362`,
      `  |  \u9F20\u6807\u70B9\u51FB\u533B\u7597\u5305 \u2192 \u4F7F\u7528`,
      `  |  [R] \u6362\u5F39  [TAB] \u5173\u95ED`
    ].join("");
    ctx2.fillText(hint, bx + 22, y + 18);
    if (this.hoveredEntry) {
      const def = ALL_ITEMS[this.hoveredEntry.itemId];
      if (def) {
        ctx2.fillStyle = RARITY_COLORS[def.rarity];
        ctx2.font = "bold 13px monospace";
        ctx2.fillText(`${def.icon} ${def.name}`, bx + 22, y + 37);
        ctx2.fillStyle = "#6b7280";
        ctx2.font = "11px monospace";
        const kindName = { weapon: "\u6B66\u5668", armor: "\u62A4\u7532", ammo: "\u5F39\u836F", medkit: "\u533B\u7597" }[def.kind];
        ctx2.fillText(`  ${kindName}`, bx + 22 + ctx2.measureText(`${def.icon} ${def.name}`).width + 4, y + 37);
        const e = this.hoveredEntry;
        let action = "";
        if (def.kind === "weapon") {
          action = "\u70B9\u51FB\u5207\u6362\u88C5\u5907";
        } else if (def.kind === "armor") {
          action = e.itemId === world2.player.currentArmorId ? "(\u5DF2\u88C5\u5907)" : "\u70B9\u51FB\u7A7F\u4E0A";
        } else if (def.kind === "medkit") {
          action = world2.player.hp < world2.player.maxHp ? `\u70B9\u51FB\u6CBB\u7597 +${def.healAmount}` : "(\u6EE1\u8840)";
        }
        if (action) {
          ctx2.fillStyle = "#22c55e";
          ctx2.font = "bold 11px monospace";
          ctx2.fillText(action, bx + 220, y + 37);
        }
      }
    }
  }
  handleClick(world2, mx, my) {
    if (mx >= this.closeBtn.x && mx <= this.closeBtn.x + this.closeBtn.w && my >= this.closeBtn.y && my <= this.closeBtn.y + this.closeBtn.h) {
      return "close";
    }
    const inv = world2.playerInventory;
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
        if (def.kind === "weapon" && this.actions) {
          this.actions.onSwitchWeapon(e.itemId);
          return "item";
        } else if (def.kind === "armor" && this.actions) {
          this.actions.onSwitchArmor(e.itemId);
          return "item";
        } else if (def.kind === "medkit" && this.actions) {
          this.actions.onUseMedkit();
          return "item";
        }
      }
    }
    return null;
  }
};
var MainMenu = class {
  constructor(audio2) {
    this.audio = audio2;
    this.buttons = [];
    this.showResetConfirm = false;
    this.confirmButtons = [];
    this.animTime = 0;
  }
  draw(ctx2, W, H, mx, my) {
    this.animTime += 1 / 60;
    this.updateButtons(W, H, mx, my);
    const grad = ctx2.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7);
    grad.addColorStop(0, "#1a1d24");
    grad.addColorStop(1, "#0a0a0a");
    ctx2.fillStyle = grad;
    ctx2.fillRect(0, 0, W, H);
    const t = this.animTime;
    ctx2.save();
    ctx2.globalAlpha = 0.15;
    for (let i = 0; i < 40; i++) {
      const px = (i * 137.5 + t * 20) % W;
      const py = (i * 73.3 + t * 15) % H;
      ctx2.fillStyle = "#fbbf24";
      ctx2.fillRect(px, py, 2, 2);
    }
    ctx2.restore();
    ctx2.fillStyle = "#fbbf24";
    ctx2.font = "bold 56px monospace";
    ctx2.textAlign = "center";
    ctx2.textBaseline = "middle";
    ctx2.fillText("\u641C \xB7 \u6253 \xB7 \u64A4", W / 2, H * 0.28);
    ctx2.fillStyle = "#e5e7eb";
    ctx2.font = "16px monospace";
    ctx2.fillText("Top-Down \u6218\u672F\u64A4\u79BB Demo", W / 2, H * 0.28 + 46);
    ctx2.fillStyle = "#6b7280";
    ctx2.font = "12px monospace";
    ctx2.fillText("\u5728\u5371\u9669\u533A\u57DF\u641C\u522E\u7269\u8D44  \xB7  \u51FB\u9000\u654C\u4EBA  \xB7  \u643A\u5E26\u6218\u5229\u54C1\u64A4\u79BB", W / 2, H * 0.28 + 72);
    for (const b of this.buttons) {
      if (!b.enabled) {
        ctx2.globalAlpha = 0.4;
      }
      ctx2.fillStyle = b.hover && b.enabled ? "#fbbf24" : "#1f2937";
      ctx2.fillRect(b.x, b.y, b.w, b.h);
      ctx2.strokeStyle = b.hover && b.enabled ? "#fde047" : "#374151";
      ctx2.lineWidth = b.hover && b.enabled ? 2 : 1;
      ctx2.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
      ctx2.fillStyle = b.hover && b.enabled ? "#0a0a0a" : b.enabled ? "#e5e7eb" : "#4b5563";
      ctx2.font = "bold 18px monospace";
      ctx2.textAlign = "center";
      ctx2.textBaseline = "middle";
      ctx2.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 - 8);
      if (b.enabled) {
        ctx2.fillStyle = b.hover ? "#1f2937" : "#6b7280";
        ctx2.font = "11px monospace";
        const hint = b.key === "start" ? "\u5F00\u542F\u65B0\u4E00\u5C40\u884C\u52A8" : b.key === "continue" ? "\u7EE7\u7EED\u4E0A\u6B21\u7684\u4ED3\u5E93\u8FDB\u5EA6" : "\u6E05\u9664\u6240\u6709\u6570\u636E\u91CD\u65B0\u5F00\u59CB";
        ctx2.fillText(hint, b.x + b.w / 2, b.y + b.h / 2 + 14);
      }
      ctx2.globalAlpha = 1;
    }
    ctx2.fillStyle = "#4b5563";
    ctx2.font = "11px monospace";
    ctx2.textAlign = "center";
    ctx2.textBaseline = "bottom";
    ctx2.fillText("WASD \u79FB\u52A8 \xB7 \u9F20\u6807\u7784\u51C6\u5C04\u51FB \xB7 F \u641C\u522E \xB7 TAB \u80CC\u5305 \xB7 R \u6362\u5F39", W / 2, H - 16);
    if (this.showResetConfirm) {
      ctx2.fillStyle = "rgba(0,0,0,0.85)";
      ctx2.fillRect(0, 0, W, H);
      const boxW = Math.min(420, W - 40);
      const boxH = 220;
      const bx = (W - boxW) / 2;
      const by = (H - boxH) / 2;
      ctx2.fillStyle = "#1a1d24";
      ctx2.fillRect(bx, by, boxW, boxH);
      ctx2.strokeStyle = "#ef4444";
      ctx2.lineWidth = 2;
      ctx2.strokeRect(bx + 1, by + 1, boxW - 2, boxH - 2);
      ctx2.fillStyle = "#ef4444";
      ctx2.font = "bold 22px monospace";
      ctx2.textAlign = "center";
      ctx2.textBaseline = "top";
      ctx2.fillText("\u786E\u8BA4\u91CD\u7F6E\u6240\u6709\u5B58\u6863\uFF1F", W / 2, by + 36);
      ctx2.fillStyle = "#9ca3af";
      ctx2.font = "13px monospace";
      ctx2.fillText("\u4ED3\u5E93\u7269\u54C1\u3001\u8D44\u91D1\u3001\u914D\u88C5\u90FD\u5C06\u88AB\u6E05\u9664\uFF0C", W / 2, by + 78);
      ctx2.fillText("\u6062\u590D\u5230\u521D\u59CB\u72B6\u6001\u3002\u6B64\u64CD\u4F5C\u65E0\u6CD5\u64A4\u9500\u3002", W / 2, by + 100);
      for (const b of this.confirmButtons) {
        ctx2.fillStyle = b.hover ? b.key === "yes" ? "#ef4444" : "#6b7280" : "#1f2937";
        ctx2.fillRect(b.x, b.y, b.w, b.h);
        ctx2.strokeStyle = b.hover ? "#fde047" : "#374151";
        ctx2.lineWidth = 1.5;
        ctx2.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
        ctx2.fillStyle = b.hover ? "#ffffff" : "#e5e7eb";
        ctx2.font = "bold 15px monospace";
        ctx2.textBaseline = "middle";
        ctx2.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2);
      }
    }
  }
  updateButtons(W, H, mx, my) {
    const hasSave = hasExistingSave();
    const bw = Math.min(280, W * 0.6);
    const bh = 72;
    const gap = 18;
    const totalH = bh * 3 + gap * 2;
    const startY = H * 0.42;
    const bx = (W - bw) / 2;
    this.buttons = [
      { label: "\u25B6  \u5F00\u59CB\u6E38\u620F", key: "start", enabled: true, x: bx, y: startY, w: bw, h: bh, hover: false },
      { label: "\u21BB  \u7EE7\u7EED\u6E38\u620F", key: "continue", enabled: hasSave, x: bx, y: startY + bh + gap, w: bw, h: bh, hover: false },
      { label: "\u2715  \u91CD\u7F6E\u5B58\u6863", key: "reset", enabled: hasSave, x: bx, y: startY + (bh + gap) * 2, w: bw, h: bh, hover: false }
    ];
    for (const b of this.buttons) {
      b.hover = b.enabled && mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h;
    }
    if (this.showResetConfirm) {
      const boxW = Math.min(420, W - 40);
      const boxH = 220;
      const bx2 = (W - boxW) / 2;
      const by = (H - boxH) / 2;
      const btnW = 150, btnH = 44;
      const btnY = by + boxH - 70;
      this.confirmButtons = [
        { label: "\u786E\u8BA4\u91CD\u7F6E", key: "yes", x: bx2 + boxW / 2 - btnW - 10, y: btnY, w: btnW, h: btnH, hover: false },
        { label: "\u53D6\u6D88", key: "no", x: bx2 + boxW / 2 + 10, y: btnY, w: btnW, h: btnH, hover: false }
      ];
      for (const b of this.confirmButtons) {
        b.hover = mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h;
      }
    }
  }
  handleClick(mx, my) {
    if (this.showResetConfirm) {
      for (const b of this.confirmButtons) {
        if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
          if (b.key === "yes") {
            resetAllProgress();
            this.showResetConfirm = false;
            this.audio.pickup();
            return "start";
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
        if (b.key === "reset") {
          this.showResetConfirm = true;
          return null;
        }
        this.audio.pickup();
        return b.key;
      }
    }
    return null;
  }
};

// src/ts/ui/MobileControls.ts
var MobileControls = class {
  constructor(canvas2, input2) {
    this.assignments = /* @__PURE__ */ new Map();
    this.joystickRadius = 70;
    this.joystickBaseX = 0;
    this.joystickBaseY = 0;
    this.joystickStickX = 0;
    this.joystickStickY = 0;
    this.joystickOwnerId = null;
    this.buttons = [];
    this.hideControls = false;
    this.aimTouchId = null;
    this.aimStartTime = 0;
    this.aimLongPressTriggered = false;
    this.aimLockEnabled = false;
    this.aimLockTargetId = null;
    this.canvas = canvas2;
    this.input = input2;
    this.setupButtons();
    this.attachEvents();
  }
  setupButtons() {
    const W = this.canvas.width;
    const H = this.canvas.height;
    const baseSize = Math.max(50, Math.min(70, Math.min(W, H) * 0.09));
    this.buttons = [
      { key: "r", label: "\u6362", cx: 0, cy: 0, r: baseSize * 0.5, color: "#4b5563", activeColor: "#fbbf24", pressed: false },
      { key: "tab", label: "\u5305", cx: 0, cy: 0, r: baseSize * 0.5, color: "#4b5563", activeColor: "#fbbf24", pressed: false },
      { key: "f", label: "\u68C0", cx: 0, cy: 0, r: baseSize * 0.5, color: "#4b5563", activeColor: "#22c55e", pressed: false },
      { key: "medkit", label: "+", cx: 0, cy: 0, r: baseSize * 0.45, color: "#7f1d1d", activeColor: "#ef4444", pressed: false },
      { key: "fire", label: "\u25CF", cx: 0, cy: 0, r: baseSize * 0.7, color: "#7f1d1d", activeColor: "#ef4444", pressed: false },
      { key: "aimlock", label: "\u{1F3AF}", cx: 0, cy: 0, r: baseSize * 0.45, color: "#1e3a5f", activeColor: "#22c55e", pressed: false, toggle: true }
    ];
    this.repositionButtons(W, H);
  }
  repositionButtons(W, H) {
    const pad = Math.max(16, W * 0.04);
    const btnR = this.buttons[0].r;
    const fireBtn = this.buttons.find((b) => b.key === "fire");
    fireBtn.cx = W - pad - fireBtn.r;
    fireBtn.cy = H * 0.55;
    const medkitBtn = this.buttons.find((b) => b.key === "medkit");
    medkitBtn.cx = W - pad - btnR * 2.6;
    medkitBtn.cy = H * 0.55 + btnR * 1.6;
    const rBtn = this.buttons.find((b) => b.key === "r");
    rBtn.cx = W - pad - btnR * 2.6;
    rBtn.cy = H * 0.55 - btnR * 1.4;
    const tabBtn = this.buttons.find((b) => b.key === "tab");
    tabBtn.cx = W - pad - btnR * 4.6;
    tabBtn.cy = H * 0.55 - btnR * 0.6;
    const fBtn = this.buttons.find((b) => b.key === "f");
    fBtn.cx = W - pad - btnR * 4.6;
    fBtn.cy = H * 0.55 + btnR * 0.9;
    const aimBtn = this.buttons.find((b) => b.key === "aimlock");
    aimBtn.cx = W - pad - btnR * 4.6;
    aimBtn.cy = H * 0.55 + btnR * 2.4;
    this.joystickBaseX = pad + 80;
    this.joystickBaseY = H - pad - 80;
  }
  setVisible(visible) {
    this.hideControls = !visible;
    this.resetAll();
  }
  resetAll() {
    for (const [, a] of this.assignments) {
      if (a.role === "button" && a.buttonKey) {
        const b = this.buttons.find((bb) => bb.key === a.buttonKey);
        if (b) b.pressed = false;
        this.input.releaseVirtualKey(a.buttonKey);
      }
    }
    this.assignments.clear();
    this.joystickOwnerId = null;
    this.joystickStickX = this.joystickBaseX;
    this.joystickStickY = this.joystickBaseY;
    this.input.virtualMoveX = 0;
    this.input.virtualMoveY = 0;
    this.aimTouchId = null;
    this.aimLongPressTriggered = false;
    this.input.mouseDown = false;
    this.aimLockEnabled = false;
    this.aimLockTargetId = null;
  }
  attachEvents() {
    const c = this.canvas;
    c.addEventListener("touchstart", (e) => this.onTouchStart(e), { passive: false });
    c.addEventListener("touchmove", (e) => this.onTouchMove(e), { passive: false });
    c.addEventListener("touchend", (e) => this.onTouchEnd(e), { passive: false });
    c.addEventListener("touchcancel", (e) => this.onTouchEnd(e), { passive: false });
  }
  getCanvasXY(t) {
    const r = this.canvas.getBoundingClientRect();
    return { x: t.clientX - r.left, y: t.clientY - r.top };
  }
  onTouchStart(e) {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (this.assignments.has(t.identifier)) continue;
      const { x, y } = this.getCanvasXY(t);
      const W = this.canvas.width;
      const hitButton = this.findButtonAt(x, y);
      if (hitButton && !this.hideControls) {
        hitButton.pressed = true;
        this.input.pressVirtualKey(hitButton.key);
        if (hitButton.key === "fire") {
          this.input.mouseDown = true;
          this.input.mouseJustPressed = true;
        }
        this.assignments.set(t.identifier, { id: t.identifier, role: "button", buttonKey: hitButton.key });
        continue;
      }
      if (this.joystickOwnerId === null && !this.hideControls) {
        if (x < W * 0.4) {
          this.joystickOwnerId = t.identifier;
          this.joystickBaseX = x;
          this.joystickBaseY = y;
          this.joystickStickX = x;
          this.joystickStickY = y;
          this.updateJoystick(x, y);
          this.assignments.set(t.identifier, { id: t.identifier, role: "joystick" });
          continue;
        }
      }
      this.aimTouchId = t.identifier;
      this.aimStartTime = performance.now();
      this.aimLongPressTriggered = false;
      this.input.mouseX = x;
      this.input.mouseY = y;
      this.assignments.set(t.identifier, { id: t.identifier, role: "aim", startTime: performance.now(), longPressTriggered: false });
    }
  }
  onTouchMove(e) {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const a = this.assignments.get(t.identifier);
      if (!a) continue;
      const { x, y } = this.getCanvasXY(t);
      if (a.role === "joystick") {
        this.updateJoystick(x, y);
      } else if (a.role === "aim") {
        this.input.mouseX = x;
        this.input.mouseY = y;
      }
    }
  }
  onTouchEnd(e) {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const a = this.assignments.get(t.identifier);
      if (!a) continue;
      this.assignments.delete(t.identifier);
      if (a.role === "button" && a.buttonKey) {
        const b = this.buttons.find((bb) => bb.key === a.buttonKey);
        if (b) {
          if (b.toggle) {
            this.aimLockEnabled = !this.aimLockEnabled;
            b.pressed = this.aimLockEnabled;
          } else {
            b.pressed = false;
            if (a.buttonKey === "fire") {
              this.input.mouseDown = false;
              this.input.mouseJustReleased = true;
            } else {
              this.input.releaseVirtualKey(a.buttonKey);
            }
          }
        }
      } else if (a.role === "joystick") {
        this.joystickOwnerId = null;
        this.joystickStickX = this.joystickBaseX;
        this.joystickStickY = this.joystickBaseY;
        this.input.virtualMoveX = 0;
        this.input.virtualMoveY = 0;
      } else if (a.role === "aim") {
        if (a.longPressTriggered) {
          this.input.mouseDown = false;
          this.input.mouseJustReleased = true;
        } else {
          this.input.mouseJustPressed = true;
          this.input.mouseDown = false;
        }
        if (this.aimTouchId === t.identifier) {
          this.aimTouchId = null;
          this.aimLongPressTriggered = false;
        }
      }
    }
  }
  findButtonAt(x, y) {
    for (const b of this.buttons) {
      const dist = Math.hypot(x - b.cx, y - b.cy);
      if (dist <= b.r * 1.5) return b;
    }
    return null;
  }
  update(dt) {
    if (this.aimTouchId === null) return;
    if (this.aimLongPressTriggered) return;
    if (performance.now() - this.aimStartTime > 350) {
      this.aimLongPressTriggered = true;
      this.input.mouseDown = true;
      this.input.mouseJustPressed = true;
      const a = this.assignments.get(this.aimTouchId);
      if (a) a.longPressTriggered = true;
    }
  }
  updateJoystick(x, y) {
    let dx = x - this.joystickBaseX;
    let dy = y - this.joystickBaseY;
    const dist = Math.hypot(dx, dy);
    if (dist > this.joystickRadius) {
      dx = dx / dist * this.joystickRadius;
      dy = dy / dist * this.joystickRadius;
    }
    this.joystickStickX = this.joystickBaseX + dx;
    this.joystickStickY = this.joystickBaseY + dy;
    const deadzone = 0.15;
    const nx = dx / this.joystickRadius;
    const ny = dy / this.joystickRadius;
    const len = Math.hypot(nx, ny);
    if (len < deadzone) {
      this.input.virtualMoveX = 0;
      this.input.virtualMoveY = 0;
    } else {
      const scale = (len - deadzone) / (1 - deadzone);
      this.input.virtualMoveX = nx / len * scale;
      this.input.virtualMoveY = ny / len * scale;
    }
  }
  draw(ctx2) {
    if (this.hideControls) return;
    ctx2.save();
    if (this.joystickOwnerId === null) {
      ctx2.globalAlpha = 0.3;
      ctx2.fillStyle = "#2a2f3a";
      ctx2.beginPath();
      ctx2.arc(this.joystickBaseX, this.joystickBaseY, this.joystickRadius, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.strokeStyle = "#6b7280";
      ctx2.lineWidth = 2;
      ctx2.stroke();
    } else {
      ctx2.globalAlpha = 0.85;
      ctx2.fillStyle = "#2a2f3a";
      ctx2.beginPath();
      ctx2.arc(this.joystickBaseX, this.joystickBaseY, this.joystickRadius, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.strokeStyle = "#6b7280";
      ctx2.lineWidth = 2;
      ctx2.stroke();
      ctx2.globalAlpha = 0.9;
      ctx2.fillStyle = "#fbbf24";
      ctx2.beginPath();
      ctx2.arc(this.joystickStickX, this.joystickStickY, this.joystickRadius * 0.45, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.strokeStyle = "#fde047";
      ctx2.lineWidth = 3;
      ctx2.stroke();
    }
    ctx2.globalAlpha = 0.75;
    for (const b of this.buttons) {
      ctx2.fillStyle = b.pressed ? b.activeColor : b.color;
      ctx2.beginPath();
      ctx2.arc(b.cx, b.cy, b.r, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.strokeStyle = b.pressed ? "#ffffff" : "#6b7280";
      ctx2.lineWidth = 2;
      ctx2.stroke();
      ctx2.fillStyle = "#ffffff";
      ctx2.font = `bold ${Math.floor(b.r * 0.8)}px monospace`;
      ctx2.textAlign = "center";
      ctx2.textBaseline = "middle";
      ctx2.fillText(b.label, b.cx, b.cy);
    }
    if (this.aimLockEnabled) {
      ctx2.globalAlpha = 0.6;
      ctx2.strokeStyle = "#22c55e";
      ctx2.lineWidth = 2;
      ctx2.setLineDash([4, 3]);
      ctx2.strokeRect(8, 8, 130, 24);
      ctx2.setLineDash([]);
      ctx2.fillStyle = "#22c55e";
      ctx2.font = "bold 11px monospace";
      ctx2.textAlign = "left";
      ctx2.textBaseline = "middle";
      ctx2.fillText("\u{1F3AF} \u81EA\u52A8\u9501\u5B9A: ON", 14, 20);
    }
    ctx2.restore();
  }
};

// src/ts/main.ts
var canvas = document.getElementById("game");
var ctx = canvas.getContext("2d");
canvas.width = window.innerWidth;
canvas.height = window.innerHeight;
function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  if (mobileControls) mobileControls.repositionButtons(canvas.width, canvas.height);
}
window.addEventListener("resize", resize);
window.addEventListener("orientationchange", () => setTimeout(resize, 100));
var audio = new Audio();
audio.resume();
var input = new Input(canvas);
var mobileControls = input.isTouchDevice ? new MobileControls(canvas, input) : null;
if (mobileControls) mobileControls.setVisible(false);
var phase = "menu";
var world = null;
var renderer = new Renderer(ctx, canvas);
var hud = new HUD();
var mainMenu = new MainMenu(audio);
var prepareUI = new PrepareUI(audio);
var resultUI = new ResultUI();
var inventoryPanel = new InventoryPanel();
var bagOpen = false;
var currentLoadout = {
  weaponId: "pistol",
  armorIds: ["body_kevlar"],
  ammo: { "9mm": 60, "5.56": 0, "12g": 0, "7.62": 0 },
  medkitIds: ["medkit_basic", "medkit_basic"]
};
var remainingTime = 360;
var extractProgress = 0;
var isExtracting = false;
var interactHoldTime = 0;
var interactingContainer = null;
var lastResult = null;
function enterPrepare(newRun) {
  phase = "prepare";
  bagOpen = false;
  world = null;
  if (mobileControls) mobileControls.setVisible(false);
  const warehouse = loadWarehouse();
  const wId = warehouse.items.find((i) => {
    const d = ALL_ITEMS[i.itemId];
    return d && d.kind === "weapon";
  })?.itemId ?? "pistol";
  const armIds = warehouse.items.filter((i) => {
    const d = ALL_ITEMS[i.itemId];
    return d && d.kind === "armor";
  }).map((i) => i.itemId);
  const meds = warehouse.items.filter((i) => {
    const d = ALL_ITEMS[i.itemId];
    return d && d.kind === "medkit";
  }).map((i) => i.itemId);
  currentLoadout = {
    weaponId: wId,
    armorIds: armIds.slice(0, 2),
    ammo: {},
    medkitIds: meds.slice(0, 2)
  };
  markPlayed();
}
function startSession() {
  world = new World(audio, loop);
  world.startNewSession(currentLoadout);
  ctx.canvas.width = window.innerWidth;
  ctx.canvas.height = window.innerHeight;
  if (mobileControls) mobileControls.repositionButtons(canvas.width, canvas.height);
  world.__ctx = ctx;
  remainingTime = 360;
  extractProgress = 0;
  isExtracting = false;
  bagOpen = false;
  prepareUI.consumeForSession(currentLoadout);
  phase = "infiltrate";
  if (mobileControls) mobileControls.setVisible(true);
  audio.extractionStart();
}
function finishSession(success) {
  if (!world) return;
  const kept = [];
  const lost = [];
  for (const e of world.playerInventory.entries) kept.push({ itemId: e.itemId, qty: e.qty });
  if (success) {
    kept.push({ itemId: currentLoadout.weaponId, qty: 1 });
    for (const aid of currentLoadout.armorIds) kept.push({ itemId: aid, qty: 1 });
    for (const mid of currentLoadout.medkitIds) kept.push({ itemId: mid, qty: 1 });
    const wdef = WEAPONS[currentLoadout.weaponId];
    const ammoType = wdef.ammoType;
    const ammoId = Object.keys(ALL_ITEMS).find((k) => {
      const d = ALL_ITEMS[k];
      return d.kind === "ammo" && d.ammoType === ammoType;
    });
    if (ammoId) kept.push({ itemId: ammoId, qty: currentLoadout.ammo[ammoType] ?? 0 });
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
    lost
  };
  phase = "result";
  if (mobileControls) mobileControls.setVisible(false);
}
function update(dt) {
  if (mobileControls) mobileControls.update(dt);
  if (mobileControls) {
    const vx = input.virtualMoveX;
    const vy = input.virtualMoveY;
    if (vy < -0.3) input.pressVirtualKey("w");
    else input.releaseVirtualKey("w");
    if (vy > 0.3) input.pressVirtualKey("s");
    else input.releaseVirtualKey("s");
    if (vx < -0.3) input.pressVirtualKey("a");
    else input.releaseVirtualKey("a");
    if (vx > 0.3) input.pressVirtualKey("d");
    else input.releaseVirtualKey("d");
  }
  if (phase === "menu") {
    if (input.mouseJustPressed) {
      const action = mainMenu.handleClick(input.mouseX, input.mouseY);
      if (action === "start" || action === "continue") {
        enterPrepare(action === "start");
      }
    }
  } else if (phase === "prepare") {
    for (let i = 1; i <= 9; i++) {
      if (input.wasPressed(String(i))) {
        prepareUI.selectLoadout(currentLoadout, String(i));
      }
    }
    if (input.wasPressed("enter")) {
      startSession();
    }
    if (input.mouseJustPressed) {
      const action = prepareUI.handleClick(currentLoadout, input.mouseX, input.mouseY);
      if (action === "enter") startSession();
      else if (action === "menu") {
        phase = "menu";
        world = null;
        if (mobileControls) mobileControls.setVisible(false);
      }
    }
  } else if (phase === "infiltrate" && world) {
    if (input.wasPressed("tab") || input.wasPressed("escape")) {
      bagOpen = !bagOpen;
      if (mobileControls) mobileControls.setVisible(!bagOpen);
    }
    if (bagOpen) {
      if (input.mouseJustPressed) {
        const action = inventoryPanel.handleClick(world, input.mouseX, input.mouseY);
        if (action === "close") {
          bagOpen = false;
          if (mobileControls) mobileControls.setVisible(true);
        }
      }
      input.endFrame();
      return;
    }
    if (input.wasPressed("medkit")) {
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
      extractProgress += dt / 5;
      if (extractProgress >= 1) {
        finishSession(true);
        input.endFrame();
        return;
      }
    } else {
      isExtracting = false;
      extractProgress = 0;
    }
    const container = world.getNearbyContainer();
    if (container && input.isDown("f")) {
      interactHoldTime += dt;
      if (interactHoldTime >= 0.5) {
        world.pickupContainer(container);
        interactHoldTime = 0;
      }
    } else {
      interactHoldTime = 0;
    }
    interactingContainer = container;
  } else if (phase === "result") {
    if (input.wasPressed("enter")) {
      phase = "menu";
      world = null;
      if (mobileControls) mobileControls.setVisible(false);
    }
    if (input.mouseJustPressed) {
      const action = resultUI.handleClick(input.mouseX, input.mouseY);
      if (action === "menu") {
        phase = "menu";
        world = null;
        if (mobileControls) mobileControls.setVisible(false);
      }
    }
  }
  input.endFrame();
}
function render(alpha) {
  ctx.fillStyle = "#0a0a0a";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (phase === "menu") {
    mainMenu.draw(ctx, canvas.width, canvas.height, input.mouseX, input.mouseY);
  } else if (phase === "prepare") {
    prepareUI.draw(ctx, canvas.width, canvas.height, currentLoadout, input.mouseX, input.mouseY);
  } else if (phase === "infiltrate" && world) {
    renderer.draw(world);
    const W = canvas.width;
    const H = canvas.height;
    const miniSize = Math.min(150, Math.max(100, Math.min(W, H) * 0.2));
    renderer.drawMinimap(world, W - miniSize - 16, Math.max(20, H * 0.12), miniSize);
    let hint = null;
    if (interactingContainer) {
      const pct = Math.min(1, interactHoldTime / 0.5);
      hint = `[F] \u641C\u522E... ${(pct * 100).toFixed(0)}%`;
    } else if (world.isOnActiveExit()) {
      hint = "\u64A4\u79BB\u533A \xB7 \u4FDD\u6301\u4E0D\u52A8\u6301\u7EED\u8BFB\u6761";
    }
    hud.drawInfiltrate(world, remainingTime, isExtracting, extractProgress, hint);
    if (bagOpen) {
      inventoryPanel.draw(ctx, canvas.width, canvas.height, world, input.mouseX, input.mouseY, {
        onSwitchWeapon: (wid) => world.switchWeapon(wid),
        onSwitchArmor: (aid) => world.switchArmor(aid),
        onUseMedkit: () => world.useMedkit()
      });
    }
    if (mobileControls && !bagOpen) {
      mobileControls.draw(ctx);
    }
  } else if (phase === "result" && lastResult) {
    resultUI.draw(ctx, canvas.width, canvas.height, lastResult.success, lastResult.lootValue, lastResult.kills, lastResult.survivedTime, lastResult.kept, lastResult.lost, input.mouseX, input.mouseY);
  }
  ctx.fillStyle = bagOpen ? "#fbbf24" : "#444";
  ctx.font = "11px monospace";
  ctx.textAlign = "left";
  ctx.fillText(`${loop.fps} FPS  |  \u6B65\u957F 60Hz`, 10, 16);
  if (bagOpen) {
    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 14px monospace";
    ctx.textAlign = "right";
    ctx.fillText("\u23F8 \u6E38\u620F\u6682\u505C\u4E2D", canvas.width - 12, 16);
  }
}
var loop = new GameLoop(update, render);
loop.start();
//# sourceMappingURL=game.js.map
