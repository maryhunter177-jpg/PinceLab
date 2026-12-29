import { compose } from '../compositor'
import { decodeProject } from '../files'
import { decodeExtra } from '../files/extra'
import { mergedPng } from '../files/merged'
import { validateDimensions } from '../raster/place'
import type { ImageSource } from '../../core/actions'

type Raster = Omit<ImageSource, 'name'>
export type DecodeRequest = { v: 1; file: File; bitmap?: ImageBitmap }
export type DecodeReply = {
  v: 1
  result: Raster | null
  error?: 'badImage' | 'imageLimit' | 'version' | 'missingCanvas'
}

// An isolated, short-lived texture reads straight pixels without painting onto
// the document or depending on the current view transform.
function readPixels(bitmap: ImageBitmap): Raster {
  const { width, height } = bitmap
  validateDimensions(width, height)
  const gl = new OffscreenCanvas(1, 1).getContext('webgl2', { antialias: false, depth: false })
  if (!gl) throw Error('badImage')
  const texture = gl.createTexture(),
    target = gl.createFramebuffer()
  if (!texture || !target) throw Error('badImage')
  try {
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bitmap)
    gl.bindFramebuffer(gl.FRAMEBUFFER, target)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error('badImage')
    const pixels = new Uint8ClampedArray(width * height * 4)
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(pixels.buffer))
    if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw Error('badImage')
    return { width, height, pixels }
  } finally {
    gl.deleteFramebuffer(target)
    gl.deleteTexture(texture)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
async function decode({ file, bitmap }: DecodeRequest): Promise<Raster | null> {
  if (/\.(kra|ora)$/i.test(file.name)) {
    const png = await mergedPng(await file.arrayBuffer())
    bitmap = await createImageBitmap(png, { premultiplyAlpha: 'none' })
  }
  if (bitmap) {
    try {
      return readPixels(bitmap)
    } finally {
      bitmap.close()
    }
  }
  if (/\.pincelab$/i.test(file.name)) {
    const doc = await decodeProject(await file.text())
    validateDimensions(doc.width, doc.height)
    return { width: doc.width, height: doc.height, pixels: compose(doc) }
  }
  return decodeExtra(new Uint8Array(await file.arrayBuffer()), file.name)
}
self.onmessage = async ({ data }: MessageEvent<DecodeRequest>) => {
  if (data.v !== 1) return
  try {
    const result = await decode(data)
    const message: DecodeReply = { v: 1, result }
    self.postMessage(message, { transfer: result ? [result.pixels.buffer as ArrayBuffer] : [] })
  } catch (e) {
    const code = e instanceof Error ? e.message : ''
    const message: DecodeReply = {
      v: 1,
      result: null,
      error:
        code === 'imageLimit' || code === 'version' || code === 'missingCanvas' ? code : 'badImage',
    }
    self.postMessage(message, { transfer: [] })
  }
}
