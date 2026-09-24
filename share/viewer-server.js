// Public read-only share viewer server.
//
// This is the only service that is ever exposed to the internet (through
// ngrok). It can do exactly two things:
//   1. serve the viewer page for a valid share token
//   2. serve the mind map data of that single shared file
// Everything else (dashboard, file tree, save/delete APIs, owner data,
// arbitrary files) is unreachable: unknown paths get a 404 and there is no
// proxy to the owner backend.
//
// The viewer is strictly read-only: there is no write endpoint at all, and
// the page renders the map with simple-mind-map in readonly mode.
const http = require('http')
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')
const { envValue } = require('./env')
const store = require('./store')

const PORT = Number(envValue('SHARE_PORT', '3002'))
const HOST = envValue('SHARE_HOST', '127.0.0.1')
const STATIC_DIR = path.join(__dirname, 'static')
const ROOT_DIR = path.join(__dirname, '..')

// Read-only assets of the mind map renderer. Only these files may be served.
const STATIC_FILES = {
  '/static/viewer.js': {
    file: path.join(STATIC_DIR, 'viewer.js'),
    type: 'application/javascript; charset=utf-8'
  },
  '/static/viewer.css': {
    file: path.join(STATIC_DIR, 'viewer.css'),
    type: 'text/css; charset=utf-8'
  },
  '/static/boot.js': {
    file: path.join(STATIC_DIR, 'boot.js'),
    type: 'application/javascript; charset=utf-8'
  }
}

const LIB_CANDIDATES = [
  path.join(ROOT_DIR, 'web', 'node_modules', 'simple-mind-map', 'dist', 'simpleMindMap.umd.min.js'),
  path.join(ROOT_DIR, 'web', 'node_modules', 'simple-mind-map', 'dist', 'simpleMindMap.umd.js'),
  path.join(ROOT_DIR, 'node_modules', 'simple-mind-map', 'dist', 'simpleMindMap.umd.min.js')
]

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data: blob: https:; font-src 'self' data: https:; " +
    "connect-src 'self'; media-src 'self' data: blob:; object-src 'none'; " +
    "frame-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
}

// ---------------------------------------------------------------------------
// tiny brute-force guard: a wrong/expired token costs an attacker nothing
// because tokens carry 256 bits of entropy, but throttle it anyway.
// ---------------------------------------------------------------------------
const FAIL_WINDOW_MS = 60 * 1000
const FAIL_LIMIT = 30
const failures = new Map()

function isThrottled(ip) {
  const now = Date.now()
  const list = (failures.get(ip) || []).filter(t => now - t < FAIL_WINDOW_MS)
  failures.set(ip, list)
  return list.length >= FAIL_LIMIT
}

function recordFailure(ip) {
  const now = Date.now()
  const list = (failures.get(ip) || []).filter(t => now - t < FAIL_WINDOW_MS)
  list.push(now)
  failures.set(ip, list)
}

function clientIp(req) {
  return (req.socket && req.socket.remoteAddress) || 'unknown'
}

// ---------------------------------------------------------------------------
// responses
// ---------------------------------------------------------------------------
function applyHeaders(res, extra = {}) {
  Object.entries({ ...SECURITY_HEADERS, ...extra }).forEach(([k, v]) => res.setHeader(k, v))
}

function sendGzipIfUseful(req, res, buffer, contentType, cacheControl = 'no-store', code = 200) {
  const accept = String(req.headers['accept-encoding'] || '')
  const useGzip = /\bgzip\b/.test(accept) && buffer.length > 1024
  const body = useGzip ? zlib.gzipSync(buffer) : buffer
  applyHeaders(res, {
    'Content-Type': contentType,
    'Content-Length': String(body.length),
    'Cache-Control': cacheControl
  })
  if (useGzip) res.setHeader('Content-Encoding', 'gzip')
  res.writeHead(code)
  if (req.method === 'HEAD') res.end()
  else res.end(body)
}

function sendJson(req, res, code, data) {
  const body = Buffer.from(JSON.stringify(data), 'utf8')
  // reuse the gzip path so multi-megabyte map data stays fast over the tunnel
  sendGzipIfUseful(req, res, body, 'application/json; charset=utf-8', 'no-store', code)
}

function sendHtml(req, res, code, html) {
  // the status code must be passed INTO the writer: headers are flushed there,
  // so setting res.statusCode afterwards would be silently ignored and every
  // browser-facing 404/410 page would come back as HTTP 200.
  sendGzipIfUseful(req, res, Buffer.from(html, 'utf8'), 'text/html; charset=utf-8', 'no-store', code)
}

function notFound(req, res) {
  const wantsHtml = String(req.headers.accept || '').includes('text/html')
  if (wantsHtml) {
    return sendHtml(
      req,
      res,
      404,
      page(
        'Not found',
        '<h1>404 - Not found</h1><p>This endpoint only serves shared mind map links.</p>'
      )
    )
  }
  sendJson(req, res, 404, { error: 'not found' })
}

function gone(req, res) {
  const wantsHtml = String(req.headers.accept || '').includes('text/html')
  if (wantsHtml) {
    return sendHtml(
      req,
      res,
      410,
      page(
        'Link no longer available',
        '<h1>This share link is no longer available</h1>' +
          '<p>It may have expired or been stopped by the owner.</p>'
      )
    )
  }
  sendJson(req, res, 410, { error: 'expired' })
}

