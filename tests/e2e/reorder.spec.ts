import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'

test.use({ headless: true, viewport: { width: 1440, height: 1024 } })
test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('studio-status')).toHaveAttribute('data-status', 'ready', {
    timeout: 20000,
  })
  await expect(page.getByTestId('layer-row')).toHaveCount(1)
})

function order(page: Page) {
  return page
    .getByTestId('layer-row')
    .evaluateAll((rows) => rows.map((r) => r.getAttribute('data-layer')))
}
async function point(row: Locator, fraction = 0.5) {
  const box = (await row.locator('.layerName').boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height * fraction }
}
async function drag(page: Page, row: Locator, target: Locator, fraction: number) {
  const from = await point(row),
    to = await point(target, fraction)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 5 })
}

test('o grupo arrastado preserva os filhos e a operação fica em um passo no histórico', async ({
  page,
}) => {
  const rows = page.getByTestId('layer-row')
  await page.getByTestId('layer-vector').click()
  await expect(rows).toHaveCount(2)
  await page.getByTestId('layer-group').click()
  await expect(rows).toHaveCount(3)
  const [folder, child, base] = await order(page)
  await drag(page, rows.first(), rows.last(), 0.8)
  await expect(rows.last().locator('.layerDrop.below')).toBeVisible()
  await page.mouse.up()
  await expect.poll(() => order(page)).toEqual([base, folder, child])
  await expect(rows.nth(1)).toHaveClass(/chosen/)
  await page.keyboard.press('Control+z')
  await expect.poll(() => order(page)).toEqual([folder, child, base])
  await page.keyboard.press('Control+y')
  await expect.poll(() => order(page)).toEqual([base, folder, child])
  await page.getByTestId('layer-up').click()
  await expect.poll(() => order(page)).toEqual([folder, child, base])
})

test('arraste com caneta, cancelamento e edição do nome não interferem na seleção', async ({
  page,
}) => {
  const rows = page.getByTestId('layer-row')
  await page.getByTestId('layer-vector').click()
  await expect(rows).toHaveCount(2)
  const [top, bottom] = await order(page)
  await drag(page, rows.last(), rows.first(), 0.15)
  await expect(page.locator('.layerDrop.above')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(page.locator('.layerDrop')).toHaveCount(0)
  await expect(rows.first()).toHaveClass(/chosen/)
  expect(await order(page)).toEqual([top, bottom])
  const from = await point(rows.last()),
    to = await point(rows.first(), 0.15)
  const pen = rows.last().locator('.layerName')
  for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
    const { x, y } = type === 'pointerdown' ? from : to
    await pen.dispatchEvent(type, {
      pointerId: 59,
      pointerType: 'pen',
      isPrimary: true,
      buttons: type === 'pointerup' ? 0 : 1,
      button: type === 'pointermove' ? -1 : 0,
      clientX: x,
      clientY: y,
    })
  }
  await expect.poll(() => order(page)).toEqual([bottom, top])
  await rows.last().locator('.layerName').dblclick()
  await rows.last().locator('.rename').fill('Contorno')
  await page.keyboard.press('Enter')
  await expect(rows.last()).toContainText('Contorno')
  await rows.first().getByLabel('Visibilidade').click()
  await expect(rows.last()).toHaveClass(/chosen/)
  expect(await order(page)).toEqual([bottom, top])
})

test('lápis, F2 e menu renomeiam só a camada escolhida e preservam a seleção', async ({ page }) => {
  const rows = page.getByTestId('layer-row')
  const input = page.getByTestId('layer-name-input')
  await page.getByTestId('layer-raster').click()
  await expect(rows).toHaveCount(2)
  const before = await order(page)
  await rows.last().getByTestId('layer-rename').click()
  await expect(input).toBeFocused()
  expect(
    await input.evaluate(
      (el: HTMLInputElement) => el.selectionEnd === el.value.length && el.selectionStart === 0,
    ),
  ).toBe(true)
  await page.keyboard.insertText('  Esboço  ')
  await page.keyboard.press('Enter')
  await expect(rows.last()).toContainText('Esboço')
  await expect(rows.first()).toHaveClass(/chosen/)
  await page.keyboard.press('F2')
  await expect(input).toHaveValue('Camada raster 2')
  await input.fill('Teste')
  await page.keyboard.press('Escape')
  await expect(rows.first()).toContainText('Camada raster 2')
  await rows.first().locator('.layerName').click({ button: 'right' })
  await input.fill('   ')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('history-entry')).toHaveCount(3)
  await page.getByTestId('menu-layer').click()
  await page.getByTestId('action-name').click()
  await input.fill('Contorno')
  await input.blur()
  await expect(rows.first()).toContainText('Contorno')
  await page.keyboard.press('Control+z')
  await expect(rows.first()).toContainText('Camada raster 2')
  await page.keyboard.press('Control+y')
  await expect(rows.first()).toContainText('Contorno')
  expect(await order(page)).toEqual(before)
  const download = page.waitForEvent('download')
  await page.keyboard.press('Control+s')
  const saved = await download
  const buffer = await readFile(await saved.path())
  const choosing = page.waitForEvent('filechooser')
  await page.keyboard.press('Control+o')
  await (
    await choosing
  ).setFiles({ name: 'Camadas.pincelab', mimeType: 'application/json', buffer })
  await expect(page.getByTestId('project-name')).toHaveText('Camadas')
  await expect(rows.first()).toContainText('Contorno')
  await expect(rows.last()).toContainText('Esboço')
})

test('a lista rola enquanto o ponteiro fica na borda e soltar fora descarta o arraste', async ({
  page,
}) => {
  const rows = page.getByTestId('layer-row')
  for (let count = 2; count <= 14; count++) {
    await page.getByTestId('layer-vector').click()
    await expect(rows).toHaveCount(count)
  }
  const before = await order(page)
  const panel = page.locator('.layerList')
  const maxScroll = await panel.evaluate((list) => list.scrollHeight - list.clientHeight)
  expect(maxScroll).toBeGreaterThan(60)
  await expect.poll(() => panel.evaluate((list) => list.scrollTop)).toBe(0)
  const box = (await panel.boundingBox())!
  const start = await point(rows.first())
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(start.x, box.y + box.height - 4)
  await expect.poll(() => panel.evaluate((list) => list.scrollTop)).toBe(maxScroll)
  await page.mouse.move(start.x, box.y + 4)
  await expect.poll(() => panel.evaluate((list) => list.scrollTop)).toBe(0)
  await page.mouse.move(box.x + box.width + 60, start.y)
  await page.mouse.up()
  await expect(page.locator('.layerDrop')).toHaveCount(0)
  expect(await order(page)).toEqual(before)
})
