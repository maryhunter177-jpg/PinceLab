import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

test.use({ headless: true, viewport: { width: 1440, height: 960 } })

type Point = { x: number; y: number }
type Input = 'left' | 'right' | 'pen'

async function drag(
  page: Page,
  from: Point,
  to: Point,
  input: Input,
  ctrl = false,
  pressure: [number, number, number] = [0.65, 0.65, 0.65],
) {
  if (ctrl) await page.keyboard.down('Control')
  try {
    if (input !== 'pen') {
      await page.mouse.move(from.x, from.y)
      await page.mouse.down({ button: input })
      await page.mouse.move(to.x, to.y, { steps: 6 })
      await page.mouse.up({ button: input })
      return
    }
    await page.getByTestId('stage').evaluate(
      (stage, { from, to, ctrl, pressure }) => {
        const move =
          'onpointerrawupdate' in window || 'onpointerrawupdate' in stage
            ? 'pointerrawupdate'
            : 'pointermove'
        function send(type: string, point: Point, force: number) {
          stage.dispatchEvent(
            new PointerEvent(type, {
              pointerId: 57,
              pointerType: 'pen',
              isPrimary: true,
              clientX: point.x,
              clientY: point.y,
              ctrlKey: ctrl,
              button: type === move ? -1 : 0,
              buttons: type === 'pointerup' ? 0 : 1,
              pressure: force,
              bubbles: true,
              cancelable: true,
            }),
          )
        }
        send('pointerdown', from, pressure[0])
        send(move, { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, pressure[1])
        send(move, to, pressure[2])
        send('pointerup', to, 0)
      },
      { from, to, ctrl, pressure },
    )
  } finally {
    if (ctrl) await page.keyboard.up('Control')
  }
}

async function expectView(page: Page, zoom: number, angle = 0) {
  await expect
    .poll(() =>
      page.getByTestId('paper').evaluate((paper) => {
        const m = new DOMMatrixReadOnly(getComputedStyle(paper.parentElement!).transform)
        return [
          Math.round(Math.hypot(m.a, m.b) * 100),
          Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI),
        ]
      }),
    )
    .toEqual([zoom, angle])
}

async function expectNodes(page: Page, points: Point[]) {
  // Only direct circles are anchors. Nested groups contain Bézier handles.
  const nodes = page.getByTestId('overlay').locator(':scope > g > circle')
  await expect(nodes).toHaveCount(points.length)
  await expect
    .poll(() =>
      nodes.evaluateAll(
        (circles, targets) =>
          Math.max(
            ...circles.map((circle, i) => {
              const box = circle.getBoundingClientRect()
              return Math.hypot(
                box.x + box.width / 2 - targets[i].x,
                box.y + box.height / 2 - targets[i].y,
              )
            }),
          ),
        points,
      ),
    )
    .toBeLessThan(2)
}

async function makeLine(page: Page, zoom: number, color?: string) {
  await page.goto('/')
  await expect(page.getByTestId('studio-status')).toHaveAttribute('data-status', 'ready', {
    timeout: 20_000,
  })
  await expect(page.getByTestId('history-entry')).toHaveCount(1)
  const field = page.locator('.quick .numberField input[max="3200"]')
  await field.fill(String(zoom))
  await field.press('Enter')
  await expectView(page, zoom)
  await page.getByTestId('tool-line').click()
  if (color) {
    const hex = page.locator('.pl-hex input')
    await hex.fill(color)
    await hex.press('Enter')
    await expect(page.locator('.pl-paints input').first()).toHaveValue(color)
  }
  const box = (await page.getByTestId('paper').boundingBox())!
  const at = (x: number, y: number) => ({
    x: Math.round(box.x + (x * zoom) / 100),
    y: Math.round(box.y + (y * zoom) / 100),
  })
  const start = at(580, 470)
  const end = at(1020, 730)
  await drag(page, start, end, 'left')
  await expectNodes(page, [start, end])
  await expect(page.getByTestId('history-entry')).toHaveCount(2)
  return { start, end, at }
}

// Sample the displayed result, including any SVG guides above the WebGL canvas.
async function screenColor(page: Page, point: Point) {
  const png = await page.screenshot({ clip: { ...point, width: 1, height: 1 } })
  return page.evaluate(async (bytes) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
    const ctx = new OffscreenCanvas(1, 1).getContext('2d')!
    ctx.drawImage(bitmap, 0, 0)
    bitmap.close()
    return Array.from(ctx.getImageData(0, 0, 1, 1).data)
  }, Array.from(png))
}

