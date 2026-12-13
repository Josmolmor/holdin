// The README as npm shows it. npm drops <picture> and the link around it, then
// links the bare image to its own image proxy. Its page is always light, so the
// published README gets just the light <img>, still inside the link to the site.
// The repo keeps <picture>, for GitHub's dark theme. Run by release.yml before
// `npm publish`; it edits README.md in place, so don't commit the result.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const path = fileURLToPath(new URL('../README.md', import.meta.url))
const readme = readFileSync(path, 'utf8')
const out = readme.replace(/<picture>[\s\S]*?(<img\b[^>]*>)[\s\S]*?<\/picture>/g, '$1')
if (out === readme) {
  console.log('npm-readme: no <picture> in README.md, nothing to change')
} else {
  writeFileSync(path, out)
  console.log('npm-readme: README.md now opens with\n' + out.slice(0, out.indexOf('</h1>') + 5))
}
