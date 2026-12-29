import { expect, test, type Page } from '@playwright/test'

type XY = { x: number; y: number }

test.use({ viewport: { width: 1440, height: 960 } })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('studio-status')).toHaveAttribute('data-status', 'ready', {
    timeout: 20_000,
  })
  await expect(page.getByTestId('paper')).toBeVisible()
  await expect(page.getByTestId('layer-row')).toHaveCount(1)
  await page.keyboard.press('Control+0')
})

async function paperPoints(page: Page) {
  const paper = page.getByTestId('paper')
  // Wait for the initial fit, then use the overlap to keep clicks on the visible page.
  await paper.evaluate(async () => {
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
  })
  const box = (await paper.boundingBox())!
  const stage = (await page.getByTestId('stage').boundingBox())!
  const x = Math.max(stage.x, box.x)
  const y = Math.max(stage.y, box.y)
  const width = Math.min(stage.x + stage.width, box.x + box.width) - x
  const height = Math.min(stage.y + stage.height, box.y + box.height) - y
  expect(width).toBeGreaterThan(200)
  expect(height).toBeGreaterThan(150)
  return (u: number, v: number) => ({ x: Math.round(x + width * u), y: Math.round(y + height * v) })
}

async function drag(page: Page, start: XY, end: XY) {
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(end.x, end.y, { steps: 12 })
  await page.mouse.up()
}

async function shortcut(page: Page, key: string, tool: string) {
  await page.keyboard.press(key)
  await expect(page.getByTestId('tool-' + tool)).toHaveAttribute('aria-pressed', 'true')
}

const primary = (page: Page) => page.locator('.pl-paints input[type=color]').first()

async function pick(page: Page, point: XY, expected: string) {
  await page.keyboard.down('Alt')
  try {
    await expect(page.getByTestId('stage')).toHaveClass(/\bpick\b/)
    await page.mouse.click(point.x, point.y)
    await expect(primary(page)).toHaveValue(expected)
  } finally {
    await page.keyboard.up('Alt')
  }
  await expect(page.getByTestId('stage')).not.toHaveClass(/\bpick\b/)
}

async function history(page: Page, index: number) {
  await expect(page.getByTestId('history-entry').nth(index)).toHaveAttribute('aria-pressed', 'true')
}

test('pincel com mouse, tamanho, troca de cores, Alt, borracha e histórico', async ({ page }) => {
  const at = await paperPoints(page)
  await shortcut(page, 'b', 'brush')
  const size = page.locator('.brushOptions .range output').first()
  const value = async () => Number.parseFloat(await size.innerText())
  const start = await value()
  await page.keyboard.press(']')
  await expect.poll(value).toBeGreaterThan(start)
  const larger = await value()
  await page.keyboard.press('[')
  await expect.poll(value).toBeLessThan(larger)

  await page.locator('.pl-palette button[title^="#DC4255"]').click()
  await expect(primary(page)).toHaveValue('#dc4255')
  const secondary = page.locator('.pl-paints input[type=color]').last()
  const previous = await secondary.inputValue()
  await drag(page, at(0.25, 0.5), at(0.75, 0.5))
  await history(page, 1)
  await expect(page.getByTestId('device-studio')).toHaveText(/mouse/i)
  await expect(page.getByTestId('pressure-studio')).toHaveText('100%')
  await page.keyboard.press('x')
  await expect(primary(page)).toHaveValue(previous)
  await expect(secondary).toHaveValue('#dc4255')
  await pick(page, at(0.5, 0.5), '#dc4255')
  await expect(page.getByTestId('tool-brush')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('history-entry')).toHaveCount(2)

  await shortcut(page, 'e', 'eraser')
  await drag(page, at(0.5, 0.35), at(0.5, 0.65))
  await history(page, 2)
  await pick(page, at(0.5, 0.5), '#ffffff')
  await page.getByTestId('action-undo').click()
  await history(page, 1)
  await pick(page, at(0.5, 0.5), '#dc4255')
  await page.keyboard.press('Control+y')
  await history(page, 2)
  await pick(page, at(0.5, 0.5), '#ffffff')
})

