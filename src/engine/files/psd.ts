import { createLayer } from '../../core/document'
import { type Blend, maxBytes, type Project } from '../../core/model'
import { validateDimensions } from '../raster/place'
import { decodeExtra, unpackRow } from './extra'

// Adobe Photoshop File Formats, PSD v1 (RGB/8). Each variable-length record
// gets a separate cursor so a bad length cannot consume the next section.
function requireData(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('badImage')
}
class Reader {
  pos = 0
  view: DataView
  constructor(readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  }
  get left() {
    return this.bytes.length - this.pos
  }
  take(n: number) {
    requireData(n >= 0 && n <= this.left)
    this.pos += n
    return this.bytes.subarray(this.pos - n, this.pos)
  }
  block() {
    return new Reader(this.take(this.u32()))
  }
  tag() {
    return String.fromCharCode(...this.take(4))
  }
  u8() {
    requireData(this.left)
    return this.bytes[this.pos++]
  }
  i16() {
    const n = this.view.getInt16(this.pos)
    this.pos += 2
    return n
  }
  u16() {
    const n = this.view.getUint16(this.pos)
    this.pos += 2
    return n
  }
  i32() {
    const n = this.view.getInt32(this.pos)
    this.pos += 4
    return n
  }
  u32() {
    const n = this.view.getUint32(this.pos)
    this.pos += 4
    return n
  }
}

const modes = new Map<string, Blend>([
  ['norm', 'normal'],
  ['mul ', 'multiply'],
  ['scrn', 'screen'],
  ['over', 'overlay'],
  ['lite', 'lighten'],
  ['dark', 'darken'],
])

function readRecord(data: Reader) {
  const y = data.i32(),
    x = data.i32(),
    h = data.i32() - y,
    w = data.i32() - x
  requireData(w >= 0 && h >= 0 && w <= 16384 && h <= 16384 && w * h <= 33554432)
  const count = data.u16()
  requireData(count === 3 || count === 4)
  const channels = new Map<number, number>()
  for (let i = 0; i < count; i++) {
    const id = data.i16(),
      len = data.u32()
    requireData(id >= -1 && id <= 2 && !channels.has(id))
    channels.set(id, len)
  }
  requireData(channels.has(0) && channels.has(1) && channels.has(2))
  requireData(data.tag() === '8BIM')
  const blend = modes.get(data.tag())
  requireData(blend)
  const opacity = data.u8() / 255,
    clip = !!data.u8(),
    flags = data.u8()
  data.u8()
  const extra = data.block()
  requireData(!extra.block().left) // layer masks need the merged rendition
  extra.block()
  const n = extra.u8()
  let name = new TextDecoder('windows-1252').decode(extra.take(n))
  extra.take((3 - n) & 3)
  while (extra.left >= 12) {
    requireData(extra.tag() === '8BIM')
    const tag = extra.tag(),
      payload = extra.block()
    if (payload.left % 2 && extra.left) extra.u8()
    if (tag === 'luni') {
      const chars = payload.u32()
      requireData(chars <= 1024)
      name = new TextDecoder('utf-16be').decode(payload.take(chars * 2))
    } else {
      // Do not silently lose adjustments, groups, vector masks or layer effects.
      requireData(
        [
          'lyid',
          'lspf',
          'lclr',
          'shmd',
          'fxrp',
          'clbl',
          'infx',
          'knko',
          'iOpa',
          'lnsr',
          'lyvr',
        ].includes(tag),
      )
      if (tag === 'iOpa') requireData(payload.u8() === 255)
    }
  }
  name = name.replace(/\p{Cc}/gu, '').trim()
  return {
    x,
    y,
    w,
    h,
    channels,
    style: { name, opacity, clip, blend, visible: !(flags & 2), alphaLock: !!(flags & 1) },
  }
}

function layered(bytes: Uint8Array, label: string): Project {
  const src = new Reader(bytes)
  requireData(src.tag() === '8BPS' && src.u16() === 1)
  src.take(6)
  const channels = src.u16(),
    height = src.u32(),
    width = src.u32()
  validateDimensions(width, height)
  requireData(channels >= 3 && channels <= 56 && src.u16() === 8 && src.u16() === 3)
  src.block()
  src.block()
  const section = src.block(),
    info = section.block()
  if (section.left >= 4) requireData(!section.block().left)
  const count = Math.abs(info.i16())
  requireData(count && count <= 128 && count * width * height * 4 <= maxBytes)
  const records = Array.from({ length: count }, () => readRecord(info))
  let budget = maxBytes
  const layers = records.map(({ x, y, w, h, channels, style }, index) => {
    budget -= w * h * 4
    requireData(budget >= 0)
    const pixels = new Uint8ClampedArray(width * height * 4)
    const start = Math.max(0, -x),
      end = Math.min(w, width - x)
    const row = new Uint8Array(w)
    for (const [id, len] of channels) {
      const channel = new Reader(info.take(len))
      const compression = channel.u16()
      requireData(compression <= 1)
      const lengths = compression ? new Reader(channel.take(h * 2)) : null
      for (let j = 0; j < h; j++) {
        if (lengths) unpackRow(channel.take(lengths.u16()), row)
        else row.set(channel.take(w))
        if (j + y < 0 || j + y >= height) continue
        let p = ((j + y) * width + x + start) * 4
        for (let i = start; i < end; i++, p += 4) {
          pixels[p + (id === -1 ? 3 : id)] = row[i]
          if (id === 0 && !channels.has(-1)) pixels[p + 3] = 255
        }
      }
      requireData(!channel.left)
    }
    const name = style.name || label + ' ' + (index + 1)
    return { ...createLayer('raster', name, width, height, pixels), ...style, name }
  })
  // Some exporters align this section to four bytes.
  requireData(info.left <= 3 && info.take(info.left).every((v) => v === 0))
  return { width, height, layers, white: false }
}

export function openPsd(bytes: Uint8Array, label: string, name: string) {
  if (bytes.length > 128 * 1024 * 1024) throw Error('imageLimit')
  if (bytes.length < 26 || new DataView(bytes.buffer, bytes.byteOffset).getUint32(0) !== 0x38425053)
    throw Error('badImage')
  try {
    return { doc: layered(bytes, label), merged: false }
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    const raster = decodeExtra(bytes, 'image.psd')
    if (!raster) throw Error('badImage', { cause: error })
    const { width, height, pixels } = raster
    const layer = createLayer('raster', name, width, height, pixels)
    return { doc: { width, height, layers: [layer], white: false }, merged: true }
  }
}
