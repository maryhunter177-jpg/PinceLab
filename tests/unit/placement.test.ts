import { it, expect } from 'vitest'
import type { ImageSource, Placement } from '../../src/core/actions'
import { createLayer, fresh } from '../../src/core/document'
import { placeImage } from '../../src/engine/raster/place'
import { Editor } from '../../src/engine/worker/editor'
import { decodeProject, encodeProject } from '../../src/engine/files'
const pixels = new Uint8ClampedArray([
  242, 22, 112, 255, 0, 0, 255, 0, 242, 22, 112, 255, 0, 0, 255, 0,
])
const image: ImageSource = { pixels, width: 2, height: 2, name: 'source' }
const p: Placement = { x: 1, y: 2, width: 2, height: 2, opacity: 0.4, trace: true }
it('imports into the active layer and adds just the requested drawing layer in one undo step', async () => {
  const editor = new Editor(
    () => {},
    () => {},
    'start',
  )
  await editor.run({ op: 'new', width: 8, height: 8, white: false, name: 'paper' })
  const first = editor.project.layers[0]
  const before = editor.project
  await editor.run({ op: 'place', image, placement: p, drawName: 'stroke' })
  expect(editor.project.layers).toHaveLength(2)
  const [reference, ink] = editor.project.layers
  expect(reference.id).toBe(first.id)
  expect(reference.name).toBe('paper')
  expect(first.pixels!.some(Boolean)).toBe(false)
  expect(reference.opacity).toBe(0.4)
  expect(reference.pixels!.slice(68, 76)).toEqual(pixels.slice(0, 8))
  expect(ink.id).toBe(editor.current.active)
  expect(ink.pixels!.some(Boolean)).toBe(false)
  expect(
    await decodeProject(new TextDecoder().decode(await encodeProject(editor.project))),
  ).toEqual(editor.project)
  await editor.run({ op: 'undo' })
  expect(editor.project).toBe(before)
  await editor.run({ op: 'redo' })
  expect(editor.project.layers[0]).toBe(reference)
  expect(editor.current.active).toBe(ink.id)
})
it('rejects imports into a locked layer without changing history or creating a drawing layer', async () => {
  const editor = new Editor(
    () => {},
    () => {},
    'start',
  )
  await editor.run({ op: 'new', width: 8, height: 8, white: false, name: 'paper' })
  await editor.run({ op: 'prop', id: editor.current.active, patch: { locked: true } })
  const before = editor.current
  await expect(
    editor.run({ op: 'place', image, placement: p, drawName: 'stroke' }),
  ).rejects.toThrow('locked')
  expect(editor.current).toBe(before)
})
it('applies opacity only to imported pixels when drawing on the same layer', () => {
  const doc = fresh(1, 1, true, 'paper')
  const snapshot = placeImage(
    doc,
    image,
    { ...p, x: 0, y: 0, width: 1, height: 1, trace: false },
    'ink',
    doc.layers[0].id,
  )
  expect(snapshot.doc.layers).toHaveLength(1)
  expect(snapshot.active).toBe(doc.layers[0].id)
  expect(snapshot.doc.layers[0].opacity).toBe(1)
  expect([...snapshot.doc.layers[0].pixels!]).toEqual([242, 22, 112, 51])
})
it('interpolates enlarged, partially cropped edges without blue halos', () => {
  const doc = fresh(2, 2, true, 'paper')
  const layer = placeImage(
    doc,
    image,
    { ...p, x: -1, y: -1, width: 4, height: 4 },
    'ink',
    doc.layers[0].id,
  ).doc.layers[0]
  expect([...layer.pixels!.slice(0, 8)]).toEqual([242, 22, 112, 191, 242, 22, 112, 64])
})
it('blends only the new image over existing pixels and leaves the old snapshot unchanged', () => {
  const doc = fresh(3, 2, false, 'existing')
  const base = doc.layers[0]
  base.opacity = 0.6
  base.pixels!.set([12, 42, 92, 255, 13, 21, 34, 128, 1, 2, 3, 255])
  const original = base.pixels!.slice()
  const next = placeImage(doc, image, { ...p, x: 0, y: 0, trace: false }, 'ink', base.id)
  expect(next.active).toBe(base.id)
  expect(next.doc.layers).toHaveLength(1)
  const layer = next.doc.layers[0]
  expect(layer.opacity).toBe(0.6)
  expect([...layer.pixels!.slice(0, 4)]).toEqual([104, 34, 100, 255])
  expect(layer.pixels!.slice(4, 12)).toEqual(original.slice(4, 12))
  expect([...layer.pixels!.slice(12, 16)]).toEqual([242, 22, 112, 102])
  expect(base.pixels).toEqual(original)
})
it('composites the filtered alpha over partially transparent content', () => {
  const doc = fresh(1, 1, true, 'paper')
  const base = doc.layers[0]
  base.pixels!.set([12, 42, 92, 128])
  const next = placeImage(
    doc,
    image,
    { ...p, x: 0, y: 0, width: 1, height: 1, trace: false },
    'ink',
    base.id,
  )
  expect([...next.doc.layers[0].pixels!]).toEqual([88, 35, 99, 153])
  expect(next.doc.layers[0].opacity).toBe(1)
})
it('respects alpha lock including fully transparent destination pixels', () => {
  const doc = fresh(2, 2, true, 'paper')
  const base = doc.layers[0]
  base.alphaLock = true
  base.pixels!.set([12, 42, 92, 128])
  const next = placeImage(doc, image, { ...p, x: 0, y: 0, trace: false }, 'ink', base.id)
  expect([...next.doc.layers[0].pixels!.slice(0, 4)]).toEqual([104, 34, 100, 128])
  expect(next.doc.layers[0].pixels![11]).toBe(0)
})
it('keeps nodes editable on a nested vector layer and inserts the drawing layer just above it', async () => {
  const doc = fresh(4, 4, true, 'paper')
  const group = createLayer('group', 'folder', 4, 4)
  const vector = createLayer('vector', 'path', 4, 4)
  vector.shapes!.push({
    id: 'line',
    nodes: [
      { x: 0, y: 0 },
      { x: 2, y: 3 },
    ],
    closed: false,
    width: 1,
    fill: null,
    stroke: '#112233',
  })
  const above = createLayer('raster', 'above', 4, 4)
  group.children = [vector, above]
  doc.layers.push(group)
  const next = placeImage(doc, image, p, 'ink', vector.id)
  expect(next.doc.layers).toHaveLength(2)
  const children = next.doc.layers[1].children!
  expect(children.map((l) => l.name)).toEqual(['path', 'ink', 'above'])
  expect(children[0].id).toBe(vector.id)
  expect(children[0].shapes).toBe(vector.shapes)
  expect(children[0].opacity).toBe(1)
  expect(children[0].pixels![39]).toBe(102)
  expect(children[1].id).toBe(next.active)
  expect(children[2]).toBe(above)
  expect(vector.pixels).toBeUndefined()
  expect(group.children).toHaveLength(2)
  const saved = await encodeProject(next.doc)
  expect(await decodeProject(new TextDecoder().decode(saved))).toEqual(next.doc)
  expect(() => placeImage(doc, image, p, 'ink', group.id)).toThrow('needLayer')
  expect(() => placeImage(doc, image, p, 'ink', 'missing')).toThrow('needLayer')
})
it('can import at the layer limit unless a drawing layer is requested', () => {
  const doc = fresh(4, 4, true, 'paper')
  for (let i = 1; i < 128; i++) doc.layers.push(createLayer('vector', 'path', 4, 4))
  const id = doc.layers[0].id
  expect(placeImage(doc, image, { ...p, trace: false }, 'ink', id).doc.layers).toHaveLength(128)
  expect(() => placeImage(doc, image, p, 'ink', id)).toThrow('limit')
})
it('leaves original document intact on invalid placements or large sources', () => {
  const doc = fresh(2, 2, false, 'paper')
  for (const patch of [
    { x: 2 },
    { y: -2 },
    { width: 0 },
    { height: NaN },
    { opacity: 2 },
    { x: 1.5 },
  ]) {
    expect(() =>
      placeImage(doc, image, { ...p, x: 0, y: 0, ...patch }, 'ink', doc.layers[0].id),
    ).toThrow('badImage')
  }
  expect(() =>
    placeImage(doc, { ...image, width: 8192, height: 8192 }, p, 'ink', doc.layers[0].id),
  ).toThrow('imageLimit')
  expect(doc.layers).toHaveLength(1)
})
