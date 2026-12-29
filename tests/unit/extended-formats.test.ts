import { Buffer } from 'node:buffer'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { encodeImage } from '../../src/engine/files/image'

describe('BMP 24 bits', () => {
  it.each([1, 2, 3, 4, 5])('ordena BGR de baixo para cima e alinha largura %i', async (w) => {
    const pixels = new Uint8ClampedArray(w * 2 * 4)
    for (let i = 0; i < w * 2; i++) pixels.set([i, 90 + i, 200 + i, 255], i * 4)
    const data = Buffer.from(await encodeImage(pixels, w, 2, 'bmp'))
    const stride = Math.ceil((w * 3) / 4) * 4
    expect(data.toString('ascii', 0, 2)).toBe('BM')
    expect(data.length).toBe(54 + 2 * stride)
    expect(data.readUInt32LE(2)).toBe(data.length)
    expect(data.readUInt32LE(10)).toBe(54)
    expect(data.readUInt32LE(14)).toBe(40)
    expect([data.readInt32LE(18), data.readInt32LE(22)]).toEqual([w, 2])
    expect([data.readUInt16LE(26), data.readUInt16LE(28)]).toEqual([1, 24])
    expect(data.readUInt32LE(30)).toBe(0)
    expect(data.readUInt32LE(34)).toBe(2 * stride)
    for (let row = 0; row < 2; row++) {
      const first = 54 + stride * row
      for (let x = 0; x < w; x++) {
        const i = (1 - row) * w + x
        expect([...data.subarray(first + x * 3, first + x * 3 + 3)]).toEqual([200 + i, 90 + i, i])
      }
      expect(data.subarray(first + w * 3, first + stride).every((v) => !v)).toBe(true)
    }
  })

  it('usa branco como fundo para pixels semitransparentes', async () => {
    const pixels = Uint8ClampedArray.of(255, 200, 100, 0, 255, 0, 0, 128)
    const bytes = await encodeImage(pixels, 2, 1, 'bmp')
    expect([...bytes.slice(54)]).toEqual([255, 255, 255, 127, 127, 255, 0, 0])
    expect(pixels[3]).toBe(0)
  })
})

describe('TIFF RGBA sem compressão', () => {
  it.each([
    [2, 1],
    [512, 9],
    [4096, 3],
  ])('reconstrói %i × %i a partir do diretório e das faixas', async (w, h) => {
    const pixels = Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => (i * 113 + 173) % 256)
    pixels.set([237, 15, 63, 1, 102, 145, 248, 0])
    const data = Buffer.from(await encodeImage(pixels, w, h, 'tiff'))
    expect(data.toString('ascii', 0, 2)).toBe('II')
    expect(data.readUInt16LE(2)).toBe(42)
    const ifd = data.readUInt32LE(4)
    const fields = data.readUInt16LE(ifd)
    const tags = new Map<number, number[]>()
    let previous = 0
    for (let i = 0; i < fields; i++) {
      const entry = ifd + 2 + i * 12
      const tag = data.readUInt16LE(entry)
      expect(tag).toBeGreaterThan(previous)
      previous = tag
      const type = data.readUInt16LE(entry + 2)
      const count = data.readUInt32LE(entry + 4)
      const size = type === 3 ? 2 : type === 4 ? 4 : 8
      const offset = size * count > 4 ? data.readUInt32LE(entry + 8) : entry + 8
      expect(offset % 2).toBe(0)
      tags.set(
        tag,
        Array.from({ length: count }, (_, j) => {
          const pos = offset + j * size
          if (type === 3) return data.readUInt16LE(pos)
          if (type === 5) return data.readUInt32LE(pos) / data.readUInt32LE(pos + 4)
          return data.readUInt32LE(pos)
        }),
      )
    }
    expect(data.readUInt32LE(ifd + 2 + fields * 12)).toBe(0)
    expect(tags.get(256)).toEqual([w])
    expect(tags.get(257)).toEqual([h])
    expect(tags.get(258)).toEqual([8, 8, 8, 8])
    expect(tags.get(259)).toEqual([1])
    expect(tags.get(262)).toEqual([2])
    expect(tags.get(277)).toEqual([4])
    expect(tags.get(282)).toEqual([96])
    expect(tags.get(283)).toEqual([96])
    expect(tags.get(284)).toEqual([1])
    expect(tags.get(296)).toEqual([2])
    expect(tags.get(338)).toEqual([2])
    const rows = tags.get(278)![0]
    const offsets = tags.get(273)!
    const lengths = tags.get(279)!
    expect(offsets).toHaveLength(Math.ceil(h / rows))
    expect(lengths).toHaveLength(offsets.length)
    const restored = Buffer.concat(
      offsets.map((start, i) => {
        expect(lengths[i]).toBe(Math.min(rows, h - i * rows) * w * 4)
        return data.subarray(start, start + lengths[i])
      }),
    )
    expect(restored.equals(Buffer.from(pixels))).toBe(true)
  })
})

describe('exportação com o codificador do navegador', () => {
  afterEach(() => vi.unstubAllGlobals())
  function browser(type: string) {
    const close = vi.fn()
    const transferFromImageBitmap = vi.fn()
    const convertToBlob = vi.fn(async () => new Blob(['encoded'], { type }))
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        getContext(name: string) {
          return name === 'bitmaprenderer' ? { transferFromImageBitmap } : null
        }
        convertToBlob = convertToBlob
      },
    )
    vi.stubGlobal(
      'ImageData',
      class {
        constructor(readonly data: Uint8ClampedArray) {}
      },
    )
    const bitmap = vi.fn(async (image: ImageData) => ({ image, close }))
    vi.stubGlobal('createImageBitmap', bitmap)
    return { bitmap, close, transferFromImageBitmap, convertToBlob }
  }

  it('envia o alfa intacto para o WebP e libera o bitmap após exportar', async () => {
    const api = browser('image/webp')
    const pixels = Uint8ClampedArray.of(250, 127, 23, 0, 110, 67, 45, 51)
    const encoded = await encodeImage(pixels, 2, 1, 'webp')
    expect(new TextDecoder().decode(encoded)).toBe('encoded')
    expect(api.bitmap.mock.calls[0][0].data).toEqual(pixels)
    expect(api.convertToBlob).toHaveBeenCalledWith({ type: 'image/webp', quality: 1 })
    expect(api.transferFromImageBitmap).toHaveBeenCalledOnce()
    expect(api.close).toHaveBeenCalledOnce()
  })

  it('recusa o fallback PNG quando WebP não está disponível e ainda libera o bitmap', async () => {
    const api = browser('image/png')
    await expect(encodeImage(new Uint8ClampedArray(4), 1, 1, 'webp')).rejects.toThrow('image')
    expect(api.close).toHaveBeenCalledOnce()
  })

  it('continua aplicando fundo branco apenas no JPEG e preserva a origem', async () => {
    const api = browser('image/jpeg')
    const pixels = Uint8ClampedArray.of(255, 0, 0, 128)
    await encodeImage(pixels, 1, 1, 'jpg')
    expect([...api.bitmap.mock.calls[0][0].data]).toEqual([255, 127, 127, 255])
    expect([...pixels]).toEqual([255, 0, 0, 128])
  })

  it.each(['bmp', 'webp', 'tiff'] as const)(
    'rejeita dimensões incompatíveis em %s',
    async (kind) => {
      await expect(encodeImage(new Uint8ClampedArray(4), 1, 2, kind)).rejects.toThrow('image')
      await expect(encodeImage(new Uint8ClampedArray(0), 0, 0, kind)).rejects.toThrow('image')
    },
  )
})
