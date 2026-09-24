// Share records for mind maps.
//
// A share record maps a random, unguessable token to exactly one .smm file.
// Only the public viewer server reads this store; it never exposes anything
// else (no file tree, no dashboard, no owner APIs).
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const { envValue } = require('./env')

const HOME = process.env.HOME || '/home/kali'
const STORE_FILE = envValue('SHARE_STORE_FILE', path.join(HOME, '.mind-map-shares.json'))

// Allowed expiry options (hours)
const EXPIRY_OPTIONS_HOURS = [1, 6, 24]
// 32 random bytes => 43 URL-safe chars, 256 bits of entropy (never a sequential id)
const TOKEN_BYTES = 32

function generateToken() {
  const bytes = crypto.randomBytes(TOKEN_BYTES)
  try {
    return bytes.toString('base64url')
  } catch (e) {
    return bytes.toString('hex')
  }
}

function readAll() {
  try {
    const parsed = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8'))
    if (!parsed || typeof parsed !== 'object') return {}
    if (!parsed.shares || typeof parsed.shares !== 'object') return {}
    return parsed.shares
  } catch (e) {
    return {}
  }
}

function writeAll(shares) {
  const tmp = `${STORE_FILE}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmp, JSON.stringify({ version: 1, shares }, null, 2), { mode: 0o600 })
  fs.renameSync(tmp, STORE_FILE)
  try {
    fs.chmodSync(STORE_FILE, 0o600)
  } catch (e) {
    /* ignore */
  }
}

function isActive(share, now = Date.now()) {
  return !!share && typeof share.expiresAt === 'number' && share.expiresAt > now
}

// Constant time-ish token lookup (compares sha256 digests) to avoid leaking
// token prefixes through timing.
function tokensMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const ha = crypto.createHash('sha256').update(a, 'utf8').digest()
  const hb = crypto.createHash('sha256').update(b, 'utf8').digest()
  return crypto.timingSafeEqual(ha, hb)
}

// Drop expired/revoked records. The backend is the only writer.
function prune() {
  const shares = readAll()
  const now = Date.now()
  let changed = false
  Object.keys(shares).forEach(token => {
    if (!isActive(shares[token], now)) {
      delete shares[token]
      changed = true
    }
  })
  if (changed) writeAll(shares)
  return shares
}

function list() {
  return Object.values(prune()).sort((a, b) => b.createdAt - a.createdAt)
}

function findByPath(filePath) {
  if (!filePath) return null
  return list().find(share => share.path === filePath) || null
}

// Public lookup used by the viewer: returns null as soon as the link is
// expired or revoked, so a stale link dies immediately.
function get(token) {
  if (typeof token !== 'string' || !token) return null
  const shares = readAll()
  const found = Object.keys(shares).find(key => tokensMatch(key, token))
  if (!found) return null
  const share = shares[found]
  if (!isActive(share)) return null
  return share
}

function validatePath(filePath) {
  if (!filePath || typeof filePath !== 'string') throw new Error('path required')
  if (!path.isAbsolute(filePath)) throw new Error('absolute path required')
  if (!/\.(smm|json)$/i.test(filePath)) throw new Error('only .smm mind maps can be shared')
  let stat = null
  try {
    stat = fs.statSync(filePath)
  } catch (e) {
    throw new Error('file not found')
  }
  if (!stat.isFile()) throw new Error('file not found')
  return stat
}

// Create (or rotate) the share of one mind map.
// One mind map can only have a single active link: creating a new one always
// revokes the previous token, so old links die immediately.
function create({ filePath, ttlHours }) {
  if (typeof filePath !== 'string' || !filePath) throw new Error('path required')
  // collapse ./ and ../ so the same file always maps to one canonical path
  // (otherwise a traversal-style path would silently create a second,
  // differently-spelled share of the same mind map)
  filePath = path.normalize(filePath)
  const ttl = Number(ttlHours)
  if (!EXPIRY_OPTIONS_HOURS.includes(ttl)) {
    throw new Error(`ttl must be one of: ${EXPIRY_OPTIONS_HOURS.join(', ')} hours`)
  }
  validatePath(filePath)
  const shares = prune()
  Object.keys(shares).forEach(token => {
    if (shares[token].path === filePath) delete shares[token]
  })
  const token = generateToken()
  const now = Date.now()
  shares[token] = {
    token,
    path: filePath,
    name: path.basename(filePath),
    createdAt: now,
    expiresAt: now + ttl * 60 * 60 * 1000
  }
  writeAll(shares)
  return shares[token]
}

function stop(token) {
  if (typeof token !== 'string' || !token) return false
  const shares = readAll()
  const found = Object.keys(shares).find(key => tokensMatch(key, token))
  if (!found) return false
  delete shares[found]
  writeAll(shares)
  return true
}

function stopByPath(filePath) {
  const shares = readAll()
  let removed = false
  Object.keys(shares).forEach(token => {
    if (shares[token].path === filePath) {
      delete shares[token]
      removed = true
    }
  })
  if (removed) writeAll(shares)
  return removed
}

module.exports = {
  STORE_FILE,
  EXPIRY_OPTIONS_HOURS,
  list,
  findByPath,
  get,
  create,
  stop,
  stopByPath
}
