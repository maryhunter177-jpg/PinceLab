import { test, expect, type Page } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
test.use({ viewport: { width: 1366, height: 768 } })
test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('studio-status')).toHaveAttribute('data-status', 'ready', {
    timeout: 20000,
  })
  await expect(page.getByTestId('layer-row')).toHaveCount(1)
  await expect(page.locator('.diagnostics')).toHaveCount(0)
})
async function command(page: Page, menu: string, key: string) {
  await page.getByTestId('menu-' + menu).click()
  await page.getByTestId('action-' + key).click()
}
async function draw(page: Page) {
  const b = (await page.getByTestId('paper').boundingBox())!
  await page.mouse.move(b.x + b.width * 0.25, b.y + b.height * 0.25)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width * 0.75, b.y + b.height * 0.75, { steps: 6 })
  await page.mouse.up()
  await expect(page.getByTestId('action-undo')).toBeEnabled()
}
async function download(page: Page, key: string) {
  const waiting = page.waitForEvent('download', { timeout: 15000 })
  await command(page, 'file', key)
  if (key === 'exportPNG' || key === 'exportSVG') await page.getByTestId('confirm').click()
  const file = await waiting
  return { name: file.suggestedFilename(), buffer: await readFile(await file.path()) }
}
test('preferências persistem e o diagnóstico preserva o documento', async ({ page }) => {
  const { productName } = JSON.parse(await readFile('src-tauri/tauri.conf.json', 'utf8'))
  const { version } = JSON.parse(await readFile('package.json', 'utf8'))
  const title = productName + ' ' + version
  await expect(page.locator('.brand b')).toHaveText(title)
  await expect(page.locator('.brand small')).toBeVisible()
  await expect(page).toHaveTitle(title + ' · Sem título')
  const failures: string[] = []
  page.on('pageerror', (e) => failures.push(e.message))
  await page.getByTestId('theme').click()
  await page.getByTestId('language').selectOption('en-US')
  await expect(page.getByTestId('menu-file')).toHaveText('File')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-US')
  await expect(page.locator('.brand b')).toHaveText(title)
  expect(await page.title()).toContain(title)
  await expect(page.getByTestId('layer-row')).toHaveCount(1)
  await page.getByTestId('language').selectOption('es')
  await expect(page.getByTestId('menu-file')).toHaveText('Archivo')
  await page.getByTestId('language').selectOption('pt-BR')
  await draw(page)
  await page.screenshot({ path: 'artifacts/studio-dark.png' })
  await command(page, 'help', 'diagnostic')
  await expect(page.locator('.diagnostics header b')).toHaveText(title)
  await expect(page.getByTestId('status')).toHaveAttribute('data-status', 'ready')
  await page.keyboard.press('Control+z')
  await page
    .locator('.diagnostics header')
    .getByRole('button', { name: 'Fechar', exact: true })
    .click()
  await expect(page.getByTestId('action-undo')).toBeEnabled()
  await page.getByTestId('toggle-inspector').click()
  await expect(page.locator('.inspector')).toBeHidden()
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  expect(failures).toEqual([])
})
test('nome do projeto acompanha o arquivo, preserva o desenho e aceita renomear pelo ícone', async ({
  page,
}) => {
  const title = page.getByTestId('project-name')
  const input = page.getByTestId('project-name-input')
  const confirm = page.getByTestId('confirm')
  await expect(title).toHaveText('Sem título')
  await draw(page)
  await title.locator('svg').click()
  await expect(input).toBeFocused()
  await input.fill('pasta/inválida')
  await expect(confirm).toBeDisabled()
  await input.fill('Ação.v2.pincelab')
  await input.press('Enter')
  await expect(title).toHaveText('Ação.v2*')
  await expect(page.getByTestId('action-undo')).toBeEnabled()
  const file = await download(page, 'save')
  expect(file.name).toBe('Ação.v2.pincelab')
  await expect(title).toHaveText('Ação.v2')
  await expect(page).toHaveTitle(/ · Ação\.v2$/)
  async function open(name: string, buffer: Buffer) {
    const pick = page.waitForEvent('filechooser')
    await command(page, 'file', 'open')
    await (await pick).setFiles({ name, buffer, mimeType: 'application/json' })
  }
  await open('Nome no disco.PINCELAB', file.buffer)
  await expect(title).toHaveText('Nome no disco')
  await open('Quebrado.pincelab', Buffer.from('{}'))
  await expect(page.locator('.toast')).toContainText('inválido')
  await expect(title).toHaveText('Nome no disco')
  await title.locator('span').click()
  await expect(input).toHaveValue('Nome no disco')
  await input.fill('Descartar')
  await input.press('Escape')
  await expect(title).toHaveText('Nome no disco')
  await command(page, 'file', 'renameProject')
  await input.fill('Cópia')
  await confirm.click()
  expect((await download(page, 'exportPNG')).name).toBe('Cópia.png')
  await expect(title).toHaveText('Cópia*')
  await page.keyboard.press('Control+n')
  await page.getByTestId('discard').click()
  await confirm.click()
  await expect(title).toHaveText('Sem título')
  await command(page, 'file', 'new')
  await input.fill('Desenho 3')
  await confirm.click()
  await expect(title).toHaveText('Desenho 3*')
  await page.getByTestId('language').selectOption('es')
  await expect(title).toHaveText('Desenho 3*')
})
test('projeto híbrido, PNG transparente, JPEG, SVG e reabertura sem perdas', async ({ page }) => {
  test.setTimeout(100000)
  await command(page, 'file', 'new')
  await page.getByLabel('Largura').fill('320')
  await page.getByLabel('Altura').fill('240')
  await page.getByTestId('confirm').click()
  await expect(page.locator('.documentName small')).toContainText('320')
  await draw(page)
  await page.getByTestId('tool-ellipse').click()
  await draw(page)
  await expect(page.getByTestId('layer-row')).toHaveCount(1)
  await page.getByLabel('Mesclagem').selectOption('multiply')
  await expect(page.getByTestId('layer-row').first()).toContainText('Multiplicar')
  const file = await download(page, 'save')
  expect(file.name).toMatch(/\.pincelab$/)
  const project = JSON.parse(file.buffer.toString())
  expect(project.layers[0].pixels.length).toBeGreaterThan(30)
  expect(project.layers[0].shapes[0].nodes.length).toBe(4)
  expect(project.layers[0].blend).toBe('multiply')
  await expect(page.locator('.documentName')).not.toContainText('*')
  const png = await download(page, 'exportPNG')
  expect(png.buffer.readUInt32BE(0)).toBe(0x89504e47)
  expect(png.buffer.readUInt32BE(16)).toBe(320)
  const alpha = await page.evaluate(async (bytes) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
    const ctx = new OffscreenCanvas(320, 240).getContext('2d')!
    ctx.drawImage(bitmap, 0, 0)
    return [ctx.getImageData(0, 0, 1, 1).data[3], ctx.getImageData(160, 120, 1, 1).data[3]]
  }, Array.from(png.buffer))
  expect(alpha).toEqual([0, 255])
  const jpg = await download(page, 'exportJPG')
  expect(jpg.buffer.readUInt16BE()).toBe(0xffd8)
  const svg = await download(page, 'exportSVG')
  expect(svg.buffer.toString()).toContain('<path')
  expect(svg.buffer.toString()).not.toContain('<image')
  await page.getByTestId('layer-raster').click()
  await expect(page.getByTestId('layer-row')).toHaveCount(2)
  await page.getByTestId('layer-remove').click()
  await expect(page.getByTestId('layer-row')).toHaveCount(1)
  await page.keyboard.press('Control+o')
  const pick = page.waitForEvent('filechooser')
  await page.getByTestId('discard').click()
  await (await pick).setFiles({ ...file, mimeType: 'application/json' })
  await expect(page.getByTestId('layer-row')).toHaveCount(1)
  await expect(page.getByTestId('action-undo')).toBeDisabled()
  const again = await download(page, 'save')
  expect(JSON.parse(again.buffer.toString())).toEqual(project)
})
test('camadas, pasta, recorte, visibilidade, transformar, girar e voltar no histórico', async ({
  page,
}) => {
  await draw(page)
  await page.getByTestId('layer-group').click()
  await page.getByTestId('layer-raster').click()
  await expect(page.getByTestId('layer-row')).toHaveCount(3)
  // Layer changes are confirmed asynchronously by the drawing worker.
  for (const name of ['Recorte', 'Travar alfa']) {
    const flag = page.getByLabel(name, { exact: true })
    await flag.click()
    await expect(flag).toBeChecked()
  }
  await page.getByTestId('layer-copy').click()
  await expect(page.getByTestId('layer-row')).toHaveCount(4)
  await expect(page.getByLabel('Travar alfa')).toBeChecked()
  await page.getByTestId('layer-down').click()
  await expect(page.locator('.history [aria-pressed=true]')).toContainText('Descer')
  await page.getByTestId('layer-out').click()
  await page.getByTestId('layer-inside').click()
  await expect(page.locator('.history [aria-pressed=true]')).toContainText(
    'Mover para a pasta abaixo',
  )
  await page.getByTestId('layer-row').first().getByLabel('Visibilidade').click()
  await page.keyboard.press('Control+t')
  await page.getByTestId('confirm').click()
  await expect(page.locator('.toast')).toContainText('bloqueada ou oculta')
  await page.getByTestId('layer-row').first().getByLabel('Visibilidade').click()
  await page.keyboard.press('Control+t')
  await page.getByLabel(/Deslocamento X/).fill('14')
  await page.getByTestId('confirm').click()
  await expect(page.locator('.history [aria-pressed=true]')).toContainText('Transformar')
  await command(page, 'canvas', 'cw')
  await expect(page.locator('.documentName small')).toContainText('1200 × 1600')
  await command(page, 'canvas', 'paper')
  await expect(page.locator('.paper')).toHaveClass(/checker/)
  await page.getByTestId('history-entry').first().click()
  await expect(page.getByTestId('layer-row')).toHaveCount(1)
  await expect(page.locator('.paper')).toHaveClass(/white/)
  await expect(page.getByTestId('action-redo')).toBeEnabled()
})

