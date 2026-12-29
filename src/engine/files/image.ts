import { validSize } from '../../core/model'

const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let i = 0; i < 8; i++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0)
  return value
})

function pngChunk(type: string, data: Uint8Array) {
  const chunk = new Uint8Array(data.length + 12)
  const view = new DataView(chunk.buffer)
  view.setUint32(0, data.length)
  chunk.set(new TextEncoder().encode(type), 4)
  chunk.set(data, 8)
  let crc = 0xffffffff
  for (let i = 4; i < chunk.length - 4; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ chunk[i]) & 255]
  view.setUint32(chunk.length - 4, crc ^ 0xffffffff)
  return chunk
}

// Encode straight RGBA8 directly to avoid rounding RGB values at low alpha.
async function png(pixels: Uint8ClampedArray, w: number, h: number) {
  const header = new Uint8Array(13)
  const view = new DataView(header.buffer)
  view.setUint32(0, w)
  view.setUint32(4, h)
  header.set([8, 6], 8)
  const stride = w * 4
  let row = 0
  const scanlines = new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(controller) {
      if (row === h) return controller.close()
      const line = new Uint8Array(stride + 1)
      line.set(pixels.subarray(row * stride, (row + 1) * stride), 1)
      controller.enqueue(line)
      row++
    },
  })
  const deflated = scanlines.pipeThrough(new CompressionStream('deflate'))
  const compressed = new Uint8Array(await new Response(deflated).arrayBuffer())
  const image = new Blob([
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header),
    pngChunk('sRGB', new Uint8Array([0])),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', new Uint8Array()),
  ])
  return new Uint8Array(await image.arrayBuffer())
}

// BITMAPFILEHEADER + BITMAPINFOHEADER. Windows stores positive-height BI_RGB
// images from bottom to top, with each BGR row padded to a DWORD boundary.
function bmp(pixels: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const start = 14 + 40
  const stride = (w * 3 + 3) & ~3
  const bytes = new Uint8Array(start + stride * h)
  const view = new DataView(bytes.buffer)
  bytes.set([0x42, 0x4d])
  view.setUint32(2, bytes.length, true)
  view.setUint32(10, start, true)
  view.setUint32(14, 40, true)
  view.setInt32(18, w, true)
  view.setInt32(22, h, true)
  view.setUint16(26, 1, true)
  view.setUint16(28, 24, true)
  view.setUint32(34, stride * h, true)
  view.setInt32(38, 3780, true)
  view.setInt32(42, 3780, true)
  let source = 0
  for (let y = 0; y < h; y++) {
    let dest = start + (h - 1 - y) * stride
    for (let x = 0; x < w; x++, source += 4) {
      const alpha = pixels[source + 3] / 255
      for (let c = 2; c >= 0; c--)
        bytes[dest++] = 255 - Math.round((255 - pixels[source + c]) * alpha)
    }
  }
  return bytes
}

// Classic little-endian TIFF 6, one image. Use strips of about 8 KiB to keep
// decoder memory bounded. A single LONG is stored in the IFD field itself.
function tiff(pixels: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const stride = w * 4
  const rows = Math.min(h, Math.max(1, Math.floor(8192 / stride)))
  const strips = Math.ceil(h / rows)
  const fields = 14
  const bits = (8 + 2 + fields * 12 + 4 + 3) & ~3
  const resolution = bits + 8
  const offsets = resolution + 8
  const counts = offsets + (strips > 1 ? strips * 4 : 0)
  const start = counts + (strips > 1 ? strips * 4 : 0)
  const bytes = new Uint8Array(start + pixels.byteLength)
  const view = new DataView(bytes.buffer)
  const short = (at: number, value: number) => view.setUint16(at, value, true)
  const long = (at: number, value: number) => view.setUint32(at, value, true)
  short(0, 0x4949)
  short(2, 42)
  long(4, 8)
  short(8, fields)
  let field = 10
  function tag(id: number, type: 3 | 4 | 5, value: number, count = 1) {
    short(field, id)
    short(field + 2, type)
    long(field + 4, count)
    long(field + 8, value)
    field += 12
  }
  tag(256, 4, w)
  tag(257, 4, h)
  tag(258, 3, bits, 4)
  tag(259, 3, 1) // No compression
  tag(262, 3, 2) // RGB
  tag(273, 4, strips === 1 ? start : offsets, strips)
  tag(277, 3, 4)
  tag(278, 4, rows)
  tag(279, 4, strips === 1 ? pixels.byteLength : counts, strips)
  tag(282, 5, resolution)
  tag(283, 5, resolution)
  tag(284, 3, 1) // Interleaved samples
  tag(296, 3, 2) // Inches
  tag(338, 3, 2) // Unassociated alpha
  long(field, 0)
  for (let i = 0; i < 4; i++) short(bits + 2 * i, 8)
  long(resolution, 96)
  long(resolution + 4, 1)
  if (strips > 1) {
    for (let i = 0; i < strips; i++) {
      long(offsets + i * 4, start + i * rows * stride)
      long(counts + i * 4, Math.min(rows, h - i * rows) * stride)
    }
  }
  bytes.set(pixels, start)
  return bytes
}

async function browserImage(
  pixels: Uint8ClampedArray,
  w: number,
  h: number,
  type: 'image/jpeg' | 'image/webp',
) {
  const rgba = pixels.slice()
  if (type === 'image/jpeg') {
    for (let i = 0; i < rgba.length; i += 4) {
      const a = rgba[i + 3]
      if (a === 255) continue
      for (let c = i; c < i + 3; c++) rgba[c] = (rgba[c] * a) / 255 + (255 - a)
      rgba[i + 3] = 255
    }
  }
  const canvas = new OffscreenCanvas(w, h)
  const ctx = canvas.getContext('bitmaprenderer', { alpha: true })
  if (!ctx) throw Error('image')
  const bitmap = await createImageBitmap(new ImageData(rgba, w, h))
  try {
    ctx.transferFromImageBitmap(bitmap)
    const blob = await canvas.convertToBlob({ type, quality: type === 'image/webp' ? 1 : 0.95 })
    // Unsupported encoders silently fall back to PNG in Chromium.
    if (blob.type !== type || !blob.size) throw Error('image')
    return new Uint8Array(await blob.arrayBuffer())
  } finally {
    bitmap.close()
  }
}

export async function encodeImage(
  pixels: Uint8ClampedArray,
  w: number,
  h: number,
  format: 'png' | 'jpg' | 'webp' | 'bmp' | 'tiff',
): Promise<Uint8Array> {
  if (!validSize(w, h) || pixels.length !== w * h * 4) throw Error('image')
  switch (format) {
    case 'png':
      return png(pixels, w, h)
    case 'jpg':
      return browserImage(pixels, w, h, 'image/jpeg')
    case 'webp':
      return browserImage(pixels, w, h, 'image/webp')
    case 'bmp':
      return bmp(pixels, w, h)
    case 'tiff':
      return tiff(pixels, w, h)
  }
}
