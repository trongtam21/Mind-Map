// Minimal .env loader (no external dependencies).
// Values from the real process environment always win over values in .env,
// so secrets such as NGROK_AUTHTOKEN never have to be hardcoded in source code.
const fs = require('fs')
const path = require('path')

const ROOT_DIR = path.join(__dirname, '..')
const ENV_FILE = path.join(ROOT_DIR, '.env')

let cached = null

function loadEnvFile() {
  if (cached) return cached
  const values = {}
  try {
    const raw = fs.readFileSync(ENV_FILE, 'utf8')
    raw.split(/\r?\n/).forEach(line => {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) return
      const eq = trimmed.indexOf('=')
      if (eq < 0) return
      const key = trimmed.slice(0, eq).trim()
      let value = trimmed.slice(eq + 1).trim()
      if (
        (value.startsWith('"') && value.endsWith('"') && value.length > 1) ||
        (value.startsWith("'") && value.endsWith("'") && value.length > 1)
      ) {
        value = value.slice(1, -1)
      }
      if (key) values[key] = value
    })
  } catch (e) {
    // .env is optional
  }
  cached = values
  return values
}

function envValue(key, fallback = '') {
  const fromProcess = process.env[key]
  if (fromProcess !== undefined && fromProcess !== '') return fromProcess
  const fromFile = loadEnvFile()[key]
  if (fromFile !== undefined && fromFile !== '') return fromFile
  return fallback
}

function envFlag(key, fallback = true) {
  const value = envValue(key, '').toLowerCase()
  if (value === '') return fallback
  return !['0', 'false', 'no', 'off'].includes(value)
}

module.exports = { envValue, envFlag, loadEnvFile, ENV_FILE }
