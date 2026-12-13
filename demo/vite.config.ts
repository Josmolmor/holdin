import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const src = (p: string) => fileURLToPath(new URL(`../src/${p}`, import.meta.url))
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')

/**
 * Site metadata that needs the public URL (canonical, og:url, absolute social
 * images, JSON-LD, sitemap), taken from package.json "homepage" so it lives in
 * one place. Without it those are left out and the build says so. Also writes
 * robots.txt, llms.txt (demo/llms.txt) and llms-full.txt (the README).
 */
function siteMeta(version: string): Plugin {
  const pkg = JSON.parse(read('../package.json'))
  const site = (pkg.homepage as string | undefined)?.replace(/\/?$/, '/')
  return {
    name: 'holdin-site-meta',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        if (!ctx.filename.endsWith('/index.html')) return
        if (!site) {
          this.warn('package.json has no "homepage": canonical, og:url, social image URLs and the sitemap are left out.')
          return
        }
        const ld = {
          '@context': 'https://schema.org',
          '@type': 'SoftwareSourceCode',
          name: 'holdin',
          description: pkg.description,
          url: site,
          codeRepository: pkg.repository?.url?.replace(/^git\+/, '').replace(/\.git$/, '') || undefined,
          programmingLanguage: 'TypeScript',
          runtimePlatform: 'Web browser',
          license: 'https://opensource.org/licenses/MIT',
          version,
        }
        return [
          { tag: 'link', attrs: { rel: 'canonical', href: site }, injectTo: 'head' },
          { tag: 'meta', attrs: { property: 'og:url', content: site }, injectTo: 'head' },
          { tag: 'meta', attrs: { property: 'og:image', content: site + 'og.png' }, injectTo: 'head' },
          { tag: 'meta', attrs: { name: 'twitter:image', content: site + 'og.png' }, injectTo: 'head' },
          { tag: 'script', attrs: { type: 'application/ld+json' }, children: JSON.stringify(ld), injectTo: 'head' },
        ]
      },
    },
    generateBundle() {
      const emit = (fileName: string, source: string) => this.emitFile({ type: 'asset', fileName, source })
      emit('robots.txt', `User-agent: *\nAllow: /\n${site ? `\nSitemap: ${site}sitemap.xml\n` : ''}`)
      if (site) {
        emit(
          'sitemap.xml',
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${site}</loc></url>\n</urlset>\n`,
        )
      }
      // Root-relative links in llms.txt become absolute when the site URL is known.
      emit('llms.txt', site ? read('./llms.txt').replace(/\]\(\/([^)]*)\)/g, `](${site}$1)`) : read('./llms.txt'))
      // The README opens with a <picture> logo; plain text wants the name as a heading.
      emit('llms-full.txt', read('../README.md').replace(/^<h1>[\s\S]*?<\/h1>/, '# holdin'))
    },
  }
}

const pkg = JSON.parse(read('../package.json'))

/**
 * The version on npm. Every push to main deploys the site, the version commit
 * included, minutes before the release job publishes it: package.json's version
 * would link to a page npm doesn't have yet. Offline (or in dev), package.json's.
 */
async function published(): Promise<string> {
  try {
    const res = await fetch(`https://registry.npmjs.org/${pkg.name}/latest`, { signal: AbortSignal.timeout(5000) })
    if (res.ok) return (await res.json()).version
  } catch {}
  return pkg.version
}

export default defineConfig(async ({ command }) => {
  const version = command === 'build' ? await published() : pkg.version
  return {
    define: { __NPM_VERSION__: JSON.stringify(version) },
    plugins: [react(), siteMeta(version)],
    resolve: {
      alias: [
        { find: /^holdin\/(react|vue|svelte|solid|auto|element|extras)$/, replacement: src('$1/index.ts') },
        { find: /^holdin$/, replacement: src('index.ts') },
      ],
    },
    // Only the landing page ships. The test pages (fixture, frameworks, matrix)
    // are served by the dev server, which is what the Playwright tests use.
  }
})
