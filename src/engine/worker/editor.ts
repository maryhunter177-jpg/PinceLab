import {
  History,
  affine,
  checkLimits,
  createLayer,
  duplicate,
  editList,
  find,
  fresh,
  list,
  mapShape,
  replace,
  transformDocument,
  transformLayer,
  uid,
  type Snapshot,
} from '../../core/document'
import {
  paintTools,
  vectorTools,
  type Layer,
  type Point,
  type Project,
  type Settings,
  type Shape,
  type PaintTool,
} from '../../core/model'
import type { Command, Reply, Style, StudioState } from '../../core/actions'
import { imageDocument, placeImage } from '../raster/place'
import { openPsd } from '../files/psd'
import { reorder } from '../../core/reorder'
import { eraseVectors } from '../vector/erase'
import { compose } from '../compositor'
import { Stroke, fillPixels, floodMask, shapeMask } from '../raster'
import { makeShape, hitShape, svg } from '../vector'
import { dragNode, nodeTarget } from '../vector/nodeDrag'
import { anchor, LinePressure } from '../vector/pressure'
import { decodeProject, encodeImage, encodeProject } from '../files'

type Send = (data: Reply, transfer?: Transferable[]) => void
type Gesture = { move: (p: Point) => void; end: () => void }
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
function point(p: Point) {
  return { x: p.x, y: p.y }
}
const update = (s: Snapshot, l: Layer): Snapshot => ({
  doc: { ...s.doc, layers: replace(s.doc.layers, l) },
  active: l.id,
})
const get = (s: Snapshot) => find(s.doc.layers, s.active)!
const style = (s: Settings): Style => ({
  stroke: s.stroke || s.tool === 'line' ? s.color : null,
  fill: s.fill ? s.secondary : null,
  width: s.weight,
})
const translated = (p: Point, x: number, y: number) => ({ ...p, x: p.x + x, y: p.y + y })
function changedShape(layer: Layer, s: Shape) {
  const shapes = layer.shapes ?? []
  return {
    ...layer,
    shapes: shapes.some((old) => old.id === s.id)
      ? shapes.map((old) => (old.id === s.id ? s : old))
      : [...shapes, s],
  }
}
function insert(s: Snapshot, l: Layer): Snapshot {
  const doc = {
    ...s.doc,
    layers: editList(s.doc.layers, s.active, (items, i) => {
      const parent = items[i]
      if (parent.children) items[i] = { ...parent, children: [...parent.children, l] }
      else items.splice(i + 1, 0, l)
    }),
  }
  checkLimits(doc)
  return { doc, active: l.id }
}
function editable(s: Snapshot) {
  let id: string | null = s.active
  const layers = list(s.doc.layers)
  while (id) {
    const layer: import('../../core/model').LayerInfo | undefined = layers.find((l) => l.id === id)
    if (!layer || layer.locked || !layer.visible) throw Error('locked')
    id = layer.parent
  }
}
function layerCommand(s: Snapshot, c: Extract<Command, { op: 'layer' }>): Snapshot {
  const { doc, active } = s,
    l = get(s)
  const { action, name } = c
  let next = active
  if (action === 'raster' || action === 'vector')
    return insert(s, createLayer(action, name, doc.width, doc.height))
  const layers = editList(doc.layers, active, (items, i) => {
    if (action === 'copy') {
      const copy = duplicate(l)
      copy.name = name
      items.splice(i + 1, 0, copy)
      next = copy.id
    } else if (action === 'remove') {
      if (l.locked) throw Error('locked')
      items.splice(i, 1)
      next =
        items[Math.min(i, items.length - 1)]?.id ??
        list(doc.layers).find((a) => a.id === active)?.parent ??
        ''
    } else if (action === 'group') {
      const group = createLayer('group', name, doc.width, doc.height)
      items[i] = { ...group, children: [l] }
      next = group.id
    } else if (action === 'up' || action === 'down') {
      const j = action === 'up' ? i + 1 : i - 1
      if (items[j]) {
        items[i] = items[j]
        items[j] = l
      }
    } else if (action === 'inside') {
      const group = items[i - 1]
      if (!group?.children) throw Error('groupBelow')
      items[i - 1] = { ...group, children: [...group.children, l] }
      items.splice(i, 1)
    }
  })
  if (action === 'out') {
    const parent = list(doc.layers).find((a) => a.id === active)?.parent
    if (!parent) return s
    return {
      doc: {
        ...doc,
        layers: editList(doc.layers, parent, (items, i) => {
          const group = items[i]
          items[i] = { ...group, children: group.children!.filter((a) => a.id !== active) }
          items.splice(i + 1, 0, l)
        }),
      },
      active,
    }
  }
  if (!layers.length) throw Error('last')
  return { doc: { ...doc, layers }, active: next }
}
function selectedCenter(mask: Uint8Array | null, w: number, h: number) {
  if (!mask) return { x: w / 2, y: h / 2 }
  let x0 = w,
    y0 = h,
    x1 = 0,
    y1 = 0
  for (let i = 0; i < mask.length; i++)
    if (mask[i]) {
      const x = i % w,
        y = Math.floor(i / w)
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x + 1)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y + 1)
    }
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }
}
export class Editor {
  history = new History()
  selection: Uint8Array | null = null
  selected: string | null = null
  building = false
  preview: Snapshot | null = null
  gesture?: Gesture
  private mergeKey = ''
  private lastMerge = 0
  private lastPoint?: Point
  constructor(
    private send: Send,
    private invalidate: (mini: boolean) => void,
    name: string,
  ) {
    this.history.reset(fresh(1600, 1200, true, name))
  }
  get current() {
    return this.history.current
  }
  get project() {
    return (this.preview ?? this.current).doc
  }
  get activeShape() {
    return get(this.current).shapes?.find((s) => s.id === this.selected) ?? null
  }
  state() {
    const { doc, active, revision } = this.current
    const state: StudioState = {
      width: doc.width,
      height: doc.height,
      white: doc.white,
      active,
      revision,
      layers: list(doc.layers),
      dirty: revision !== this.history.saved,
      history: this.history.entries.map((e) => e.label),
      index: this.history.index,
      selection: !!this.selection,
      shape: this.activeShape,
      building: this.building,
    }
    this.send({ v: 1, type: 'state', state })
  }
  private overlay(shape: Shape | null = null, points: Point[] = []) {
    this.send({ v: 1, type: 'overlay', shape, points })
  }
  private show(s: Snapshot) {
    this.preview = s
    this.invalidate(false)
  }
  private commit(s: Snapshot, label: string, merge = false, target = s.active) {
    const now = performance.now()
    const key = label + ':' + target
    this.history.commit(s, label, merge && this.mergeKey === key && now - this.lastMerge < 650)
    this.mergeKey = merge ? key : ''
    this.lastMerge = now
    this.preview = null
    this.invalidate(true)
  }
  private resetTools() {
    this.selected = null
    this.building = false
    this.overlay()
    this.mergeKey = ''
  }
  private cancelPath() {
    const shape = this.activeShape
    if (!this.building || !shape) return
    const base = this.current,
      layer = get(base)
    // Rewind only the current path. An unrelated edit must survive Escape.
    for (let i = this.history.index; i > 0; i--) {
      const entry = this.history.entries[i]
      if (entry.active !== base.active || (entry.label !== 'bezier' && entry.label !== 'style'))
        break
      const prior = this.history.entries[i - 1]
      if (!find(prior.doc.layers, base.active)?.shapes?.some((item) => item.id === shape.id)) {
        this.history.go(i - 1)
        this.invalidate(true)
        return
      }
    }
    this.commit(
      update(base, { ...layer, shapes: layer.shapes!.filter((s) => s.id !== shape.id) }),
      'deleteShape',
    )
  }
  abort() {
    this.gesture = undefined
    this.preview = null
    this.lastPoint = undefined
    this.overlay(this.activeShape)
    this.invalidate(false)
  }
  private reset(doc: Project, label: string) {
    this.history.reset(doc, label)
    this.selection = null
    this.resetTools()
    this.invalidate(true)
  }
  private begin(p: Point, s: Settings): Gesture | undefined {
    const base: Snapshot = this.current
    const { width: w, height: h } = base.doc
    const tool = s.tool
    if (tool === 'picker') {
      const i = 4 * (Math.floor(p.y) * w + Math.floor(p.x))
      if (p.x < 0 || p.y < 0 || p.x >= w || p.y >= h) return
      const data = compose(base.doc, base.doc.white)
      this.send({
        v: 1,
        type: 'color',
        color:
          '#' +
          Array.from(data.subarray(i, i + 3), (v) => v.toString(16).padStart(2, '0')).join(''),
      })
      return
    }
    if (tool === 'wand' || tool === 'select' || tool === 'lasso') {
      this.resetTools()
      const points = [p]
      const move = (q: Point) => {
        if (tool === 'lasso') points.push(q)
        else if (tool === 'select') points[1] = q
        this.overlay(null, points)
      }
      return {
        move,
        end: () => {
          this.selection =
            tool === 'wand'
              ? floodMask(compose(base.doc), w, h, p, s.tolerance)
              : shapeMask(w, h, points, tool === 'lasso')
          if (!this.selection.some(Boolean)) this.selection = null
          this.invalidate(false)
          this.overlay()
        },
      }
    }
    const radius = 9 / s.scale
    const current = this.activeShape
    const shapes = get(base).shapes
    const targetNode =
      shapes &&
      (tool === 'line' ||
        tool === 'nodes' ||
        s.secondaryAt ||
        (s.ctrl && vectorTools.some((t) => t === tool)))
        ? nodeTarget(shapes, current, p, radius)
        : undefined
    if (s.secondaryAt && !targetNode) {
      this.send({ v: 1, type: 'navigate', ctrl: !!s.ctrl, at: s.secondaryAt })
      return
    }
    editable(base)
    if (tool !== 'bezier') this.building = false
    if (tool === 'move') {
      const l = get(base)
      const shape = this.activeShape
      const origin = { x: 0, y: 0 }
      let last = p
      const move = (q: Point) => {
        last = q
        const m = affine(origin, { x: Math.round(q.x - p.x), y: Math.round(q.y - p.y) }, 1, 1, 0)
        const moved = shape
          ? changedShape(l, mapShape(shape, m))
          : transformLayer(l, w, h, w, h, m, this.selection)
        this.show(update(base, moved))
      }
      return {
        move,
        end: () => {
          if (this.preview && gap(p, last) > 0.4) {
            this.selection = null
            this.commit(this.preview, 'move')
          } else {
            this.preview = null
            this.invalidate(false)
          }
        },
      }
    }
    const vector = (vectorTools as readonly string[]).includes(tool)
    const layer = get(base)
    if (layer.type === 'group') throw Error('needLayer')
    if (!vector) {
      if (this.selected) this.resetTools()
      if (tool === 'eraser') return this.erase(base, layer, p, s)
      if (!layer.pixels) checkLimits(base.doc, 1)
      const pixels = layer.pixels?.slice() ?? new Uint8ClampedArray(w * h * 4)
      const snap = update(base, { ...layer, pixels })
      if (tool === 'bucket') {
        const mask = floodMask(pixels, w, h, p, s.tolerance)
        if (this.selection) for (let i = 0; i < mask.length; i++) mask[i] &= this.selection[i]
        fillPixels(pixels, mask, s.color, s.brush.opacity, layer.alphaLock)
        this.show(snap)
        return { move: () => {}, end: () => this.commit(snap, tool) }
      }
      if (!(paintTools as readonly string[]).includes(tool)) return
      const start = () =>
        new Stroke(
          pixels,
          w,
          h,
          tool as PaintTool,
          s.straight ? { ...s.brush, stabilizer: 0 } : s.brush,
          s.color,
          layer.alphaLock,
          this.selection,
        )
      let stroke = start()
      stroke.add(p)
      this.show(snap)
      const move = (q: Point) => {
        if (s.straight) {
          if (layer.pixels) pixels.set(layer.pixels)
          else pixels.fill(0)
          stroke = start()
          stroke.add(p)
        }
        stroke.add(q)
        this.show(snap)
      }
      return {
        move,
        end: () => {
          stroke.finish()
          this.commit(snap, tool)
        },
      }
    }
    let shape: Shape
    let drag: (q: Point) => Shape
    let building = false
    const operation = targetNode ? 'nodes' : tool
    const initialChange = operation === 'bezier' || !!targetNode?.inserted
    if (targetNode) {
      shape = targetNode.shape
      this.selected = shape.id
      if (!targetNode.inserted) this.overlay(shape)
      drag = (q) => dragNode(targetNode, p, q, !!s.ctrl)
    } else if (tool === 'nodes') {
      const hit = hitShape(layer.shapes ?? [], p, radius)
      if (!hit) {
        this.selected = null
        this.overlay()
        return
      }
      shape = hit
      this.selected = shape.id
      this.overlay(shape)
      drag = (q) => mapShape(hit, affine(p, q, 1, 1, 0))
    } else if (tool === 'bezier') {
      const old = this.building && current ? current : null
      const close = !!old && old.nodes.length > 2 && gap(old.nodes[0], p) < radius
      let peak = s.vectorPressure ? (p.pressure ?? 0) : 0
      const node = anchor(p, peak)
      shape = old
        ? { ...old, closed: close, nodes: close ? old.nodes : [...old.nodes, node] }
        : { ...style(s), id: uid(), closed: false, nodes: [node] }
      building = !close
      const original = shape
      drag = (q) => {
        if (close) return original
        // Peak force belongs to the anchor, independent of the handle length.
        if (s.vectorPressure) peak = Math.max(peak, q.pressure ?? 0)
        const n = anchor(p, peak)
        if (gap(p, q) >= 2 / s.scale) {
          n.out = point(q)
          n.in = { x: 2 * p.x - q.x, y: 2 * p.y - q.y }
        }
        return { ...original, nodes: [...original.nodes.slice(0, -1), n] }
      }
    } else if (tool === 'line' || tool === 'rectangle' || tool === 'ellipse') {
      const profile = tool === 'line' && s.vectorPressure ? new LinePressure(p, s.scale) : null
      shape = makeShape(tool, p, p, style(s))
      if (profile) shape.nodes = profile.nodes(p)
      const id = shape.id
      drag = (q) => {
        if (s.straight) {
          const x = q.x - p.x,
            y = q.y - p.y
          if (tool === 'line') {
            const a = (Math.round((Math.atan2(y, x) * 4) / Math.PI) * Math.PI) / 4
            q = { ...q, x: p.x + Math.cos(a) * gap(q, p), y: p.y + Math.sin(a) * gap(q, p) }
          } else {
            const size = Math.max(Math.abs(x), Math.abs(y))
            q = { x: p.x + Math.sign(x || 1) * size, y: p.y + Math.sign(y || 1) * size }
          }
        }
        if (profile) return { ...shape, nodes: profile.nodes(q) }
        return { ...makeShape(tool, p, q, style(s)), id }
      }
    } else return
    let changed = initialChange
    const preview = () => {
      this.show(update(base, changedShape(layer, shape)))
      this.overlay(shape)
    }
    if (operation !== 'nodes' || initialChange) preview()
    return {
      move: (q) => {
        const moved = gap(p, q) > (targetNode ? 1 / s.scale : 0.01)
        changed = initialChange || moved
        if (changed) {
          shape = targetNode && !moved ? targetNode.shape : drag(q)
          preview()
        } else if (this.preview) {
          this.preview = null
          this.invalidate(false)
          this.overlay(this.activeShape)
        }
      },
      end: () => {
        this.building = building
        if (changed && this.preview) {
          this.selected = shape.id
          this.commit(this.preview, operation)
        } else {
          this.preview = null
          this.invalidate(false)
        }
        this.overlay(this.activeShape)
      },
    }
  }
  private erase(base: Snapshot, layer: Layer, start: Point, s: Settings): Gesture | undefined {
    if (layer.alphaLock) throw Error('locked')
    if (!s.brush.opacity) return
    const { width, height } = base.doc
    const pixels = layer.pixels?.slice()
    const brush = s.straight ? { ...s.brush, stabilizer: 0 } : s.brush
    const create = () =>
      pixels && new Stroke(pixels, width, height, 'eraser', brush, s.color, false, this.selection)
    let stroke = create()
    let paths = layer.shapes
    let previous = start
    const changed = () => stroke?.erased || paths !== layer.shapes
    const snapshot = () =>
      update(base, {
        ...layer,
        ...(stroke?.erased && { pixels }),
        ...(paths && { shapes: paths }),
      })
    const move = (q: Point) => {
      if (s.straight && q !== start) {
        if (pixels && layer.pixels) pixels.set(layer.pixels)
        stroke = create()
        stroke?.add(start)
        paths = layer.shapes
        previous = start
      }
      stroke?.add(q)
      // Pixel selections never cut through unrelated vector objects.
      if (paths?.length && !this.selection) {
        const factor = brush.pressureSize ? 0.05 + 0.95 * (q.pressure ?? 1) : 1
        paths = eraseVectors(paths, previous, q, Math.max(0.5, (brush.size * factor) / 2))
      }
      previous = q
      if (changed()) this.show(snapshot())
      else if (this.preview) {
        this.preview = null
        this.invalidate(false)
      }
    }
    move(start)
    return {
      move,
      end: () => {
        stroke?.finish()
        if (changed()) this.commit(snapshot(), 'eraser')
      },
    }
  }
  private input(c: Extract<Command, { op: 'gesture' }>) {
    if (c.phase === 'cancel') {
      this.abort()
      this.state()
      return
    }
    const data = new Float64Array(c.points)
    for (let i = 0; i < data.length; i += 8) {
      if (!Number.isFinite(data[i]) || !Number.isFinite(data[i + 1])) continue
      const p = {
        x: data[i],
        y: data[i + 1],
        pressure:
          data[i + 2] > 0
            ? Math.min(data[i + 2], 1)
            : c.settings.vectorPressure &&
                (c.settings.tool === 'line' || c.settings.tool === 'bezier')
              ? c.phase === 'start' && !i
                ? 0
                : (this.lastPoint?.pressure ?? 0)
              : ((c.phase === 'end' ? this.lastPoint?.pressure : 1) ?? 1),
      }
      if (c.phase === 'start' && !i) {
        if (this.gesture) this.abort()
        this.gesture = this.begin(p, c.settings)
        if (!this.gesture) this.state()
      } else if (
        this.gesture &&
        (!this.lastPoint ||
          gap(p, this.lastPoint) > 0.01 ||
          (c.phase === 'move' && p.pressure !== this.lastPoint.pressure))
      )
        this.gesture.move(p)
      this.lastPoint = p
    }
    if (c.phase === 'end') {
      this.gesture?.end()
      this.gesture = undefined
      this.lastPoint = undefined
      this.state()
    }
  }
  async run(c: Command) {
    if (c.op === 'gesture') {
      this.input(c)
      return
    }
    if (c.op === 'saved') {
      this.history.markSaved(c.revision)
      this.state()
      return
    }
    if (this.gesture) {
      if (c.op === 'undo' || c.op === 'cancel') {
        this.abort()
        this.state()
        return
      }
      this.gesture.end()
      this.gesture = undefined
    }
    const base = this.current,
      { doc, active } = base,
      l = get(base)
    switch (c.op) {
      case 'new':
        this.reset(fresh(c.width, c.height, c.white, c.name), 'new')
        this.send({ v: 1, type: 'loaded' })
        break
      case 'place': {
        editable(base)
        const next = placeImage(doc, c.image, c.placement, c.drawName, active)
        this.commit(next, 'importImage')
        this.selection = null
        this.resetTools()
        this.state()
        this.send({ v: 1, type: 'placed', trace: c.placement.trace })
        return
      }
      case 'openPsd': {
        const result = openPsd(c.bytes, c.label, c.name)
        this.reset(result.doc, 'open')
        const psd = result.merged
          ? 'merged'
          : result.doc.layers.some((layer) => layer.clip)
            ? 'clipped'
            : undefined
        this.send({ v: 1, type: 'loaded', psd })
        break
      }
      case 'open':
      case 'openImage':
        this.reset(c.op === 'open' ? await decodeProject(c.text) : imageDocument(c.image), 'open')
        this.send({ v: 1, type: 'loaded' })
        break
      case 'save': {
        const vectorFile = c.kind === 'svg' ? svg(doc) : ''
        if (c.kind === 'svg' && !vectorFile.includes('<path')) throw Error('noVector')
        const bytes =
          c.kind === 'pincelab'
            ? await encodeProject(doc)
            : c.kind === 'svg'
              ? new TextEncoder().encode(vectorFile)
              : await encodeImage(
                  compose(doc, c.kind === 'jpg' || c.kind === 'bmp' || !c.transparent),
                  doc.width,
                  doc.height,
                  c.kind,
                )
        this.send({ v: 1, type: 'file', bytes, kind: c.kind, revision: base.revision }, [
          bytes.buffer as ArrayBuffer,
        ])
        break
      }
      case 'undo':
      case 'redo':
      case 'jump': {
        const selected = this.selected
        this.history.go(c.op === 'jump' ? c.index : this.history.index + (c.op === 'redo' ? 1 : -1))
        this.selection = null
        this.resetTools()
        if (selected && get(this.current).shapes?.some((shape) => shape.id === selected)) {
          this.selected = selected
          this.overlay(this.activeShape)
        }
        this.invalidate(true)
        break
      }
      case 'deselect':
        this.selection = null
        this.resetTools()
        this.invalidate(false)
        break
      case 'finish':
        this.building = false
        this.overlay(this.activeShape)
        break
      case 'cancel':
        this.cancelPath()
        this.resetTools()
        break
      case 'active':
        this.history.setActive(c.id)
        this.resetTools()
        break
      case 'reorder': {
        const next = reorder(base, c.id, c.target, c.above)
        if (next !== base) {
          this.commit(next, 'reorder')
          this.resetTools()
        }
        break
      }
      case 'layer':
        this.commit(layerCommand(base, c), c.action)
        this.resetTools()
        break
      case 'prop': {
        const item = find(doc.layers, c.id)
        if (item)
          this.commit(
            { doc: { ...doc, layers: replace(doc.layers, { ...item, ...c.patch }) }, active },
            Object.keys(c.patch)[0],
            c.merge,
            c.id,
          )
        break
      }
      case 'paper':
        this.commit({ doc: { ...doc, white: !doc.white }, active }, 'paper')
        break
      case 'canvas':
        this.commit({ doc: transformDocument(doc, c.width, c.height, c.mode), active }, c.mode)
        this.selection = null
        this.resetTools()
        break
      case 'transform': {
        editable(base)
        const center = selectedCenter(this.selection, doc.width, doc.height)
        const shape = this.activeShape
        if (shape?.nodes.length) {
          let left = Infinity,
            right = -Infinity,
            top = Infinity,
            bottom = -Infinity
          for (const node of shape.nodes) {
            left = Math.min(left, node.x)
            right = Math.max(right, node.x)
            top = Math.min(top, node.y)
            bottom = Math.max(bottom, node.y)
          }
          center.x = (left + right) / 2
          center.y = (top + bottom) / 2
        }
        const map = affine(center, translated(center, c.dx, c.dy), c.sx, c.sy, c.angle)
        const next = shape
          ? changedShape(l, mapShape(shape, map))
          : transformLayer(l, doc.width, doc.height, doc.width, doc.height, map, this.selection)
        this.selection = null
        this.commit(update(base, next), 'transform')
        this.overlay(this.activeShape)
        break
      }
      case 'style': {
        editable(base)
        const shape = this.activeShape
        if (shape) {
          const next = { ...shape, ...c.style }
          this.commit(update(base, changedShape(l, next)), 'style', c.merge, shape.id)
          this.overlay(next)
        }
        break
      }
      case 'deleteShape':
      case 'deletePixels': {
        if (c.op === 'deleteShape' && !this.activeShape) break
        editable(base)
        if (l.shapes && this.selected) {
          this.commit(
            update(base, { ...l, shapes: l.shapes.filter((s) => s.id !== this.selected) }),
            'deleteShape',
          )
          this.resetTools()
        } else if (l.pixels && !l.alphaLock) {
          const pixels = l.pixels.slice(),
            words = new Uint32Array(pixels.buffer)
          if (this.selection) {
            for (let i = 0; i < words.length; i++) if (this.selection[i]) words[i] = 0
          } else words.fill(0)
          this.commit(update(base, { ...l, pixels }), 'deletePixels')
        } else throw Error('locked')
        break
      }
    }
    this.state()
  }
}
