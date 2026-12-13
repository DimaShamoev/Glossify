import type { ModelRunner } from '../../lib/model/adapter';
import { isModelInstalled, markModelInstalled } from '../../lib/model/installed';
import type { ModelStatus, WorkerJob, WorkerReply } from '../../lib/model/protocol';

interface Call {
  resolve(translation: string): void;
  reject(error: Error): void;
  progress(loaded: number): void;
}

/** Owns the worker, and remembers how a download is going. */
export class ModelHost implements ModelRunner {
  #worker: Worker | undefined;
  #calls = new Map<number, Call>();
  #nextId = 0;
  #download: ModelStatus | undefined;

  /** True while work that must not be cut off is running. */
  get busy(): boolean {
    return this.#calls.size > 0;
  }

  get loaded(): boolean {
    return this.#worker !== undefined;
  }

  isInstalled(): Promise<boolean> {
    return isModelInstalled();
  }

  async load(): Promise<void> {
    await this.#call({ type: 'load' });
  }

  translate(text: string, source: string, target: string): Promise<string> {
    return this.#call({ type: 'translate', text, source, target });
  }

  async status(): Promise<ModelStatus> {
    if (this.#download) return this.#download;
    return { state: (await isModelInstalled()) ? 'installed' : 'absent' };
  }

  /** Starts, or joins, the download and returns straight away. */
  download(): ModelStatus {
    if (this.#download?.state === 'downloading') return this.#download;
    const started: ModelStatus = { state: 'downloading', progress: 0 };
    this.#download = started;
    this.#call({ type: 'load' }, (progress) => {
      this.#download = { state: 'downloading', progress };
    })
      .then(markModelInstalled)
      .then(
        () => {
          this.#download = undefined;
        },
        (error: unknown) => {
          console.error('Model download failed', error);
          this.unload();
          this.#download = {
            state: 'error',
            message: 'The download failed. Check your connection and disk space, then retry.',
          };
        },
      );
    return started;
  }

  /** Frees the memory. */
  unload(): void {
    this.#worker?.terminate();
    this.#worker = undefined;
    for (const call of this.#calls.values()) call.reject(new Error('Model unloaded'));
    this.#calls.clear();
  }

  #call(job: WorkerJob, progress: (loaded: number) => void = () => undefined): Promise<string> {
    const worker = (this.#worker ??= this.#start());
    const id = this.#nextId++;
    return new Promise((resolve, reject) => {
      this.#calls.set(id, { resolve, reject, progress });
      worker.postMessage({ ...job, id });
    });
  }

  #start(): Worker {
    const worker = new Worker(new URL('./model-worker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('message', ({ data }: MessageEvent<WorkerReply>) => {
      const call = this.#calls.get(data.id);
      if (!call) return;
      if (data.type === 'progress') {
        call.progress(data.loaded);
        return;
      }
      this.#calls.delete(data.id);
      if (data.type === 'done') call.resolve(data.translation);
      else call.reject(new Error(data.message));
    });
    // Usually out of memory: start afresh next time.
    worker.addEventListener('error', () => {
      this.unload();
    });
    return worker;
  }
}
