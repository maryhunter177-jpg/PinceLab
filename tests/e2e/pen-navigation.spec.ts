import { expect, test, type Page } from '@playwright/test'

test.use({ headless: true, viewport: { width: 1440, height: 960 } })

type Device = 'pen' | 'mouse'
type Button = 0 | 1 | 2 | 3 | 4
const masks = [1, 4, 2, 8, 16] as const

// Read the transform applied to the artwork, not just a rounded toolbar value.
async function expectView(page: Page, scale: number, degrees: number) {
  await expect
    .poll(() =>
      page.getByTestId('paper').evaluate((canvas) => {
        const matrix = new DOMMatrixReadOnly(getComputedStyle(canvas.parentElement!).transform)
        return {
          scale: Math.round(Math.hypot(matrix.a, matrix.b) * 10000) / 10000,
          degrees: Math.round((Math.atan2(matrix.b, matrix.a) * 18000) / Math.PI) / 100 || 0,
        }
      }),
    )
    .toEqual({ scale, degrees })
}

async function ready(page: Page) {
  await expect(page.getByTestId('studio-status')).toHaveAttribute('data-status', 'ready', {
    timeout: 20_000,
  })
  await expect(page.getByTestId('paper')).toBeVisible()
  await expect(page.getByTestId('history-entry')).toHaveCount(1)
  const zoom = page.locator('.quick .numberField input[max="3200"]')
  await zoom.fill('100')
  await zoom.press('Enter')
  await expectView(page, 1, 0)
  const stage = (await page.getByTestId('stage').boundingBox())!
  await page.mouse.move(stage.x + stage.width / 2, stage.y + stage.height / 2)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await ready(page)
})

async function withCtrl(page: Page, action: () => Promise<void>) {
  await page.keyboard.down('Control')
  try {
    await action()
  } finally {
    await page.keyboard.up('Control')
  }
}

async function physical(page: Page, device: Device, button: Button, ctrl = false) {
  const stage = page.getByTestId('stage')
  const click = async () => {
    // Playwright's native mouse supports middle/right. Use pointer events for
    // barrel, back and forward buttons, which it cannot emit through page.mouse.
    if (device === 'mouse' && (button === 1 || button === 2)) {
      const rect = (await stage.boundingBox())!
      await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2, {
        button: button === 1 ? 'middle' : 'right',
      })
      return
    }
    await stage.evaluate(
      (element, { device, button, buttons, ctrl }) => {
        const box = element.getBoundingClientRect()
        const x = box.left + box.width / 2
        const y = box.top + box.height / 2
        const move =
          'onpointerrawupdate' in window || 'onpointerrawupdate' in element
            ? 'pointerrawupdate'
            : 'pointermove'
        const send = (type: string, offset: number) => {
          element.dispatchEvent(
            new PointerEvent(type, {
              pointerId: 57,
              pointerType: device,
              isPrimary: true,
              clientX: x + offset,
              clientY: y,
              ctrlKey: ctrl,
              button: type === move ? -1 : button,
              buttons: type === 'pointerup' ? 0 : buttons,
              pressure: button === 0 && type !== 'pointerup' ? 1 : 0,
              bubbles: true,
              cancelable: true,
            }),
          )
        }
        send('pointerdown', 0)
        // Holding a side button across several reports must still yield one step.
        send(move, 2)
        send(move, 4)
        send(move, 6)
        send('pointerup', 6)
      },
      { device, button, buttons: masks[button], ctrl },
    )
  }
  if (ctrl) await withCtrl(page, click)
  else await click()
}

async function navigationOnly(page: Page) {
  await expect(page.getByTestId('history-entry')).toHaveCount(1)
  await expect(page.getByTestId('action-undo')).toBeDisabled()
  await expect(page.getByTestId('layer-row')).toHaveCount(1)
  await expect(page.locator('.documentName')).not.toContainText('*')
}

