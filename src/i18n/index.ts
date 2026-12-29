import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import pt from './locales/pt-BR/common.json'
import en from './locales/en/common.json'
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common'
    resources: { common: typeof pt }
  }
}
void i18n.use(initReactI18next).init({
  lng: 'pt-BR',
  fallbackLng: 'pt-BR',
  defaultNS: 'common',
  resources: { 'pt-BR': { common: pt }, en: { common: en } },
  interpolation: { escapeValue: false },
})
export default i18n
