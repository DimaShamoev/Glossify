// Runs the model off the offscreen document's main thread.
import {
  AutoModelForSeq2SeqLM,
  AutoTokenizer,
  env,
  TranslationPipeline,
} from '@huggingface/transformers';
// Bundled by Vite: extensions may not load code from a CDN.
import runtimeUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import binaryUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import { isModelInstalled } from '../../lib/model/installed';
import { MODEL } from '../../lib/model/nllb';
import type { WorkerReply, WorkerRequest } from '../../lib/model/protocol';

env.allowLocalModels = false;
// Once downloaded, never touch the network, so it works offline. The library
// ignores the pinned revision in places and asks for "main": serve the pinned
// copy, and say that anything we never downloaded does not exist.
const network: (input: string | URL, init?: RequestInit) => Promise<Response> = env.fetch;
env.fetch = async (input: string | URL, init?: RequestInit) => {
  if (!(await isModelInstalled())) return network(input, init);
  const pinned = String(input).replace('/resolve/main/', `/resolve/${MODEL.revision}/`);
  return (await caches.match(pinned)) ?? new Response(null, { status: 404 });
};
// Extensions may not run remote code: the ONNX runtime ships in the package.
env.useWasmCache = false;
const wasm = env.backends.onnx.wasm;
if (wasm) {
  wasm.wasmPaths = {
    mjs: new URL(runtimeUrl, self.location.origin).href,
    wasm: new URL(binaryUrl, self.location.origin).href,
  };
  wasm.numThreads = Math.min(8, navigator.hardwareConcurrency);
}

let loading: Promise<TranslationPipeline> | undefined;
const files = new Map<string, number>();

function reply(message: WorkerReply): void {
  self.postMessage(message);
}

// Not pipeline(): it looks files up without the pinned revision, missing the cache.
async function start(id: number): Promise<TranslationPipeline> {
  const options = {
    revision: MODEL.revision,
    progress_callback(info: { status: string; file?: string; loaded?: number }) {
      if (info.status !== 'progress' || !info.file) return;
      files.set(info.file, info.loaded ?? 0);
      const loaded = [...files.values()].reduce((sum, bytes) => sum + bytes, 0);
      reply({ id, type: 'progress', loaded: Math.min(0.99, loaded / MODEL.bytes) });
    },
  };
  const tokenizer = await AutoTokenizer.from_pretrained(MODEL.id, options);
  const model = await AutoModelForSeq2SeqLM.from_pretrained(MODEL.id, {
    ...options,
    dtype: 'q8',
    device: 'wasm',
  });
  return new TranslationPipeline({ task: 'translation', model, tokenizer });
}

function load(id: number): Promise<TranslationPipeline> {
  loading ??= start(id).catch((error: unknown) => {
    loading = undefined;
    throw error;
  });
  return loading;
}

async function run(request: WorkerRequest): Promise<string> {
  const translator = await load(request.id);
  if (request.type === 'load') return '';
  const options = {
    src_lang: request.source,
    tgt_lang: request.target,
    max_new_tokens: 400,
    no_repeat_ngram_size: 4,
  };
  const output = await translator(request.text, options);
  const first = [output].flat(2)[0];
  return first && 'translation_text' in first ? first.translation_text : '';
}

self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const { id } = event.data;
  run(event.data).then(
    (translation) => {
      reply({ id, type: 'done', translation });
    },
    (error: unknown) => {
      reply({ id, type: 'failed', message: error instanceof Error ? error.message : 'failed' });
    },
  );
});
