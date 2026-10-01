import { createUid } from '../utils'
import { Rect, Text, G } from '@svgdotjs/svg.js'

// Canvas Frame plugin — renders labeled colored zones below all nodes
class CanvasFrame {
  constructor({ mindMap }) {
    this.mindMap = mindMap
    this.frames = []
    this.frameElMap = {}
    this.draw = null
    this.isDrawingMode = false
    this.isMousedown = false
    this.startCanvasX = 0
    this.startCanvasY = 0
    this.previewRect = null

    this.createDrawContainer()
    this.loadFrames()
    this.bindEvent()
  }

  // Create dedicated SVG group at the very bottom of the draw stack
  createDrawContainer() {
    this.draw = this.mindMap.draw.group()
    this.draw.addClass('smm-canvas-frame-container')
    this.draw.back()
  }

  // Convert SVG-viewport coordinates to canvas (draw group) coordinates
  screenToCanvas(viewX, viewY) {
    const { scaleX, scaleY, translateX, translateY } =
      this.mindMap.draw.transform()
    return {
      x: (viewX - translateX) / scaleX,
      y: (viewY - translateY) / scaleY
    }
  }

  // Initialize frames from the frameData option passed at MindMap creation
  loadFrames() {
    this.setFrames(this.mindMap.opt.frameData, false)
  }

  setFrames(frames = [], emit = true) {
    this.frames = Array.isArray(frames) ? frames.map(f => ({ ...f })) : []
    this.renderFrames()
    if (emit) {
      this.mindMap.emit('canvas_frames_change', this.getFrames())
    }
  }

  // Activate frame-drawing mode (called from Vue layer)
  startDraw() {
    this.isDrawingMode = true
    this.mindMap.emit('canvas_frame_mode_change', true)
  }

  // Deactivate frame-drawing mode
  stopDraw() {
    this.isDrawingMode = false
    if (this.previewRect) {
      this.previewRect.remove()
      this.previewRect = null
    }
    this.isMousedown = false
    this.mindMap.emit('canvas_frame_mode_change', false)
  }

  bindEvent() {
    this.onMousedown = this.onMousedown.bind(this)
    this.onMousemove = this.onMousemove.bind(this)
    this.onMouseup = this.onMouseup.bind(this)
    this.mindMap.on('mousedown', this.onMousedown)
    this.mindMap.on('mousemove', this.onMousemove)
    this.mindMap.on('mouseup', this.onMouseup)
  }

  unBindEvent() {
    this.mindMap.off('mousedown', this.onMousedown)
    this.mindMap.off('mousemove', this.onMousemove)
    this.mindMap.off('mouseup', this.onMouseup)
  }

  onMousedown(e) {
    if (!this.isDrawingMode || e.which !== 1) return
    this.isMousedown = true
    const { x, y } = this.mindMap.toPos(e.clientX, e.clientY)
    const c = this.screenToCanvas(x, y)
    this.startCanvasX = c.x
    this.startCanvasY = c.y
    this.previewRect = new Rect()
    this.previewRect
      .size(0, 0)
      .move(c.x, c.y)
      .fill('rgba(255,255,255,0.04)')
      .stroke({ color: '#60a5fa', width: 2, dasharray: '6,3' })
      .radius(6)
      .attr('pointer-events', 'none')
    this.draw.add(this.previewRect)
  }

  onMousemove(e) {
    if (!this.isDrawingMode || !this.isMousedown || !this.previewRect) return
    const { x, y } = this.mindMap.toPos(e.clientX, e.clientY)
    const c = this.screenToCanvas(x, y)
    const rx = Math.min(this.startCanvasX, c.x)
    const ry = Math.min(this.startCanvasY, c.y)
    const rw = Math.abs(c.x - this.startCanvasX)
    const rh = Math.abs(c.y - this.startCanvasY)
    this.previewRect.move(rx, ry).size(rw, rh)
  }

  onMouseup(e) {
    if (!this.isDrawingMode || !this.isMousedown) return
    this.isMousedown = false
    const { x, y } = this.mindMap.toPos(e.clientX, e.clientY)
    const c = this.screenToCanvas(x, y)
    const rx = Math.min(this.startCanvasX, c.x)
    const ry = Math.min(this.startCanvasY, c.y)
    const rw = Math.abs(c.x - this.startCanvasX)
    const rh = Math.abs(c.y - this.startCanvasY)

    if (this.previewRect) {
      this.previewRect.remove()
      this.previewRect = null
    }

    this.stopDraw()

    if (rw < 20 || rh < 20) return // Too small, ignore

    // Notify Vue layer so user can fill in name/color
    this.mindMap.emit('canvas_frame_drawn', {
      x: rx,
      y: ry,
      width: rw,
      height: rh
    })
  }

  // Add a frame — called from Vue layer after user confirms name/color
  addFrame({ x, y, width, height, name, color }) {
    const frame = {
      id: createUid(),
      x,
      y,
      width,
      height,
      name: name || '',
      color: color || '#3b82f6'
    }
    this.frames.push(frame)
    this.renderFrame(frame)
    this.mindMap.emit('canvas_frames_change', this.getFrames())
  }

  removeFrame(id) {
    const idx = this.frames.findIndex(f => f.id === id)
    if (idx === -1) return
    this.frames.splice(idx, 1)
    if (this.frameElMap[id]) {
      this.frameElMap[id].remove()
      delete this.frameElMap[id]
    }
    this.mindMap.emit('canvas_frames_change', this.getFrames())
  }

  updateFrame(id, updates) {
    const frame = this.frames.find(f => f.id === id)
    if (!frame) return
    Object.assign(frame, updates)
    if (this.frameElMap[id]) {
      this.frameElMap[id].remove()
      delete this.frameElMap[id]
    }
    this.renderFrame(frame)
    this.mindMap.emit('canvas_frames_change', this.getFrames())
  }

  getFrames() {
    return this.frames.map(f => ({ ...f }))
  }

  renderFrames() {
    Object.values(this.frameElMap).forEach(el => el.remove())
    this.frameElMap = {}
    this.frames.forEach(f => this.renderFrame(f))
  }

  renderFrame(frame) {
    const { x, y, width, height, color, name, id } = frame
    const group = new G()
    group.attr('pointer-events', 'none')

    // Parse hex color to rgba with low opacity fill
    const r = parseInt(color.slice(1, 3), 16)
    const g = parseInt(color.slice(3, 5), 16)
    const b = parseInt(color.slice(5, 7), 16)

    const bgRect = new Rect()
    bgRect
      .size(width, height)
      .move(x, y)
      .fill(`rgba(${r},${g},${b},0.10)`)
      .stroke({ color, width: 2 })
      .radius(6)
      .attr('pointer-events', 'none')
    group.add(bgRect)

    if (name) {
      const label = new Text()
      label
        .plain(name)
        .move(x + 10, y + 10)
        .font({ size: 13, family: 'sans-serif', weight: '700' })
        .fill(color)
        .attr('pointer-events', 'none')
      group.add(label)
    }

    this.draw.add(group)
    this.frameElMap[id] = group
  }

  beforePluginRemove() {
    this.unBindEvent()
    if (this.draw) this.draw.remove()
  }

  beforePluginDestroy() {
    this.unBindEvent()
    if (this.draw) this.draw.remove()
  }
}

CanvasFrame.instanceName = 'canvasFrame'

export default CanvasFrame
