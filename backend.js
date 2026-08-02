const http = require('http')
const fs = require('fs')
const path = require('path')

const PORT = 3001
const CONFIG_FILE = path.join(process.env.HOME || '/home/kali', '.mind-map-config.json')

function readConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'))
  } catch {}
  return { folder: null }
}

function writeConfig(config) {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2))
}

function buildTree(dirPath) {
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true })
    const dirs = []
    const files = []
    for (const e of entries) {
      if (e.name.startsWith('.')) continue
      const fullPath = path.join(dirPath, e.name)
      if (e.isDirectory()) {
        dirs.push({ name: e.name, path: fullPath, type: 'directory', children: buildTree(fullPath) })
      } else if (/\.(smm|xmind|md|json)$/.test(e.name)) {
        files.push({ name: e.name, path: fullPath, type: 'file', enableEdit: /\.smm$/.test(e.name), leaf: true })
      }
    }
    return [...dirs, ...files]
  } catch { return [] }
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = ''
    req.on('data', c => (body += c))
    req.on('end', () => { try { resolve(JSON.parse(body)) } catch { resolve({}) } })
    req.on('error', reject)
  })
}

function parseQuery(url) {
  const q = {}
  const idx = url.indexOf('?')
  if (idx < 0) return q
  url.slice(idx + 1).split('&').forEach(pair => {
    const [k, v] = pair.split('=')
    if (k) q[decodeURIComponent(k)] = decodeURIComponent(v || '')
  })
  return q
}

function json(res, code, data) {
  res.writeHead(code, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(data))
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')

  if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return }

  const urlPath = req.url.split('?')[0]
  const query = parseQuery(req.url)

  try {
    if (req.method === 'GET' && urlPath === '/config') {
      return json(res, 200, readConfig())
    }

    if (req.method === 'POST' && urlPath === '/config') {
      const body = await parseBody(req)
      if (!body.folder) return json(res, 400, { error: 'folder required' })
      if (!fs.existsSync(body.folder)) fs.mkdirSync(body.folder, { recursive: true })
      writeConfig({ ...readConfig(), folder: body.folder })
      return json(res, 200, { ok: true })
    }

    if (req.method === 'GET' && urlPath === '/ls') {
      const dirPath = query.path || process.env.HOME || '/home/kali'
      try {
        const entries = fs.readdirSync(dirPath, { withFileTypes: true })
        const dirs = entries
          .filter(e => !e.name.startsWith('.') && e.isDirectory())
          .map(e => ({ name: e.name, path: path.join(dirPath, e.name) }))
        const parent = path.dirname(dirPath)
        return json(res, 200, { path: dirPath, dirs, parent: parent !== dirPath ? parent : null })
      } catch {
        return json(res, 200, { path: dirPath, dirs: [], parent: null })
      }
    }

    if (req.method === 'GET' && urlPath === '/tree') {
      const config = readConfig()
      const folder = query.path || config.folder
      if (!folder || !fs.existsSync(folder)) return json(res, 200, { tree: [], folder: null })
      return json(res, 200, { tree: buildTree(folder), folder })
    }

    if (req.method === 'GET' && urlPath === '/file') {
      if (!query.path || !fs.existsSync(query.path)) return json(res, 404, { error: 'not found' })
      const content = fs.readFileSync(query.path, 'utf8')
      return json(res, 200, { data: JSON.parse(content) })
    }

    if (req.method === 'POST' && urlPath === '/save') {
      const body = await parseBody(req)
      if (body.path) {
        // file-specific save
        const dir = path.dirname(body.path)
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
        fs.writeFileSync(body.path, JSON.stringify(body.data, null, 2))
      } else {
        // generic backup save to ~/Mind-Map-Saves/mindmap.json
        const saveDir = path.join(process.env.HOME || '/home/kali', 'Mind-Map-Saves')
        if (!fs.existsSync(saveDir)) fs.mkdirSync(saveDir, { recursive: true })
        fs.writeFileSync(path.join(saveDir, 'mindmap.json'), JSON.stringify(body, null, 2))
      }
      return json(res, 200, { ok: true })
    }

    if (req.method === 'POST' && urlPath === '/mkdir') {
      const body = await parseBody(req)
      if (!body.path) return json(res, 400, { error: 'path required' })
      fs.mkdirSync(body.path, { recursive: true })
      return json(res, 200, { ok: true })
    }

    if (req.method === 'POST' && urlPath === '/rename') {
      const body = await parseBody(req)
      if (!body.oldPath || !body.newPath) return json(res, 400, { error: 'oldPath and newPath required' })
      fs.renameSync(body.oldPath, body.newPath)
      return json(res, 200, { ok: true })
    }

    if (req.method === 'POST' && urlPath === '/delete') {
      const body = await parseBody(req)
      if (!body.path) return json(res, 400, { error: 'path required' })
      const stat = fs.statSync(body.path)
      if (stat.isDirectory()) fs.rmSync(body.path, { recursive: true, force: true })
      else fs.unlinkSync(body.path)
      return json(res, 200, { ok: true })
    }

    json(res, 404, { error: 'not found' })
  } catch (e) {
    console.error(e)
    json(res, 500, { error: e.message })
  }
})

server.listen(PORT, () => {
  const cfg = readConfig()
  console.log(`Mind Map backend on port ${PORT}`)
  if (cfg.folder) console.log(`Folder: ${cfg.folder}`)
})
