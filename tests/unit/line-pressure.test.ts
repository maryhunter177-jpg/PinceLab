import { expect, it } from 'vitest'
import { LinePressure, pressureAt } from '../../src/engine/vector/pressure'
import { flatten, hitShape, makeShape } from '../../src/engine/vector/geometry'
import { splitAt } from '../../src/engine/vector/edit'
import { eraseVectors } from '../../src/engine/vector/erase'
import { dragNode } from '../../src/engine/vector/nodeDrag'

it('mantém a largura no lugar ao puxar, curvar e apagar segmentos', () => {
  const a = { x: 0, y: 0, pressure: 0.1 }
  const d = { x: 100, y: 0, pressure: 0.1 }
  const shape = makeShape('line', a, d, { stroke: '#000000', width: 20, fill: null })
  const profile = new LinePressure(a, 1)
  for (const x of [25, 50, 75]) profile.nodes({ x, y: 0, pressure: x === 50 ? 0.2 : 1 })
  shape.nodes = profile.nodes(d)
  expect(shape.nodes).toHaveLength(2)
  expect(hitShape([shape], { x: 25, y: 9 }, 0)).toBe(shape)
  const start = { x: 40, y: 0 }
  const split = splitAt(shape, start, 0)!
  expect(split.shape.nodes).toHaveLength(3)
  expect(split.shape.nodes[1].pressure).toBeCloseTo(0.52)
  expect(split.shape.nodes[0].pressureStops).toHaveLength(1)
  expect(split.shape.nodes[1].pressureStops).toHaveLength(2)
  const curved = dragNode({ ...split, part: 'node', inserted: true }, start, { x: 40, y: 30 }, true)
  expect(flatten(curved).filter((p) => p.pressure === 1)).toHaveLength(2)
  expect(curved.nodes).toHaveLength(3)
  const cut = eraseVectors([shape], { x: 50, y: 0 }, { x: 50, y: 0 }, 2)
  expect(cut).toHaveLength(2)
  for (const part of cut) {
    expect(part.nodes).toHaveLength(2)
    expect(part.nodes[0].pressureStops).toHaveLength(1)
    for (const node of part.nodes)
      expect(node.pressure).toBeCloseTo(pressureAt(shape.nodes[0], shape.nodes[1], node.x / 100))
  }
  expect(shape.nodes[0].pressureStops).toHaveLength(3)
})

it('retém picos com muitas amostras, sem criar um nó para cada leitura', () => {
  const profile = new LinePressure({ x: 0, y: 0, pressure: 0.2 }, 1)
  for (let i = 1; i < 1024; i++) profile.nodes({ x: i, y: 0, pressure: i === 39 ? 1 : 0.2 })
  const nodes = profile.nodes({ x: 1024, y: 0, pressure: 0.2 })
  expect(nodes).toHaveLength(2)
  expect(nodes[0].pressureStops).toContainEqual({ t: 39 / 1024, pressure: 1 })
  expect(nodes.every((p) => p.y === 0)).toBe(true)
  const shortened = profile.nodes({ x: 0, y: 19, pressure: 0.2 })
  expect(shortened).toEqual([
    { x: 0, y: 0, pressure: 0.2 },
    { x: 0, y: 19, pressure: 0.2 },
  ])
})

it('simplifica rampas de pressão e preserva o mínimo visível com toque leve', () => {
  const profile = new LinePressure({ x: 0, y: 0, pressure: 0.001 }, 1)
  for (let i = 1; i < 200; i++) profile.nodes({ x: i, y: 0, pressure: i / 200 })
  expect(profile.nodes({ x: 200, y: 0, pressure: 1 })).toEqual([
    { x: 0, y: 0, pressure: 0.05 },
    { x: 200, y: 0 },
  ])
})
