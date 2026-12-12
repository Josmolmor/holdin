import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    react: 'src/react/index.ts',
    vue: 'src/vue/index.ts',
    svelte: 'src/svelte/index.ts',
    solid: 'src/solid/index.ts',
    auto: 'src/auto/index.ts',
    element: 'src/element/index.ts',
    extras: 'src/extras/index.ts',
  },
  format: 'esm',
  dts: true,
  minify: true,
  platform: 'browser',
  target: 'es2022',
  deps: { neverBundle: ['react', 'vue', 'solid-js', 'holdin'] },
})