test('caneta sintética sem pressão ainda pinta e libera a captura', async ({ page }) => {
  const at = await paperPoints(page)
  await shortcut(page, 'b', 'brush')
  await page.locator('.pl-palette button[title^="#DC4255"]').click()
  const stage = page.getByTestId('stage')
  const dispatch = async (phase: 'down' | 'move' | 'up', point: XY) => {
    await stage.evaluate(
      (element, { phase, point }) => {
        const move =
          'onpointerrawupdate' in window || 'onpointerrawupdate' in element
            ? 'pointerrawupdate'
            : 'pointermove'
        const type = phase === 'move' ? move : 'pointer' + phase
        element.dispatchEvent(
          new PointerEvent(type, {
            clientX: point.x,
            clientY: point.y,
            pointerType: 'pen',
            pointerId: 73,
            isPrimary: true,
            button: phase === 'move' ? -1 : 0,
            buttons: phase === 'up' ? 0 : 1,
            pressure: 0,
            bubbles: true,
            cancelable: true,
          }),
        )
      },
      { phase, point },
    )
  }
  await dispatch('down', at(0.3, 0.4))
  await dispatch('move', at(0.7, 0.4))
  await expect(page.getByTestId('device-studio')).toHaveText(/caneta|pen/i)
  await expect(page.getByTestId('pressure-studio')).toHaveText('100%')
  await dispatch('up', at(0.7, 0.4))
  await history(page, 1)
  await page.locator('.pl-palette button[title^="#FFFFFF"]').click()
  await pick(page, at(0.5, 0.4), '#dc4255')
  await drag(page, at(0.3, 0.6), at(0.7, 0.6))
  await history(page, 2)
  await expect(page.getByTestId('device-studio')).toHaveText(/mouse/i)
})

test('a seleção delimita a tinta e Ctrl+D libera a área externa', async ({ page }) => {
  const at = await paperPoints(page)
  await shortcut(page, 'm', 'select')
  await drag(page, at(0.35, 0.3), at(0.65, 0.7))
  const deselect = page.locator('.brushOptions > button')
  await expect(deselect).toBeVisible()
  await shortcut(page, 'b', 'brush')
  await page.locator('.pl-palette button[title^="#DC4255"]').click()
  await drag(page, at(0.2, 0.5), at(0.8, 0.5))
  await history(page, 1)
  await pick(page, at(0.25, 0.5), '#ffffff')
  await pick(page, at(0.5, 0.5), '#dc4255')
  await page.keyboard.press('Control+d')
  await expect(deselect).toHaveCount(0)
  await drag(page, at(0.2, 0.5), at(0.3, 0.5))
  await history(page, 2)
  await pick(page, at(0.5, 0.2), '#ffffff')
  await pick(page, at(0.25, 0.5), '#dc4255')
})

test('caneta Bézier usa a camada atual e permite mover um nó após Enter', async ({ page }) => {
  const at = await paperPoints(page)
  await shortcut(page, 'p', 'bezier')
  const nodes = page.locator('svg[data-testid=overlay] circle')
  const first = at(0.25, 0.35)
  for (const [index, p] of [first, at(0.5, 0.7), at(0.75, 0.35)].entries()) {
    await page.mouse.click(p.x, p.y)
    await expect(nodes).toHaveCount(index + 1)
    await history(page, index + 1)
  }
  await expect(page.getByTestId('layer-row')).toHaveCount(1)
  const originalX = Number(await nodes.first().getAttribute('cx'))
  await page.keyboard.press('Enter')
  await shortcut(page, 'a', 'nodes')
  await drag(page, first, at(0.35, 0.25))
  await history(page, 4)
  await expect(nodes).toHaveCount(3)
  await expect
    .poll(async () => Number(await nodes.first().getAttribute('cx')))
    .toBeGreaterThan(originalX)
  await page.keyboard.press('Control+z')
  await history(page, 3)
  await page.keyboard.press('Control+y')
  await history(page, 4)
})
