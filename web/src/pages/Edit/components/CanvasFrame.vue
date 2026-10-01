<template>
  <div class="canvasFramePanel" :class="{ isDark, isDrawing }">
    <!-- Header -->
    <div class="panelHeader" @click="expanded = !expanded">
      <span class="panelTitle">
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style="margin-right:5px;vertical-align:-2px">
          <rect x="1" y="1" width="12" height="12" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/>
          <rect x="3.5" y="3.5" width="7" height="7" rx="1" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2,1.5" fill="none"/>
        </svg>
        Frame
        <span v-if="frames.length > 0" class="badge">{{ frames.length }}</span>
      </span>
      <i :class="expanded ? 'el-icon-arrow-up' : 'el-icon-arrow-down'"></i>
    </div>

    <div v-show="expanded" class="panelBody">
      <!-- Draw button -->
      <div
        class="drawBtn"
        :class="{ active: isDrawing }"
        @click="toggleDraw"
      >
        <i :class="isDrawing ? 'el-icon-close' : 'el-icon-crop'"></i>
        <span>{{ isDrawing ? 'Click & drag to draw...' : 'Draw Frame' }}</span>
      </div>

      <!-- Form shown after user finishes drawing -->
      <div v-if="pendingFrame" class="pendingForm">
        <div class="formTitle">Name this frame</div>
        <el-input
          v-model="pendingName"
          placeholder="e.g. Internal, DMZ, Perimeter"
          size="mini"
          @keyup.enter.native="confirmFrame"
          @keyup.esc.native="cancelFrame"
          ref="nameInput"
        />
        <div class="colorRow">
          <span
            v-for="c in PRESET_COLORS"
            :key="c"
            class="colorDot"
            :class="{ selected: pendingColor === c }"
            :style="{ background: c }"
            @click="pendingColor = c"
          ></span>
          <input type="color" v-model="pendingColor" class="colorPicker" title="Custom color" />
        </div>
        <div class="formActions">
          <el-button size="mini" @click="cancelFrame">Cancel</el-button>
          <el-button size="mini" type="primary" @click="confirmFrame">Add Frame</el-button>
        </div>
      </div>

      <!-- Frame list -->
      <div class="frameList">
        <div
          v-for="frame in frames"
          :key="frame.id"
          class="frameItem"
        >
          <span class="frameColorDot" :style="{ background: frame.color }"></span>
          <span class="frameName">{{ frame.name || '(unnamed)' }}</span>
          <i class="el-icon-delete deleteBtn" @click="removeFrame(frame.id)"></i>
        </div>
        <div v-if="frames.length === 0 && !pendingFrame" class="emptyTip">
          Draw a frame to group canvas regions
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { mapState } from 'vuex'

const PRESET_COLORS = [
  '#ef4444', // red
  '#f97316', // orange
  '#eab308', // yellow
  '#22c55e', // green
  '#3b82f6', // blue
  '#8b5cf6', // violet
  '#ec4899', // pink
  '#64748b'  // slate
]

export default {
  name: 'CanvasFrame',
  props: {
    mindMap: {
      type: Object,
      default: null
    }
  },
  data() {
    return {
      PRESET_COLORS,
      expanded: true,
      isDrawing: false,
      frames:
        this.mindMap && this.mindMap.canvasFrame
          ? this.mindMap.canvasFrame.getFrames()
          : [],
      pendingFrame: null,
      pendingName: '',
      pendingColor: PRESET_COLORS[4] // blue default
    }
  },
  computed: {
    ...mapState({
      isDark: state => state.localConfig.isDark
    })
  },
  mounted() {
    this.$bus.$on('canvas_frame_mode_change', this.onModeChange)
    this.$bus.$on('canvas_frame_drawn', this.onFrameDrawn)
    this.$bus.$on('canvas_frames_change', this.onFramesChange)
  },
  beforeDestroy() {
    this.$bus.$off('canvas_frame_mode_change', this.onModeChange)
    this.$bus.$off('canvas_frame_drawn', this.onFrameDrawn)
    this.$bus.$off('canvas_frames_change', this.onFramesChange)
  },
  methods: {
    toggleDraw() {
      if (this.isDrawing) {
        this.$bus.$emit('stopFrameDraw')
      } else {
        this.pendingFrame = null
        this.$bus.$emit('startFrameDraw')
      }
    },

    onModeChange(active) {
      this.isDrawing = active
      // Change cursor to crosshair on the canvas while drawing
      const container = document.getElementById('mindMapContainer')
      if (container) {
        container.style.cursor = active ? 'crosshair' : ''
      }
    },

    onFrameDrawn(rect) {
      this.pendingFrame = rect
      this.pendingName = ''
      this.pendingColor = PRESET_COLORS[4]
      this.$nextTick(() => {
        if (this.$refs.nameInput) this.$refs.nameInput.focus()
      })
    },

    confirmFrame() {
      if (!this.pendingFrame) return
      this.$bus.$emit('addCanvasFrame', {
        ...this.pendingFrame,
        name: this.pendingName.trim(),
        color: this.pendingColor
      })
      this.pendingFrame = null
      this.pendingName = ''
    },

    cancelFrame() {
      this.pendingFrame = null
      this.pendingName = ''
    },

    onFramesChange(frames) {
      this.frames = frames
    },

    removeFrame(id) {
      this.$bus.$emit('removeCanvasFrame', id)
    }
  }
}
</script>

