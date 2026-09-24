<template>
  <el-dialog
    class="nodeAttachmentDialog"
    :title="$t('attachment.title')"
    :visible.sync="dialogVisible"
    :width="isMobile ? '90%' : '520px'"
    append-to-body
  >
    <div v-if="currentAttachment" class="attachmentCurrent">
      <i class="el-icon-paperclip"></i>
      <span class="attachmentName" :title="currentAttachment.name">
        {{ currentAttachment.name }}
      </span>
      <el-button type="text" @click="openAttachment(currentAttachment)">
        {{ $t('attachment.open') }}
      </el-button>
    </div>
    <div v-else class="attachmentEmpty">
      {{ $t('attachment.empty') }}
    </div>

    <input
      ref="fileInput"
      class="fileInput"
      type="file"
      @change="handleFileChange"
    />
    <el-button type="primary" icon="el-icon-paperclip" @click="selectFile">
      {{ currentAttachment ? $t('attachment.replace') : $t('attachment.choose') }}
    </el-button>
    <el-button
      v-if="currentAttachment"
      type="danger"
      plain
      @click="removeAttachment"
    >
      {{ $t('attachment.remove') }}
    </el-button>
  </el-dialog>
</template>

<script>
import { isMobile } from 'simple-mind-map/src/utils/index'

export default {
  name: 'NodeAttachment',
  data() {
    return {
      dialogVisible: false,
      activeNodes: [],
      isMobile: isMobile()
    }
  },
  computed: {
    currentAttachment() {
      const node = this.activeNodes[0]
      if (!node) return null
      const data = node.getData()
      if (!data.attachmentUrl) return null
      return {
        url: data.attachmentUrl,
        name: data.attachmentName || this.$t('attachment.unnamed')
      }
    }
  },
  created() {
    this.$bus.$on('node_active', this.handleNodeActive)
    this.$bus.$on('showNodeAttachment', this.handleShowNodeAttachment)
    this.$bus.$on('node_attachmentClick', this.handleNodeAttachmentClick)
  },
  beforeDestroy() {
    this.$bus.$off('node_active', this.handleNodeActive)
    this.$bus.$off('showNodeAttachment', this.handleShowNodeAttachment)
    this.$bus.$off('node_attachmentClick', this.handleNodeAttachmentClick)
  },
  methods: {
    handleNodeActive(...args) {
      this.activeNodes = [...args[1]]
    },

    handleShowNodeAttachment(nodes) {
      if (nodes && nodes.length) this.activeNodes = [...nodes]
      this.dialogVisible = true
    },

    selectFile() {
      this.$refs.fileInput.click()
    },

    handleFileChange(event) {
      const file = event.target.files && event.target.files[0]
      event.target.value = ''
      if (!file || !this.activeNodes.length) return

      const reader = new FileReader()
      reader.onload = () => {
        this.activeNodes.forEach(node => {
          node.setAttachment(reader.result, file.name)
        })
        this.$message.success(this.$t('attachment.saved'))
      }
      reader.onerror = () => {
        this.$message.error(this.$t('attachment.readFailed'))
      }
      reader.readAsDataURL(file)
    },

    removeAttachment() {
      this.activeNodes.forEach(node => node.setAttachment('', ''))
      this.$message.success(this.$t('attachment.removed'))
    },

    handleNodeAttachmentClick(node) {
      const data = node.getData()
      if (data.attachmentUrl) {
        this.openAttachment({
          url: data.attachmentUrl,
          name: data.attachmentName || this.$t('attachment.unnamed')
        })
      }
    },

    openAttachment(attachment) {
      const link = document.createElement('a')
      link.href = attachment.url
      link.download = attachment.name
      link.target = '_blank'
      link.rel = 'noopener'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    }
  }
}
</script>

<style lang="less" scoped>
.nodeAttachmentDialog {
  .attachmentCurrent {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 18px;
    padding: 10px 12px;
    border: 1px solid #ebeef5;
    border-radius: 4px;
  }

  .attachmentName {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .attachmentEmpty {
    margin-bottom: 18px;
    color: #909399;
  }

  .fileInput {
    display: none;
  }
}
</style>
