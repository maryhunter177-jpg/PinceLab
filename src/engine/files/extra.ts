import { validSize } from '../../core/model'

type Raster = { width: number; height: number; pixels: Uint8ClampedArray }
const maxPixels = 32 * 1024 * 1024
const maxInput = 128 * 1024 * 1024

function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('image')
}

function size(w: number, h: number) {
  check(validSize(w, h) && w * h <= maxPixels)
  return w * h
}

function view(bytes: Uint8Array) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
}

export function unpackRow(row: Uint8Array, out: Uint8Array) {
  let x = 0,
    p = 0
  while (p < row.length) {
    const control = row[p++]
    if (control === 128) continue
    const repeat = control > 128,
      length = repeat ? 257 - control : control + 1
    const bytes = repeat ? 1 : length
    check(x + length <= out.length && p + bytes <= row.length)
    if (repeat) out.fill(row[p], x, x + length)
    else out.set(row.subarray(p, p + length), x)
    x += length
    p += bytes
  }
  check(x === out.length)
}

/** RGB composite of a version 1 Photoshop document. No layers are executed
 * or reconstructed. Skip the length-delimited metadata before the composite. */
function psd(bytes: Uint8Array): Raster {
  const data = view(bytes)
  const channels = data.getUint16(12)
  const height = data.getUint32(14)
  const width = data.getUint32(18)
  const area = size(width, height)
  const stride = data.getUint16(22) / 8
  check(data.getUint16(4) === 1 && (stride === 1 || stride === 2) && data.getUint16(24) === 3)
  check(channels >= 3 && channels <= 56)
  let offset = 26
  let layerCount = 0
  for (let section = 0; section < 3; section++) {
    const length = data.getUint32(offset)
    offset += 4
    check(offset + length <= bytes.length)
    if (section === 2 && length) {
      check(length >= 4)
      const layerInfo = data.getUint32(offset)
      check(layerInfo <= length - 4)
      if (layerInfo) {
        check(layerInfo >= 2)
        layerCount = data.getInt16(offset + 4)
      }
    }
    offset += length
  }
  // Negative layer count marks the first extra channel as merged transparency.
  // Flattened RGBA writers may omit layer metadata altogether.
  const alpha = channels >= 4 && (layerCount < 0 || (!layerCount && channels === 4))
  const used = alpha ? 4 : 3
  const compression = data.getUint16(offset)
  offset += 2
  check(compression === 0 || compression === 1)
  const rowTable = offset
  if (compression === 0) check(offset + area * channels * stride <= bytes.length)
  else {
    offset += height * channels * 2
    let end = offset
    for (let row = 0; row < height * channels; row++) {
      const length = data.getUint16(rowTable + row * 2)
      check(length >= 2 * Math.ceil((width * stride) / 128))
      end += length
      check(end <= bytes.length)
    }
  }
  const pixels = new Uint8ClampedArray(area * 4)
  if (!alpha) for (let p = 3; p < pixels.length; p += 4) pixels[p] = 255
  const row = new Uint8Array(width * stride)
  const samples = view(row)
  for (let channel = 0; channel < channels; channel++) {
    for (let y = 0; y < height; y++) {
      if (compression) {
        const length = data.getUint16(rowTable + (channel * height + y) * 2)
        unpackRow(bytes.subarray(offset, offset + length), row)
        offset += length
      } else {
        row.set(bytes.subarray(offset, offset + row.length))
        offset += row.length
      }
      if (channel >= used) continue
      let p = y * width * 4 + channel
      for (let x = 0; x < width; x++, p += 4)
        pixels[p] = stride === 1 ? row[x] : samples.getUint16(x * 2) / 257
    }
  }
  return { width, height, pixels }
}