function page(title, inner) {
  return (
    '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="robots" content="noindex,nofollow">' +
    `<title>${title}</title>` +
    '<style>body{margin:0;min-height:100vh;display:flex;align-items:center;' +
    'justify-content:center;font-family:Helvetica,Arial,sans-serif;background:#f5f7fa;color:#303133}' +
    'main{max-width:520px;padding:32px;text-align:center}' +
    'h1{font-size:20px;margin-bottom:12px}p{font-size:14px;color:#606266;line-height:1.6}</style>' +
    '</head><body><main>' +
    inner +
    '</main></body></html>'
  )
}

function sendFile(req, res, filePath, contentType, cacheControl = 'public, max-age=3600') {
  let buffer
  try {
    buffer = fs.readFileSync(filePath)
  } catch (e) {
    return notFound(req, res)
  }
  sendGzipIfUseful(req, res, buffer, contentType, cacheControl)
}

function readViewerHtml() {
  return fs.readFileSync(path.join(STATIC_DIR, 'viewer.html'), 'utf8')
}

function findLibrary() {
  return LIB_CANDIDATES.find(p => fs.existsSync(p)) || null
}

// ---------------------------------------------------------------------------
// request handling
// ---------------------------------------------------------------------------
const server = http.createServer((req, res) => {
  let pathname = '/'
  try {
    pathname = new URL(req.url || '/', 'http://localhost').pathname
  } catch (e) {
    pathname = '/'
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    applyHeaders(res)
    res.writeHead(405, { Allow: 'GET, HEAD' })
    return res.end()
  }

  try {
    // --- static, allow-listed assets -------------------------------------
    if (pathname === '/robots.txt') {
      applyHeaders(res, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' })
      res.writeHead(200)
      return res.end('User-agent: *\nDisallow: /\n')
    }

    if (pathname === '/favicon.ico') {
      applyHeaders(res, { 'Cache-Control': 'public, max-age=86400' })
      res.writeHead(204)
      return res.end()
    }

    if (STATIC_FILES[pathname]) {
      const entry = STATIC_FILES[pathname]
      // no-cache: these scripts are tiny, and a cached copy would keep an old
      // bug alive in the browser for minutes after a fix is deployed.
      return sendFile(req, res, entry.file, entry.type, 'no-cache')
    }

    if (pathname === '/vendor/simple-mind-map.js') {
      const lib = findLibrary()
      if (!lib) return notFound(req, res)
      return sendFile(
        req,
        res,
        lib,
        'application/javascript; charset=utf-8',
        'public, max-age=3600'
      )
    }

    // --- landing page (no owner information at all) ----------------------
    if (pathname === '/') {
      return sendHtml(
        req,
        res,
        200,
        page(
          'Shared mind map',
          '<h1>Shared mind map</h1><p>This host only serves read-only mind map ' +
            'share links of the form <code>/s/&lt;link-id&gt;</code>.</p>'
        )
      )
    }

    // --- viewer page ------------------------------------------------------
    const shareMatch = pathname.match(/^\/s\/([^/]+)\/?$/)
    if (shareMatch) {
      const token = decodeURIComponent(shareMatch[1])
      if (isThrottled(clientIp(req))) {
        recordFailure(clientIp(req))
        return sendJson(req, res, 429, { error: 'too many requests' })
      }
      const share = store.get(token)
      if (!share) {
        recordFailure(clientIp(req))
        return gone(req, res)
      }
      let html
      try {
        html = readViewerHtml()
      } catch (e) {
        return sendJson(req, res, 500, { error: 'viewer is not available' })
      }
      return sendHtml(req, res, 200, html.replace(/\{\{TOKEN\}\}/g, token))
    }

    // --- data of exactly one shared mind map ------------------------------
    const dataMatch = pathname.match(/^\/api\/shared\/([^/]+)\/?$/)
    if (dataMatch) {
      const token = decodeURIComponent(dataMatch[1])
      if (isThrottled(clientIp(req))) {
        recordFailure(clientIp(req))
        return sendJson(req, res, 429, { error: 'too many requests' })
      }
      const share = store.get(token)
      if (!share) {
        recordFailure(clientIp(req))
        return gone(req, res)
      }
      let raw
      try {
        raw = fs.readFileSync(share.path, 'utf8')
      } catch (e) {
        // file removed or unreadable => the link is dead as well
        recordFailure(clientIp(req))
        return gone(req, res)
      }
      let data
      try {
        data = JSON.parse(raw)
      } catch (e) {
        return sendJson(req, res, 500, { error: 'invalid mind map data' })
      }
      return sendJson(req, res, 200, {
        name: share.name,
        data,
        expiresAt: share.expiresAt,
        readOnly: true
      })
    }

    // --- lightweight liveness check used by the open viewer --------------
    const statusMatch = pathname.match(/^\/api\/shared\/([^/]+)\/status\/?$/)
    if (statusMatch) {
      const token = decodeURIComponent(statusMatch[1])
      const share = store.get(token)
      if (!share) {
        recordFailure(clientIp(req))
        return gone(req, res)
      }
      let alive = true
      try {
        alive = fs.existsSync(share.path)
      } catch (e) {
        alive = false
      }
      if (!alive) return gone(req, res)
      return sendJson(req, res, 200, {
        valid: true,
        name: share.name,
        expiresAt: share.expiresAt
      })
    }

    return notFound(req, res)
  } catch (e) {
    console.error('[viewer] error', e)
    applyHeaders(res)
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ error: 'internal error' }))
  }
})

server.listen(PORT, HOST, () => {
  console.log(`Mind Map share viewer on http://${HOST}:${PORT}`)
  console.log('Only shared mind maps are served here; owner APIs are not reachable.')
})

server.on('error', e => {
  console.error(`[viewer] failed to start on ${HOST}:${PORT}: ${e.message}`)
  process.exit(1)
})

function shutdown() {
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(0), 1000).unref()
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
