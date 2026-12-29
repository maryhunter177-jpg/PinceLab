import { createRoot } from 'react-dom/client'
import './i18n'
import { Studio } from './ui/Studio'
import './ui/theme.css'
import './ui/studio.css'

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
createRoot(document.getElementById('root')!).render(<Studio />)
