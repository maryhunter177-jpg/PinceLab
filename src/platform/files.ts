import { invoke, isTauri } from '@tauri-apps/api/core'

const maxFile = 448 * 1024 * 1024
const decoder = new TextDecoder('utf-8', { fatal: true })

export async function openProject(): Promise<string | null> {
  if (isTauri()) {
    const buffer = await invoke<ArrayBuffer>('open_project')
    return buffer.byteLength === 0 ? null : decoder.decode(buffer)
  }
  const file = await new Promise<File | null>((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.pincelab'
    input.onchange = () => resolve(input.files?.[0] ?? null)
    input.oncancel = () => resolve(null)
    input.click()
  })
  if (!file) return null
  if (!file.name.toLowerCase().endsWith('.pincelab') || file.size === 0 || file.size > maxFile) {
    throw Error('FILE_INVALID')
  }
  return decoder.decode(await file.arrayBuffer())
}

const types: Record<string, string> = {
  pincelab: 'application/json',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  bmp: 'image/bmp',
  tif: 'image/tiff',
  tiff: 'image/tiff',
}

export async function saveFile(name: string, bytes: Uint8Array): Promise<boolean> {
  const extension = name.split('.').at(-1) ?? ''
  if (!/^[^./\\:][^/\\:]*\.[a-z]+$/.test(name) || !Object.hasOwn(types, extension))
    throw Error('NAME_INVALID')
  if (!bytes.byteLength || bytes.byteLength > maxFile) throw Error('FILE_TOO_LARGE')
  if (isTauri()) {
    return invoke<boolean>('save_file', bytes, {
      headers: { 'x-filename': encodeURIComponent(name) },
    })
  }
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([bytes.slice()], { type: types[extension] }))
  link.href = url
  link.download = name
  try {
    link.click()
    return true
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
  }
}
