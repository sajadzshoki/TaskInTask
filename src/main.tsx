import '@fontsource/vazirmatn/400.css'
import '@fontsource/vazirmatn/500.css'
import '@fontsource/vazirmatn/600.css'
import '@fontsource/vazirmatn/700.css'
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { MarketingApp } from './MarketingApp'
import { SessionGate } from './components/SessionGate'
import { MarketingSessionGate } from './components/MarketingSessionGate'
import { getAppArea, type AppArea } from './routing'
import './styles.css'

function Root() {
  const [area, setArea] = useState<AppArea>(() => getAppArea())

  useEffect(() => {
    const onHashChange = () => setArea(getAppArea())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  if (area === 'marketing') {
    return (
      <MarketingSessionGate>
        <MarketingApp />
      </MarketingSessionGate>
    )
  }

  return (
    <SessionGate>
      <App />
    </SessionGate>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