function qoi(bytes: Uint8Array): Raster {
  const data = view(bytes)
  const width = data.getUint32(4),
    height = data.getUint32(8)
  const area = size(width, height)
  const end = bytes.length - 8
  check((bytes[12] === 3 || bytes[12] === 4) && bytes[13] <= 1)
  check(
    end >= 14 + Math.ceil(area / 62) && data.getUint32(end) === 0 && data.getUint32(end + 4) === 1,
  )
  const pixels = new Uint8ClampedArray(area * 4)
  const table = new Uint32Array(64)
  let r = 0,
    g = 0,
    b = 0,
    a = 255,
    offset = 14
  for (let i = 0; i < area;) {
    check(offset < end)
    const op = bytes[offset++]
    let length = 1
    if (op >= 254) {
      check(offset + (op === 255 ? 4 : 3) <= end)
      r = bytes[offset++]
      g = bytes[offset++]
      b = bytes[offset++]
      if (op === 255) a = bytes[offset++]
    } else if (op < 64) {
      const rgba = table[op]
      r = rgba >>> 24
      g = (rgba >>> 16) & 255
      b = (rgba >>> 8) & 255
      a = rgba & 255
    } else if (op < 128) {
      r = (r + ((op >> 4) & 3) - 2) & 255
      g = (g + ((op >> 2) & 3) - 2) & 255
      b = (b + (op & 3) - 2) & 255
    } else if (op < 192) {
      check(offset < end)
      const extra = bytes[offset++],
        dg = (op & 63) - 32
      r = (r + dg + (extra >> 4) - 8) & 255
      g = (g + dg) & 255
      b = (b + dg + (extra & 15) - 8) & 255
    } else length = (op & 63) + 1
    check(i + length <= area)
    table[(r * 3 + g * 5 + b * 7 + a * 11) & 63] = (r << 24) | (g << 16) | (b << 8) | a
    for (let stop = i + length; i < stop; i++) {
      const p = i * 4
      pixels[p] = r
      pixels[p + 1] = g
      pixels[p + 2] = b
      pixels[p + 3] = a
    }
  }
  check(offset === end)
  return { width, height, pixels }
}

function tga(bytes: Uint8Array, footer: boolean): Raster {
  const data = view(bytes)
  const width = data.getUint16(12, true),
    height = data.getUint16(14, true)
  const area = size(width, height)
  const type = bytes[2],
    depth = bytes[16],
    descriptor = bytes[17]
  const rle = type >= 9,
    indexed = type === 1 || type === 9,
    gray = type === 3 || type === 11
  check([1, 2, 3, 9, 10, 11].includes(type) && !(descriptor & 192))
  check(bytes[1] === Number(indexed))
  check(indexed || gray ? depth === 8 || depth === 16 : [15, 16, 24, 32].includes(depth))
  const start = data.getUint16(3, true),
    count = data.getUint16(5, true)
  const bits = indexed ? bytes[7] : depth
  if (indexed) check([15, 16, 24, 32].includes(bits) && count > 0 && start + count <= 65536)
  const palette = 18 + bytes[0],
    stride = Math.ceil(depth / 8),
    entry = Math.ceil(bits / 8)
  let offset = palette + (indexed ? count * entry : 0)
  let end = bytes.length
  if (footer) {
    end -= 26
    const extension = data.getUint32(end, true),
      directory = data.getUint32(end + 4, true)
    for (const pos of [extension, directory])
      if (pos) {
        check(pos >= offset && pos < bytes.length - 26)
        end = Math.min(end, pos)
      }
  }
  check(offset + (rle ? Math.ceil(area / 128) * (stride + 1) : area * stride) <= end)
  const pixels = new Uint8ClampedArray(area * 4)
  const right = !!(descriptor & 16),
    top = !!(descriptor & 32),
    alpha = descriptor & 15
  let i = 0
  while (i < area) {
    check(offset < end)
    const op = rle ? bytes[offset++] : 0
    const repeat = !!(op & 128)
    const length = rle ? (op & 127) + 1 : area
    check(i + length <= area && offset + (repeat ? 1 : length) * stride <= end)
    for (let k = 0; k < length; k++, i++) {
      let src = offset + (repeat ? 0 : k * stride)
      if (indexed) {
        const idx = (depth === 8 ? bytes[src] : data.getUint16(src, true)) - start
        check(idx >= 0 && idx < count)
        src = palette + idx * entry
      }
      const x = i % width,
        y = Math.floor(i / width)
      const p = ((top ? y : height - y - 1) * width + (right ? width - x - 1 : x)) * 4
      if (gray) {
        pixels[p] = pixels[p + 1] = pixels[p + 2] = bytes[src]
        pixels[p + 3] = depth === 16 ? bytes[src + 1] : 255
      } else if (bits <= 16) {
        const packed = data.getUint16(src, true)
        pixels[p] = (((packed >> 10) & 31) * 255) / 31
        pixels[p + 1] = (((packed >> 5) & 31) * 255) / 31
        pixels[p + 2] = ((packed & 31) * 255) / 31
        pixels[p + 3] = alpha && !(packed & 0x8000) ? 0 : 255
      } else {
        pixels[p] = bytes[src + 2]
        pixels[p + 1] = bytes[src + 1]
        pixels[p + 2] = bytes[src]
        pixels[p + 3] = bits === 32 && alpha ? bytes[src + 3] : 255
      }
    }
    offset += (repeat ? 1 : length) * stride
  }
  return { width, height, pixels }
}

