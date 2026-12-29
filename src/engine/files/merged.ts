import { validateDimensions } from '../raster/place'

// KRA and OpenRaster both store a full-resolution canvas here. Never unpack
// other ZIP members or use member names as filesystem paths.
const key = new TextEncoder().encode('mergedimage.png')
function check(ok: unknown): asserts ok {
  if (!ok) throw Error('badImage')
}
const table = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let i = 0; i < 8; i++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0)
  return value
})
function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff
  for (const byte of bytes) crc = (crc >>> 8) ^ table[(crc ^ byte) & 255]
  return ~crc >>> 0
}
async function inflate(input: Uint8Array<ArrayBuffer>, size: number) {
  const out = new Uint8Array(size)
  const stream = new Blob([input]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  let cursor = 0
  for await (const chunk of stream) {
    check(chunk.length <= size - cursor)
    out.set(chunk, cursor)
    cursor += chunk.length
  }
  check(cursor === size)
  return out
}
export async function mergedPng(buffer: ArrayBuffer) {
  const data = new DataView(buffer),
    bytes = new Uint8Array(buffer)
  const u16 = (i: number) => data.getUint16(i, true),
    u32 = (i: number) => data.getUint32(i, true)
  const match = (offset: number, n: number) =>
    n === key.length && key.every((b, i) => bytes[offset + i] === b)
  const length = bytes.length
  check(length >= 22 && length <= 128 * 1024 * 1024 && u32(0) === 0x04034b50)
  let eocd = length - 22
  while (
    eocd >= Math.max(0, length - 65557) &&
    (u32(eocd) !== 0x06054b50 || eocd + 22 + u16(eocd + 20) !== length)
  )
    eocd--
  check(eocd >= Math.max(0, length - 65557) && u32(eocd + 4) === 0)
  let pos = u32(eocd + 16)
  const entries = u16(eocd + 10)
  check(entries <= 16384 && entries === u16(eocd + 8) && pos + u32(eocd + 12) === eocd)
  let found = -1
  for (let i = 0; i < entries; i++) {
    check(pos + 46 <= eocd && u32(pos) === 0x02014b50)
    const n = u16(pos + 28)
    if (match(pos + 46, n)) {
      check(found === -1)
      found = pos
    }
    pos += 46 + n + u16(pos + 30) + u16(pos + 32)
  }
  check(pos === eocd)
  if (found < 0) throw Error('missingCanvas')
  const method = u16(found + 10),
    packed = u32(found + 20),
    size = u32(found + 24),
    header = u32(found + 42)
  check(size >= 33 && size <= 128 * 1024 * 1024 && (method === 0 || method === 8))
  check(
    u32(header) === 0x04034b50 &&
      u16(header + 8) === method &&
      match(header + 30, u16(header + 26)),
  )
  const flags = u16(found + 8)
  check(!(flags & 1) && flags === u16(header + 6) && u16(found + 34) === 0)
  const start = header + 30 + key.length + u16(header + 28)
  check(start + packed <= u32(eocd + 16))
  const input = bytes.subarray(start, start + packed)
  const png = method === 0 ? input : await inflate(input, size)
  check(png.length === size && crc32(png) === u32(found + 16))
  const image = new DataView(png.buffer, png.byteOffset, png.length)
  check(
    image.getUint32(0) === 0x89504e47 &&
      image.getUint32(4) === 0x0d0a1a0a &&
      image.getUint32(8) === 13 &&
      image.getUint32(12) === 0x49484452,
  )
  validateDimensions(image.getUint32(16), image.getUint32(20))
  return new Blob([png], { type: 'image/png' })
}
