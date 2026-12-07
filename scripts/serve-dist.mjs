// Serves the production build (dist/) for sharing through a tunnel: gzip for text and
// models, byte ranges for audio/video (iPhone Safari needs them), long caching for the
// hashed assets. Usage: node scripts/serve-dist.mjs [port]   (default 4174, local only)
import { createServer } from 'node:http'
import { createReadStream, statSync } from 'node:fs'
import { extname, join, normalize, resolve } from 'node:path'
import { createGzip } from 'node:zlib'

const root = resolve('dist')
const port = Number(process.argv[2] ?? 4174)
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2', '.xml': 'application/xml',
}
const ZIP = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt', '.glb', '.xml'])

createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0])
  let file = normalize(join(root, url))
  if (!file.startsWith(root)) return void res.writeHead(403).end()
  let st
  try {
    st = statSync(file)
    if (st.isDirectory()) st = statSync((file = join(file, 'index.html')))
  } catch {
    return void res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found')
  }
  const ext = extname(file).toLowerCase()
  const head = {
    'Content-Type': TYPES[ext] ?? 'application/octet-stream',
    'Cache-Control': url.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    'Accept-Ranges': 'bytes',
  }
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? '')
  if (range && !ZIP.has(ext)) {
    const start = range[1] ? Number(range[1]) : Math.max(0, st.size - Number(range[2]))
    const end = range[1] && range[2] ? Math.min(Number(range[2]), st.size - 1) : st.size - 1
    if (start >= st.size || start > end) return void res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }).end()
    res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 })
    return void (req.method === 'HEAD' ? res.end() : createReadStream(file, { start, end }).pipe(res))
  }
  if (ZIP.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) {
    res.writeHead(200, { ...head, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' })
    return void (req.method === 'HEAD' ? res.end() : createReadStream(file).pipe(createGzip({ level: 6 })).pipe(res))
  }
  res.writeHead(200, { ...head, 'Content-Length': st.size })
  if (req.method === 'HEAD') res.end()
  else createReadStream(file).pipe(res)
}).listen(port, '127.0.0.1', () => console.log(`serving dist on http://127.0.0.1:${port}`))
