<template>
  <div class="toolbarContainer" :class="{ isDark: isDark }">
    <div class="toolbar" ref="toolbarRef">
      <!-- 节点操作 -->
      <div class="toolbarBlock">
        <ToolbarNodeBtnList :list="horizontalList"></ToolbarNodeBtnList>
        <!-- 更多 -->
        <el-popover
          v-model="popoverShow"
          placement="bottom-end"
          width="120"
          trigger="hover"
          v-if="showMoreBtn"
          :style="{ marginLeft: horizontalList.length > 0 ? '20px' : 0 }"
        >
          <ToolbarNodeBtnList
            dir="v"
            :list="verticalList"
            @click.native="popoverShow = false"
          ></ToolbarNodeBtnList>
          <div slot="reference" class="toolbarBtn">
            <span class="icon iconfont icongongshi"></span>
            <span class="text">{{ $t('toolbar.more') }}</span>
          </div>
        </el-popover>
      </div>
      <!-- 导出 -->
      <div class="toolbarBlock">
        <div class="toolbarBtn" @click="openDirectory" v-if="!isMobile">
          <span class="icon iconfont icondakai"></span>
          <span class="text">{{ $t('toolbar.directory') }}</span>
        </div>
        <el-tooltip
          effect="dark"
          :content="$t('toolbar.newFileTip')"
          placement="bottom"
          v-if="!isMobile"
        >
          <div class="toolbarBtn" @click="createNewLocalFile">
            <span class="icon iconfont iconxinjian"></span>
            <span class="text">{{ $t('toolbar.newFile') }}</span>
          </div>
        </el-tooltip>
        <el-tooltip
          effect="dark"
          :content="$t('toolbar.openFileTip')"
          placement="bottom"
          v-if="!isMobile"
        >
          <div class="toolbarBtn" @click="openLocalFile">
            <span class="icon iconfont iconwenjian1"></span>
            <span class="text">{{ $t('toolbar.openFile') }}</span>
          </div>
        </el-tooltip>
        <div class="toolbarBtn" @click="saveLocalFile" v-if="!isMobile">
          <span class="icon iconfont iconlingcunwei"></span>
          <span class="text">{{ $t('toolbar.saveAs') }}</span>
        </div>
        <div class="toolbarBtn" @click="$bus.$emit('showImport')">
          <span class="icon iconfont icondaoru"></span>
          <span class="text">{{ $t('toolbar.import') }}</span>
        </div>
        <div
          class="toolbarBtn"
          @click="$bus.$emit('showExport')"
        >
          <span class="icon iconfont iconexport"></span>
          <span class="text">{{ $t('toolbar.export') }}</span>
        </div>
        <el-tooltip
          effect="dark"
          content="Share this mind map online"
          placement="bottom"
          v-if="!isMobile"
        >
          <div class="toolbarBtn" @click="shareCurrentFile" style="margin-right: 0;">
            <span class="icon iconfont iconchaolianjie"></span>
            <span class="text">Share</span>
          </div>
        </el-tooltip>
        <!-- 本地文件树 -->
        <div
          class="fileTreeBox"
          v-if="fileTreeVisible"
          :class="{ expand: fileTreeExpand }"
        >
          <div class="fileTreeToolbar">
            <div class="fileTreeName" @click="openFolderDialog" :title="currentFolder || 'Click to select folder'">
              <i class="el-icon-folder" style="margin-right:4px"></i>{{ rootDirName || 'Select Folder' }}
            </div>
            <div class="fileTreeActionList">
              <i class="btn el-icon-document-add" @click.stop="showNewFile(currentFolder)" title="New File"></i>
              <i class="btn el-icon-folder-add" @click.stop="showNewFolder(currentFolder)" title="New Folder"></i>
              <i class="btn el-icon-refresh" @click.stop="loadTree" title="Refresh"></i>
              <i
                class="btn"
                :class="[fileTreeExpand ? 'el-icon-arrow-up' : 'el-icon-arrow-down']"
                @click="fileTreeExpand = !fileTreeExpand"
              ></i>
              <i class="btn el-icon-close" @click="fileTreeVisible = false"></i>
            </div>
          </div>
          <div class="fileTreeWrap">
            <div v-if="!currentFolder" class="noFolderTip">
              <i class="el-icon-folder-opened" style="font-size:32px;color:#ccc"></i>
              <p style="margin-top:8px;color:#999;font-size:12px">Click folder name above<br>to select a folder</p>
            </div>
            <el-tree
              v-else
              ref="fileTree"
              :data="fileTreeData"
              :props="fileTreeProps"
              :expand-on-click-node="false"
              :current-node-key="currentFilePath"
              node-key="path"
              highlight-current
              default-expand-all
              @node-click="onTreeNodeClick"
            >
              <span class="customTreeNode" slot-scope="{ node, data }">
                <div class="treeNodeInfo">
                  <i
                    class="treeNodeIcon iconfont"
                    :class="[data.type === 'file' ? 'iconwenjian' : 'icondakai']"
                  ></i>
                  <span class="treeNodeName">{{ node.label }}</span>
                </div>
                <div class="treeNodeBtnList">
                  <i
                    v-if="data.type === 'file' && data.enableEdit"
                    class="el-icon-share treeAction"
                    @click.stop="openShareDialog(data.path, data.name)"
                    title="Share"
                  ></i>
                  <i v-if="data.type === 'directory'" class="el-icon-document-add treeAction" @click.stop="showNewFile(data.path)" title="New File"></i>
                  <i v-if="data.type === 'directory'" class="el-icon-folder-add treeAction" @click.stop="showNewFolder(data.path)" title="New Folder"></i>
                  <i class="el-icon-edit treeAction" @click.stop="showRename(data)" title="Rename"></i>
                  <i class="el-icon-delete treeAction" @click.stop="deleteNode(data)" title="Delete"></i>
                </div>
              </span>
            </el-tree>
          </div>
        </div>
        <!-- Folder select dialog -->
        <el-dialog
          title="Select Folder"
          :visible.sync="folderDialogVisible"
          width="480px"
          append-to-body
          @closed="browseVisible = false"
        >
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
            <el-input
              v-model="folderInput"
              placeholder="/home/kali/Mind-Maps"
              clearable
              @keyup.enter.native="confirmFolder"
              style="flex:1"
            ></el-input>
            <el-button
              icon="el-icon-folder-opened"
              @click="toggleBrowse"
              :type="browseVisible ? 'primary' : ''"
            >Browse</el-button>
          </div>
          <div v-if="browseVisible" class="dirBrowser">
            <div class="dirBrowserPath">
              <i
                class="el-icon-arrow-up dirBrowserUp"
                @click="browseUp"
                :class="{ disabled: !browseParent }"
                title="Go up"
              ></i>
              <span class="dirBrowserCurrent">{{ browsePath }}</span>
              <el-button type="success" size="mini" @click="selectBrowsePath" style="margin-left:auto;flex-shrink:0">
                Select
              </el-button>
            </div>
            <div class="dirBrowserList">
              <div v-if="browseDirs.length === 0" class="dirBrowserEmpty">No subdirectories</div>
              <div
                v-for="dir in browseDirs"
                :key="dir.path"
                class="dirItem"
                @click="browseInto(dir.path)"
              >
                <i class="el-icon-folder" style="color:#e6a817;margin-right:6px"></i>
                {{ dir.name }}
              </div>
            </div>
          </div>
          <p style="margin-top:8px;font-size:12px;color:#909399">Path will be created automatically if it does not exist.</p>
          <div slot="footer">
            <el-button @click="folderDialogVisible = false">Cancel</el-button>
            <el-button type="primary" @click="confirmFolder">Confirm</el-button>
          </div>
        </el-dialog>
        <!-- Name input dialog -->
        <el-dialog
          :title="nameDialogTitle"
          :visible.sync="nameDialogVisible"
          width="360px"
          append-to-body
        >
          <el-input
            v-model="nameInput"
            :placeholder="nameDialogPlaceholder"
            clearable
            @keyup.enter.native="confirmNameInput"
          ></el-input>
          <div slot="footer">
            <el-button @click="nameDialogVisible = false">Cancel</el-button>
            <el-button type="primary" @click="confirmNameInput">Confirm</el-button>
          </div>
        </el-dialog>
      </div>
    </div>
    <NodeImage></NodeImage>
    <NodeHyperlink></NodeHyperlink>
    <NodeIcon></NodeIcon>
    <NodeNote></NodeNote>
    <NodeAttachment></NodeAttachment>
    <NodeTag></NodeTag>
    <Export></Export>
    <Import ref="ImportRef"></Import>
    <ShareDialog
      v-model="shareVisible"
      :file-path="sharePath"
      :file-name="shareName"
    ></ShareDialog>
  </div>
