import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { encodeImage } from '../../src/engine/files/image'
import { gunzipSync } from 'node:zlib'
import { drawingPsd, drawingZip } from '../drawingFiles'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('studio-status')).toHaveAttribute('data-status', 'ready', {
    timeout: 20000,
  })
  await expect(page.getByTestId('layer-row')).toHaveCount(1)
})
async function image(page: Page, format = 'png') {
  const mimeType = 'image/' + format
  const bytes = await page.evaluate(async (mime) => {
    const surface = new OffscreenCanvas(160, 96)
    const ctx = surface.getContext('2d')!
    ctx.fillStyle = '#df1357'
    ctx.fillRect(0, 0, 160, 48)
    ctx.fillStyle = '#123456'
    ctx.fillRect(0, 48, 160, 48)
    const blob = await surface.convertToBlob({ type: mime })
    if (blob.type !== mime) throw Error(blob.type)
    return Array.from(new Uint8Array(await blob.arrayBuffer()))
  }, mimeType)
  return { name: 'Retrato.' + format, mimeType, buffer: Buffer.from(bytes) }
}
async function openDrawing(
  page: Page,
  file: { name: string; buffer: Buffer; mimeType: string },
  discard = false,
) {
  const choosing = page.waitForEvent('filechooser')
  await page.keyboard.press('Control+o')
  if (discard) await page.getByTestId('discard').click()
  const chooser = await choosing
  expect(await chooser.element().getAttribute('accept')).toBeNull()
  await chooser.setFiles(file)
}

test('SAI orienta a abrir uma cópia em PSD e preserva suas camadas ao salvar', async ({ page }) => {
  await openDrawing(page, { name: 'Retrato.SAI', mimeType: '', buffer: Buffer.from('test') })
  await expect(page.getByRole('dialog')).toContainText('PaintTool SAI')
  const choosing = page.waitForEvent('filechooser')
  await page.getByTestId('confirm').click()
  await (await choosing).setFiles({ name: 'Arte.psd', mimeType: '', buffer: drawingPsd() })
  await expect(page.getByTestId('project-name')).toHaveText('Arte')
  await expect(page.getByTestId('layer-row')).toHaveCount(2)
  const download = page.waitForEvent('download')
  await page.keyboard.press('Control+s')
  const saved = await download
  expect(saved.suggestedFilename()).toBe('Arte.pincelab')
  const project = JSON.parse(await readFile(await saved.path(), 'utf8'))
  expect(project.layers[0].name).toBe('Base')
  expect(project.layers[1]).toMatchObject({
    name: 'Tinta',
    visible: false,
    alphaLock: true,
    blend: 'multiply',
  })
  expect(project.layers[1].opacity).toBeCloseTo(128 / 255)
  const pixels = gunzipSync(Buffer.from(project.layers[1].pixels, 'base64'))
  expect([...pixels.slice(0, 16)]).toEqual(Array(16).fill(0))
  expect([...pixels.slice(16)]).toEqual([210, 60, 45, 150, 210, 60, 45, 150])
  await openDrawing(page, { name: 'Efeito.psd', mimeType: '', buffer: drawingPsd('hue ') })
  await expect(page.locator('.toast')).toContainText('imagem única')
  await expect(page.getByTestId('layer-row')).toHaveCount(1)
  const clipped = drawingPsd()
  clipped[44 + 74 + 51] = 1
  await openDrawing(page, { name: 'Recorte.psd', mimeType: '', buffer: clipped })
  await expect(page.locator('.toast')).toContainText('Ctrl+I')
  await page.getByTestId('image-input').setInputFiles({
    name: 'Fundo.sai2',
    mimeType: '',
    buffer: Buffer.from('test'),
  })
  await expect(page.getByRole('dialog')).toContainText('PaintTool SAI')
  const selecting = page.waitForEvent('filechooser')
  await page.getByTestId('confirm').click()
  await (await selecting).setFiles({ name: 'Fundo.psd', mimeType: '', buffer: drawingPsd() })
  await expect(page.getByTestId('place-image')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('project-name')).toHaveText('Recorte')
  await expect(page.getByTestId('layer-row')).toHaveCount(2)
})

test('KRA e ORA abrem a imagem completa e recusam miniatura ou ZIP corrompido', async ({
  page,
}) => {
  const { buffer } = await image(page)
  for (const ext of ['kra', 'ora']) {
    await openDrawing(page, {
      name: ext + '.' + ext,
      mimeType: '',
      buffer: drawingZip(buffer, ext === 'kra'),
    })
    await expect(page.getByTestId('project-name')).toHaveText(ext)
    await expect(page.locator('.documentName small')).toHaveText('160 × 96 px')
  }
  await openDrawing(page, {
    name: 'Sem imagem.kra',
    mimeType: '',
    buffer: drawingZip(buffer, false, 'Thumbnails/thumbnail.png'),
  })
  await expect(page.locator('.toast')).toContainText('imagem combinada')
  const corrupt = drawingZip(buffer, false)
  corrupt[55] ^= 1
  await openDrawing(page, { name: 'Corrompido.ora', mimeType: '', buffer: corrupt })
  await expect(page.locator('.toast')).toContainText('danificado')
  await expect(page.getByTestId('project-name')).toHaveText('ora')
})

