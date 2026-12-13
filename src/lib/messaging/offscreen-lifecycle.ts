/** The browser operations on the single offscreen document. */
export interface OffscreenHost {
  exists(): Promise<boolean>;
  create(): Promise<void>;
  close(): Promise<void>;
}

/** Creates the offscreen document on demand and closes it only when unused. */
export class OffscreenLifecycle {
  #creating: Promise<void> | undefined;
  #closing: Promise<void> | undefined;
  #inFlight = 0;

  constructor(private readonly host: OffscreenHost) {}

  async run<T>(task: () => Promise<T>): Promise<T> {
    this.#inFlight += 1;
    try {
      await this.#ensure();
      return await task();
    } finally {
      this.#inFlight -= 1;
    }
  }

  async closeIfIdle(): Promise<void> {
    if (this.#inFlight > 0 || this.#closing) return;
    this.#closing = (async () => {
      if ((await this.host.exists()) && this.#inFlight === 0) await this.host.close();
    })().finally(() => (this.#closing = undefined));
    await this.#closing;
  }

  async #ensure(): Promise<void> {
    await this.#closing;
    // Concurrent requests share one creation; a second createDocument() throws.
    this.#creating ??= (async () => {
      if (!(await this.host.exists())) await this.host.create();
    })().finally(() => (this.#creating = undefined));
    await this.#creating;
  }
}
