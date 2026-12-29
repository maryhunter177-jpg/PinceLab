import { invoke, isTauri } from '@tauri-apps/api/core'

const maxFile = 448 * 1024 * 1024
const decoder = new TextDecoder('utf-8', { fatal: true })

type OpenedFile = { name: string; text: string } | { name: string; image: File }
type FileLabels = { allFiles: string; images: string }
const isProject = (name: string) => /\.pincelab$/i.test(name)

function project(name: string, bytes: Uint8Array): OpenedFile {
  if (!bytes.length || bytes.length > maxFile) throw Error('file')
  try {
    return { name, text: decoder.decode(bytes) }
  } catch {
    throw Error('file')
  }
}

function decodeDocument(buffer: ArrayBuffer): OpenedFile | null {
  const bytes = new Uint8Array(buffer)
  if (!bytes.length) return null
  // Matches the native open_project response. The .pincelab file itself is unchanged.
  const separator = bytes.indexOf(0)
  if (separator <= 0 || separator === bytes.length - 1) throw Error('FILE_INVALID')
  const name = decoder.decode(bytes.subarray(0, separator))
  const content = bytes.subarray(separator + 1)
  if (isProject(name)) return project(name, content)
  return { name, image: new File([content], name) }
}

export async function openDocument(labels: FileLabels): Promise<OpenedFile | null> {
  if (isTauri()) {
    return decodeDocument(await invoke<ArrayBuffer>('open_project', labels))
  }
  const file = await new Promise<File | null>((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.onchange = () => resolve(input.files?.[0] ?? null)
    input.oncancel = () => resolve(null)
    input.click()
  })
  if (!file) return null
  if (!isProject(file.name)) return { name: file.name, image: file }
  if (file.size > maxFile) throw Error('file')
  return project(file.name, new Uint8Array(await file.arrayBuffer()))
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
