<template>
  <el-dialog
    title="Share Mind Map"
    :visible.sync="visible"
    width="560px"
    append-to-body
    @open="load"
    @closed="stopTimer"
  >
    <div class="shareDialog">
      <div class="fileRow">
        <i class="el-icon-document"></i>
        <span class="fileName" :title="filePath">{{ fileName || filePath }}</span>
      </div>

      <el-alert
        v-if="tunnel && tunnel.active === false"
        type="warning"
        :closable="false"
        show-icon
        style="margin-bottom: 14px"
      >
        <template slot="title">
          ngrok tunnel is not active, so the link only works on this computer.
        </template>
        <div class="tunnelTip">
          {{ (tunnel && tunnel.error) || 'Check NGROK_AUTHTOKEN in your .env file.' }}
        </div>
      </el-alert>

      <div class="section">
        <div class="label">Link expires after</div>
        <el-radio-group v-model="ttlHours" size="small" :disabled="loading">
          <el-radio-button v-for="opt in expiryOptions" :key="opt" :label="opt">
            {{ opt }}h
          </el-radio-button>
        </el-radio-group>
      </div>

      <template v-if="share">
        <div class="section">
          <div class="label">
            Active link
            <span class="muted">· expires {{ formatTime(share.expiresAt) }}</span>
            <span class="countdown" :class="{ warn: remainMs < 5 * 60 * 1000 }">
              ({{ remainText }})
            </span>
          </div>
          <div class="linkRow">
            <el-input :value="link" size="small" readonly ref="linkInput"></el-input>
            <el-button
              type="primary"
              size="small"
              icon="el-icon-document-copy"
              :loading="copying"
              @click="copyLink"
            >
              Copy Share Link
            </el-button>
            <el-button type="danger" size="small" icon="el-icon-circle-close" @click="stopShare">
              Stop
            </el-button>
          </div>
          <div class="hint">
            Anyone with this link can view the map until it expires - no login needed.
            Creating a new link always revokes this one.
          </div>
        </div>
        <div class="section">
          <el-button size="small" :loading="loading" @click="createShare">
            Create new link ({{ ttlHours }}h)
          </el-button>
        </div>
      </template>

      <div v-else class="section">
        <el-button
          type="primary"
          size="small"
          icon="el-icon-share"
          :loading="loading"
          @click="createShare"
        >
          Create Share Link
        </el-button>
      </div>
    </div>

    <div slot="footer">
      <el-button size="small" @click="visible = false">Close</el-button>
    </div>
  </el-dialog>
</template>

