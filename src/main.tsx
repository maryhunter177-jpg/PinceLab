import { createRoot } from 'react-dom/client'
import { appName } from './application/diagnostics'
import i18n from './i18n'
import { App } from './ui/App'
import './ui/theme.css'

document.title = appName + ' · ' + i18n.t('title')
window.addEventListener('keydown', (event) => {
  if (
    event.key === 'F5' ||
    (event.ctrlKey && ['r', 'p', '+', '=', '-', '0'].includes(event.key.toLowerCase()))
  )
    event.preventDefault()
})
window.addEventListener(
  'wheel',
  (event) => {
    if (event.ctrlKey) event.preventDefault()
  },
  { passive: false },
)
createRoot(document.getElementById('root')!).render(<App />)
