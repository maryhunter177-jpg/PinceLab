import { expect, it } from 'vitest'
import pt from '../../src/i18n/locales/pt-BR/studio.json'
import en from '../../src/i18n/locales/en/studio.json'
import es from '../../src/i18n/locales/es/studio.json'
import common from '../../src/i18n/locales/pt-BR/common.json'
import english from '../../src/i18n/locales/en/common.json'
import spanish from '../../src/i18n/locales/es/common.json'
for (const [name, ref, translations] of [
  ['studio', pt, [en, es]],
  ['diagnostics', common, [english, spanish]],
] as const) {
  it('keeps labels and placeholders aligned for ' + name, () => {
    for (const other of translations) {
      expect(Object.keys(other).sort()).toEqual(Object.keys(ref).sort())
      for (const [key, value] of Object.entries(ref)) {
        const actual = (other as Record<string, string>)[key]
        expect(actual.trim()).not.toBe('')
        expect(actual.match(/{{.*?}}/g)?.sort()).toEqual(value.match(/{{.*?}}/g)?.sort())
      }
    }
  })
}
