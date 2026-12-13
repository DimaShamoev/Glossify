import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  imports: false,
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ worker: { format: 'es' } }),
  manifest: {
    name: 'Glossify',
    description: 'Instant on-device translation of words you hover and text you select.',
    minimum_chrome_version: '138',
    // unlimitedStorage keeps Chrome from evicting the 900 MB model.
    permissions: ['storage', 'offscreen', 'unlimitedStorage'],
    // The bundled ONNX runtime is WebAssembly, and its threads need isolation.
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';",
    },
    cross_origin_embedder_policy: { value: 'require-corp' },
    cross_origin_opener_policy: { value: 'same-origin' },
    action: { default_title: 'Glossify' },
    commands: {
      'toggle-enabled': {
        suggested_key: { default: 'Alt+Shift+G' },
        description: 'Turn translation on or off',
      },
    },
  },
});
