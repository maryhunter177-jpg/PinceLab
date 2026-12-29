import { describe, expect, it } from 'vitest'
import type { PathNode, Shape } from '../../src/core/model'
import { splitAt } from '../../src/engine/vector/edit'

const line: Shape = {
  id: 'line',
  width: 10,
  stroke: '#ff0000',
  fill: null,
  closed: false,
  nodes: [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
  ],
}

// Independent evaluation with Bernstein polynomials for the before/after comparison.
function sample(a: PathNode, d: PathNode, t: number) {
  const u = 1 - t
  const axis = (key: 'x' | 'y') =>
    u ** 3 * a[key] +
    3 * u ** 2 * t * (a.out ?? a)[key] +
    3 * u * t ** 2 * (d.in ?? d)[key] +
    t ** 3 * d[key]
  return { x: axis('x'), y: axis('y'), pressure: u * (a.pressure ?? 1) + t * (d.pressure ?? 1) }
}

describe('inserting a vector node', () => {
  it('projects onto the closest segment and keeps repeated straight splits straight', () => {
    const shape = { ...line, nodes: [...line.nodes, { x: 100, y: 6 }, { x: 0, y: 6 }] }
    const first = splitAt(shape, { x: 50, y: 4 }, 2)!
    expect(first.index).toBe(3)
    expect(first.shape.nodes[3]).toEqual({ x: 50, y: 6 })
    const second = splitAt(first.shape, { x: 75, y: 6 }, 0)!
    expect(second.shape.nodes.slice(2)).toEqual([
      { x: 100, y: 6 },
      { x: 75, y: 6 },
      { x: 50, y: 6 },
      { x: 0, y: 6 },
    ])
    expect(shape.nodes).toHaveLength(4)
    expect(first.shape.nodes).toHaveLength(5)
  })

  it('adds tolerance to the pressure-adjusted stroke radius and ignores pointer pressure', () => {
    const shape = { ...line, nodes: [{ x: 0, y: 0, pressure: 0 }, line.nodes[1]] }
    const hit = splitAt(shape, { x: 50, y: 4.5, pressure: 0.1 }, 2)!
    expect(hit.shape.nodes[1]).toEqual({ x: 50, y: 0, pressure: 0.5 })
    expect(splitAt(shape, { x: 50, y: 4.6 }, 2)).toBeUndefined()
    expect(splitAt({ ...shape, stroke: null, fill: '#000000' }, { x: 50, y: 3 }, 2)).toBeUndefined()
  })

  it('never inserts duplicate endpoints, degenerate segments or imaginary closing edges', () => {
    const shape = { ...line, nodes: [...line.nodes, { x: 100, y: 100 }] }
    expect(splitAt(shape, { x: 50, y: 50 }, 1)).toBeUndefined()
    expect(splitAt(shape, { x: -3, y: 0 }, 1)).toBeUndefined()
    expect(splitAt({ ...shape, closed: true }, shape.nodes[0], 1)).toBeUndefined()
    expect(
      splitAt({ ...shape, nodes: [shape.nodes[0], shape.nodes[0]] }, shape.nodes[0], 1),
    ).toBeUndefined()
    expect(splitAt({ ...shape, nodes: [] }, shape.nodes[0], 1)).toBeUndefined()
  })

  it.each([false, true])('preserves a complete cubic and pressure, closing edge = %s', (closed) => {
    const a = { x: 0, y: 0, out: { x: 0, y: 120 }, pressure: 0.25 }
    const d = { x: 140, y: 0, in: { x: 90, y: 150 }, pressure: 0.75 }
    const shape = { ...line, closed, nodes: closed ? [d, { x: 70, y: -30 }, a] : [a, d] }
    const before = structuredClone(shape)
    const t = 0.37
    const { shape: edited, index } = splitAt(shape, sample(a, d, t), 0)!
    expect(shape).toEqual(before)
    expect(index).toBe(closed ? 3 : 1)
    const left = edited.nodes[index - 1]
    const added = edited.nodes[index]
    const right = edited.nodes[(index + 1) % edited.nodes.length]
    for (let i = 0; i <= 40; i++) {
      const u = i / 40
      const expected = sample(a, d, u)
      const actual = u <= t ? sample(left, added, u / t) : sample(added, right, (u - t) / (1 - t))
      for (const key of ['x', 'y', 'pressure'] as const)
        expect(actual[key]).toBeCloseTo(expected[key], 8)
    }
    expect(splitAt(edited, added, 2)).toBeUndefined()
  })

  it('finds a returning branch outside the chord, even with a missing control', () => {
    const a = { x: 0, y: 0, out: { x: 240, y: 20 } }
    const d = { x: 10, y: 40 }
    const p = sample(a, d, 0.72)
    const { shape } = splitAt({ ...line, nodes: [a, d] }, p, 0)!
    expect(shape.nodes[1].x).toBeCloseTo(p.x, 8)
    expect(shape.nodes[1].y).toBeCloseTo(p.y, 8)
    expect(shape.nodes[2].in).toBeUndefined()
  })
})