test('a pressão realça o meio da linha e pode ser desligada sem alterar o desenho', async ({
  page,
}) => {
  const { at } = await makeLine(page, 100, '#000000')
  const control = page.getByRole('checkbox', { name: 'Pressão na espessura' })
  await expect(control).toBeChecked()
  const start = at(580, 800)
  const end = at(1020, 800)
  await drag(page, start, end, 'pen', false, [0.12, 1, 0.12])
  await expectNodes(page, [start, end])
  await drag(page, at(800, 800), at(800, 740), 'pen', true)
  await expectNodes(page, [start, at(800, 740), end])
  await page.keyboard.press('Control+z')
  await expectNodes(page, [start, end])
  await control.uncheck()
  await drag(page, at(580, 880), at(1020, 880), 'pen', false, [0.12, 1, 0.12])
  await expectNodes(page, [at(580, 880), at(1020, 880)])
  await page.getByTestId('tool-brush').click()
  const color = (x: number, y: number) => expect.poll(() => screenColor(page, at(x, y)))
  await color(610, 802).toEqual([255, 255, 255, 255])
  await color(800, 801).toEqual([0, 0, 0, 255])
  await color(610, 882).toEqual([0, 0, 0, 255])
  await page.getByTestId('tool-bezier').click()
  await expect(control).not.toBeChecked()
  await expect(page.getByTestId('layer-row')).toHaveCount(1)
  const reopened = await page.context().newPage()
  await reopened.goto('/')
  await expect(reopened.getByTestId('studio-status')).toHaveAttribute('data-status', 'ready', {
    timeout: 20000,
  })
  await reopened.getByTestId('tool-line').click()
  await expect(reopened.getByRole('checkbox', { name: 'Pressão na espessura' })).not.toBeChecked()
  await reopened.close()
})

test('a caneta Bézier grava a pressão por nó e a caneta sem sensor mantém largura fixa', async ({
  page,
}) => {
  const { at } = await makeLine(page, 70)
  await drag(page, at(580, 820), at(1020, 820), 'pen', false, [0.5, 0.5, 0.5])
  await expectNodes(page, [at(580, 820), at(1020, 820)])
  await page.getByTestId('tool-bezier').click()
  await drag(page, at(580, 340), at(650, 300), 'pen', false, [0.1, 0.25, 0.15])
  await drag(page, at(980, 340), at(1040, 400), 'pen', false, [0.25, 0.875, 0.25])
  await expectNodes(page, [at(580, 340), at(980, 340)])
  await page.keyboard.press('Enter')
  const download = page.waitForEvent('download')
  await page.getByTestId('save-project').click()
  const project = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  expect(project.layers).toHaveLength(1)
  const [mouse, flat, curve] = project.layers[0].shapes
  for (const path of [mouse, flat]) {
    expect(path.nodes).toHaveLength(2)
    for (const node of path.nodes) expect(node.pressure).toBeUndefined()
  }
  expect(curve.nodes[0].pressure).toBe(0.25)
  expect(curve.nodes[1].pressure).toBe(0.875)
})

test('contornos pretos continuam visíveis na Camada 1, na seleção e no navegador', async ({
  page,
}) => {
  const { at } = await makeLine(page, 70, '#000000')
  const rows = page.getByTestId('layer-row')
  const first = at(800, 600)
  const second = at(800, 840)
  const black = [0, 0, 0, 255]
  const expectBlack = (p: Point) => expect.poll(() => screenColor(page, p)).toEqual(black)
  await expectBlack(first)
  await drag(page, at(580, 710), at(1020, 970), 'pen')
  await expectNodes(page, [at(580, 710), at(1020, 970)])
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('Pixels + vetor')
  await expectBlack(first)
  await expectBlack(second)
  await expect
    .poll(() =>
      page.locator('.mini canvas').evaluate((canvas: HTMLCanvasElement) => {
        const ctx = canvas.getContext('2d')!
        return [0.5, 0.7].map((y) => {
          const pixels = ctx.getImageData(canvas.width / 2 - 2, canvas.height * y - 2, 4, 4).data
          return pixels.some((v, i) => i % 4 === 3 && v > 200 && pixels[i - 1] === 0)
        })
      }),
    )
    .toEqual([true, true])
  await page.getByTestId('tool-brush').click()
  await expectBlack(first)
  await expectBlack(second)
  await page.getByTestId('layer-raster').click()
  await expect(rows).toHaveCount(2)
  await expectBlack(first)
  await page.keyboard.press('Control+z')
  await expect(rows).toHaveCount(1)
  await expectBlack(first)
  await expectBlack(second)
  const eye = rows.getByLabel('Visibilidade')
  await eye.click()
  await expect.poll(() => screenColor(page, first)).toEqual([255, 255, 255, 255])
  await expect.poll(() => screenColor(page, second)).toEqual([255, 255, 255, 255])
  await eye.click()
  await expectBlack(first)
  await expectBlack(second)
})

test('Linha usa a cor primária depois de uma forma sem contorno', async ({ page }) => {
  const { at } = await makeLine(page, 70, '#cc2244')
  await page.getByTestId('tool-rectangle').click()
  const stroke = page.locator('.toolPanel').getByRole('checkbox', { name: 'Contorno' })
  await stroke.uncheck()
  await drag(page, at(560, 320), at(700, 420), 'left')
  await expect(page.getByTestId('history-entry')).toHaveCount(3)
  await page.getByTestId('tool-line').click()
  await expect(stroke).toBeChecked()
  await drag(page, at(580, 840), at(1020, 840), 'left')
  await expectNodes(page, [at(580, 840), at(1020, 840)])
  await expect.poll(() => screenColor(page, at(800, 840))).toEqual([204, 34, 68, 255])
  await expect(page.getByTestId('layer-row')).toHaveCount(1)
})