test('Ctrl+O abre JPEG em tamanho real e protege o desenho ao cancelar ou falhar', async ({
  page,
}) => {
  test.setTimeout(90000)
  await openDrawing(page, {
    ...(await image(page, 'jpeg')),
    name: 'Meu desenho.v1.JPG',
    mimeType: '',
  })
  const title = page.getByTestId('project-name')
  await expect(title).toHaveText('Meu desenho.v1')
  await expect(page.locator('.documentName small')).toHaveText('160 × 96 px')
  await expect(page.getByTestId('place-image')).toHaveCount(0)
  await expect(page.getByTestId('layer-row')).toHaveCount(1)
  await expect(page.getByTestId('layer-row')).toContainText('Meu desenho.v1')
  await expect(page.getByTestId('action-undo')).toBeDisabled()
  await page.getByTestId('stage').click()
  await expect(title).toHaveText('Meu desenho.v1*')
  await page.keyboard.press('Control+o')
  await expect(page.getByTestId('discard')).toBeVisible()
  await page.keyboard.press('Escape')
  await openDrawing(
    page,
    { name: 'texto.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('invalid') },
    true,
  )
  await expect(page.locator('.toast')).toContainText('danificado')
  await expect(title).toHaveText('Meu desenho.v1*')
  await expect(page.getByTestId('action-undo')).toBeEnabled()
  await page.keyboard.press('Control+z')
  await expect(title).toHaveText('Meu desenho.v1')
  const download = page.waitForEvent('download')
  await page.keyboard.press('Control+s')
  const saved = await download
  expect(saved.suggestedFilename()).toBe('Meu desenho.v1.pincelab')
  const project = JSON.parse(await readFile(await saved.path(), 'utf8'))
  const pixels = gunzipSync(Buffer.from(project.layers[0].pixels, 'base64'))
  expect(pixels.length).toBe(160 * 96 * 4)
  expect(pixels[0]).toBeGreaterThan(200)
  expect(pixels[160 * 72 * 4]).toBeLessThan(30)
})

test('Abrir preserva transparência do PNG e lê SVG, WebP e PPM sem criar camadas extras', async ({
  page,
}) => {
  const png = await page.evaluate(async () => {
    const surface = new OffscreenCanvas(48, 16)
    surface.getContext('2d')!.fillRect(0, 0, 16, 16)
    return [...new Uint8Array(await (await surface.convertToBlob()).arrayBuffer())]
  })
  await openDrawing(page, { name: 'Contorno.png', mimeType: 'image/png', buffer: Buffer.from(png) })
  await expect(page.getByTestId('project-name')).toHaveText('Contorno')
  await expect(page.locator('.paper')).toHaveClass(/checker/)
  const download = page.waitForEvent('download')
  await page.keyboard.press('Control+s')
  const project = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  expect(project.white).toBe(false)
  const pixels = gunzipSync(Buffer.from(project.layers[0].pixels, 'base64'))
  expect(pixels[3]).toBe(255)
  expect(pixels[47 * 4 + 3]).toBe(0)
  for (const file of [
    {
      name: 'Arte.svg',
      mimeType: '',
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 16"><rect width="32" height="16"/></svg>',
      ),
    },
    await image(page, 'webp'),
    { name: 'Pontos.ppm', mimeType: '', buffer: Buffer.from('P3 1 1 255 255 0 0') },
  ]) {
    await openDrawing(page, file)
    await expect(page.getByTestId('project-name')).toHaveText(file.name.split('.')[0])
    await expect(page.getByTestId('layer-row')).toHaveCount(1)
    await expect(page.getByTestId('history-entry')).toHaveCount(1)
  }
})

