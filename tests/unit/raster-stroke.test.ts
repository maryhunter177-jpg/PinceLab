import { describe, expect, it } from 'vitest'
import { paintTools, type Brush, type PaintTool, type Point } from '../../src/core/model'
import { Stroke } from '../../src/engine/raster'

const w = 146
const h = 40
const center = { x: 21.5, y: 20.5 }
const far = { x: 135.5, y: 20.5 }
const empty = () => new Uint8ClampedArray(w * h * 4)
const pixel = (pixels: Uint8ClampedArray, x = 21, y = 20) => {
  const offset = (y * w + x) * 4
  return [...pixels.subarray(offset, offset + 4)]
}
const brush: Brush = {
  size: 14,
  opacity: 1,
  hardness: 0.5,
  mix: 0.8,
  stabilizer: 0,
  pressureSize: false,
  pressureOpacity: false,
}

function draw(
  tool: PaintTool,
  points: Point[],
  options: Partial<Brush> = {},
  pixels = empty(),
  locked = false,
  mask: Uint8Array | null = null,
) {
  const stroke = new Stroke(pixels, w, h, tool, { ...brush, ...options }, '#0000ff', locked, mask)
  for (const point of points) stroke.add(point)
  stroke.finish()
  return pixels
}

describe('pincéis raster', () => {
  it.each(paintTools)('%s respeita a máscara e o bloqueio de transparência', (tool) => {
    const mask = new Uint8Array(w * h)
    const selected = 20 * w + 21
    mask[selected] = 255
    const base = empty()
    base.set([250, 10, 20, 130], selected * 4)
    const original = base.slice()
    const locked = draw(tool, [center, far], {}, base, true)
    expect(pixel(locked)[3]).toBe(130)
    expect(pixel(locked, 47)).toEqual([0, 0, 0, 0])
    if (tool === 'eraser') expect(pixel(locked)).toEqual([250, 10, 20, 130])
    else expect(pixel(locked)[2]).toBeGreaterThan(20)
    const result = draw(tool, [center, far], {}, original, false, mask)
    expect(pixel(result)[3]).not.toBe(130)
    result.fill(0, selected * 4, selected * 4 + 4)
    expect(result.some(Boolean)).toBe(false)
  })

  it('limita opacidade à passagem inteira e reinicia o limite ao levantar a caneta', () => {
    const pixels = draw('brush', [center, far, center, far], { opacity: 0.5 })
    for (let x = 21; x <= 135; x++) expect(pixel(pixels, x)).toEqual([0, 0, 255, 128])
    draw('brush', [center], { opacity: 0.5 }, pixels)
    expect(pixel(pixels)).toEqual([0, 0, 255, 192])
    draw('eraser', [center, far, center], { opacity: 0.5 }, pixels)
    expect(pixel(pixels)).toEqual([0, 0, 255, 96])
    draw('eraser', [center], {}, pixels)
    expect(pixel(pixels)).toEqual([0, 0, 0, 0])
  })

  it('controla largura e opacidade de modo independente e aceita mouse sem pressão', () => {
    const opts = { pressureSize: true, pressureOpacity: true }
    const light = draw('ink', [{ ...center, pressure: 0.25 }], opts)
    const heavy = draw('ink', [center], opts)
    expect(pixel(light)[3]).toBe(64)
    expect(pixel(light, 25)[3]).toBe(0)
    expect(pixel(heavy, 25)[3]).toBe(255)
    expect(pixel(draw('ink', [{ ...center, pressure: 0 }], opts))[3]).toBe(0)
  })

  it('mantém o núcleo do lápis e varia a cobertura de borda com a dureza', () => {
    const hard = draw('pencil', [center], { hardness: 1 })
    const soft = draw('pencil', [center], { hardness: 0 })
    expect(pixel(soft)).toEqual(pixel(hard))
    expect(pixel(soft, 27)[3]).toBeLessThan(pixel(hard, 27)[3])
    expect(pixel(soft, 29)[3]).toBe(0)
  })

  it.each(['watercolor', 'brush'] as const)(
    '%s absorve pigmento da camada com controle de mistura',
    (tool) => {
      const red = empty()
      for (let i = 0; i < red.length; i += 4) red.set([255, 0, 0, 255], i)
      const dry = draw(tool, [center], { mix: 0 }, red.slice())
      const wet = draw(tool, [center], { mix: 1 }, red.slice())
      expect(pixel(wet)[0]).toBeGreaterThan(pixel(dry)[0])
      expect(pixel(wet)[2]).toBeLessThan(pixel(dry)[2])
      expect(pixel(wet)[2]).toBeGreaterThan(0)
    },
  )

  it('diferencia as pontas e acumula fluxo do aerógrafo com teto de opacidade', () => {
    const signatures = paintTools
      .filter((tool) => tool !== 'eraser')
      .map((tool) => {
        const values = draw(tool, [{ ...center, pressure: 0.78 }], { pressureSize: true })
        return values.filter((_, i) => i % 4 === 3).join(',')
      })
    expect(new Set(signatures).size).toBe(6)
    const single = draw('airbrush', [center], { opacity: 0.5 })
    const passes = draw('airbrush', [center, far, center, far], { opacity: 0.5 })
    expect(pixel(passes)[3]).toBeGreaterThan(pixel(single)[3])
    expect(pixel(passes)[3]).toBeLessThanOrEqual(128)
    expect(pixel(passes, 21, 24)[3]).toBeLessThan(pixel(passes)[3])
  })

  it('conclui o traço estabilizado na última posição e elimina lacunas em movimentos rápidos', () => {
    const pixels = empty()
    const stroke = new Stroke(
      pixels,
      w,
      h,
      'pencil',
      { ...brush, size: 1, stabilizer: 10 },
      '#112233',
      false,
      null,
    )
    stroke.add(center)
    stroke.add(far)
    expect(pixel(pixels, 135)[3]).toBe(0)
    stroke.finish()
    for (let x = 21; x <= 135; x++) expect(pixel(pixels, x)).toEqual([17, 34, 51, 255])
    stroke.add({ x: 0, y: 0 })
    stroke.finish()
    expect(pixel(pixels, 0, 0)[3]).toBe(0)
  })

  it('não altera o traço retilíneo ao variar a taxa de amostragem', () => {
    const dense = Array.from({ length: 115 }, (_, i) => ({ x: i + center.x, y: center.y }))
    for (const tool of ['brush', 'ink', 'airbrush'] as const) {
      const a = draw(tool, [center, far], { stabilizer: 6 })
      const b = draw(tool, dense, { stabilizer: 6 })
      expect(a.every((value, i) => Math.abs(value - b[i]) <= 1)).toBe(true)
    }
  })
})
