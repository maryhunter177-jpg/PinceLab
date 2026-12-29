import {
  type Project,
  type Point,
  type Layer,
  type Shape,
  type LayerInfo,
  maxBytes,
  validSize,
} from './model'
export const uid = () => crypto.randomUUID()
export function createLayer(
  type: Layer['type'],
  name: string,
  w: number,
  h: number,
  pixels?: Uint8ClampedArray,
): Layer {
  const base = {
    name,
    id: uid(),
    type,
    visible: true,
    locked: false,
    alphaLock: false,
    clip: false,
    opacity: 1,
    blend: 'normal' as const,
  }
  if (type === 'group') return { ...base, children: [] }
  if (type === 'vector') return { ...base, shapes: [] }
  return { ...base, pixels: pixels ?? new Uint8ClampedArray(w * h * 4) }
}
export function fresh(width: number, height: number, white: boolean, name: string): Project {
  if (!validSize(width, height)) throw Error('limit')
  return { width, height, white, layers: [createLayer('raster', name, width, height)] }
}
export function list(layers: Layer[], depth = 0, parent: string | null = null): LayerInfo[] {
  return layers.flatMap((l, index): LayerInfo[] => {
    const { id, name, visible, locked, alphaLock, clip, opacity, blend, type } = l
    return [
      ...list(l.children ?? [], depth + 1, id),
      {
        id,
        name,
        type,
        hasPixels: !!l.pixels,
        hasShapes: !!l.shapes?.length,
        visible,
        locked,
        alphaLock,
        clip,
        opacity,
        blend,
        depth,
        parent,
        index,
        count: layers.length,
      },
    ]
  })
}
export function find(layers: Layer[], id: string): Layer | undefined {
  for (const l of layers) {
    if (l.id === id) return l
    const match = l.children && find(l.children, id)
    if (match) return match
  }
}
export function replace(layers: Layer[], layer: Layer): Layer[] {
  return editList(layers, layer.id, (siblings, i) => {
    siblings[i] = layer
  })
}
export function editList(
  layers: Layer[],
  id: string,
  fn: (siblings: Layer[], index: number) => void,
): Layer[] {
  const index = layers.findIndex((l) => l.id === id)
  if (index >= 0) {
    const copy = layers.slice()
    fn(copy, index)
    return copy
  }
  return layers.map((l) =>
    l.children && find(l.children, id) ? { ...l, children: editList(l.children, id, fn) } : l,
  )
}
export function duplicate(layer: Layer): Layer {
  const l = { ...layer, id: uid() }
  if (layer.children) l.children = layer.children.map(duplicate)
  if (layer.shapes) l.shapes = layer.shapes.map((s) => ({ ...s, id: uid() }))
  return l
}
export type Snapshot = { doc: Project; active: string }
export type Entry = Snapshot & { label: string; revision: number }
export function checkLimits(doc: Project, additionalBuffers = 0) {
  const layers = list(doc.layers)
  if (
    !validSize(doc.width, doc.height) ||
    layers.length > 128 ||
    layers.some(
      (l) => l.depth >= 12 || l.name.length > 1024 || !(l.opacity >= 0 && l.opacity <= 1),
    ) ||
    (layers.filter((l) => l.hasPixels).length + additionalBuffers) * doc.width * doc.height * 4 >
      maxBytes
  )
    throw Error('limit')
}
function memory(entries: Entry[]) {
  const seen = new Set<Uint8ClampedArray>()
  let used = 0
  function visit(layers: Layer[]) {
    for (const l of layers) {
      if (l.pixels && !seen.has(l.pixels)) {
        seen.add(l.pixels)
        used += l.pixels.byteLength
      }
      if (l.children) visit(l.children)
    }
  }
  entries.forEach((e) => visit(e.doc.layers))
  return used
}
// Snapshots share every unchanged layer, shape and pixel buffer. Drawing always
// receives a private copy of the active pixels before a command is committed.
export class History {
  entries: Entry[] = []
  index = 0
  saved = 0
  serial = 0
  private firstRevision = 0
  get current() {
    return this.entries[this.index]
  }
  setActive(id: string) {
    if (find(this.current.doc.layers, id))
      this.entries[this.index] = { ...this.current, active: id }
  }
  reset(doc: Project, label = 'new') {
    checkLimits(doc)
    const active =
      list(doc.layers)
        .reverse()
        .find((l) => l.type !== 'group')?.id ?? doc.layers[0].id
    this.entries = [{ doc, active, label, revision: ++this.serial }]
    this.index = 0
    this.saved = this.firstRevision = this.serial
  }
  markSaved(revision: number) {
    // A write may finish after switching files. Revisions are monotonic across
    // resets, even if the saved snapshot has aged out of the undo window.
    if (Number.isSafeInteger(revision) && revision >= this.firstRevision && revision <= this.serial)
      this.saved = revision
  }
  commit(snapshot: Snapshot, label: string, merge = false) {
    checkLimits(snapshot.doc)
    const last = this.current
    const collapse =
      merge &&
      last.revision !== this.saved &&
      last.label === label &&
      last.active === snapshot.active &&
      this.index > 0 &&
      this.index === this.entries.length - 1
    this.entries.length = this.index + (collapse ? 0 : 1)
    this.entries.push({ ...snapshot, label, revision: ++this.serial })
    while (
      this.entries.length > 1 &&
      (this.entries.length > 201 || memory(this.entries) > 512 * 1024 * 1024)
    )
      this.entries.shift()
    this.index = this.entries.length - 1
  }
  go(index: number) {
    if (Number.isSafeInteger(index))
      this.index = Math.min(this.entries.length - 1, Math.max(0, index))
  }
}
export type Mapping = { forward: (p: Point) => Point; back: (p: Point) => Point; factor: number }
export function affine(
  origin: Point,
  target: Point,
  sx: number,
  sy: number,
  angle: number,
): Mapping {
  if (!sx || !sy || ![origin.x, origin.y, target.x, target.y, sx, sy, angle].every(Number.isFinite))
    throw Error('limit')
  const sin = Math.sin((angle * Math.PI) / 180),
    cos = Math.cos((angle * Math.PI) / 180)
  return {
    forward: (p) => ({
      ...p,
      x: target.x + (p.x - origin.x) * sx * cos - (p.y - origin.y) * sy * sin,
      y: target.y + (p.y - origin.y) * sy * cos + (p.x - origin.x) * sx * sin,
    }),
    back: (p) => ({
      x: origin.x + ((p.x - target.x) * cos + (p.y - target.y) * sin) / sx,
      y: origin.y + ((p.y - target.y) * cos - (p.x - target.x) * sin) / sy,
    }),
    factor: Math.sqrt(Math.abs(sx * sy)),
  }
}
export function mapShape(s: Shape, m: Mapping): Shape {
  return {
    ...s,
    width: s.width * m.factor,
    nodes: s.nodes.map((n) => ({
      ...m.forward(n),
      in: n.in && m.forward(n.in),
      out: n.out && m.forward(n.out),
    })),
  }
}
export function transformLayer(
  l: Layer,
  w: number,
  h: number,
  nw: number,
  nh: number,
  m: Mapping,
  mask: Uint8Array | null = null,
): Layer {
  if (l.children)
    return {
      ...l,
      children: l.children.map((child) => transformLayer(child, w, h, nw, nh, m, mask)),
    }
  const transformed =
    l.shapes && (!mask || !l.pixels) ? { ...l, shapes: l.shapes.map((s) => mapShape(s, m)) } : l
  if (!l.pixels) return transformed
  const src = l.pixels,
    pixels = new Uint8ClampedArray(nw * nh * 4)
  const from = new Uint32Array(src.buffer, src.byteOffset, src.length / 4),
    to = new Uint32Array(pixels.buffer)
  if (mask) for (let k = 0; k < mask.length; k++) if (!mask[k]) to[k] = from[k]
  for (let y = 0, i = 0; y < nh; y++)
    for (let x = 0; x < nw; x++, i++) {
      const p = m.back({ x: x + 0.5, y: y + 0.5 }),
        px = Math.floor(p.x),
        py = Math.floor(p.y)
      if (px < 0 || py < 0 || px >= w || py >= h) continue
      const k = py * w + px
      if (mask && !mask[k]) continue
      if (!mask || src[k * 4 + 3] === 255 || !pixels[i * 4 + 3]) to[i] = from[k]
      else {
        const a = src[k * 4 + 3] / 255,
          b = (pixels[i * 4 + 3] / 255) * (1 - a)
        for (let c = 0; c < 3; c++)
          pixels[i * 4 + c] = (src[k * 4 + c] * a + pixels[i * 4 + c] * b) / (a + b)
        pixels[i * 4 + 3] = (a + b) * 255
      }
    }
  return { ...transformed, pixels }
}
export function transformDocument(
  doc: Project,
  nw: number,
  nh: number,
  mode: 'resize' | 'cw' | 'ccw' | 'flipX' | 'flipY' | 'canvas',
) {
  const { width: w, height: h } = doc
  checkLimits({ ...doc, width: nw, height: nh })
  const m = affine(
    { x: w / 2, y: h / 2 },
    { x: nw / 2, y: nh / 2 },
    mode === 'resize' ? nw / w : mode === 'flipX' ? -1 : 1,
    mode === 'resize' ? nh / h : mode === 'flipY' ? -1 : 1,
    mode === 'cw' ? 90 : mode === 'ccw' ? -90 : 0,
  )
  return {
    ...doc,
    width: nw,
    height: nh,
    layers: doc.layers.map((l) => transformLayer(l, w, h, nw, nh, m)),
  }
}