</template>

<script>
import NodeImage from './NodeImage.vue'
import NodeHyperlink from './NodeHyperlink.vue'
import NodeIcon from './NodeIcon.vue'
import NodeNote from './NodeNote.vue'
import NodeAttachment from './NodeAttachment.vue'
import NodeTag from './NodeTag.vue'
import Export from './Export.vue'
import Import from './Import.vue'
import ShareDialog from './ShareDialog.vue'
import { mapState } from 'vuex'
import { Notification } from 'element-ui'
import exampleData from 'simple-mind-map/example/exampleData'
import { getData } from '../../../api'
import ToolbarNodeBtnList from './ToolbarNodeBtnList.vue'
import { throttle, isMobile } from 'simple-mind-map/src/utils/index'

// 工具栏
let fileHandle = null
const defaultBtnList = [
  'back',
  'forward',
  'painter',
  'siblingNode',
  'childNode',
  'deleteNode',
  'note',
  'tag',
  'summary',
  'associativeLine',
  'formula',
  'attachment',
  'outerFrame',
  'annotation',
  'ai'
]

export default {
  components: {
    NodeImage,
    NodeHyperlink,
    NodeIcon,
    NodeNote,
    NodeAttachment,
    NodeTag,
    Export,
    Import,
    ShareDialog,
    ToolbarNodeBtnList
  },
  data() {
    return {
      isMobile: isMobile(),
      shareVisible: false,
      sharePath: '',
      shareName: '',
      horizontalList: [],
      verticalList: [],
      showMoreBtn: true,
      popoverShow: false,
      fileTreeProps: {
        label: 'name',
        children: 'children'
      },
      fileTreeVisible: false,
      fileTreeData: [],
      rootDirName: '',
      fileTreeExpand: true,
      currentFilePath: null,
      currentFolder: null,
      isFullDataFile: true,
      pendingSave: false,
      folderDialogVisible: false,
      folderInput: '',
      nameDialogVisible: false,
      nameDialogTitle: '',
      nameDialogPlaceholder: '',
      nameInput: '',
      nameDialogCallback: null,
      browseVisible: false,
      browsePath: '',
      browseDirs: [],
      browseParent: null
    }
  },
  computed: {
    ...mapState({
      isDark: state => state.localConfig.isDark,
      isHandleLocalFile: state => state.isHandleLocalFile,
      openNodeRichText: state => state.localConfig.openNodeRichText,
      enableAi: state => state.localConfig.enableAi
    }),

    btnLit() {
      let res = [...defaultBtnList]
      if (!this.openNodeRichText) {
        res = res.filter(item => {
          return item !== 'formula'
        })
      }
      if (!this.enableAi) {
        res = res.filter(item => {
          return item !== 'ai'
        })
      }
      return res
    }
  },
  watch: {
    isHandleLocalFile(val) {
      if (!val) {
        Notification.closeAll()
      }
    },
    btnLit: {
      deep: true,
      handler() {
        this.computeToolbarShow()
      }
    }
  },
  created() {
    this.$bus.$on('write_local_file', this.onWriteLocalFile)
  },
  mounted() {
    this.computeToolbarShow()
    this.computeToolbarShowThrottle = throttle(this.computeToolbarShow, 300)
    window.addEventListener('resize', this.computeToolbarShowThrottle)
    this.$bus.$on('lang_change', this.computeToolbarShowThrottle)
    window.addEventListener('beforeunload', this.onUnload)
    this.$bus.$on('node_note_dblclick', this.onNodeNoteDblclick)
  },
  beforeDestroy() {
    this.$bus.$off('write_local_file', this.onWriteLocalFile)
    window.removeEventListener('resize', this.computeToolbarShowThrottle)
    this.$bus.$off('lang_change', this.computeToolbarShowThrottle)
    window.removeEventListener('beforeunload', this.onUnload)
    this.$bus.$off('node_note_dblclick', this.onNodeNoteDblclick)
  },
  methods: {
    // 计算工具按钮如何显示
    computeToolbarShow() {
      if (!this.$refs.toolbarRef) return
      const windowWidth = window.innerWidth - 40
      const all = [...this.btnLit]
      let index = 1
      const loopCheck = () => {
        if (index > all.length) return done()
        this.horizontalList = all.slice(0, index)
        this.$nextTick(() => {
          const width = this.$refs.toolbarRef.getBoundingClientRect().width
          if (width < windowWidth) {
            index++
            loopCheck()
          } else if (index > 0 && width > windowWidth) {
            index--
            this.horizontalList = all.slice(0, index)
            done()
          }
        })
      }
      const done = () => {
        this.verticalList = all.slice(index)
        this.showMoreBtn = this.verticalList.length > 0
      }
      loopCheck()
    },

    // 监听本地文件读写 (auto-save debounced)
    onWriteLocalFile(content) {
      clearTimeout(this.timer)
      if (this.currentFilePath && this.isHandleLocalFile) {
        this.pendingSave = true
        this.timer = setTimeout(() => {
          this.writeLocalFile(content)
        }, 1000)
      }
    },

    onUnload(e) {
      if (this.pendingSave) {
        const msg = '存在未保存的数据'
        e.returnValue = msg
        return msg
      }
    },

    // Load file tree from backend
    async loadTree() {
      try {
        const res = await fetch('/api/tree').then(r => r.json())
        this.fileTreeData = res.tree || []
        if (res.folder) {
          this.currentFolder = res.folder
          this.rootDirName = res.folder.split('/').pop()
        }
      } catch (e) {
        this.$message.error('Cannot connect to backend')
      }
    },

    // Open directory panel
    openDirectory() {
      this.fileTreeVisible = false
      this.fileTreeExpand = true
      this.$nextTick(async () => {
        this.fileTreeVisible = true
        if (!this.currentFolder) {
          try {
            const cfg = await fetch('/api/config').then(r => r.json())
            if (cfg.folder) {
              this.currentFolder = cfg.folder
              this.rootDirName = cfg.folder.split('/').pop()
            }
          } catch {}
        }
        this.loadTree()
      })
    },

    // Show folder selection dialog
    openFolderDialog() {
      this.folderInput = this.currentFolder || ''
      this.folderDialogVisible = true
    },

    async toggleBrowse() {
      if (this.browseVisible) {
        this.browseVisible = false
        return
      }
      const startPath = this.folderInput.trim() || (process.env.HOME || '/home/kali')
      await this.loadBrowseDirs(startPath)
      this.browseVisible = true
    },

    async loadBrowseDirs(p) {
      try {
        const res = await fetch(`/api/ls?path=${encodeURIComponent(p)}`).then(r => r.json())
        this.browsePath = res.path
        this.browseDirs = res.dirs || []
        this.browseParent = res.parent || null
      } catch {
        this.$message.error('Cannot connect to backend')
      }
    },

    browseUp() {
      if (this.browseParent) this.loadBrowseDirs(this.browseParent)
    },

    browseInto(p) {
      this.loadBrowseDirs(p)
    },

    selectBrowsePath() {
      this.folderInput = this.browsePath
      this.browseVisible = false
    },

    // Confirm folder selection
    async confirmFolder() {
      const folder = this.folderInput.trim()
      if (!folder) return
      try {
        await fetch('/api/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ folder })
        })
        this.currentFolder = folder
        this.rootDirName = folder.split('/').pop()
        this.folderDialogVisible = false
        this.loadTree()
      } catch (e) {
        this.$message.error('Failed to save folder config')
      }
    },

    // Generic name dialog helper
    showNameDialog(title, placeholder, callback, defaultValue = '') {
      this.nameDialogTitle = title
      this.nameDialogPlaceholder = placeholder
      this.nameInput = defaultValue
      this.nameDialogCallback = callback
      this.nameDialogVisible = true
    },

    confirmNameInput() {
      const name = this.nameInput.trim()
      if (!name) return
      this.nameDialogVisible = false
      if (this.nameDialogCallback) {
        this.nameDialogCallback(name)
        this.nameDialogCallback = null
      }
    },

    // New file in given directory
    showNewFile(dirPath) {
      if (!dirPath) {
        this.$message.warning('Select a folder first')
        return
      }
      this.showNameDialog('New File', 'file name (without extension)', async name => {
        const filePath = `${dirPath}/${name}.smm`
        try {
          await fetch('/api/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: filePath, data: exampleData })
          })
          await this.openFileByPath(filePath)
          this.loadTree()
        } catch (e) {
          this.$message.error('Failed to create file')
        }
      })
    },

    // New folder in given directory
    showNewFolder(dirPath) {
      if (!dirPath) {
        this.$message.warning('Select a folder first')
        return
      }
      this.showNameDialog('New Folder', 'folder name', async name => {
        try {
          await fetch('/api/mkdir', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: `${dirPath}/${name}` })
          })
          this.loadTree()
        } catch (e) {
          this.$message.error('Failed to create folder')
        }
      })
    },

    // Rename node
    showRename(data) {
      const ext = data.type === 'file' ? `.${data.name.split('.').pop()}` : ''
      const baseName = data.type === 'file' ? data.name.replace(/\.[^.]+$/, '') : data.name
      this.showNameDialog('Rename', 'new name', async newName => {
        const dir = data.path.substring(0, data.path.lastIndexOf('/'))
        const newPath = `${dir}/${newName}${ext}`
        try {
          await fetch('/api/rename', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ oldPath: data.path, newPath })
          })
          if (this.currentFilePath === data.path) this.currentFilePath = newPath
          this.loadTree()
        } catch (e) {
          this.$message.error('Failed to rename')
        }
      }, baseName)
    },

    // Delete node
    async deleteNode(data) {
      try {
        await this.$confirm(`Delete "${data.name}"?`, 'Confirm', { type: 'warning' })
        await fetch('/api/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: data.path })
        })
        if (this.currentFilePath === data.path) {
          this.currentFilePath = null
          this.$store.commit('setIsHandleLocalFile', false)
          Notification.closeAll()
        }
        this.loadTree()
      } catch (e) {
        if (e === 'cancel') return
        this.$message.error('Failed to delete')
      }
    },

    // Handle tree node click
    async onTreeNodeClick(data) {
      if (data.type === 'directory') return
      if (data.enableEdit) {
        await this.openFileByPath(data.path)
      } else {
        try {
          const res = await fetch(`/api/file?path=${encodeURIComponent(data.path)}`).then(r => r.json())
          this.$refs.ImportRef.onChange({
            raw: new File([JSON.stringify(res.data)], data.name, { type: 'application/json' }),
            name: data.name
          })
          this.$refs.ImportRef.confirm()
        } catch (e) {
          this.$message.error('Failed to import file')
        }
      }
    },

    // Open a .smm file by path via backend
    async openFileByPath(filePath) {
      try {
        const res = await fetch(`/api/file?path=${encodeURIComponent(filePath)}`).then(r => r.json())
        if (!res.data) throw new Error('Empty file')
        this.currentFilePath = filePath
        this.isFullDataFile = true
        this.$store.commit('setIsHandleLocalFile', true)
        this.setData(JSON.stringify(res.data))
        const fileName = filePath.split('/').pop()
        Notification.closeAll()
        Notification({
          title: this.$t('toolbar.tip'),
          message: `${this.$t('toolbar.editingLocalFileTipFront')}${fileName}${this.$t('toolbar.editingLocalFileTipEnd')}`,
          duration: 5000,
          showClose: true
        })
      } catch (e) {
        this.$message.error('Failed to open file')
      }
    },

    // Render data into mind map
    setData(str) {
      try {
        let data = JSON.parse(str)
        if (typeof data !== 'object') throw new Error(this.$t('toolbar.fileContentError'))
        if (!data.root) data = { ...exampleData, root: data }
        this.$bus.$emit('setData', data)
      } catch (error) {
        console.log(error)
        this.$message.error(this.$t('toolbar.fileOpenFailed'))
      }
    },

    // Write current file to backend (called by auto-save)
    async writeLocalFile(content) {
      if (!this.currentFilePath) { this.pendingSave = false; return }
      try {
        await fetch('/api/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: this.currentFilePath, data: content })
        })
        this.pendingSave = false
      } catch (e) {
        console.error('Auto-save failed:', e)
      }
    },

    // Open file button — guide user to use tree
    openLocalFile() {
      if (!this.currentFolder) {
        this.openDirectory()
      } else {
        this.$message.info('Use the folder tree to open files')
      }
    },

    // New file button in toolbar
    createNewLocalFile() {
      this.showNewFile(this.currentFolder)
    },

    // Share a mind map from the file tree
    openShareDialog(filePath, fileName) {
      if (!/\.(smm|json)$/i.test(filePath || '')) {
        this.$message.warning('Only .smm mind maps can be shared')
        return
      }
      this.sharePath = filePath
      this.shareName = fileName || (filePath ? filePath.split('/').pop() : '')
      this.shareVisible = true
    },

    // Share button in toolbar (uses the currently opened file)
    shareCurrentFile() {
      if (!this.currentFilePath) {
        this.$message.warning('Open a mind map first (Directory button)')
        this.openDirectory()
        return
      }
      this.openShareDialog(this.currentFilePath, this.currentFilePath.split('/').pop())
    },

    // Save As button in toolbar
    async saveLocalFile() {
      if (!this.currentFolder) {
        this.$message.warning('Select a folder first (Directory button)')
        this.openDirectory()
        return
      }
      const currentData = getData()
      const defaultName = this.currentFilePath ? this.currentFilePath.split('/').pop().replace(/\.smm$/, '') : ''
      this.showNameDialog('Save As', 'file name', async name => {
        const filePath = `${this.currentFolder}/${name}.smm`
        try {
          await fetch('/api/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: filePath, data: currentData })
          })
          await this.openFileByPath(filePath)
          this.loadTree()
        } catch (e) {
          this.$message.error('Failed to save file')
        }
      }, defaultName)
    },

    onNodeNoteDblclick(node, e) {
      e.stopPropagation()
      this.$bus.$emit('showNodeNote', node)
    }
  }
}
</script>

