import type { ImageSource } from '../core/actions'
import type { DecodeRequest, DecodeReply } from '../engine/worker/import.worker'
import { validateDimensions } from '../engine/raster/place'
import { nativeDecode } from '../platform/decode'

const mb = 1024 * 1024
// Never attach SVG markup to the application. Read it as an inert image with
// a definite viewport. Keep local gradients, masks and embedded raster data.
async function svgImage(file: File) {
  if (file.size > 16 * mb) throw Error('imageLimit')
  const text = await file.text()
  if (/<!ENTITY|<\?xml-stylesheet|@import/i.test(text)) throw Error('unsafeSvg')
  const svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement
  if (svg.localName !== 'svg' || svg.querySelector('parsererror')) throw Error('badImage')
  if (
    svg.querySelector(
      'script,foreignObject,iframe,object,embed,animate,animateMotion,animateTransform,set',
    )
  )
    throw Error('unsafeSvg')
  for (const node of [svg, ...svg.querySelectorAll('*')]) {
    for (const attr of node.attributes) {
      if (/^on/i.test(attr.localName)) throw Error('unsafeSvg')
      if (
        attr.localName === 'href' &&
        !/^(?:#|data:image\/(?:png|jpeg|webp|gif|bmp|avif);base64,)/i.test(attr.value.trim())
      )
        throw Error('unsafeSvg')
    }
  }
  const view = svg
    .getAttribute('viewBox')
    ?.trim()
    .split(/[\s,]+/)
    .map(Number)
  if (!svg.hasAttribute('xmlns')) svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  for (const [axis, i] of [
    ['width', 2],
    ['height', 3],
  ] as const) {
    const attr = svg.getAttribute(axis)
    if (!attr || attr.endsWith('%')) {
      const size = view?.[i] ?? (axis === 'width' ? 300 : 150)
      if (!Number.isFinite(size) || size <= 0 || size > 8192) throw Error('imageLimit')
      svg.setAttribute(axis, String(Math.ceil(size)))
    }
  }
  return new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' })
}

async function browserImage(file: File) {
  if (/\.(pincelab|psd|kra|ora|tga|targa|ppm|pgm|pbm|pnm|qoi|tiff?)$/i.test(file.name)) return
  const svg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)
  const source = svg ? await svgImage(file) : file
  const url = URL.createObjectURL(source)
  const img = new Image()
  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(Error('badImage'))
      img.src = url
    })
    validateDimensions(img.naturalWidth, img.naturalHeight)
    return await createImageBitmap(img, {
      premultiplyAlpha: 'none',
      imageOrientation: 'from-image',
    })
  } catch (error) {
    if (svg || (error instanceof Error && error.message === 'imageLimit')) throw error
    return undefined
  } finally {
    URL.revokeObjectURL(url)
  }
}
function decode(request: DecodeRequest) {
  const worker = new Worker(new URL('../engine/worker/import.worker.ts', import.meta.url), {
    type: 'module',
  })
  return new Promise<DecodeReply>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      worker.terminate()
      reject(Error('badImage'))
    }, 30000)
    function stop() {
      window.clearTimeout(timer)
      worker.terminate()
    }
    worker.onmessage = ({ data }: MessageEvent<DecodeReply>) => {
      stop()
      if (data.v === 1) resolve(data)
      else reject(Error('badImage'))
    }
    worker.onerror = () => {
      stop()
      reject(Error('badImage'))
    }
    try {
      worker.postMessage(request, request.bitmap ? [request.bitmap] : [])
    } catch (error) {
      stop()
      request.bitmap?.close()
      reject(error)
    }
  })
}

export async function importImage(file: File, defaultName: string): Promise<ImageSource> {
  if (file.size === 0) throw Error('badImage')
  if (file.size > 128 * mb) throw Error('imageLimit')
  const bitmap = await browserImage(file)
  const { result, error } = await decode({ v: 1, file, bitmap })
  if (error && (error !== 'badImage' || /\.(kra|ora)$/i.test(file.name))) throw Error(error)
  const raster = result ?? (await nativeDecode(new Uint8Array(await file.arrayBuffer())))
  if (!raster) throw Error('badImage')
  validateDimensions(raster.width, raster.height)
  const name = file.name
    .replace(/\.[^.]+$/, '')
    .replace(/\p{Cc}/gu, ' ')
    .trim()
  return { ...raster, name: name && name !== 'image' ? name.slice(0, 180) : defaultName }
}
