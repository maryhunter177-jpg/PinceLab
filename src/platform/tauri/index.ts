import { invoke, isTauri } from '@tauri-apps/api/core'
import { download } from '../mock'
export const exportLog = isTauri()
  ? (payload: string) => invoke<string>('export_log', { payload })
  : download
