import '@fontsource/vazirmatn/400.css'
import '@fontsource/vazirmatn/500.css'
import '@fontsource/vazirmatn/600.css'
import '@fontsource/vazirmatn/700.css'
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { FilesApp } from './FilesApp'
import { MarketingApp } from './MarketingApp'
import { ProjectsApp } from './ProjectsApp'
import { TodayApp } from './TodayApp'
import { SessionGate } from './components/SessionGate'
import { getAppArea, type AppArea } from './routing'
import './styles.css'

function AppShell() {
  const [area, setArea] = useState<AppArea>(() => getAppArea())

  useEffect(() => {
    const onHashChange = () => setArea(getAppArea())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  if (area === 'marketing') return <MarketingApp />
  if (area === 'projects') return <ProjectsApp />
  if (area === 'today') return <TodayApp />
  if (area === 'files') return <FilesApp />
  return <App />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SessionGate>
      <AppShell />
    </SessionGate>
  </StrictMode>,
)
