import { readFileSync } from 'node:fs'
import { defineConfig, Rolldown } from 'tsdown'

async function verifyReactBundle(): Promise<void> {
  const code = readFileSync('dist/react.js', 'utf8')
  if (!code.startsWith('"use client";') && !code.startsWith("'use client';")) {
    throw new Error('dist/react.js must start with the "use client" directive (check src/react/index.ts and tsdown.config.ts).')
  }
  if (!code.includes('process.env.NODE_ENV')) {
    throw new Error(
      'dist/react.js baked process.env.NODE_ENV at build time. Keep define: { "process.env.NODE_ENV": "process.env.NODE_ENV" } in tsdown.config.ts so consumer bundlers resolve it.',
    )
  }
  const bundleFor = async (env: 'development' | 'production') => {
    const build = await Rolldown.rolldown({
      input: 'dist/react.js',
      external: ['react', 'holdin'],
      transform: { define: { 'process.env.NODE_ENV': JSON.stringify(env) } },
      onLog() {},
    })
    try {
      const { output } = await build.generate({ format: 'esm', minify: true })
      return output[0].code
    } finally {
      await build.close()
    }
  }
  if ((await bundleFor('production')).includes('could not attach')) {
    throw new Error(
      'Production bundle of dist/react.js still contains the <Hold> dev warning. Guard it directly with process.env.NODE_ENV !== "production" in src/react/index.ts so bundlers eliminate it.',
    )
  }
  if (!(await bundleFor('development')).includes('could not attach')) {
    throw new Error('Development bundle of dist/react.js lost the <Hold> ref-forwarding warning.')
  }
}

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
  define: { 'process.env.NODE_ENV': 'process.env.NODE_ENV' },
  deps: { neverBundle: ['react', 'vue', 'solid-js', 'holdin'] },
  onSuccess: verifyReactBundle,
})
