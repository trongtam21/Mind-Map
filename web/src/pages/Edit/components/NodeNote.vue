<template>
  <div class="nodeNoteContainer">
    <el-dialog
    class="nodeNoteDialog"
    :class="{ noteFullscreen: isFullscreen, previewOnly: previewOnly }"
    :title="$t('nodeNote.title')"
    :visible.sync="dialogVisible"
    :width="isFullscreen ? '100%' : isMobile ? 'calc(100vw - 24px)' : '78vw'"
    :top="isFullscreen ? '0' : isMobile ? '12px' : '8vh'"
    append-to-body
    :close-on-click-modal="false"
  >
    <div class="noteActions">
      <el-button size="small" @click="toggleFullscreen">
        <i :class="isFullscreen ? 'el-icon-copy-document' : 'el-icon-full-screen'"></i>
        {{
          isFullscreen
            ? $t('nodeNote.exitFullscreen')
            : $t('nodeNote.fullscreen')
        }}
      </el-button>
      <el-button size="small" @click="togglePreview">
        <i class="el-icon-view"></i>
        {{ previewOnly ? $t('nodeNote.edit') : $t('nodeNote.preview') }}
      </el-button>
      <span class="saveStatus">{{ $t('nodeNote.autosaved') }}</span>
    </div>
    <div class="noteEditor" ref="noteEditor" @keyup.stop @keydown.stop></div>
  </el-dialog>

  </div>
</template>

<script>
import Editor from '@toast-ui/editor'
import '@toast-ui/editor/dist/toastui-editor.css'
import { isMobile } from 'simple-mind-map/src/utils/index'

// 节点备注内容设置
export default {
  name: 'NodeNote',
  data() {
    return {
      dialogVisible: false,
      note: '',
      activeNodes: [],
      editor: null,
      isMobile: isMobile(),
      appointNode: null,
      previewOnly: false,
      isFullscreen: false,
      editorChangeHandler: null
    }
  },
  watch: {
    dialogVisible(val, oldVal) {
      if (!val && oldVal) {
        this.$bus.$emit('endTextEdit')
        this.appointNode = null
        this.previewOnly = false
        this.isFullscreen = false
        this.updateNoteInfo()
      }
    }
  },
  created() {
    this.$bus.$on('node_active', this.handleNodeActive)
    this.$bus.$on('showNodeNote', this.handleShowNodeNote)
  },
  beforeDestroy() {
    this.$bus.$off('node_active', this.handleNodeActive)
    this.$bus.$off('showNodeNote', this.handleShowNodeNote)
    if (this.editor && this.editorChangeHandler) {
      this.editor.off('change', this.editorChangeHandler)
    }
    if (this.editor && this.editor.destroy) this.editor.destroy()
  },
  methods: {
    handleNodeActive(...args) {
      this.activeNodes = [...args[1]]
      this.updateNoteInfo()
    },

    updateNoteInfo() {
      if (this.activeNodes.length > 0) {
        let firstNode = this.activeNodes[0]
        this.note = firstNode.getData('note') || ''
      } else {
        this.note = ''
      }
    },

    handleShowNodeNote(node, nodes) {
      this.$bus.$emit('startTextEdit')
      if (nodes && nodes.length > 0) {
        this.activeNodes = [...nodes]
      }
      if (node) {
        this.appointNode = node
        this.note = node.getData('note') || ''
      } else {
        this.appointNode = null
        this.updateNoteInfo()
      }
      this.dialogVisible = true
      this.$nextTick(() => {
        if (this.dialogVisible) this.initEditor()
      })
    },

    initEditor() {
      if (!this.editor) {
        this.editor = new Editor({
          el: this.$refs.noteEditor,
          height: '500px',
          initialEditType: 'markdown',
          previewStyle: 'vertical',
          hideModeSwitch: true,
          usageStatistics: false
        })
        this.editorChangeHandler = () => this.saveNote()
        this.editor.on('change', this.editorChangeHandler)
      }
      this.editor.setMarkdown(this.note)
    },

    saveNote() {
      if (!this.editor) return
      this.note = this.editor.getMarkdown()
      const nodes = this.appointNode ? [this.appointNode] : this.activeNodes
      nodes.forEach(node => node.setNote(this.note))
    },

    toggleFullscreen() {
      this.isFullscreen = !this.isFullscreen
      this.$nextTick(() => {
        if (this.editor) this.editor.setHeight(this.isFullscreen ? 'calc(100vh - 150px)' : '500px')
      })
    },

    togglePreview() {
      this.saveNote()
      this.previewOnly = !this.previewOnly
      this.$nextTick(() => {
        if (this.editor) {
          this.editor.changePreviewStyle('vertical')
          this.editor.setHeight(this.previewOnly ? 'calc(100vh - 150px)' : this.isFullscreen ? 'calc(100vh - 150px)' : '500px')
        }
      })
    }
  }
}
</script>

<style lang="less" scoped>
.nodeNoteDialog {
  .noteActions {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 12px;

    .saveStatus {
      margin-left: auto;
      color: #67c23a;
      font-size: 12px;
    }
  }

  .noteEditor {
    height: calc(84vh - 112px);
    min-height: 0;
    overflow: hidden;

    /deep/ .toastui-editor-defaultUI {
      height: 100%;
    }

    /deep/ .toastui-editor-main-container,
    /deep/ .toastui-editor-md-container,
    /deep/ .toastui-editor-md-container .toastui-editor,
    /deep/ .toastui-editor-md-container .toastui-editor-md-preview {
      height: 100%;
    }

    /deep/ .toastui-editor-md-container .toastui-editor-md-preview,
    /deep/ .toastui-editor-md-container .toastui-editor .CodeMirror-scroll {
      overflow-y: auto;
    }
  }

  /deep/ .el-dialog {
    max-height: 84vh;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  /deep/ .el-dialog__body {
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }

  &.previewOnly {
    /deep/ .toastui-editor-defaultUI-toolbar {
      display: none;
    }

    /deep/ .toastui-editor-md-container .toastui-editor {
      display: none;
    }

    /deep/ .toastui-editor-md-container .toastui-editor-md-preview {
      width: 100%;
    }
  }

  &.noteFullscreen {
    margin: 0 !important;
    height: 100vh;

    /deep/ .el-dialog {
      height: 100vh;
      margin-top: 0 !important;
    }

    /deep/ .el-dialog__body {
      height: calc(100vh - 75px);
    }

    /deep/ .el-dialog {
      max-height: 100vh;
    }

    .noteEditor {
      height: calc(100vh - 112px);
    }
  }
}

@media (max-width: 600px) {
  .nodeNoteDialog {
    /deep/ .el-dialog {
      max-height: calc(100vh - 24px);
    }
  }

  .nodeNoteDialog .noteActions {
    flex-wrap: wrap;

    .saveStatus {
      width: 100%;
      margin-left: 0;
    }
  }
}
</style>