async function pickCenter(page: Page, expected: string) {
  const stage = page.getByTestId('stage')
  const box = (await stage.boundingBox())!
  await page.keyboard.down('Alt')
  try {
    await expect(stage).toHaveClass(/\bpick\b/)
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect(page.locator('.pl-paints input[type=color]').first()).toHaveValue(expected)
  } finally {
    await page.keyboard.up('Alt')
  }
  await expect(stage).not.toHaveClass(/\bpick\b/)
}

for (const device of ['pen', 'mouse'] as const) {
  test(`${device}: cada botão navega uma vez, Ctrl gira e a ponta ainda desenha`, async ({
    page,
  }) => {
    for (const [near, far] of [
      [1, 2],
      [4, 3],
    ] as const) {
      await physical(page, device, near)
      await expectView(page, 1.25, 0)
      await physical(page, device, far, true)
      await expectView(page, 1.25, 15)
      await physical(page, device, near, true)
      await expectView(page, 1.25, 0)
      await physical(page, device, far)
      await expectView(page, 1, 0)
    }
    await pickCenter(page, '#ffffff')
    await navigationOnly(page)
    await page.getByRole('button', { name: '#DC4255', exact: true }).click()
    await physical(page, 'pen', 0)
    await expect(page.getByTestId('history-entry')).toHaveCount(2)
    await expect(page.getByTestId('history-entry').nth(1)).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: '#FFFFFF', exact: true }).click()
    await pickCenter(page, '#dc4255')
  })
}

