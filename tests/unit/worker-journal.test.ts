import { describe, expect, it } from 'vitest'
import { StrokeJournal, tipRadius } from '../../src/engine/worker/journal'

const sample = (x: number, pressure = 1, time = 0, eraser = false) => [
  x,
  25,
  pressure,
  -40,
  15,
  120,
  time,
  Number(eraser),
]

function pack(...points: number[][]): ArrayBuffer {
  return new Float64Array(points.flat()).buffer
}

describe('registro de geometria do diagnóstico', () => {
  it('preserva um toque sem movimento e ignora repetições do mesmo ponto', () => {
    const journal = new StrokeJournal()
    journal.apply('start', pack(sample(1)))
    const end = journal.apply('end', pack(sample(1, 1, 100)))
    expect(end.time).toBe(100)
    expect(end.batch?.segments).toHaveLength(0)
    expect([...journal.batches()]).toEqual([
      { eraser: false, segments: new Float32Array([1, 25, 5, 1, 25, 5]) },
    ])
  })

  it('interpola a largura entre lotes e preserva a ferramenta até o fim', () => {
    const journal = new StrokeJournal()
    journal.apply('start', pack(sample(0, 0, 0, true)))
    const next = journal.apply('move', pack(sample(15, 0.5, 3), sample(40, 1, 7)))
    expect(next.time).toBe(7)
    expect(next.batch).toEqual({
      eraser: true,
      segments: new Float32Array([
        0,
        25,
        tipRadius(0, true),
        15,
        25,
        tipRadius(0.5, true),
        15,
        25,
        tipRadius(0.5, true),
        40,
        25,
        tipRadius(1, true),
      ]),
    })
    expect(tipRadius(0, false)).toBeLessThan(tipRadius(0.5, false))
    expect(tipRadius(0.5, false)).toBeLessThan(tipRadius(1, false))
  })

  it('reconstrói o mesmo traço com qualquer divisão em lotes, inclusive durante a captura', () => {
    const points = Array.from({ length: 8192 }, (_, i) => sample(i, (i % 100) / 100, i))
    const single = new StrokeJournal()
    single.apply('start', pack(...points))
    const split = new StrokeJournal()
    split.apply('start', pack(points[0]!))
    for (let i = 1; i < points.length; i += 17)
      split.apply('move', pack(...points.slice(i, i + 17)))
    expect([...split.batches()]).toEqual([...single.batches()])
    split.apply('end', pack())
    expect([...split.batches()]).toEqual([...single.batches()])
  })

  it('cancela somente o traço ativo e impede que um evento atrasado o restaure', () => {
    const journal = new StrokeJournal()
    journal.apply('start', pack(sample(5)))
    journal.apply('end', pack(sample(10)))
    const committed = [...journal.batches()]
    journal.apply('start', pack(sample(12)))
    expect(journal.apply('cancel', pack()).replay).toBe(true)
    journal.apply('move', pack(sample(20)))
    expect([...journal.batches()]).toEqual(committed)
    journal.apply('start', pack(sample(30)))
    journal.clear()
    journal.apply('end', pack(sample(40)))
    expect([...journal.batches()]).toEqual([])
  })

  it('rejeita lotes truncados e coordenadas não finitas antes de alterar o registro', () => {
    const journal = new StrokeJournal()
    journal.apply('start', pack(sample(1)))
    const before = [...journal.batches()]
    for (const buffer of [new ArrayBuffer(9), pack(sample(3), sample(NaN))]) {
      expect(() => journal.apply('move', buffer)).toThrow('invalidSamples')
    }
    expect([...journal.batches()]).toEqual(before)
  })
})
