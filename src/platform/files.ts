import { invoke, isTauri } from '@tauri-apps/api/core'

const maxFile = 448 * 1024 * 1024
const decoder = new TextDecoder('utf-8', { fatal: true })

export function decodeProjectFile(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer)
  if (!bytes.length) return null
  // Matches the native open_project response. The .pincelab file itself is unchanged.
  const separator = bytes.indexOf(0)
  if (separator <= 0 || separator === bytes.length - 1) throw Error('FILE_INVALID')
  return {
    name: decoder.decode(bytes.subarray(0, separator)),
    text: decoder.decode(bytes.subarray(separator + 1)),
  }
}

export async function openProject() {
  if (isTauri()) {
    return decodeProjectFile(await invoke<ArrayBuffer>('open_project'))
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
  return { name: file.name, text: decoder.decode(await file.arrayBuffer()) }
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

export async function saveFile(name: string, bytes: Uint8Array): Promise<string | null> {
  const extension = name.split('.').at(-1) ?? ''
  if (!/^[^./\\:][^/\\:]*\.[a-z]+$/.test(name) || !Object.hasOwn(types, extension))
    throw Error('NAME_INVALID')
  if (!bytes.byteLength || bytes.byteLength > maxFile) throw Error('FILE_TOO_LARGE')
  if (isTauri()) {
    return invoke<string | null>('save_file', bytes, {
      headers: { 'x-filename': encodeURIComponent(name) },
    })
  }
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([bytes.slice()], { type: types[extension] }))
  link.href = url
  link.download = name
  try {
    link.click()
    return name
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
  }
}
