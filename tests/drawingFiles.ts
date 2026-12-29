import { crc32, deflateRawSync } from 'node:zlib'

export function drawingZip(png: Buffer, deflate: boolean, name = 'mergedimage.png') {
  const filename = Buffer.from(name)
  const packed = deflate ? deflateRawSync(png) : png
  const header = Buffer.alloc(30)
  header.writeUInt32LE(0x04034b50)
  header.writeUInt16LE(20, 4)
  header.writeUInt16LE(deflate ? 8 : 0, 8)
  header.writeUInt32LE(crc32(png), 14)
  header.writeUInt32LE(packed.length, 18)
  header.writeUInt32LE(png.length, 22)
  header.writeUInt16LE(filename.length, 26)
  const dir = Buffer.alloc(46)
  dir.writeUInt32LE(0x02014b50)
  header.copy(dir, 6, 4, 30)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(1, 8)
  end.writeUInt16LE(1, 10)
  end.writeUInt32LE(dir.length + filename.length, 12)
  end.writeUInt32LE(header.length + filename.length + packed.length, 16)
  return Buffer.concat([header, filename, packed, dir, filename, end])
}
function block(bytes: Buffer) {
  const n = Buffer.alloc(4)
  n.writeUInt32BE(bytes.length)
  return Buffer.concat([n, bytes])
}
// A small PSD with a two-pixel rectangle on each layer, one raw and one RLE.
export function drawingPsd(mode = 'mul ') {
  const header = Buffer.alloc(34)
  header.write('8BPS')
  header.writeUInt16BE(1, 4)
  header.writeUInt16BE(3, 12)
  header.writeUInt32BE(2, 14)
  header.writeUInt32BE(3, 18)
  header.writeUInt16BE(8, 22)
  header.writeUInt16BE(3, 24)
  const records: Buffer[] = [],
    planes: Buffer[] = []
  for (const i of [0, 1]) {
    const r = Buffer.alloc(54)
    r.writeInt32BE(i, 0)
    r.writeInt32BE(i, 4)
    r.writeInt32BE(i + 1, 8)
    r.writeInt32BE(i + 2, 12)
    r.writeUInt16BE(4, 16)
    for (let j = 0; j < 4; j++) {
      const v = [210, 60, 45, 150][j]
      const plane = Buffer.from(i ? [0, 1, 0, 2, 255, v] : [0, 0, v, v])
      r.writeInt16BE(j === 3 ? -1 : j, 18 + j * 6)
      r.writeUInt32BE(plane.length, 20 + j * 6)
      planes.push(plane)
    }
    r.write('8BIM' + (i ? mode : 'norm'), 42)
    r[50] = i ? 128 : 255
    r[52] = i ? 3 : 0
    const extra = Buffer.alloc(16)
    extra[8] = i ? 5 : 4
    extra.write(i ? 'Tinta' : 'Base', 9)
    records.push(r, block(extra))
  }
  const merged = Buffer.alloc(20)
  merged.fill(96, 2)
  const layers = Buffer.concat([Buffer.from([0, 2]), ...records, ...planes, Buffer.alloc(2)])
  return Buffer.concat([header, block(Buffer.concat([block(layers), Buffer.alloc(4)])), merged])
}
