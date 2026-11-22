export interface GameState {
  phase: 'prepare' | 'infiltrate' | 'extract' | 'result';
  timer: number;
  kills: number;
  survivedTime: number;
  lastLootValue: number;
  lastResult: null | 'success' | 'fail';
}

export const FIXED_DT = 1 / 60;

export class GameLoop {
  private running = false;
  private rafId = 0;
  private lastTime = 0;
  private accumulator = 0;
  private readonly MAX_SUBSTEPS = 5;
  public fps = 60;
  private frameCount = 0;
  private fpsTimer = 0;
  private hitstopFrames = 0;

  constructor(
    private update: (dt: number) => void,
    private render: (alpha: number) => void,
  ) {}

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

  triggerHitstop(frames: number) {
    this.hitstopFrames = Math.max(this.hitstopFrames, frames);
  }

  private tick = (now: number) => {
    if (!this.running) return;
    let frameTime = (now - this.lastTime) / 1000;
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
