import { it, expect } from 'vitest'
import type { ImageSource, Placement } from '../../src/core/actions'
import { fresh } from '../../src/core/document'
import { placeImage } from '../../src/engine/raster/place'
import { Editor } from '../../src/engine/worker/editor'
import { decodeProject, encodeProject } from '../../src/engine/files'
const pixels = new Uint8ClampedArray([
  242, 22, 112, 255, 0, 0, 255, 0, 242, 22, 112, 255, 0, 0, 255, 0,
])
const image: ImageSource = { pixels, width: 2, height: 2, name: 'source' }
const p: Placement = { x: 1, y: 2, width: 2, height: 2, opacity: 0.4, trace: true }
it('adds two layers in one step above locked content, selects the empty one and round-trips', async () => {
  const editor = new Editor(
    () => {},
    () => {},
    'start',
  )
  await editor.run({ op: 'new', width: 8, height: 8, white: false, name: 'paper' })
  const first = editor.project.layers[0]
  await editor.run({ op: 'prop', id: first.id, patch: { locked: true } })
  const before = editor.project
  await editor.run({ op: 'place', image, placement: p, drawName: 'stroke' })
  const [paper, reference, ink] = editor.project.layers
  expect(paper).toBe(before.layers[0])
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
  expect(editor.project.layers[1]).toBe(reference)
})
it('averages reduced pixels in premultiplied space and keeps the layer opacity separate', () => {
  const snapshot = placeImage(
    fresh(1, 1, true, 'paper'),
    image,
    { ...p, x: 0, y: 0, width: 1, height: 1, trace: false },
    'ink',
  )
  expect(snapshot.doc.layers).toHaveLength(2)
  expect(snapshot.active).toBe(snapshot.doc.layers[1].id)
  expect([...snapshot.doc.layers[1].pixels!]).toEqual([242, 22, 112, 128])
})
it('interpolates enlarged, partially cropped edges without blue halos', () => {
  const layer = placeImage(
    fresh(2, 2, true, 'paper'),
    image,
    { ...p, x: -1, y: -1, width: 4, height: 4 },
    'ink',
  ).doc.layers[1]
  expect([...layer.pixels!.slice(0, 8)]).toEqual([242, 22, 112, 191, 242, 22, 112, 64])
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
    expect(() => placeImage(doc, image, { ...p, x: 0, y: 0, ...patch }, 'ink')).toThrow('badImage')
  }
  expect(() => placeImage(doc, { ...image, width: 8192, height: 8192 }, p, 'ink')).toThrow(
    'imageLimit',
  )
  expect(doc.layers).toHaveLength(1)
})
