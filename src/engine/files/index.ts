import { type Layer, type Project, maxBytes, validSize } from '../../core/model'
export { encodeImage } from './image'

const maxFile = 448 * 1024 * 1024
const maxNodes = 250_000
const maxShapes = 20_000
const blends = new Set(['normal', 'multiply', 'screen', 'overlay', 'lighten', 'darken'])
const layerKeys = [
  'id',
  'name',
  'type',
  'visible',
  'locked',
  'clip',
  'alphaLock',
  'opacity',
  'blend',
]
const metadata = { schema: 'pincelab', version: 2, encoding: 'gzip+base64' }

function check(condition: unknown): asserts condition {
  if (!condition) throw Error('file')
}
function record(value: unknown, keys: string[]): asserts value is Record<string, unknown> {
  check(value !== null && typeof value === 'object' && !Array.isArray(value))
  for (const key of Object.keys(value)) check(keys.includes(key))
}
function inRange(n: unknown, min: number, max: number): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max
}
function color(value: unknown) {
  check(value === null || (typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value)))
}
function point(value: unknown, node: boolean) {
  record(
    value,
    node ? ['x', 'y', 'pressure', 'in', 'out', 'pressureStops'] : ['x', 'y', 'pressure'],
  )
  check(inRange(value.x, -1_000_000, 1_000_000) && inRange(value.y, -1_000_000, 1_000_000))
  if (value.pressure !== undefined) check(inRange(value.pressure, 0, 1))
  if (value.in !== undefined) point(value.in, false)
  if (value.out !== undefined) point(value.out, false)
  if (value.pressureStops !== undefined) {
    const stops = value.pressureStops
    check(Array.isArray(stops) && stops.length > 0 && stops.length <= 14)
    let previous = 0
    for (const stop of stops) {
      record(stop, ['t', 'pressure'])
      check(inRange(stop.t, 0, 1) && stop.t > previous && stop.t < 1)
      check(inRange(stop.pressure, 0, 1))
      previous = stop.t
    }
    return stops.length
  }
  return 0
}

// Complete the structural pass and total decoded size calculation before inflating any layer.
function validate(doc: unknown, wire: boolean) {
  record(doc, ['width', 'height', 'white', 'layers', ...(wire ? Object.keys(metadata) : [])])
  if (wire) {
    check(doc.schema === metadata.schema && doc.encoding === metadata.encoding)
    if (typeof doc.version === 'number' && doc.version > metadata.version) throw Error('version')
    check(doc.version === 1 || doc.version === metadata.version)
  }
  const { width, height, white, layers } = doc
  const legacy = wire && doc.version === 1
  check(typeof width === 'number' && typeof height === 'number' && validSize(width, height))
  check(typeof white === 'boolean' && Array.isArray(layers) && layers.length > 0)
  const layerBytes = width * height * 4
  const ids = new Set<string>()
  const rasters: Record<string, unknown>[] = []
  let layerCount = 0,
    shapeCount = 0,
    nodeCount = 0
  function id(value: unknown) {
    check(typeof value === 'string' && /^[\w-]{1,128}$/.test(value) && !ids.has(value))
    ids.add(value)
  }
  function visit(items: unknown[], depth: number) {
    for (const layer of items) {
      check(++layerCount <= 128 && depth <= 12)
      record(layer, [...layerKeys, 'pixels', 'children', 'shapes'])
      id(layer.id)
      check(typeof layer.name === 'string' && layer.name.length <= 1024)
      for (const key of ['visible', 'locked', 'clip', 'alphaLock'])
        check(typeof layer[key] === 'boolean')
      check(
        inRange(layer.opacity, 0, 1) && typeof layer.blend === 'string' && blends.has(layer.blend),
      )
      if (layer.type === 'group') {
        check(
          Array.isArray(layer.children) && layer.shapes === undefined && layer.pixels === undefined,
        )
        visit(layer.children, depth + 1)
        continue
      }
      check(layer.children === undefined)
      check(layer.type === 'raster' || layer.type === 'vector')
      if (layer.type === 'raster') check(layer.pixels !== undefined)
      if (layer.type === 'vector') check(layer.shapes !== undefined)
      if (legacy)
        check(layer.type === 'raster' ? layer.shapes === undefined : layer.pixels === undefined)
      if (layer.pixels !== undefined) {
        check((rasters.length + 1) * layerBytes <= maxBytes)
        if (wire) {
          const data = layer.pixels
          check(typeof data === 'string' && data.length > 0 && data.length % 4 === 0)
          check(data.length <= Math.ceil((layerBytes * 1.0625 + 1024) / 3) * 4)
          check(!/[^A-Za-z0-9+/=]/.test(data))
        } else {
          check(layer.pixels instanceof Uint8ClampedArray && layer.pixels.length === layerBytes)
        }
        rasters.push(layer)
      }
      if (layer.shapes !== undefined) {
        check(Array.isArray(layer.shapes))
        for (const shape of layer.shapes) {
          check(++shapeCount <= maxShapes)
          record(shape, ['id', 'nodes', 'closed', 'stroke', 'fill', 'width'])
          id(shape.id)
          check(typeof shape.closed === 'boolean' && inRange(shape.width, 0, 65536))
          color(shape.fill)
          color(shape.stroke)
          check(Array.isArray(shape.nodes) && shape.nodes.length > 0)
          nodeCount += shape.nodes.length
          check(nodeCount <= maxNodes)
          for (const [index, p] of shape.nodes.entries()) {
            const samples = point(p, true)
            check(!samples || shape.closed || index < shape.nodes.length - 1)
            nodeCount += samples
            check(nodeCount <= maxNodes)
          }
        }
      }
    }
  }
  visit(layers, 1)
  return { width, height, white, layers, rasters, layerBytes }
}

