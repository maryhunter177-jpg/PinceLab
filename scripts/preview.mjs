import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'
const assets = 'dist/assets/'
const pick = (name, ext) => {
  const files = readdirSync(assets).filter((f) => f.startsWith(name) && f.endsWith(ext))
  if (files.length !== 1) throw Error('Expected one build output matching ' + name + '*' + ext)
  return files[0]
}
const read = (f) => readFileSync(assets + f, 'utf8')
const icon = pick('icon-', '.svg')
const data = 'data:image/svg+xml;base64,' + Buffer.from(read(icon)).toString('base64')
let js = read(pick('index-', '.js')).replaceAll('/assets/' + icon, data)
const css = read(pick('index-', '.css')).replaceAll('/assets/' + icon, data)
for (const prefix of ['drawing.worker-', 'studio.worker-', 'import.worker-']) {
  const worker = pick(prefix, '.js')
  const source = read(worker)
  const path = '/assets/' + worker
  if (!js.includes(path) || source.includes('/assets/')) throw Error('Worker dependency ' + worker)
  js = js.replaceAll(path, 'data:text/javascript;base64,' + Buffer.from(source).toString('base64'))
}
if (js.includes('/assets/') || css.includes('/assets/')) throw Error('Unbundled assets')
const dest = resolve('artifacts', 'Teste offline.html')
mkdirSync('artifacts', { recursive: true })
writeFileSync(
  dest,
  '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="' +
    data +
    '"><style>' +
    css +
    '</style></head><body><div id="root"></div><script type="module">' +
    js.replaceAll('</script', '<\\/script') +
    '</script></body></html>',
)
const browser = await chromium.launch({
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 1440, height: 900 } })
  const errors = []
  const url = pathToFileURL(dest).href
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => {
    if (request.url() !== url && !/^(data|blob):/.test(request.url())) errors.push(request.url())
  })
  await page.goto(url)
  await page.locator('[data-testid="studio-status"][data-status="ready"]').waitFor()
  const { productName } = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8'))
  expect((await page.locator('header b').first().innerText()).startsWith(productName)).toBe(true)
  expect((await page.title()).startsWith(productName)).toBe(true)
  const paper = page.locator('canvas[data-testid="paper"]')
  await expect(paper).toBeVisible()
  const rect = await paper.boundingBox()
  const before = await paper.screenshot()
  const x = rect.x + rect.width / 2
  const y = rect.y + rect.height / 2
  const radius = Math.min(150, rect.width / 4, rect.height / 4)
  await page.mouse.move(x - radius, y)
  await page.mouse.down()
  for (let i = 1; i <= 32; i++) {
    await page.mouse.move(
      x - radius + (i * radius) / 16,
      y - (Math.sin((i * Math.PI) / 16) * radius) / 2,
    )
  }
  await page.mouse.up()
  await page.mouse.move(0, 0)
  await expect.poll(async () => (await paper.screenshot()).equals(before)).toBe(false)
  expect(errors).toEqual([])
  await page.screenshot({ path: 'artifacts/preview.png' })
  await page.getByTestId('image-input').setInputFiles({
    name: 'sample.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="200"><path fill="#387ab7" d="M0 0H240V200Z"/></svg>',
    ),
  })
  await expect(page.getByTestId('place-image')).toBeVisible({ timeout: 15000 })
  await expect(page.getByTestId('place-trace')).not.toBeChecked()
  await page.getByTestId('place-confirm').click()
  await expect(page.getByTestId('history-entry')).toHaveCount(3)
  await expect(page.getByTestId('layer-row')).toHaveCount(1)
  expect(errors).toEqual([])
  console.log(dest, 'ok')
} finally {
  await browser.close()
}
