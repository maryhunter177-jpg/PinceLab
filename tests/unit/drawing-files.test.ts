import { describe, expect, it } from 'vitest'
import { drawingPsd, drawingZip } from '../drawingFiles'
import { mergedPng } from '../../src/engine/files/merged'
import { openPsd } from '../../src/engine/files/psd'
import { decodeProject, encodeProject } from '../../src/engine/files'

function open(file: Uint8Array) {
  return openPsd(file, 'Camada', 'Retrato')
}
describe('Abrir documentos de ilustração', () => {
  it('preserva a ordem e os pixels de camadas PSD após salvar e reabrir', async () => {
    const { doc, merged } = open(drawingPsd())
    expect(merged).toBe(false)
    const copy = await decodeProject(new TextDecoder().decode(await encodeProject(doc)))
    expect(copy).toEqual(doc)
    expect(copy.layers[0].pixels?.slice(0, 4)).toEqual(new Uint8ClampedArray([210, 60, 45, 150]))
    expect(copy.layers[1].pixels?.slice(0, 4)).toEqual(new Uint8ClampedArray(4))
  })
  it('preserva o recorte, corta uma camada deslocada e rejeita um PSD incompleto', () => {
    const input = drawingPsd()
    // 34 byte header, two section lengths and a signed layer count.
    const first = 44
    input.writeInt32BE(-1, first + 4)
    input.writeInt32BE(1, first + 12)
    input[first + 74 + 51] = 1
    const { doc } = open(input)
    expect(doc.layers[1].clip).toBe(true)
    expect([...doc.layers[0].pixels!.slice(0, 8)]).toEqual([210, 60, 45, 150, 0, 0, 0, 0])
    for (const n of [0, 4, 26, 38, 80, 140])
      expect(() => open(input.subarray(0, n))).toThrow('badImage')
  })
  it('descarta o resultado parcial e usa a composição quando o modo é incompatível', () => {
    const result = open(drawingPsd('hue '))
    expect(result.merged).toBe(true)
    expect(result.doc.layers).toHaveLength(1)
    expect([...result.doc.layers[0].pixels!.slice(0, 4)]).toEqual([96, 96, 96, 255])
  })
})

describe('Imagem combinada de KRA e ORA', () => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  )
  const read = (zip: Buffer) => mergedPng(Uint8Array.from(zip).buffer)
  it.each([false, true])('confere o conteúdo e o CRC com DEFLATE=%s', async (deflate) => {
    const zip = drawingZip(png, deflate)
    const blob = await read(zip)
    expect(Buffer.from(await blob.arrayBuffer())).toEqual(png)
    const dir = zip.readUInt32LE(zip.length - 6)
    zip[dir + 16] ^= 1
    await expect(read(zip)).rejects.toThrow()
  })
  it('limita o tamanho descompactado, os métodos e as dimensões antes da decodificação', async () => {
    for (const n of [40, 0xffffffff]) {
      const zip = drawingZip(png, true)
      zip.writeUInt32LE(n, zip.readUInt32LE(zip.length - 6) + 24)
      await expect(read(zip)).rejects.toThrow()
    }
    const large = Buffer.from(png)
    large.writeUInt32BE(20000, 16)
    await expect(read(drawingZip(large, false))).rejects.toThrow('imageLimit')
    const wrong = drawingZip(png, false)
    wrong.writeUInt16LE(99, wrong.readUInt32LE(wrong.length - 6) + 10)
    await expect(read(wrong)).rejects.toThrow()
  })
  it('ignora outros caminhos e miniaturas e recusa ZIP truncado', async () => {
    for (const path of ['../mergedimage.png', 'Thumbnails/thumbnail.png', 'img/mergedimage.png'])
      await expect(read(drawingZip(png, false, path))).rejects.toThrow('missingCanvas')
    await expect(read(drawingZip(png, false).subarray(0, -1))).rejects.toThrow()
  })
})
