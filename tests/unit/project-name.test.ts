import { expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import { projectStem, validProjectName } from '../../src/application/projectName'
import { openProject, saveFile } from '../../src/platform/files'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(), isTauri: () => true }))

it('keeps accents and internal periods and removes only the project suffix', () => {
  expect(projectStem('Ilustração.v2.PINCELAB')).toBe('Ilustração.v2')
  expect(projectStem('Flor.png')).toBe('Flor.png')
  expect(validProjectName('Ilustração.v2')).toBe(true)
  expect(validProjectName('a'.repeat(246))).toBe(true)
  for (const invalid of [
    '',
    '../img',
    'a\\b',
    'X:',
    'NUL',
    'com1.ps',
    'no?',
    'ab.',
    'a'.repeat(247),
  ])
    expect(validProjectName(invalid)).toBe(false)
})

it('reads the native filename separately from the file and handles cancellation', async () => {
  const call = vi.mocked(invoke)
  call.mockResolvedValueOnce(new TextEncoder().encode('Meu esboço.pincelab\0{"a":1}').buffer)
  await expect(openProject()).resolves.toEqual({ name: 'Meu esboço.pincelab', text: '{"a":1}' })
  call.mockResolvedValueOnce(new ArrayBuffer(0))
  await expect(openProject()).resolves.toBeNull()
  call.mockResolvedValueOnce(new Uint8Array([97, 98]).buffer)
  await expect(openProject()).rejects.toThrow('FILE_INVALID')
})

it('uses the final Windows filename instead of the suggestion only after saving', async () => {
  const call = vi.mocked(invoke)
  const data = new TextEncoder().encode('{}')
  call.mockResolvedValueOnce('Nome escolhido.pincelab')
  await expect(saveFile('Versão 1.pincelab', data)).resolves.toBe('Nome escolhido.pincelab')
  expect(call).toHaveBeenLastCalledWith('save_file', data, {
    headers: { 'x-filename': encodeURIComponent('Versão 1.pincelab') },
  })
  call.mockResolvedValueOnce(null)
  await expect(saveFile('Versão 1.pincelab', data)).resolves.toBeNull()
})
