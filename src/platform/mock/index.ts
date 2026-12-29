export async function download(payload: string): Promise<string> {
  const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'diagnostic-' + Date.now() + '.json'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 30000)
  return link.download
}
