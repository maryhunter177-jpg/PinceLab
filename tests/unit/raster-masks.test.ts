import { describe, expect, it } from 'vitest'
import * as fc from 'fast-check'
import { fillPixels, floodMask, shapeMask } from '../../src/engine/raster'

describe('balde e varinha', () => {
  it('compara cada pixel à semente e ignora o RGB sob alfa zero', () => {
    const pixels = new Uint8ClampedArray([
      10, 10, 10, 255, 15, 10, 10, 255, 20, 10, 10, 255, 20, 10, 10, 0, 255, 0, 0, 0,
    ])
    const mask = (x: number, tolerance = 0) => [...floodMask(pixels, 5, 1, { x, y: 0 }, tolerance)]
    expect(mask(0, 5)).toEqual([255, 255, 0, 0, 0])
    expect(mask(3)).toEqual([0, 0, 0, 255, 255])
    expect(mask(-0.1, 255)).toEqual([0, 0, 0, 0, 0])
    expect(mask(5, 255)).toEqual([0, 0, 0, 0, 0])
    expect(mask(0, 255)).toEqual([255, 255, 255, 255, 255])
  })

  it('equivale à busca ingênua em quatro direções, sem atravessar diagonais nem linhas', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 12 }),
        fc.array(fc.boolean(), { minLength: 144, maxLength: 144 }),
        fc.nat(143),
        (w, h, bits, index) => {
          const seed = index % (w * h)
          const pixels = new Uint8ClampedArray(w * h * 4)
          for (let i = 0; i < w * h; i++) pixels[i * 4 + 3] = bits[i] ? 255 : 0
          const result = floodMask(pixels, w, h, { x: seed % w, y: Math.floor(seed / w) }, 0)
          const expected = new Uint8Array(w * h)
          const pending = [seed]
          while (pending.length) {
            const i = pending.pop()!
            if (expected[i] || bits[i] !== bits[seed]) continue
            expected[i] = 255
            if (i % w) pending.push(i - 1)
            if ((i + 1) % w) pending.push(i + 1)
            if (i >= w) pending.push(i - w)
            if (i + w < w * h) pending.push(i + w)
          }
          expect(result).toEqual(expected)
        },
      ),
    )
  })

  it('preenche uma área grande sem recursão', () => {
    const mask = floodMask(new Uint8ClampedArray(1024 * 1024 * 4), 1024, 1024, { x: 99, y: 32 }, 0)
    expect(mask.every((value) => value === 255)).toBe(true)
  })

  it('combina alfa reto, opacidade, máscara e trava de transparência', () => {
    const pixels = new Uint8ClampedArray([255, 0, 0, 128, 0, 0, 0, 0, 5, 6, 7, 8])
    const locked = pixels.slice()
    const mask = new Uint8Array([255, 128, 0])
    fillPixels(pixels, mask, '#0000ff', 0.5, false)
    expect([...pixels]).toEqual([85, 0, 170, 192, 0, 0, 255, 64, 5, 6, 7, 8])
    fillPixels(locked, mask, '#0000ff', 0.5, true)
    expect([...locked]).toEqual([128, 0, 128, 128, 0, 0, 0, 0, 5, 6, 7, 8])
  })
})

describe('seleção', () => {
  it('recorta os limites e aceita retângulos em ambas as direções', () => {
    const points = [
      { x: -1, y: 1 },
      { x: 2, y: 4 },
    ]
    const result = shapeMask(3, 3, points, false)
    expect([...result]).toEqual([0, 0, 0, 255, 255, 0, 255, 255, 0])
    expect(shapeMask(3, 3, points.reverse(), false)).toEqual(result)
  })

  it('fecha o laço côncavo com vértices horizontais e ignora a orientação', () => {
    const points = [
      [0, 0],
      [4, 0],
      [4, 3],
      [3, 3],
      [3, 1],
      [1, 1],
      [1, 3],
      [0, 3],
    ].map(([x, y]) => ({ x, y }))
    const result = shapeMask(4, 3, points, true)
    expect([...result]).toEqual([255, 255, 255, 255, 255, 0, 0, 255, 255, 0, 0, 255])
    expect(shapeMask(4, 3, points.reverse(), true)).toEqual(result)
    expect(shapeMask(4, 3, [], true).some(Boolean)).toBe(false)
  })
})
