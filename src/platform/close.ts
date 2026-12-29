import { isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
export function protect(onAttempt: () => boolean) {
  if (isTauri()) {
    const listening = getCurrentWindow().onCloseRequested((e) => {
      if (onAttempt()) e.preventDefault()
    })
    return () => {
      void listening.then((fn) => fn())
    }
  }
  function warn(e: BeforeUnloadEvent) {
    if (onAttempt()) {
      e.preventDefault()
      e.returnValue = true
    }
  }
  window.addEventListener('beforeunload', warn)
  return () => window.removeEventListener('beforeunload', warn)
}
export async function closeWindow() {
  if (isTauri()) await getCurrentWindow().destroy()
}
