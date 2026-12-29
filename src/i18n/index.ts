import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import pt from './locales/pt-BR/common.json'
import en from './locales/en/common.json'
import es from './locales/es/common.json'
import ptStudio from './locales/pt-BR/studio.json'
import enStudio from './locales/en/studio.json'
import esStudio from './locales/es/studio.json'
export type Label = keyof typeof ptStudio
const language = localStorage.getItem('pincelab.language') ?? 'pt-BR'
document.documentElement.lang = language
document.documentElement.dataset.theme =
  localStorage.getItem('pincelab.theme') === 'dark' ? 'dark' : 'light'
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common'
    resources: { common: typeof pt; studio: typeof ptStudio }
  }
}
void i18n.use(initReactI18next).init({
  lng: language,
  fallbackLng: 'pt-BR',
  defaultNS: 'common',
  resources: {
    'pt-BR': { common: pt, studio: ptStudio },
    'en-US': { common: en, studio: enStudio },
    es: { common: es, studio: esStudio },
  },
  interpolation: { escapeValue: false },
})
i18n.on('languageChanged', (lng) => {
  localStorage.setItem('pincelab.language', lng)
  document.documentElement.lang = lng
})
export default i18n
