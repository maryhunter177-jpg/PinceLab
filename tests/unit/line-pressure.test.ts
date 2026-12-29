import { expect, it } from 'vitest'
import { LinePressure } from '../../src/engine/vector/pressure'

it('retém picos com muitas amostras, sem criar um nó para cada leitura', () => {
  const profile = new LinePressure({ x: 0, y: 0, pressure: 0.2 }, 1)
  for (let i = 1; i < 1024; i++) profile.nodes({ x: i, y: 0, pressure: i === 39 ? 1 : 0.2 })
  const nodes = profile.nodes({ x: 1024, y: 0, pressure: 0.2 })
  expect(nodes.length).toBeLessThanOrEqual(16)
  expect(nodes.some((p) => p.x === 39 && (p.pressure ?? 1) === 1)).toBe(true)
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