<style lang="less" scoped>
.canvasFramePanel {
  position: fixed;
  right: 20px;
  bottom: 60px;
  width: 220px;
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
  border: 1px solid #e8e8e8;
  z-index: 300;
  font-size: 12px;
  overflow: hidden;
  transition: box-shadow 0.2s;

  &.isDrawing {
    box-shadow: 0 4px 16px rgba(59, 130, 246, 0.35);
    border-color: #3b82f6;
  }

  &.isDark {
    background: #2d2d2d;
    border-color: #444;
    color: rgba(255, 255, 255, 0.85);

    .panelHeader {
      border-bottom-color: #444;
      &:hover { background: #383838; }
    }

    .drawBtn {
      background: #383838;
      border-color: #555;
      color: rgba(255, 255, 255, 0.8);
      &:hover { background: #404040; }
      &.active {
        background: rgba(59, 130, 246, 0.2);
        border-color: #3b82f6;
        color: #60a5fa;
      }
    }

    .pendingForm {
      background: #383838;
      border-color: #444;
    }

    .frameItem {
      &:hover { background: #383838; }
    }

    .emptyTip { color: #666; }
  }

  .panelHeader {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    cursor: pointer;
    border-bottom: 1px solid #f0f0f0;
    user-select: none;
    &:hover { background: #fafafa; }

    .panelTitle {
      font-weight: 600;
      font-size: 12px;
      display: flex;
      align-items: center;
    }

    .badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: #3b82f6;
      color: #fff;
      border-radius: 10px;
      font-size: 10px;
      width: 16px;
      height: 16px;
      margin-left: 5px;
    }
  }

  .panelBody {
    padding: 10px;
  }

  .drawBtn {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 7px 10px;
    border-radius: 6px;
    border: 1.5px dashed #d0d0d0;
    background: #f9f9f9;
    cursor: pointer;
    font-size: 12px;
    color: #555;
    transition: all 0.15s;
    margin-bottom: 8px;

    &:hover {
      border-color: #3b82f6;
      color: #3b82f6;
      background: rgba(59, 130, 246, 0.05);
    }

    &.active {
      border-style: solid;
      border-color: #3b82f6;
      background: rgba(59, 130, 246, 0.08);
      color: #3b82f6;
      animation: pulse 1.5s ease-in-out infinite;
    }
  }

  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.7; }
  }

  .pendingForm {
    background: #f5f8ff;
    border: 1px solid #dbeafe;
    border-radius: 6px;
    padding: 10px;
    margin-bottom: 8px;

    .formTitle {
      font-weight: 600;
      margin-bottom: 7px;
      color: #3b82f6;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .colorRow {
      display: flex;
      align-items: center;
      gap: 5px;
      margin: 8px 0;
    }

    .colorDot {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      cursor: pointer;
      border: 2px solid transparent;
      transition: transform 0.1s;
      &:hover { transform: scale(1.15); }
      &.selected {
        border-color: #1e3a5f;
        transform: scale(1.15);
      }
    }

    .colorPicker {
      width: 22px;
      height: 22px;
      border: none;
      padding: 0;
      cursor: pointer;
      background: none;
      border-radius: 50%;
      overflow: hidden;
    }

    .formActions {
      display: flex;
      justify-content: flex-end;
      gap: 6px;
      margin-top: 8px;
    }
  }

  .frameList {
    .frameItem {
      display: flex;
      align-items: center;
      padding: 5px 6px;
      border-radius: 5px;
      cursor: default;
      &:hover {
        background: #f5f5f5;
        .deleteBtn { opacity: 1; }
      }

      .frameColorDot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        flex-shrink: 0;
        margin-right: 7px;
      }

      .frameName {
        flex: 1;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 12px;
      }

      .deleteBtn {
        opacity: 0;
        color: #999;
        cursor: pointer;
        font-size: 12px;
        transition: opacity 0.15s;
        &:hover { color: #ef4444; }
      }
    }

    .emptyTip {
      color: #bbb;
      text-align: center;
      padding: 8px 0 4px;
      font-size: 11px;
    }
  }
}
</style>
