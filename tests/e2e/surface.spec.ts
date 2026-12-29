import { expect, test } from '@playwright/test'
import type { StrokePhase } from '../../src/engine/protocol'

for (const force8 of [false, true]) {
  test(`pressão, borracha, cancelamento e DPI em ${force8 ? 'RGBA8' : 'RGBA16F'}`, async ({
    page,
  }) => {
    await page.goto('/')
    const pixels = await page.evaluate(async (fallback) => {
      const surfacePath = '/src/engine/worker/surface.ts'
      const journalPath = '/src/engine/worker/journal.ts'
      const { InkSurface }: typeof import('../../src/engine/worker/surface') = await import(
        surfacePath
      )
      const { StrokeJournal }: typeof import('../../src/engine/worker/journal') = await import(
        journalPath
      )
      const canvas = new OffscreenCanvas(200, 100)
      const gl = canvas.getContext('webgl2', {
        alpha: true,
        antialias: false,
        depth: false,
        preserveDrawingBuffer: true,
      })
      if (!gl) throw new Error('webgl2')
      // Simulate a driver that does not offer EXT_color_buffer_float.
      if (fallback) Object.defineProperty(gl, 'getExtension', { value: () => null })
      const surface = new InkSurface(canvas)
      const journal = new StrokeJournal()
      const floatBuffer = surface.resize({ width: 200, height: 100, dpr: 1 })
      surface.replay(journal.batches())

      const draw = (phase: StrokePhase, x: number, pressure = 1, eraser = 0) => {
        const samples = new Float64Array([x, 25, pressure, 0, 0, 0, 10, eraser])
        const { batch, replay } = journal.apply(phase, samples.buffer)
        if (replay) surface.replay(journal.batches())
        else if (batch) surface.append(batch)
      }
      // Inspect the displayed RGBA8 framebuffer, never the intermediate renderbuffer.
      const read = (x: number, y: number) => {
        const rgba = new Uint8Array(4)
        const source = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING)
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
        gl.readPixels(x, canvas.height - 1 - y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgba)
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, source)
        if (gl.getError() !== gl.NO_ERROR) throw new Error('readPixels')
        return Array.from(rgba)
      }
      const blank = read(10, 25)
      draw('start', 10, 0.1)
      draw('move', 160)
      draw('end', 160)
      const line = read(100, 25)
      const light = read(12, 28)
      const heavy = read(155, 28)
      draw('start', 100, 1, 1)
      const erased = read(100, 25)
      draw('cancel', 100)
      const restored = read(100, 25)
      surface.resize({ width: 300, height: 200, dpr: 2 })
      surface.replay(journal.batches())
      const resized = read(200, 50)
      return { floatBuffer, blank, line, light, heavy, erased, restored, resized }
    }, force8)

    // Probe fully covered or fully transparent pixels, away from the AA boundary.
    const ink = [25, 45, 58, 255]
    const clear = [0, 0, 0, 0]
    expect(pixels).toEqual({
      floatBuffer: !force8,
      blank: clear,
      line: ink,
      light: clear,
      heavy: ink,
      erased: clear,
      restored: ink,
      resized: ink,
    })
  })
}