test('zoom no cursor, pan, grade, espelhamento e Shift permanecem independentes', async ({
  page,
}) => {
  const paper = page.getByTestId('paper')
  const b = (await paper.boundingBox())!
  const center = { x: b.x + b.width / 2, y: b.y + b.height / 2 }
  await page.mouse.move(center.x, center.y)
  await page.mouse.wheel(0, -200)
  await expect.poll(async () => (await paper.boundingBox())!.width).toBeGreaterThan(b.width)
  const moved = (await paper.boundingBox())!
  await page.keyboard.down('Space')
  await page.mouse.down()
  await page.mouse.move(center.x + 48, center.y + 25, { steps: 5 })
  await page.mouse.up()
  await page.keyboard.up('Space')
  await expect.poll(async () => Math.round((await paper.boundingBox())!.x - moved.x)).toBe(48)
  await command(page, 'view', 'grid')
  await expect(page.locator('.drawingGrid')).toBeVisible()
  await page.keyboard.press('h')
  await expect(page.locator('.paper')).toHaveAttribute('style', /scale\(-/)
  await expect(page.getByTestId('action-undo')).toBeDisabled()
  await page.keyboard.press('Control+0')
  await page.keyboard.down('Shift')
  await page.mouse.move(center.x - 100, center.y)
  await page.mouse.down()
  await page.mouse.move(center.x, center.y - 80)
  await page.mouse.move(center.x + 100, center.y)
  await page.mouse.up()
  await page.keyboard.up('Shift')
  await expect(page.getByTestId('action-undo')).toBeEnabled()
  await page.keyboard.down('Alt')
  await page.mouse.click(center.x, center.y - 80)
  await expect(page.locator('.pl-paints input').first()).toHaveValue('#ffffff')
  await page.mouse.click(center.x, center.y)
  await expect(page.locator('.pl-paints input').first()).toHaveValue('#1c3640')
  await page.keyboard.up('Alt')
})

test('Salvar como oferece sete formatos, incluindo WebP, BMP e TIFF decodificáveis', async ({
  page,
}) => {
  await command(page, 'file', 'new')
  await page.getByLabel('Largura').fill('317')
  await page.getByLabel('Altura').fill('239')
  await page.getByTestId('confirm').click()
  await expect(page.locator('.documentName small')).toContainText('317')
  await draw(page)
  await mkdir('artifacts/formats', { recursive: true })
  for (const kind of ['webp', 'bmp', 'tiff']) {
    await page.keyboard.press('Control+Shift+s')
    const format = page.getByTestId('format')
    await expect(format.locator('option')).toHaveCount(7)
    await format.selectOption(kind)
    await expect(page.getByLabel('Fundo transparente')).toHaveCount(kind === 'bmp' ? 0 : 1)
    const pending = page.waitForEvent('download', { timeout: 15000 })
    await page.getByTestId('confirm').click()
    const file = await pending
    expect(file.suggestedFilename()).toBe('PinceLab.' + kind)
    const bytes = await readFile(await file.path())
    await writeFile('artifacts/formats/roundtrip.' + kind, bytes)
    if (kind === 'tiff') {
      expect(bytes.readUInt32LE(0)).toBe(0x002a4949)
    } else {
      const rgba = await page.evaluate(
        async ({ bytes, kind }) => {
          const image = await createImageBitmap(
            new Blob([new Uint8Array(bytes)], { type: 'image/' + kind }),
          )
          const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!
          ctx.drawImage(image, 0, 0)
          return [
            image.width,
            image.height,
            ctx.getImageData(0, 0, 1, 1).data[3],
            ctx.getImageData(158, 119, 1, 1).data[3],
          ]
        },
        { bytes: Array.from(bytes), kind },
      )
      expect(rgba).toEqual([317, 239, kind === 'bmp' ? 255 : 0, 255])
    }
    await expect(page.locator('.documentName')).toContainText('*')
  }
})
