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
const { productName } = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8'))
const exe = resolve(process.argv[2] ?? `src-tauri/target/release/${productName}.exe`)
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
    await expect(page.locator('header b')).toHaveText(productName)
    expect(await page.title()).toBe(
      productName + ' · ' + (await page.locator('header h1').innerText()),
    )
    const result = await page.evaluate(async () => {
      try {
        await window.__TAURI_INTERNALS__.invoke('export_log', { payload: '[]' })
        return 'unexpected success'
      } catch (e) {
        return String(e)
      }
    })
    expect(result).toBe('LOG_INVALID')
    // A dedicated pen ID keeps an operator moving the physical mouse from
    // interrupting this synthetic gesture in the desktop window.
    const trace = await page.locator('canvas').evaluate(async (canvas) => {
      const frames = []
      const original = Worker.prototype.postMessage
      Worker.prototype.postMessage = function (...args) {
        this.addEventListener('message', ({ data }) => {
          if (data.type === 'frame')
            frames.push({
              samples: data.samples,
              ms: data.ms,
              roundTrip: performance.now() - data.time,
            })
        })
        Worker.prototype.postMessage = original
        return original.apply(this, args)
      }
      const box = canvas.getBoundingClientRect()
      const mode = 'onpointerrawupdate' in window ? 'pointerrawupdate' : 'pointermove'
      for (let i = 0; i <= 120; i++) {
        canvas.dispatchEvent(
          new PointerEvent(i === 0 ? 'pointerdown' : mode, {
            bubbles: true,
            pointerType: 'pen',
            pointerId: 740,
            button: i === 0 ? 0 : -1,
            buttons: 1,
            pressure: (i + 1) / 121,
            clientX: box.left + box.width * (0.2 + i / 200),
            clientY: box.top + box.height * (0.5 + Math.sin(i / 10) * 0.12),
            tiltX: 18,
            tiltY: -24,
            twist: 49,
          }),
        )
        await new Promise((resolve) => setTimeout(resolve, 8))
      }
      // Simulate loss of contact, with the next hover far beyond the last point.
      canvas.dispatchEvent(
        new PointerEvent(mode, {
          pointerType: 'pen',
          pointerId: 740,
          buttons: 0,
          clientX: box.right - 5,
          clientY: box.top + 5,
        }),
      )
      const deadline = performance.now() + 3000
      while (frames.reduce((sum, f) => sum + f.samples, 0) < 121 && performance.now() < deadline)
        await new Promise((resolve) => setTimeout(resolve, 20))
      const p95 = (key) =>
        frames.map((frame) => frame[key]).sort((a, b) => a - b)[Math.ceil(frames.length * 0.95) - 1]
      return {
        samples: frames.reduce((sum, f) => sum + f.samples, 0),
        batches: frames.length,
        workerP95Ms: p95('ms'),
        roundTripP95Ms: p95('roundTrip'),
      }
    })
    expect(trace.samples).toBe(121)
    await expect(page.getByTestId('peak')).toHaveText('100%', { timeout: 8000 })
    await expect(page.getByText('1 traço', { exact: true })).toBeVisible()
    await delay(250)
    const report = {
      trace,
      app: await page.locator('header b').innerText(),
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