function whitespace(c: number) {
  return c === 32 || (c >= 9 && c <= 13)
}

function netpbm(bytes: Uint8Array): Raster {
  const type = bytes[1] - 48
  const ascii = type <= 3,
    mono = type === 1 || type === 4,
    rgb = type === 3 || type === 6
  let offset = 2
  function token() {
    while (offset < bytes.length) {
      if (whitespace(bytes[offset])) offset++
      else if (bytes[offset] === 35) {
        while (offset < bytes.length && bytes[offset] !== 10 && bytes[offset] !== 13) offset++
      } else break
    }
    const start = offset
    let value = 0
    while (offset < bytes.length && bytes[offset] >= 48 && bytes[offset] <= 57) {
      value = value * 10 + bytes[offset++] - 48
      check(value <= 65535)
    }
    check(
      offset > start &&
        (offset === bytes.length || whitespace(bytes[offset]) || bytes[offset] === 35),
    )
    return value
  }
  const width = token(),
    height = token(),
    area = size(width, height)
  const maximum = mono ? 1 : token()
  check(maximum > 0)
  const samples = area * (rgb ? 3 : 1)
  const rowBytes = Math.ceil(width / 8)
  if (!ascii) {
    const needed = mono ? rowBytes * height : samples * (maximum > 255 ? 2 : 1)
    // Consume exactly the header delimiter. A binary sample may itself be
    // whitespace or '#', even in the very first pixel.
    check(whitespace(bytes[offset]))
    if (bytes[offset++] === 13 && bytes[offset] === 10 && bytes.length - offset > needed) offset++
    check(offset + needed <= bytes.length)
  } else check(bytes.length - offset >= samples * 2 - 1)
  const pixels = new Uint8ClampedArray(area * 4)
  function read() {
    const value = ascii
      ? token()
      : maximum <= 255
        ? bytes[offset++]
        : bytes[offset++] * 256 + bytes[offset++]
    check(value <= maximum)
    return Math.round((value * 255) / maximum)
  }
  for (let i = 0; i < area; i++) {
    const p = i * 4
    if (rgb) {
      pixels[p] = read()
      pixels[p + 1] = read()
      pixels[p + 2] = read()
    } else {
      const x = i % width
      const sample =
        type === 4
          ? ((bytes[offset + Math.floor(i / width) * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1) *
            255
          : read()
      pixels[p] = pixels[p + 1] = pixels[p + 2] = mono ? 255 - sample : sample
    }
    pixels[p + 3] = 255
  }
  return { width, height, pixels }
}

/** Baseline uncompressed RGB strips, first page. Leave compressed, tiled,
 * rotated and color-managed variants to the system image decoder. */
function tiff(bytes: Uint8Array): Raster {
  const data = view(bytes),
    le = bytes[0] === 0x49
  const short = (offset: number) => data.getUint16(offset, le)
  const long = (offset: number) => data.getUint32(offset, le)
  const ifd = long(4)
  check(ifd >= 8)
  const fields = short(ifd)
  check(fields <= 1024 && ifd + 6 + fields * 12 <= bytes.length)
  const table = new Map<number, number>()
  for (let i = 0; i < fields; i++) {
    const field = ifd + 2 + i * 12,
      id = short(field)
    check(!table.has(id))
    table.set(id, field)
  }
  function values(id: number, count: number) {
    const field = table.get(id)
    check(field !== undefined && long(field + 4) === count)
    const type = short(field + 2)
    check(type === 3 || type === 4)
    const item = type === 3 ? 2 : 4
    const offset = item * count <= 4 ? field + 8 : long(field + 8)
    check(offset >= 8 && offset + item * count <= bytes.length)
    return (i: number) => (item === 2 ? short(offset + i * 2) : long(offset + i * 4))
  }
  function scalar(id: number, fallback?: number) {
    return fallback !== undefined && !table.has(id) ? fallback : values(id, 1)(0)
  }
  const width = scalar(256),
    height = scalar(257),
    area = size(width, height)
  check(scalar(259, 1) === 1 && scalar(262) === 2 && scalar(274, 1) === 1 && scalar(284, 1) === 1)
  check(scalar(317, 1) === 1 && !table.has(34675))
  const channels = scalar(277)
  check(channels === 3 || (channels === 4 && scalar(338) === 2))
  const bits = values(258, channels)
  for (let i = 0; i < channels; i++) check(bits(i) === 8)
  const rows = scalar(278, height)
  check(rows > 0 && area * channels <= bytes.length)
  const strips = Math.ceil(height / rows)
  const offsets = values(273, strips),
    lengths = values(279, strips)
  for (let i = 0; i < strips; i++) {
    const start = offsets(i),
      length = lengths(i)
    check(start >= 8 && length === Math.min(rows, height - i * rows) * width * channels)
    check(start + length <= bytes.length)
  }
  const pixels = new Uint8ClampedArray(area * 4)
  let out = 0
  for (let i = 0; i < strips; i++) {
    const start = offsets(i),
      end = start + lengths(i)
    if (channels === 4) {
      pixels.set(bytes.subarray(start, end), out)
      out += end - start
    } else {
      for (let pos = start; pos < end; pos += 3) {
        pixels[out++] = bytes[pos]
        pixels[out++] = bytes[pos + 1]
        pixels[out++] = bytes[pos + 2]
        pixels[out++] = 255
      }
    }
  }
  return { width, height, pixels }
}

/** Decode by signature whenever possible. Legacy TGA has no magic bytes,
 * so require a matching extension or the Truevision 2.0 footer. */
export function decodeExtra(bytes: Uint8Array, name: string): Raster | null {
  if (bytes.length < 4 || bytes.length > maxInput) return null
  try {
    const magic = view(bytes).getUint32(0)
    if (magic === 0x38425053) return psd(bytes) // 8BPS
    if (magic === 0x716f6966) return qoi(bytes) // qoif
    if (magic === 0x49492a00 || magic === 0x4d4d002a) return tiff(bytes)
    if (bytes[0] === 80 && bytes[1] >= 49 && bytes[1] <= 54 && whitespace(bytes[2]))
      return netpbm(bytes)
    const footer =
      bytes.length >= 44 && String.fromCharCode(...bytes.subarray(-18)) === 'TRUEVISION-XFILE.\0'
    if (footer || /\.(?:tga|targa|icb|vda|vst|tpic)$/i.test(name)) return tga(bytes, footer)
    return null
  } catch (error) {
    // Includes DataView bounds errors from a truncated header or directory.
    if (error instanceof RangeError) return null
    throw error
  }
}
