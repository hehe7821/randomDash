import { mkdir, readdir, rename, writeFile } from 'node:fs/promises'
import { build } from 'vite'

if (!process.env.CDN_BASE_URL) throw Error('Set CDN_BASE_URL to the public HTTPS URL for the static files')
const url = new URL(process.env.CDN_BASE_URL)
const local = ['127.0.0.1','localhost','[::1]'].includes(url.hostname)
if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
    url.username || url.password || url.search || url.hash) {
  throw Error('CDN_BASE_URL must be an HTTPS directory URL without credentials, query or hash')
}
if (!url.pathname.endsWith('/')) url.pathname += '/'

// Let Vite resolve both entry points, public URLs in CSS and the font chunks.
await build({ base: url.href })
const files = await readdir('dist')
await mkdir('dist/game')
await mkdir('dist/cdn')
for (const file of files) {
  const target = file.endsWith('.html') ? 'game' : 'cdn'
  await rename('dist/' + file, 'dist/' + target + '/' + file)
}
// Static hosts with _headers support. Only Vite's fingerprinted files are immutable.
await writeFile('dist/cdn/_headers', `/*
  Access-Control-Allow-Origin: *
${url.pathname}assets/*
  Cache-Control: public, max-age=31536000, immutable
`)
console.log('Game HTML: dist/game | Static files: dist/cdn -> ' + url.href)
