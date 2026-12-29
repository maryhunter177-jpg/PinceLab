import { describe, expect, it } from 'vitest'
import { gzipSync, inflateSync, crc32 } from 'node:zlib'
import { createLayer, fresh } from '../../src/core/document'
import type { Project } from '../../src/core/model'
import { decodeProject, encodeProject, encodeImage } from '../../src/engine/files'

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes)

function fixture(): Project {
  const doc = fresh(2, 1, false, 'Aquarela nº 1')
  const layer = doc.layers[0]
  layer.pixels!.set([242, 91, 13, 1, 127, 216, 249, 0])
  layer.opacity = 0.69
  layer.blend = 'multiply'
  layer.locked = true
  const group = createLayer('group', 'Grupo', 2, 1)
  const vector = createLayer('vector', 'Traços', 2, 1)
  vector.clip = true
  vector.shapes!.push({
    id: 'curve',
    stroke: '#f07090',
    fill: null,
    closed: false,
    width: 1.25,
    nodes: [
      { x: 0, y: 0, pressure: 0.3, out: { x: 0.5, y: 1 } },
      { x: 2, y: 1, in: { x: 1.5, y: 0 } },
    ],
  })
  group.children!.push(vector)
  doc.layers.push(group)
  return doc
}

describe('projetos .pincelab', () => {
  it('preserva amostras internas de largura e recusa perfis inválidos', async () => {
    const doc = fixture()
    const nodes = doc.layers[1].children![0].shapes![0].nodes
    const stop = { t: 0.4, pressure: 0.8 }
    nodes[0].pressureStops = [stop]
    expect(await decodeProject(text(await encodeProject(doc)))).toStrictEqual(doc)
    for (const invalid of [
      [],
      [stop, stop],
      [{ ...stop, t: 1 }],
      [{ ...stop, pressure: 2 }],
      Array(15).fill(stop),
    ]) {
      nodes[0].pressureStops = invalid
      await expect(encodeProject(doc)).rejects.toThrow('file')
    }
    delete nodes[0].pressureStops
    nodes[1].pressureStops = [stop]
    await expect(encodeProject(doc)).rejects.toThrow('file')
  })

  it('mantém camadas, grupos, curvas e cada canal mesmo sob alfa zero', async () => {
    const doc = fixture()
    const bytes = await encodeProject(doc)
    const restored = await decodeProject(text(bytes))
    expect(restored).toStrictEqual(doc)
    expect(restored.layers[0].pixels).not.toBe(doc.layers[0].pixels)
  })

  it('comprime e restaura dados que atravessam vários blocos de Base64', async () => {
    const doc = fresh(200, 200, true, 'Ruído')
    const pixels = doc.layers[0].pixels!
    const sample = new Uint8Array(65536)
    for (let offset = 0; offset < pixels.length; offset += sample.length) {
      pixels.set(crypto.getRandomValues(sample).subarray(0, pixels.length - offset), offset)
    }
    const restored = await decodeProject(text(await encodeProject(doc)))
    expect(Buffer.compare(Buffer.from(pixels), Buffer.from(restored.layers[0].pixels!))).toBe(0)
  })

  it('rejeita JSON incompleto, versões futuras e propriedades extras', async () => {
    const doc = JSON.parse(text(await encodeProject(fixture())))
    await expect(decodeProject('{')).rejects.toThrow('file')
    await expect(decodeProject(JSON.stringify({ ...doc, version: 3 }))).rejects.toThrow('version')
    await expect(decodeProject(JSON.stringify({ ...doc, unexpected: true }))).rejects.toThrow(
      'file',
    )
  })

  it('recusa dimensões incorretas, limites de camadas, profundidade e memória descomprimida', async () => {
    const doc = JSON.parse(text(await encodeProject(fixture())))
    for (const width of [0, -1, 1.5, 8193, '500']) {
      await expect(decodeProject(JSON.stringify({ ...doc, width }))).rejects.toThrow('file')
    }
    const many = Array.from({ length: 129 }, (_, i) => ({ ...doc.layers[0], id: 'l' + i }))
    await expect(decodeProject(JSON.stringify({ ...doc, layers: many }))).rejects.toThrow('file')
    await expect(
      decodeProject(
        JSON.stringify({ ...doc, width: 8192, height: 8192, layers: many.slice(0, 2) }),
      ),
    ).rejects.toThrow('file')
    let nested = doc.layers
    for (let i = 0; i < 12; i++) nested = [{ ...doc.layers[1], id: 'g' + i, children: nested }]
    await expect(decodeProject(JSON.stringify({ ...doc, layers: nested }))).rejects.toThrow('file')
  })

  it('bloqueia formas com estilo ou geometria inválidos e identificadores duplicados', async () => {
    const doc = JSON.parse(text(await encodeProject(fixture())))
    const shape = doc.layers[1].children[0].shapes[0]
    const source = structuredClone(shape)
    for (const patch of [
      { width: -1 },
      { fill: 'url(x)' },
      { id: doc.layers[0].id },
      { nodes: [{ x: 1, y: 'abc' }] },
      { nodes: [{ x: 1, y: 1, in: {} }] },
    ]) {
      Object.assign(shape, source, patch)
      await expect(decodeProject(JSON.stringify(doc))).rejects.toThrow('file')
    }
  })

  it('interrompe raster corrompido, truncado ou expandido acima do tamanho declarado', async () => {
    const doc = JSON.parse(text(await encodeProject(fixture())))
    for (const payload of [
      '----',
      'AAAA',
      gzipSync(Buffer.alloc(7)).toString('base64'),
      gzipSync(Buffer.alloc(16384)).toString('base64'),
    ]) {
      doc.layers[0].pixels = payload
      await expect(decodeProject(JSON.stringify(doc))).rejects.toThrow('file')
    }
  })
})

describe('exportação', () => {
  it('preserva orientação e RGB sob alfa baixo no PNG, com CRC válido', async () => {
    const pixels = Uint8ClampedArray.of(5, 81, 225, 1, 250, 151, 23, 200)
    const png = Buffer.from(await encodeImage(pixels, 1, 2, 'png'))
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1, 2])
    const chunks = []
    for (let offset = 8; offset < png.length;) {
      const next = offset + png.readUInt32BE(offset) + 12
      expect(crc32(png.subarray(offset + 4, next - 4))).toBe(png.readUInt32BE(next - 4))
      const tag = png.toString('ascii', offset + 4, offset + 8)
      chunks.push(tag)
      if (tag === 'IDAT') {
        const raw = inflateSync(png.subarray(offset + 8, next - 4))
        expect([...raw]).toEqual([0, 5, 81, 225, 1, 0, 250, 151, 23, 200])
      }
      offset = next
    }
    expect(chunks).toEqual(['IHDR', 'sRGB', 'IDAT', 'IEND'])
  })
  it('não exporta buffers incompatíveis com as dimensões', async () => {
    await expect(encodeImage(new Uint8ClampedArray(12), 8, 8, 'jpg')).rejects.toThrow('image')
  })
})
