import { expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('menu-help').click()
  await page.getByTestId('action-diagnostic').click()
  await expect(page.getByTestId('status')).toHaveAttribute('data-status', 'ready', {
    timeout: 15000,
  })
})
test('pen pressure, tilt, timings and download through the real worker', async ({ page }) => {
  await mkdir('artifacts', { recursive: true })
  await page.screenshot({ path: 'artifacts/diagnostic.png' })
  await page.locator('.diagnostics canvas').evaluate(async (canvas) => {
    const rect = canvas.getBoundingClientRect()
    const raw = 'onpointerrawupdate' in window || 'onpointerrawupdate' in canvas
    function emit(event: string, index: number, pressure: number, button: number, buttons: number) {
      canvas.dispatchEvent(
        new PointerEvent(event, {
          bubbles: true,
          pointerType: 'pen',
          pointerId: 77,
          button,
          buttons,
          pressure,
          tiltX: 22,
          tiltY: -35,
          twist: 124,
          clientX: rect.left + 30 + index * 3,
          clientY: rect.top + 130 + Math.sin(index / 10) * 45,
        }),
      )
    }
    emit('pointerdown', 0, 0.05, 0, 1)
    for (let i = 1; i <= 120; i++) {
      await new Promise((resolve) => setTimeout(resolve, 8))
      emit(raw ? 'pointerrawupdate' : 'pointermove', i, i / 120, -1, 1)
    }
  })
  await expect(page.getByTestId('device')).toHaveText('Caneta')
  await expect(page.getByTestId('pressure')).toHaveText('100%')
  await expect(page.getByTestId('tilt')).toContainText('22°')
  await page.locator('.diagnostics canvas').evaluate((canvas) => {
    const r = canvas.getBoundingClientRect()
    canvas.dispatchEvent(
      new PointerEvent('pointerup', {
        pointerType: 'pen',
        pointerId: 77,
        buttons: 0,
        button: 0,
        pressure: 0,
        clientX: r.left + 390,
        clientY: r.top + 106,
      }),
    )
  })
  await expect(page.getByTestId('pressure')).toHaveText('0%')
  await expect(page.getByTestId('peak')).toHaveText('100%')
  await page.screenshot({ path: 'artifacts/stroke.png' })
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exportar log' }).click()
  const file = await pending
  const raw = await readFile(await file.path(), 'utf8')
  const log = JSON.parse(raw)
  expect(log.total).toBe(122)
  expect(log.samples[0]).toMatchObject({ tiltX: 22, tiltY: -35, twist: 124, phase: 'start' })
  expect(log.samples[0].pressure).toBeCloseTo(0.05)
  expect(log.samples[120].pressure).toBe(1)
  expect(log.pendingBatches).toBe(0)
  expect(
    log.frames.reduce((sum: number, frame: { samples: number }) => sum + frame.samples, 0),
  ).toBe(122)
  expect(log.frames.at(-1).time).toBe(log.samples.at(-1).time)
  expect(log.workerP95Ms).toBeGreaterThanOrEqual(0)
  expect(log.roundTripP95Ms).toBeGreaterThanOrEqual(0)
  await writeFile('artifacts/diagnostic.json', raw)
})
test('real mouse capture, cancellation of clear and reset', async ({ page }) => {
  const box = (await page.locator('.diagnostics canvas').boundingBox())!
  await page.mouse.move(box.x + 20, box.y + 100)
  await page.mouse.down()
  await page.mouse.move(box.x + 190, box.y + 155, { steps: 15 })
  await page.mouse.up()
  await expect(page.getByTestId('peak')).toHaveText('100%')
  await expect(page.locator('.diagnostics').getByText('1 traço', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Limpar' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('peak')).toHaveText('100%')
  await page.getByRole('button', { name: 'Limpar' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Limpar' }).click()
  await expect(page.getByTestId('peak')).toHaveText('0%')
  await expect(page.getByText('Desenhe aqui')).toBeVisible()
  await page.getByRole('button', { name: 'Configurar a mesa' }).click()
  await expect(page.getByRole('dialog')).toContainText('Windows Ink')
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
})
test('eraser and focus loss allow a fresh stroke', async ({ page }) => {
  await page.locator('.diagnostics canvas').evaluate((canvas) =>
    canvas.dispatchEvent(
      new PointerEvent('pointerdown', {
        pointerType: 'pen',
        pointerId: 44,
        buttons: 32,
        button: 5,
        pressure: 0.7,
      }),
    ),
  )
  await expect(page.getByTestId('eraser')).toHaveText('Ativa')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(page.getByTestId('eraser')).toHaveText('Inativa')
  await page.locator('.diagnostics canvas').click()
  await expect(page.getByTestId('device')).toHaveText('Mouse')
  await expect(page.getByTestId('peak')).toHaveText('100%')
})
