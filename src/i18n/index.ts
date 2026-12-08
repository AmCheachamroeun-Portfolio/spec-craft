import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { useSettings } from '@/stores/settings'
import en from './locales/en.json'
import km from './locales/km.json'

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, km: { translation: km } },
  lng: useSettings.getState().language,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false,
})

export function applyLanguage(language: 'en' | 'km'): void {
  if (i18n.language !== language) void i18n.changeLanguage(language)
  document.documentElement.lang = language
}

export default i18n
