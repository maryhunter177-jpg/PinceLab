import { invoke, isTauri } from '@tauri-apps/api/core'

export async function nativeDecode(
  bytes: Uint8Array,
): Promise<{ width: number; height: number; pixels: Uint8ClampedArray } | null> {
  if (!isTauri() || bytes.byteLength === 0 || bytes.byteLength > 128 * 1024 * 1024) return null
  const data = await invoke<ArrayBuffer>('decode_image', bytes).catch(() => null)
  if (!(data instanceof ArrayBuffer) || data.byteLength < 8) return null
  const header = new DataView(data, 0, 8)
  const width = header.getUint32(0, true)
  const height = header.getUint32(4, true)
  if (
    width === 0 ||
    height === 0 ||
    width > 8192 ||
    height > 8192 ||
    width * height > 32 * 1024 * 1024 ||
    data.byteLength !== 8 + width * height * 4
  )
    return null
  return { width, height, pixels: new Uint8ClampedArray(data, 8) }
}