async function pasteOrDrop(page: Page, method: 'paste' | 'drop', format: string) {
  const { name, mimeType, buffer } = await image(page, format)
  await page.getByTestId('stage').evaluate(
    (el, { method, name, mimeType, bytes }) => {
      const dt = new DataTransfer()
      dt.items.add(new File([new Uint8Array(bytes)], name, { type: mimeType }))
      const event =
        method === 'paste'
          ? new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })
          : new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })
      el.dispatchEvent(event)
    },
    { method, name, mimeType, bytes: [...buffer] },
  )
}
test('JPEG — escala, opacidade, posicionamento, desenho e histórico reversível', async ({
  page,
}) => {
  const field = page.getByTestId('image-input')
  // Intercept file picking inside the headless page. No system dialog or clipboard.
  await field.evaluate((el) =>
    el.addEventListener('click', (e) => {
      e.preventDefault()
      el.setAttribute('data-picked', 'yes')
    }),
  )
  await page.keyboard.press('Control+i')
  await expect(field).toHaveAttribute('data-picked', 'yes')
  await field.setInputFiles(await image(page, 'jpeg'))
  await expect(page.getByTestId('place-image')).toBeVisible()
  await expect(page.getByTestId('place-trace')).not.toBeChecked()
  await expect(page.getByTestId('place-target')).toHaveText('Camada 1')
  await page.getByTestId('place-trace').check()
  await page.getByTestId('place-size').fill('50')
  await page.getByTestId('place-size').blur()
  await expect(page.locator('#place-hint output')).toHaveText('80 × 48 px')
  await page.getByTestId('place-opacity').press('Home')
  await page.getByTestId('place-opacity').press('PageUp')
  await page.getByTestId('place-opacity').press('PageUp')
  await page.getByTestId('place-opacity').press('PageUp')
  await page.locator('.placeSheet canvas').focus()
  await page.keyboard.press('Shift+ArrowRight')
  await page.screenshot({ path: 'artifacts/import-preview.png' })
  await page.getByTestId('place-confirm').click()
  const rows = page.getByTestId('layer-row')
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(1)).toContainText('Camada 1')
  await expect(rows.nth(1)).toContainText('30%')
  await expect(rows.first()).toHaveClass(/chosen/)
  await page.getByTestId('stage').click()
  await expect(page.getByTestId('history-entry')).toHaveCount(3)
  const pending = page.waitForEvent('download')
  await page.keyboard.press('Control+s')
  const project = JSON.parse(await readFile(await (await pending).path(), 'utf8'))
  expect(project.layers).toHaveLength(2)
  const [reference, ink] = project.layers.map((layer: { pixels: string }) =>
    gunzipSync(Buffer.from(layer.pixels, 'base64')),
  )
  const index = (x: number, y: number) => (1600 * y + x) * 4
  expect(reference[index(769, 600) + 3]).toBe(0)
  expect(reference[index(770, 600) + 3]).toBe(255)
  expect(reference[index(810, 586)]).toBeGreaterThan(200)
  expect(reference[index(810, 610)]).toBeLessThan(30)
  expect(ink[index(800, 600) + 3]).toBe(255)
  expect(reference[index(800, 606)]).toBeLessThan(30)
  await page.keyboard.press('Control+z')
  await expect(page.getByTestId('history-entry').nth(1)).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Control+z')
  await expect(rows).toHaveCount(1)
  await page.keyboard.press('Control+y')
  await expect(rows).toHaveCount(2)
})
test('colar PNG, soltar WebP, cancelar, posicionar sem camada de traçado', async ({ page }) => {
  await pasteOrDrop(page, 'paste', 'png')
  await expect(page.getByTestId('place-image')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('place-image')).toHaveCount(0)
  await expect(page.getByTestId('action-undo')).toBeDisabled()
  await pasteOrDrop(page, 'drop', 'webp')
  await expect(page.getByTestId('place-image')).toBeVisible()
  await expect(page.getByTestId('place-trace')).not.toBeChecked()
  const sheet = page.locator('.placeSheet canvas')
  const box = (await sheet.boundingBox())!
  const bounds = page.locator('.placeBounds')
  const x = (await bounds.boundingBox())!.x
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.6, { steps: 5 })
  await page.mouse.up()
  expect((await bounds.boundingBox())!.x).toBeGreaterThan(x + 10)
  await page.getByTestId('place-confirm').click()
  await expect(page.getByTestId('history-entry')).toHaveCount(2)
  await expect(page.getByTestId('layer-row')).toHaveCount(1)
  await expect(page.getByTestId('layer-row')).toContainText('Camada 1')
  await expect(page.getByTestId('tool-brush')).toHaveAttribute('aria-pressed', 'true')
})
test('colar na camada inferior preserva os traços e a camada superior', async ({ page }) => {
  const rows = page.getByTestId('layer-row')
  const original = await rows.first().getAttribute('data-layer')
  const paper = (await page.getByTestId('paper').boundingBox())!
  await page.mouse.click(paper.x + paper.width * 0.4, paper.y + paper.height / 2)
  await expect(page.getByTestId('history-entry')).toHaveCount(2)
  await page.getByTestId('layer-raster').click()
  await expect(rows).toHaveCount(2)
  const above = await rows.first().getAttribute('data-layer')
  await rows.last().locator('.layerName').click()
  await expect(rows.last()).toHaveClass(/chosen/)
  await pasteOrDrop(page, 'paste', 'png')
  await expect(page.getByTestId('place-target')).toHaveText('Camada 1')
  await page.getByTestId('place-confirm').click()
  await expect(page.getByTestId('history-entry')).toHaveCount(4)
  await expect(rows).toHaveCount(2)
  await expect(rows.last()).toHaveClass(/chosen/)
  const pending = page.waitForEvent('download')
  await page.keyboard.press('Control+s')
  const project = JSON.parse(await readFile(await (await pending).path(), 'utf8'))
  expect(project.layers.map((layer: { id: string }) => layer.id)).toEqual([original, above])
  const [bottom, top] = project.layers.map((layer: { pixels: string }) =>
    gunzipSync(Buffer.from(layer.pixels, 'base64')),
  )
  expect(bottom[(1600 * 600 + 640) * 4 + 3]).toBe(255)
  const index = (1600 * 580 + 800) * 4
  expect([...bottom.subarray(index, index + 4)]).toEqual([223, 19, 87, 255])
  expect(top.some(Boolean)).toBe(false)
})
test('SVG local, formatos adicionais e falhas sem tocar no documento', async ({ page }) => {
  const input = page.getByTestId('image-input')
  const send = (name: string, data: string, mimeType = 'image/svg+xml') =>
    input.setInputFiles({ name, buffer: Buffer.from(data), mimeType })
  await send(
    'risco.svg',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"><path fill="#19583a" d="M0 0H240V120Z"/></svg>',
  )
  await expect(page.locator('.placeInfo').first()).toContainText('240 × 120')
  await page.getByTestId('place-confirm').click()
  await expect(page.getByTestId('history-entry')).toHaveCount(2)
  await expect(page.getByTestId('layer-row')).toHaveCount(1)
  await send('retrato.ppm', 'P3 1 1 255 255 0 0', 'application/octet-stream')
  await expect(page.getByTestId('place-image')).toBeVisible()
  await page.keyboard.press('Escape')
  await send(
    'externo.svg',
    '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://invalid.invalid/test.png"/></svg>',
  )
  await expect(page.locator('.toast')).toContainText('SVG')
  await send('quebrado.jpg', 'invalid', 'image/jpeg')
  await expect(page.locator('.toast')).toContainText('danificado')
  await expect(page.getByTestId('layer-row')).toHaveCount(1)
  await expect(page.getByTestId('history-entry')).toHaveCount(2)
})

