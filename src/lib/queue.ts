/**
 * File d'appels : une seule requête à la fois, et au moins `minIntervalMs` entre deux départs.
 * C'est le budget d'appels décrit dans docs/ARCHITECTURE.md.
 */
export class RequestQueue {
  private tail: Promise<unknown> = Promise.resolve();
  private lastStart = -Infinity;
  private readonly minIntervalMs: number;

  constructor(minIntervalMs = 500) {
    this.minIntervalMs = minIntervalMs;
  }

  add<T>(task: () => Promise<T>): Promise<T> {
    const run = this.tail.then(async () => {
      const wait = this.lastStart + this.minIntervalMs - Date.now();
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      this.lastStart = Date.now();
      return task();
    });
    // La file continue même si une tâche échoue.
    this.tail = run.catch(() => undefined);
    return run;
  }
}
