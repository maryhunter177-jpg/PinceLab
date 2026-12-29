import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'
const assets = 'dist/assets/'
const pick = (name, ext) => readdirSync(assets).find((f) => f.startsWith(name) && f.endsWith(ext))
const read = (f) => readFileSync(assets + f, 'utf8')
const worker = pick('drawing.worker-', '.js')
const icon = pick('icon-', '.svg')
const data = 'data:image/svg+xml;base64,' + Buffer.from(read(icon)).toString('base64')
const js = read(pick('index-', '.js'))
  .replaceAll('/assets/' + icon, data)
  .replace(
    '/assets/' + worker,
    'data:text/javascript;base64,' + Buffer.from(read(worker)).toString('base64'),
  )
if (!js.includes('data:text/javascript;base64,')) throw Error('worker')
const dest = resolve('artifacts', 'Teste offline.html')
mkdirSync('artifacts', { recursive: true })
writeFileSync(
  dest,
  '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><link rel="icon" href="' +
    data +
    '"><style>' +
    read(pick('index-', '.css')) +
    '</style></head><body><div id="root"></div><script type="module">' +
    js.replaceAll('</script', '<\\/script') +
    '</script></body></html>',
)
const browser = await chromium.launch({
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  const page = await browser.newPage()
  page.on('pageerror', (error) => console.error(error))
  await page.goto(pathToFileURL(dest).href)
  await page.locator('[data-status="ready"]').waitFor()
  const { productName } = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8'))
  await expect(page.locator('header b')).toHaveText(productName)
  expect(await page.title()).toBe(
    productName + ' · ' + (await page.locator('header h1').innerText()),
  )
  await page.mouse.move(110, 230)
  await page.mouse.down()
  await page.mouse.move(420, 310, { steps: 24 })
  await page.mouse.up()
  await page.getByText('1 traço', { exact: true }).waitFor()
  await page.waitForTimeout(1000)
  await page.screenshot({ path: 'artifacts/preview.png' })
  console.log(dest, 'ok')
} finally {
  await browser.close()
}