test('GIF, ICO, BMP, TIFF e projeto como referência sem substituir o desenho', async ({ page }) => {
  test.setTimeout(90000)
  const input = page.getByTestId('image-input')
  const icon = await image(page)
  const header = Buffer.alloc(22)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(1, 4)
  header[6] = 160
  header[7] = 96
  header.writeUInt16LE(1, 10)
  header.writeUInt16LE(32, 12)
  header.writeUInt32LE(icon.buffer.length, 14)
  header.writeUInt32LE(22, 18)
  const pixels = new Uint8ClampedArray(40 * 16 * 4).fill(230)
  for (const file of [
    {
      name: 'a.gif',
      mimeType: 'image/gif',
      buffer: Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64'),
    },
    { name: 'b.ico', mimeType: 'image/x-icon', buffer: Buffer.concat([header, icon.buffer]) },
    {
      name: 'c.bmp',
      mimeType: 'image/bmp',
      buffer: Buffer.from(await encodeImage(pixels, 40, 16, 'bmp')),
    },
    {
      name: 'd.tiff',
      mimeType: 'image/tiff',
      buffer: Buffer.from(await encodeImage(pixels, 40, 16, 'tiff')),
    },
  ]) {
    await input.setInputFiles(file)
    await expect(page.getByTestId('place-image')).toBeVisible({ timeout: 15000 })
    await page.keyboard.press('Escape')
  }
  await page.getByTestId('stage').click()
  await expect(page.getByTestId('action-undo')).toBeEnabled()
  const pending = page.waitForEvent('download')
  await page.keyboard.press('Control+s')
  const project = await readFile(await (await pending).path())
  await input.setInputFiles({
    buffer: project,
    name: 'Obra.pincelab',
    mimeType: 'application/json',
  })
  await expect(page.getByTestId('place-image')).toBeVisible({ timeout: 15000 })
  await page.getByTestId('place-confirm').click()
  await expect(page.getByTestId('history-entry')).toHaveCount(3)
  await expect(page.getByTestId('layer-row')).toHaveCount(1)
  await expect(page.getByTestId('layer-row')).toContainText('Camada 1')
})