<style lang="less" scoped>
.toolbarContainer {
  &.isDark {
    .toolbar {
      color: hsla(0, 0%, 100%, 0.9);
      .toolbarBlock {
        background-color: #262a2e;

        .fileTreeBox {
          background-color: #262a2e;

          /deep/ .el-tree {
            background-color: #262a2e;

            &.el-tree--highlight-current {
              .el-tree-node.is-current > .el-tree-node__content {
                background-color: hsla(0, 0%, 100%, 0.05) !important;
              }
            }

            .el-tree-node:focus > .el-tree-node__content {
              background-color: hsla(0, 0%, 100%, 0.05) !important;
            }

            .el-tree-node__content:hover,
            .el-upload-list__item:hover {
              background-color: hsla(0, 0%, 100%, 0.02) !important;
            }
          }

          .fileTreeWrap {
            .customTreeNode {
              .treeNodeInfo {
                color: #fff;
              }

              .treeNodeBtnList {
                .el-button {
                  padding: 7px 5px;
                }
              }
            }
          }
        }
      }

      .toolbarBtn {
        .icon {
          background: transparent;
          border-color: transparent;
        }

        &:hover {
          &:not(.disabled) {
            .icon {
              background: hsla(0, 0%, 100%, 0.05);
            }
          }
        }

        &.disabled {
          color: #54595f;
        }
      }
    }
  }
  .toolbar {
    position: fixed;
    left: 50%;
    transform: translateX(-50%);
    top: 20px;
    width: max-content;
    display: flex;
    font-size: 12px;
    font-family: PingFangSC-Regular, PingFang SC;
    font-weight: 400;
    color: rgba(26, 26, 26, 0.8);
    z-index: 2;

    .toolbarBlock {
      display: flex;
      background-color: #fff;
      padding: 10px 20px;
      border-radius: 6px;
      box-shadow: 0 2px 16px 0 rgba(0, 0, 0, 0.06);
      border: 1px solid rgba(0, 0, 0, 0.06);
      margin-right: 20px;
      flex-shrink: 0;
      position: relative;

      &:last-of-type {
        margin-right: 0;
      }

      .fileTreeBox {
        position: absolute;
        left: 0;
        top: 68px;
        width: 100%;
        height: 30px;
        background-color: #fff;
        padding: 12px 5px;
        padding-top: 0;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        border-radius: 5px;
        min-width: 200px;
        box-shadow: 0 2px 16px 0 rgba(0, 0, 0, 0.06);

        &.expand {
          height: 300px;

          .fileTreeWrap {
            visibility: visible;
          }
        }

        .fileTreeToolbar {
          width: 100%;
          height: 30px;
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: space-between;
          border-bottom: 1px solid #e9e9e9;
          margin-bottom: 12px;
          padding-left: 12px;

          .fileTreeName {
            cursor: pointer;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            max-width: 140px;
            font-weight: 500;

            &:hover {
              color: #409eff;
            }
          }

          .fileTreeActionList {
            display: flex;
            align-items: center;
            flex-shrink: 0;

            .btn {
              font-size: 16px;
              margin-left: 8px;
              cursor: pointer;
              padding: 2px;
              border-radius: 3px;

              &:hover {
                color: #409eff;
                background: rgba(64, 158, 255, 0.1);
              }
            }
          }
        }

        .fileTreeWrap {
          width: 100%;
          height: 100%;
          overflow: auto;
          visibility: hidden;

          .customTreeNode {
            flex: 1;
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-size: 13px;
            padding-right: 5px;

            .treeNodeInfo {
              display: flex;
              align-items: center;

              .treeNodeIcon {
                margin-right: 5px;
                opacity: 0.7;
              }

              .treeNodeName {
                max-width: 200px;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
              }
            }

            .treeNodeBtnList {
              display: none;
              align-items: center;

              .treeAction {
                font-size: 14px;
                padding: 2px 4px;
                cursor: pointer;
                color: #666;
                border-radius: 3px;

                &:hover {
                  color: #409eff;
                  background: rgba(64, 158, 255, 0.1);
                }

                &.el-icon-delete:hover {
                  color: #f56c6c;
                  background: rgba(245, 108, 108, 0.1);
                }
              }
            }

            &:hover .treeNodeBtnList {
              display: flex;
            }

            .noFolderTip {
              text-align: center;
              padding-top: 40px;
            }
          }
        }
      }
    }

    /deep/ .dirBrowser {
      border: 1px solid #e9e9e9;
      border-radius: 4px;
      overflow: hidden;
      margin-bottom: 4px;

      .dirBrowserPath {
        display: flex;
        align-items: center;
        padding: 6px 10px;
        background: #f5f7fa;
        border-bottom: 1px solid #e9e9e9;
        font-size: 12px;
        color: #606266;
        gap: 8px;

        .dirBrowserUp {
          cursor: pointer;
          font-size: 16px;
          flex-shrink: 0;

          &:hover:not(.disabled) {
            color: #409eff;
          }

          &.disabled {
            opacity: 0.3;
            cursor: not-allowed;
          }
        }

        .dirBrowserCurrent {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          flex: 1;
        }
      }

      .dirBrowserList {
        max-height: 200px;
        overflow-y: auto;

        .dirBrowserEmpty {
          padding: 16px;
          color: #999;
          font-size: 12px;
          text-align: center;
        }

        .dirItem {
          padding: 7px 12px;
          font-size: 13px;
          cursor: pointer;
          display: flex;
          align-items: center;

          &:hover {
            background: #ecf5ff;
            color: #409eff;
          }
        }
      }
    }

    .toolbarBtn {
      display: flex;
      justify-content: center;
      flex-direction: column;
      cursor: pointer;
      margin-right: 20px;

      &:last-of-type {
        margin-right: 0;
      }

      &:hover {
        &:not(.disabled) {
          .icon {
            background: #f5f5f5;
          }
        }
      }

      &.active {
        .icon {
          background: #f5f5f5;
        }
      }

      &.disabled {
        color: #bcbcbc;
        cursor: not-allowed;
        pointer-events: none;
      }

      .icon {
        display: flex;
        height: 26px;
        background: #fff;
        border-radius: 4px;
        border: 1px solid #e9e9e9;
        justify-content: center;
        flex-direction: column;
        text-align: center;
        padding: 0 5px;
      }

      .text {
        margin-top: 3px;
      }
    }
  }
}
</style>