async function pack(pixels: Uint8ClampedArray) {
  // Bound transient allocations even when the source is a full 8192×8192 layer.
  let offset = 0
  const source = new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(controller) {
      if (offset === pixels.length) return controller.close()
      const end = Math.min(pixels.length, offset + 128 * 1024)
      controller.enqueue(new Uint8Array(pixels.subarray(offset, end)))
      offset = end
    },
  })
  const reader = source.pipeThrough(new CompressionStream('gzip')).getReader()
  const parts: string[] = []
  // Multiples of three keep Base64 padding confined to the last chunk.
  const block = new Uint8Array(24_576)
  let used = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    let i = 0
    while (i < value.length) {
      const count = Math.min(block.length - used, value.length - i)
      block.set(value.subarray(i, i + count), used)
      used += count
      i += count
      if (used === block.length) {
        parts.push(btoa(String.fromCharCode(...block)))
        used = 0
      }
    }
  }
  if (used) parts.push(btoa(String.fromCharCode(...block.subarray(0, used))))
  return parts.join('')
}

async function unpack(data: string, size: number) {
  let cursor = 0
  const compressed = new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(controller) {
      if (cursor >= data.length) return controller.close()
      const end = Math.min(data.length, cursor + 32_768)
      const part = data.slice(cursor, end)
      const binary = atob(part)
      check(btoa(binary) === part && (end === data.length || !part.includes('=')))
      const chunk = new Uint8Array(binary.length)
      for (let i = 0; i < chunk.length; i++) chunk[i] = binary.charCodeAt(i)
      cursor = end
      controller.enqueue(chunk)
    },
  })
  const reader = compressed.pipeThrough(new DecompressionStream('gzip')).getReader()
  const pixels = new Uint8ClampedArray(size)
  let offset = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (offset + value.length > size) {
      await reader.cancel()
      throw Error('file')
    }
    pixels.set(value, offset)
    offset += value.length
  }
  check(offset === size)
  return pixels
}

export async function encodeProject(doc: Project): Promise<Uint8Array> {
  validate(doc, false)
  let encoded = 0
  let version = 1
  async function layers(items: Layer[]): Promise<unknown[]> {
    const result: unknown[] = []
    for (const item of items) {
      if (item.children) result.push({ ...item, children: await layers(item.children) })
      else if (item.pixels) {
        if (item.shapes) version = 2
        const pixels = await pack(item.pixels)
        encoded += pixels.length
        check(encoded <= maxFile)
        result.push({ ...item, pixels })
      } else result.push(item)
    }
    return result
  }
  const stored = await layers(doc.layers)
  const text = JSON.stringify({ ...metadata, version, ...doc, layers: stored })
  check(text.length <= maxFile)
  const data = new TextEncoder().encode(text)
  check(data.byteLength <= maxFile)
  return data
}

// A byte ceiling alone would allow enormous arrays of small numbers or deeply
// nested containers to allocate a huge object graph before schema checks run.
// Count structural tokens only. JSON.parse remains responsible for syntax.
function checkStructure(text: string) {
  let depth = 0,
    containers = 0,
    separators = 0
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '"') {
      while (true) {
        i = text.indexOf('"', i + 1)
        check(i !== -1)
        let escapeStart = i
        while (text[escapeStart - 1] === '\\') escapeStart--
        if ((i - escapeStart) % 2 === 0) break
      }
    } else if (ch === '{' || ch === '[') {
      check(++depth <= 32 && ++containers <= maxNodes * 3 + maxShapes * 2 + 258)
    } else if (ch === '}' || ch === ']') {
      check(--depth >= 0)
    } else if (ch === ',') check(++separators <= maxNodes * 12 + maxShapes * 8 + 2048)
  }
  check(depth === 0)
}

export async function decodeProject(text: string): Promise<Project> {
  try {
    check(text.length <= maxFile)
    checkStructure(text)
    const { width, height, white, layers, rasters, layerBytes } = validate(JSON.parse(text), true)
    for (const layer of rasters) layer.pixels = await unpack(layer.pixels as string, layerBytes)
    return { width, height, white, layers }
  } catch (error) {
    if (error instanceof Error && error.message === 'version') throw error
    throw Error('file', { cause: error })
  }
}
