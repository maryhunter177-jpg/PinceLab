import { chromium, expect } from '@playwright/test'
import { mkdirSync, writeFileSync, mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { resolve, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { tmpdir } from 'node:os'
import { createServer } from 'node:net'

const profile = mkdtempSync(join(tmpdir(), 'pen-smoke-'))
const probe = createServer()
await new Promise((res, rej) => probe.once('error', rej).listen(0, '127.0.0.1', res))
const port = probe.address().port
await new Promise((res) => probe.close(res))
const exe = resolve(process.argv[2] ?? 'src-tauri/target/release/nanquim.exe')
if (!existsSync(exe)) throw Error('No executable at ' + exe)
const app = spawn(exe, [], {
  windowsHide: true,
  env: {
    ...process.env,
    WEBVIEW2_USER_DATA_FOLDER: profile,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
      '--remote-debugging-port=' + port + ' --remote-debugging-address=127.0.0.1',
  },
})
let browser
try {
  const endpoint = 'http://127.0.0.1:' + port
  const deadline = Date.now() + 60000
  while (Date.now() < deadline) {
    if (app.exitCode !== null) throw Error('Native process exited ' + app.exitCode)
    try {
      if (
        (await (await fetch(endpoint + '/json/list')).json()).some(
          (t) =>
            t.url.startsWith('http://tauri.localhost') ||
            t.url.startsWith('https://tauri.localhost'),
        )
      )
        break
    } catch {
      /* WebView2 is starting */
    }
    await delay(250)
  }
  browser = await chromium.connectOverCDP(endpoint, { timeout: 15000 })
  const page = browser
    .contexts()
    .flatMap((context) => context.pages())
    .find((p) => new URL(p.url()).hostname === 'tauri.localhost')
  if (!page) throw Error('Tauri window unavailable')
  mkdirSync('artifacts', { recursive: true })
  const snapshot = () => page.screenshot({ path: 'artifacts/windows.png', timeout: 10000 })
  try {
    await expect(page.getByTestId('status')).toHaveAttribute('data-status', 'ready', {
      timeout: 30000,
    })
    const result = await page.evaluate(async () => {
      try {
        await window.__TAURI_INTERNALS__.invoke('export_log', { payload: '[]' })
        return 'unexpected success'
      } catch (e) {
        return String(e)
      }
    })
    expect(result).toBe('LOG_INVALID')
    const rect = await page.locator('canvas').boundingBox()
    const x = rect.x + rect.width * 0.2,
      y = rect.y + rect.height * 0.4
    await page.mouse.move(x, y)
    await page.mouse.down()
    for (let i = 1; i <= 48; i++)
      await page.mouse.move(x + (rect.width * i) / 80, y + Math.sin(i / 5) * rect.height * 0.1)
    await page.mouse.up()
    await expect(page.getByTestId('peak')).toHaveText('100%', { timeout: 8000 })
    await expect(page.getByText('1 traço', { exact: true })).toBeVisible()
    await delay(500)
    const report = {
      app: JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8')).productName,
      engine: await page.getByTestId('status').getAttribute('title'),
      device: await page.getByTestId('device').textContent(),
      invalidExport: result,
      version: browser.version(),
    }
    writeFileSync('artifacts/windows.json', JSON.stringify(report, null, 2))
    console.log(report)
  } finally {
    await snapshot()
  }
} finally {
  if (browser) await browser.close()
  if (app.exitCode === null) app.kill()
}
