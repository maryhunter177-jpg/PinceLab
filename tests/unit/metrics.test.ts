import { expect, it } from 'vitest'
import { Metrics, percentile } from '../../src/application/metrics'
import pt from '../../src/i18n/locales/pt-BR/common.json'
import en from '../../src/i18n/locales/en/common.json'
import * as fc from 'fast-check'

const pen = {
  x: 20,
  y: 0,
  tiltX: 7,
  tiltY: -8,
  twist: 28,
  time: 0,
  pointerType: 'pen',
  buttons: 1,
  eraser: false,
  pressure: 0.25,
}
it('reports rates only during the rolling second and excludes hover from peak', () => {
  const m = new Metrics()
  m.feed('hover', [{ ...pen, pressure: 1 }])
  m.feed('start', [pen])
  m.feed('move', [
    { ...pen, time: 5 },
    { ...pen, time: 10 },
  ])
  expect(m.snapshot(15)).toMatchObject({ hz: 200, peak: 0.25, total: 4 })
  m.feed('cancel', [])
  expect(m.snapshot(1011)).toMatchObject({ hz: 0, point: { pressure: 0, buttons: 0 } })
  expect(m.report().workerP95Ms).toBeNull()
})
it('keeps recent samples in chronological order and reports truncation', () => {
  const m = new Metrics()
  for (let time = 0; time < 16002; time++) m.feed('move', [{ ...pen, time }])
  const log = m.report()
  expect(log.droppedSamples).toBe(2)
  expect(log.samples[0].time).toBe(2)
  expect(log.samples.at(-1)?.time).toBe(16001)
})
it('computes nearest rank without reordering the input', () => {
  fc.assert(
    fc.property(fc.array(fc.integer(), { minLength: 1 }), (values) => {
      const copy = values.slice()
      const p = percentile(values, 0.95)!
      expect(values).toEqual(copy)
      expect(values.filter((v) => v <= p).length).toBeGreaterThanOrEqual(
        Math.ceil(values.length * 0.95),
      )
      expect(values.filter((v) => v < p).length).toBeLessThan(Math.ceil(values.length * 0.95))
    }),
  )
})
it('locales match, including interpolation and plurals', () => {
  expect(Object.keys(pt).sort()).toEqual(Object.keys(en).sort())
  const variables = (s: string) => s.match(/{{[^}]+}}/g)?.sort() ?? []
  for (const key of Object.keys(pt) as (keyof typeof pt)[])
    expect(variables(en[key])).toEqual(variables(pt[key]))
})
