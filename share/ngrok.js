// ngrok tunnel manager.
//
// The tunnel only ever forwards to the public read-only viewer server
// (SHARE_PORT). The owner dashboard, the file APIs and the editor are never
// exposed to the internet.
//
// The authtoken is read from .env (or the process environment) and passed to
// ngrok through its environment - it is never put on the command line.
const http = require('http')
const { spawn } = require('child_process')
const { envValue, envFlag } = require('./env')

const NGROK_API = { host: '127.0.0.1', port: 4040 }

class NgrokManager {
  constructor({ port, bin, token, domain, enabled } = {}) {
    this.port = String(port || envValue('SHARE_PORT', '3002'))
    this.bin = bin || envValue('NGROK_PATH', 'ngrok')
    this.token = token !== undefined ? token : envValue('NGROK_AUTHTOKEN', '')
    this.domain = domain !== undefined ? domain : envValue('NGROK_DOMAIN', '')
    this.enabled = enabled !== undefined ? enabled : envFlag('NGROK_ENABLED', true)
    this.proc = null
    this.lastError = null
    this.lastSpawnAttempt = 0
  }

  get enabledReason() {
    if (!this.enabled) return 'ngrok is disabled (NGROK_ENABLED=false)'
    if (!this.token && !this.domain) {
      return 'NGROK_AUTHTOKEN is missing - add it to the .env file (see .env.example)'
    }
    return null
  }

  // Start the tunnel. Never throws: failures are reported through getStatus().
  start() {
    const reason = this.enabledReason
    if (reason) {
      this.lastError = reason
      return false
    }
    return this.spawn()
  }

  spawn() {
    if (this.proc) return true
    if (Date.now() - this.lastSpawnAttempt < 30000 && this.lastSpawnAttempt) return false
    const args = ['http', this.port, '--log=stdout']
    if (this.domain) args.push('--url', this.domain)
    const env = { ...process.env }
    if (this.token) env.NGROK_AUTHTOKEN = this.token
    try {
      this.proc = spawn(this.bin, args, { env, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (e) {
      this.lastError = `failed to start ngrok: ${e.message}`
      this.lastSpawnAttempt = Date.now()
      return false
    }
    this.lastSpawnAttempt = Date.now()
    const forward = chunk => {
      chunk
        .toString()
        .split(/\r?\n/)
        .filter(Boolean)
        .forEach(line => console.log(`[ngrok] ${line}`))
    }
    this.proc.stdout.on('data', forward)
    this.proc.stderr.on('data', forward)
    this.proc.on('error', e => {
      this.lastError = `ngrok error: ${e.message}`
      this.proc = null
    })
    this.proc.on('exit', (code, signal) => {
      this.lastError = `ngrok exited (${signal || code})`
      this.proc = null
    })
    return true
  }

  stop() {
    if (this.proc) {
      try {
        this.proc.kill('SIGTERM')
      } catch (e) {
        /* ignore */
      }
    }
    this.proc = null
  }

  // Read the public url from the local ngrok inspection API.
  // This also works when the tunnel was started manually by the user.
  fetchTunnels() {
    return new Promise(resolve => {
      const req = http.get(
        { ...NGROK_API, path: '/api/tunnels', timeout: 1500 },
        res => {
          let body = ''
          res.setEncoding('utf8')
          res.on('data', chunk => (body += chunk))
          res.on('end', () => {
            try {
              const parsed = JSON.parse(body)
              resolve(Array.isArray(parsed.tunnels) ? parsed.tunnels : [])
            } catch (e) {
              resolve([])
            }
          })
        }
      )
      req.on('timeout', () => {
        req.destroy()
        resolve([])
      })
      req.on('error', () => resolve([]))
    })
  }

  async getStatus() {
    const tunnels = await this.fetchTunnels()
    const mine = tunnels.filter(t => {
      const addr = String((t.config && t.config.addr) || '')
      const url = String(t.public_url || '')
      return addr.includes(this.port) || url.includes(this.port)
    })
    const tunnel = mine.find(t => /^https:\/\//.test(t.public_url || '')) || mine[0]
    if (tunnel && tunnel.public_url) {
      return {
        enabled: this.enabled,
        active: true,
        publicUrl: tunnel.public_url,
        error: null
      }
    }
    // No tunnel yet: try (re)starting it, throttled.
    const reason = this.enabledReason
    if (!reason && !this.proc) this.spawn()
    return {
      enabled: this.enabled,
      active: false,
      publicUrl: null,
      error: reason || this.lastError || (this.proc ? 'ngrok is starting…' : 'ngrok tunnel is not running')
    }
  }

  // Best effort base url used to build share links.
  async getPublicBaseUrl() {
    const status = await this.getStatus()
    if (status.publicUrl) return status.publicUrl
    const configured = envValue('NGROK_PUBLIC_URL', '')
    if (configured) return configured.replace(/\/$/, '')
    return `http://localhost:${this.port}`
  }
}

module.exports = NgrokManager
