export interface QueueOptions {
  /** Requêtes en vol en même temps, au plus. */
  maxConcurrent?: number | undefined;
  /** Écart minimal entre deux départs. */
  minIntervalMs?: number | undefined;
}

/**
 * File d'appels : quelques requêtes de front, et jamais deux départs trop rapprochés.
 * C'est le budget d'appels décrit dans docs/ARCHITECTURE.md.
 */
export class RequestQueue {
  private readonly waiting: (() => Promise<void>)[] = [];
  private readonly maxConcurrent: number;
  private readonly minIntervalMs: number;
  private active = 0;
  private lastStart = -Infinity;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor({ maxConcurrent = 4, minIntervalMs = 120 }: QueueOptions = {}) {
    this.maxConcurrent = maxConcurrent;
    this.minIntervalMs = minIntervalMs;
  }

  add<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.waiting.push(() => task().then(resolve, reject));
      this.pump();
    });
  }

  private pump(): void {
    if (this.timer || this.active >= this.maxConcurrent || this.waiting.length === 0) return;
    const wait = this.lastStart + this.minIntervalMs - Date.now();
    if (wait > 0) {
      this.timer = setTimeout(() => {
        this.timer = null;
        this.pump();
      }, wait);
      return;
    }
    const run = this.waiting.shift()!;
    this.active++;
    this.lastStart = Date.now();
    // La file continue même si une tâche échoue.
    void run().finally(() => {
      this.active--;
      this.pump();
    });
    this.pump();
  }
}
