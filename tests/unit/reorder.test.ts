import { describe, expect, it } from 'vitest'
import { createLayer, History, list, type Snapshot } from '../../src/core/document'
import type { Layer } from '../../src/core/model'
import { reorder } from '../../src/core/reorder'

const layer = (id: string) => ({ ...createLayer('raster', id, 2, 2), id })
const group = (id: string, ...children: Layer[]) => ({
  ...createLayer('group', id, 2, 2),
  id,
  children,
})
function snapshot(...layers: Layer[]): Snapshot {
  return { doc: { width: 2, height: 2, white: true, layers }, active: layers[0].id }
}
const order = (s: Snapshot) =>
  list(s.doc.layers)
    .reverse()
    .map((l) => l.id)

describe('reorder', () => {
  it('moves in both directions without mutating or reallocating pixels', () => {
    const a = layer('a')
    const s = snapshot(a, layer('b'), layer('c'))
    const top = reorder(s, 'a', 'c', true)
    expect(order(top)).toEqual(['a', 'c', 'b'])
    expect(top.doc.layers[2]).toBe(a)
    expect(order(reorder(top, 'c', 'b', false))).toEqual(['a', 'b', 'c'])
    expect(order(s)).toEqual(['c', 'b', 'a'])
  })

  it('preserves nested groups and undoes a move between parents in one step', () => {
    const folder = group('folder', layer('a'), layer('b'))
    const s = snapshot(group('one', folder), group('two', layer('c')))
    const history = new History()
    history.reset(s.doc)
    history.commit(reorder(history.current, 'folder', 'c', false), 'reorder')
    expect(order(history.current)).toEqual(['two', 'c', 'folder', 'b', 'a', 'one'])
    expect(history.current.active).toBe('folder')
    expect(history.current.doc.layers[0].children).toEqual([])
    expect(history.current.doc.layers[1].children?.[0]).toBe(folder)
    history.go(0)
    expect(history.current.doc).toBe(s.doc)
    history.go(1)
    expect(history.current.doc.layers[1].children?.[0]).toBe(folder)
  })

  it('allows moving a child above or below its own parent', () => {
    const s = snapshot(group('g', layer('a'), layer('b')))
    expect(order(reorder(s, 'a', 'g', true))).toEqual(['a', 'g', 'b'])
    expect(reorder(s, 'b', 'g', false).doc.layers.map((l) => l.id)).toEqual(['b', 'g'])
  })

  it('returns the original snapshot for invalid, cyclic and unchanged destinations', () => {
    const s = snapshot(layer('a'), group('g', group('inner', layer('b'))))
    expect(reorder(s, 'a', 'a', true)).toBe(s)
    expect(reorder(s, 'missing', 'a', true)).toBe(s)
    expect(reorder(s, 'a', 'missing', true)).toBe(s)
    expect(reorder(s, 'g', 'b', false)).toBe(s)
    expect(reorder(s, 'g', 'a', true)).toBe(s)
    expect(reorder(s, 'a', 'g', false)).toBe(s)
  })

  it('rejects deep nesting without altering the original tree', () => {
    let tree = layer('base')
    for (let i = 0; i < 11; i++) tree = group(String(i), tree)
    const s = snapshot(tree, group('g', layer('a')))
    expect(() => reorder(s, 'g', 'base', true)).toThrow('limit')
    expect(s.doc.layers[0]).toBe(tree)
    expect(s.doc.layers[1].children?.[0].id).toBe('a')
  })
})