<script>
// Share dialog for a single mind map: create a public read-only link,
// copy it, or revoke it. All calls go to the local backend (/api/share/*).
export default {
  name: 'ShareDialog',
  props: {
    value: { type: Boolean, default: false },
    filePath: { type: String, default: '' },
    fileName: { type: String, default: '' }
  },
  data() {
    return {
      loading: false,
      copying: false,
      share: null,
      ttlHours: 24,
      expiryOptions: [1, 6, 24],
      publicBaseUrl: '',
      tunnel: null,
      remainMs: 0,
      timer: null
    }
  },
  computed: {
    visible: {
      get() {
        return this.value
      },
      set(val) {
        this.$emit('input', val)
      }
    },
    link() {
      if (!this.share) return ''
      return `${this.publicBaseUrl}/s/${this.share.token}`
    },
    remainText() {
      const total = Math.max(0, Math.round(this.remainMs / 1000))
      const h = Math.floor(total / 3600)
      const m = Math.floor((total % 3600) / 60)
      const s = total % 60
      if (h > 0) return `${h}h ${m}m left`
      if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s left`
      return `${s}s left`
    }
  },
  watch: {
    value(val) {
      if (val) this.load()
      else this.stopTimer()
    }
  },
  beforeDestroy() {
    this.stopTimer()
  },
  methods: {
    async load() {
      if (!this.filePath) return
      this.loading = true
      try {
        const [cfgRes, shareRes] = await Promise.all([
          fetch('/api/share/config').then(r => r.json()),
          fetch(`/api/share/check?path=${encodeURIComponent(this.filePath)}`).then(r => r.json())
        ])
        if (cfgRes.expiryOptions && cfgRes.expiryOptions.length) {
          this.expiryOptions = cfgRes.expiryOptions
        }
        this.publicBaseUrl = cfgRes.publicBaseUrl || ''
        this.tunnel = cfgRes.tunnel || null
        this.share = shareRes.share || null
        this.startTimer()
      } catch (e) {
        this.$message.error('Cannot reach the backend')
      } finally {
        this.loading = false
      }
    },

    async createShare() {
      this.loading = true
      try {
        const res = await fetch('/api/share/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: this.filePath, ttlHours: this.ttlHours })
        }).then(r => r.json())
        if (res.error) throw new Error(res.error)
        this.share = res.share
        this.publicBaseUrl = this.link.replace(/\/s\/[^/]+$/, '')
        this.startTimer()
        this.$message.success('Share link created')
      } catch (e) {
        this.$message.error(e.message || 'Failed to create share link')
      } finally {
        this.loading = false
      }
    },

    async stopShare() {
      try {
        await this.$confirm(
          'Anyone using this link will lose access immediately.',
          'Stop sharing?',
          { type: 'warning', confirmButtonText: 'Stop sharing', cancelButtonText: 'Cancel' }
        )
      } catch (e) {
        return
      }
      this.loading = true
      try {
        await fetch('/api/share/stop', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: this.share.token })
        }).then(r => r.json())
        this.share = null
        this.remainMs = 0
        this.$message.success('Sharing stopped, the link no longer works')
      } catch (e) {
        this.$message.error('Failed to stop sharing')
      } finally {
        this.loading = false
      }
    },

    async copyLink() {
      const link = this.link
      let ok = false
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          try {
            await navigator.clipboard.writeText(link)
            ok = true
          } catch (e) {
            // clipboard API refused (permissions / insecure context): fall back
          }
        }
        if (!ok) {
          const input = this.$refs.linkInput.$el.querySelector('input')
          input.focus()
          input.select()
          ok = document.execCommand('copy')
        }
      } catch (e) {
        ok = false
      }
      if (ok) {
        this.copying = true
        this.$message.success('Share link copied')
        setTimeout(() => (this.copying = false), 800)
      } else {
        this.$message.error('Copy failed, please copy manually')
      }
    },

    startTimer() {
      this.stopTimer()
      this.tick()
      this.timer = setInterval(this.tick, 1000)
    },

    stopTimer() {
      if (this.timer) clearInterval(this.timer)
      this.timer = null
    },

    tick() {
      if (!this.share) {
        this.remainMs = 0
        return
      }
      this.remainMs = this.share.expiresAt - Date.now()
      if (this.remainMs <= 0) {
        // link expired: the backend already refuses it, drop it in the UI too
        this.share = null
        this.remainMs = 0
        this.stopTimer()
        this.$message.warning('The share link has expired')
      }
    },

    formatTime(ts) {
      if (!ts) return ''
      const d = new Date(ts)
      const pad = n => String(n).padStart(2, '0')
      return `${pad(d.getHours())}:${pad(d.getMinutes())} on ${pad(d.getDate())}/${pad(
        d.getMonth() + 1
      )}/${d.getFullYear()}`
    }
  }
}
</script>

<style lang="less" scoped>
.shareDialog {
  font-size: 13px;

  .fileRow {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 10px;
    background: #f5f7fa;
    border-radius: 6px;
    margin-bottom: 16px;

    .fileName {
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .section {
    margin-bottom: 16px;

    .label {
      margin-bottom: 8px;
      color: #303133;
    }

    .muted {
      color: #909399;
      font-weight: normal;
    }

    .countdown {
      color: #409eff;

      &.warn {
        color: #e6a23c;
      }
    }
  }

  .linkRow {
    display: flex;
    gap: 8px;
    align-items: center;

    .el-input {
      flex: 1;
    }
  }

  .hint {
    margin-top: 8px;
    font-size: 12px;
    color: #909399;
    line-height: 1.5;
  }

  .tunnelTip {
    font-size: 12px;
    color: #e6a23c;
  }
}
</style>
