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
  let page
  for (let tries = 0; tries < 80 && !page; tries++) {
    page = browser
      .contexts()
      .flatMap((context) => context.pages())
      .find((p) => new URL(p.url()).hostname === 'tauri.localhost')
    if (!page) await delay(200)
  }
  if (!page) throw Error('Tauri window unavailable')
  mkdirSync('artifacts', { recursive: true })
  const snapshot = (name) => page.screenshot({ path: 'artifacts/' + name + '.png', timeout: 10000 })
  try {
    const studio = page.getByTestId('studio-status')
    await expect(studio).toHaveAttribute('data-status', 'ready', {
      timeout: 30000,
    })
    const appName = await page.locator('header b').first().textContent()
    expect(appName.trim().startsWith(productName)).toBe(true)
    expect((await page.title()).startsWith(productName)).toBe(true)
    const paper = page.getByTestId('stage').locator('canvas[data-testid="paper"]')
    const undo = page.getByTestId('action-undo').first()
    await expect(paper).toBeVisible()
    await expect(undo).toBeDisabled()
    await page.getByTestId('menu-file').click()
    await page.getByTestId('action-saveAs').click()
    const formats = await page
      .getByTestId('format')
      .locator('option')
      .evaluateAll((options) => options.map((option) => option.value))
    expect(formats).toEqual(['pincelab', 'png', 'jpg', 'webp', 'bmp', 'tiff', 'svg'])
    await snapshot('windows-formats')
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('format')).toHaveCount(0)
    const before = await paper.screenshot()
    await paper.evaluate((canvas) => {
      const r = canvas.getBoundingClientRect()
      const mode = 'onpointerrawupdate' in window ? 'pointerrawupdate' : 'pointermove'
      for (let i = 0; i <= 64; i++) {
        const action = i === 0 ? 'pointerdown' : i === 64 ? 'pointerup' : mode
        canvas.dispatchEvent(
          new PointerEvent(action, {
            bubbles: true,
            pointerType: 'pen',
            pointerId: 738,
            button: action === mode ? -1 : 0,
            buttons: action === 'pointerup' ? 0 : 1,
            pressure: action === 'pointerup' ? 0 : 0.15 + 0.8 * (i / 64),
            clientX: r.left + r.width * (0.21 + (0.58 * i) / 64),
            clientY: r.top + r.height * (0.5 - Math.sin(i / 8) * 0.13),
          }),
        )
      }
    })
    await expect(undo).toBeEnabled({ timeout: 10000 })
    await page.mouse.move(0, 0)
    await expect.poll(async () => (await paper.screenshot()).equals(before)).toBe(false)
    await snapshot('windows')
    const result = await page.evaluate(async () => {
      try {
        await window.__TAURI_INTERNALS__.invoke('export_log', { payload: '[]' })
        return 'unexpected success'
      } catch (e) {
        return String(e)
      }
    })
    expect(result).toBe('LOG_INVALID')
    const invalidName = await page.evaluate(async () => {
      try {
        await window.__TAURI_INTERNALS__.invoke('save_file', new Uint8Array([1]), {
          headers: { 'x-filename': encodeURIComponent('../invalid.png') },
        })
        return 'unexpected success'
      } catch (e) {
        return String(e)
      }
    })
    expect(invalidName).toBe('NAME_INVALID')
    await page.getByTestId('menu-help').click()
    await page.getByTestId('action-diagnostic').click()
    const diagnostics = page.locator('.diagnostics')
    await expect(diagnostics.getByTestId('status')).toHaveAttribute('data-status', 'ready', {
      timeout: 30000,
    })
    // A dedicated pen ID keeps an operator moving the physical mouse from
    // interrupting this synthetic gesture in the desktop window.
    const trace = await diagnostics.locator('canvas').evaluate(async (canvas) => {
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
    await expect(diagnostics.getByTestId('peak')).toHaveText('100%', { timeout: 8000 })
    await expect(diagnostics.getByText('1 traço', { exact: true })).toBeVisible()
    await delay(250)
    await snapshot('windows-diagnostic')
    const report = {
      trace,
      app: appName,
      formats,
      engine: await diagnostics.getByTestId('status').getAttribute('title'),
      device: await diagnostics.getByTestId('device').textContent(),
      invalidExport: result,
      invalidName,
      version: browser.version(),
    }
    await diagnostics.locator('header').getByRole('button', { name: 'Fechar', exact: true }).click()
    await expect(diagnostics).toBeHidden()
    await expect(studio).toHaveAttribute('data-status', 'ready')
    await expect(undo).toBeEnabled()
    await undo.click()
    await expect(undo).toBeDisabled()
    report.studio = { stroke: true, diagnosticsReturn: true, undo: true }
    writeFileSync('artifacts/windows.json', JSON.stringify(report, null, 2))
    console.log(report)
  } catch (error) {
    if (!page.isClosed()) await snapshot('windows-failure')
    throw error
  }
} finally {
  if (browser) await browser.close()
  if (app.exitCode === null) app.kill()
}