async function keyboardAndWheel(page: Page) {
  await page.keyboard.press('F8')
  await expectView(page, 1.25, 0)
  await page.keyboard.press('Control+F8')
  await expectView(page, 1.25, -15)
  await page.keyboard.press('Control+F7')
  await expectView(page, 1.25, 0)
  await page.keyboard.press('F7')
  await expectView(page, 1, 0)
  const box = (await page.getByTestId('stage').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await withCtrl(page, async () => {
    await page.mouse.wheel(0, -120)
    await expectView(page, 1, -15)
    await page.mouse.wheel(0, 120)
    await expectView(page, 1, 0)
  })
  await navigationOnly(page)
}

test('F7, F8 e Ctrl com a roda alteram apenas a vista', async ({ page }) => {
  await keyboardAndWheel(page)
})

test('a entrada nativa perto da ponta não duplica o clique do meio do driver', async ({ page }) => {
  await page.addInitScript(() => {
    type PenEvent = { event: string; id: number; payload: [boolean, boolean, number, number] }
    const handlers = new Map<number, (event: PenEvent) => void>()
    const listeners = new Set<number>()
    let serial = 0
    Object.assign(window, {
      isTauri: true,
      __TAURI_INTERNALS__: {
        metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main' } },
        transformCallback(callback: (event: PenEvent) => void) {
          handlers.set(++serial, callback)
          return serial
        },
        async invoke(cmd: string, args: { event?: string; handler?: number } = {}) {
          if (cmd === 'plugin:event|listen' && args.handler !== undefined) {
            if (args.event === 'pen-near') listeners.add(args.handler)
            return args.handler
          }
        },
      },
      __TAURI_EVENT_PLUGIN_INTERNALS__: {
        unregisterListener(_name: string, id: number) {
          listeners.delete(id)
          handlers.delete(id)
        },
      },
    })
    window.addEventListener('test-pen-near', (event) => {
      const payload = (event as CustomEvent<PenEvent['payload']>).detail
      for (const id of listeners) handlers.get(id)?.({ event: 'pen-near', id, payload })
    })
  })
  await page.reload()
  await ready(page)
  const press = async (ctrl: boolean, duplicate: boolean) => {
    await page.getByTestId('stage').evaluate(
      (stage, { ctrl, duplicate }) => {
        const box = stage.getBoundingClientRect()
        const clientX = box.left + box.width / 2
        const clientY = box.top + box.height / 2
        function native(down: boolean) {
          window.dispatchEvent(
            new CustomEvent('test-pen-near', {
              detail: [down, ctrl, clientX / window.innerWidth, clientY / window.innerHeight],
            }),
          )
        }
        native(true)
        // Pan/Scroll may synthesize a wheel report as the hovering nib moves.
        stage.dispatchEvent(
          new WheelEvent('wheel', {
            bubbles: true,
            cancelable: true,
            ctrlKey: ctrl,
            clientX,
            clientY,
            deltaY: 120,
          }),
        )
        if (duplicate) {
          // Some drivers deliver both native input and a compatibility mouse
          // click for one physical press. Keep the two sources in the same task.
          for (const type of ['pointerdown', 'pointerup']) {
            stage.dispatchEvent(
              new PointerEvent(type, {
                pointerType: 'mouse',
                pointerId: 1,
                isPrimary: true,
                bubbles: true,
                cancelable: true,
                clientX,
                clientY,
                button: 1,
                buttons: type === 'pointerdown' ? 4 : 0,
                ctrlKey: ctrl,
              }),
            )
          }
        }
        native(false)
      },
      { ctrl, duplicate },
    )
  }
  await press(false, false)
  await expectView(page, 1.25, 0)
  await press(true, false)
  await expectView(page, 1.25, -15)
  await press(false, true)
  await expectView(page, 1.5625, -15)
  await press(true, true)
  await expectView(page, 1.5625, -30)
  await physical(page, 'pen', 2, true)
  await expectView(page, 1.5625, -15)
  await physical(page, 'pen', 2)
  await expectView(page, 1.25, -15)
  await navigationOnly(page)
})

test('o zoom e a rotação mantêm o ponto sob a ponta, inclusive na vista espelhada', async ({
  page,
}) => {
  const stage = page.getByTestId('stage')
  const box = (await stage.boundingBox())!
  const x = Math.round(box.x + box.width * 0.72)
  const y = Math.round(box.y + box.height * 0.3)
  await page.keyboard.press('h')
  await expect(page.locator('.paper')).toHaveAttribute('style', /scale\(-/)
  await page.mouse.click(x, y)
  await expect(page.getByTestId('history-entry')).toHaveCount(2)
  await page.mouse.click(x, y, { button: 'middle' })
  await withCtrl(page, async () => {
    for (let i = 0; i < 4; i++) await page.mouse.click(x, y, { button: 'middle' })
  })
  await expect(page.locator('.quick input[max="180"]')).toHaveValue('-60')
  await expect(page.locator('.quick input[max="3200"]')).toHaveValue('125')
  await page.getByRole('button', { name: '#FFFFFF', exact: true }).click()
  await page.keyboard.down('Alt')
  await page.mouse.click(x, y)
  await page.keyboard.up('Alt')
  await expect(page.locator('.pl-paints input[type=color]').first()).toHaveValue('#1c3640')
  await expect(page.getByTestId('history-entry')).toHaveCount(2)
})

async function shortcuts(page: Page) {
  await page.getByTestId('menu-help').click()
  await page.getByTestId('action-shortcuts').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  return page.getByTestId('invert-pen')
}

test('a inversão persiste após recarregar e afeta somente os botões físicos', async ({ page }) => {
  const invert = await shortcuts(page)
  await expect(invert).not.toBeChecked()
  await invert.check()
  await page.getByTestId('confirm').click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await page.reload()
  await ready(page)
  await expect(await shortcuts(page)).toBeChecked()
  await page.getByTestId('confirm').click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
  for (const device of ['pen', 'mouse'] as const) {
    await physical(page, device, 1)
    await expectView(page, 0.8, 0)
    await physical(page, device, 2)
    await expectView(page, 1, 0)
    await physical(page, device, 4, true)
    await expectView(page, 1, 15)
    await physical(page, device, 3, true)
    await expectView(page, 1, 0)
  }
  await keyboardAndWheel(page)
})
