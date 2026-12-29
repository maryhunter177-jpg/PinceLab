import { isTauri } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'

type PenSwitch = [down: boolean, ctrl: boolean, nx: number, ny: number]

// Coordinates are normalized to the client area, independent of monitor DPI.
export function onNearSwitch(receive: (...event: PenSwitch) => void) {
  if (!isTauri()) return () => {}
  let disposed = false
  const subscription = listen<PenSwitch>('pen-near', ({ payload }) => {
    if (!disposed) receive(...payload)
  }).catch(() => undefined)
  return () => {
    disposed = true
    void subscription.then((stop) => stop?.())
  }
}