for (const [input, ctrl, zoom] of [
  ['left', false, 50],
  ['right', false, 100],
  ['right', true, 50],
  ['pen', false, 100],
  ['pen', true, 50],
] as const) {
  test(`Linha com ${ctrl ? 'Ctrl + ' : ''}${input} a ${zoom}% insere e move o mesmo nó`, async ({
    page,
  }) => {
    const { start, end, at } = await makeLine(page, zoom)
    const first = at(720, 700)
    const second = at(810, 510)
    await drag(page, at(800, 600), first, input, ctrl)
    await expectNodes(page, [start, first, end])
    await expect(page.getByTestId('overlay').locator('g > g > circle')).toHaveCount(ctrl ? 2 : 0)
    await expect(page.getByTestId('history-entry')).toHaveCount(3)
    await drag(page, first, second, input, ctrl)
    await expectNodes(page, [start, second, end])
    await expect(page.getByTestId('history-entry')).toHaveCount(4)
    await expect(page.getByTestId('layer-row')).toHaveCount(1)
    await expectView(page, zoom)
  })
}

test('Editar nós insere com um clique e desfaz ou refaz a edição sem criar outra linha', async ({
  page,
}) => {
  const { start, end, at } = await makeLine(page, 100)
  await page.keyboard.press('a')
  await expect(page.getByTestId('tool-nodes')).toHaveAttribute('aria-pressed', 'true')
  const middle = at(800, 600)
  await page.mouse.click(middle.x, middle.y)
  await expectNodes(page, [start, middle, end])
  const entries = page.getByTestId('history-entry')
  await expect(entries).toHaveCount(3)
  await page.keyboard.press('Control+z')
  await expect(entries.nth(1)).toHaveAttribute('aria-pressed', 'true')
  await expectNodes(page, [start, end])
  await page.keyboard.press('Control+y')
  await expect(entries.nth(2)).toHaveAttribute('aria-pressed', 'true')
  await expectNodes(page, [start, middle, end])
  const download = page.waitForEvent('download')
  await page.getByTestId('save-project').click()
  const project = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  expect(project.layers).toHaveLength(1)
  expect(project.layers[0].shapes).toHaveLength(1)
  expect(project.layers[0].shapes[0].nodes).toHaveLength(3)
})

test('insere vários pontos com zoom de 70% e a folha girada', async ({ page }) => {
  await makeLine(page, 70)
  const angle = page.locator('.quick .numberField input[max="180"]')
  await angle.fill('30')
  await angle.press('Enter')
  await expectView(page, 70, 30)
  const [start, end] = await page
    .getByTestId('overlay')
    .locator(':scope > g > circle')
    .evaluateAll((nodes) =>
      nodes.map((node) => {
        const box = node.getBoundingClientRect()
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      }),
    )
  const mid = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
  const m = mid(start, end)
  const first = { x: m.x - 80, y: m.y + 60 }
  const second = { x: m.x + 60, y: m.y - 50 }
  await drag(page, m, first, 'right')
  await expectNodes(page, [start, first, end])
  await drag(page, mid(first, end), second, 'pen', true)
  await expectNodes(page, [start, first, second, end])
  await expectView(page, 70, 30)
})

test('a borracha corta a linha na Camada 1 e mantém editáveis os dois lados', async ({ page }) => {
  const { at } = await makeLine(page, 70)
  const rows = page.getByTestId('layer-row')
  const id = await rows.first().getAttribute('data-layer')
  await page.keyboard.press('e')
  await expect(page.getByTestId('tool-eraser')).toHaveAttribute('aria-pressed', 'true')
  await drag(page, at(800, 520), at(800, 680), 'pen')
  await expect(page.getByTestId('history-entry')).toHaveCount(3)
  await expect(rows).toHaveCount(1)
  await expect(rows).toHaveAttribute('data-layer', id!)
  await expect(rows).toContainText('Camada 1')
  const download = page.waitForEvent('download')
  await page.keyboard.press('Control+s')
  const project = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  expect(project.layers).toHaveLength(1)
  const paths = project.layers[0].shapes
  expect(paths).toHaveLength(2)
  expect(paths[0].nodes.at(-1).x).toBeLessThan(800)
  expect(paths[1].nodes[0].x).toBeGreaterThan(800)
  await page.keyboard.press('a')
  const p = at(690, 535)
  await page.mouse.click(p.x, p.y)
  await expect(page.getByTestId('overlay').locator(':scope > g > circle')).toHaveCount(3)
  await expect(rows).toHaveCount(1)
})

test('botão direito fora da linha mantém zoom e rotação sem alterar o desenho', async ({
  page,
}) => {
  const { at } = await makeLine(page, 100)
  const blank = at(800, 380)
  await page.mouse.click(blank.x, blank.y, { button: 'right' })
  await expectView(page, 80)
  await page.keyboard.down('Control')
  await page.mouse.click(blank.x, blank.y, { button: 'right' })
  await page.keyboard.up('Control')
  await expectView(page, 80, 15)
  await expect(page.getByTestId('history-entry')).toHaveCount(2)
})
