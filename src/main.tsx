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
import { AppFooter } from './components/AppFooter'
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

  const page =
    area === 'marketing' ? (
      <MarketingApp />
    ) : area === 'projects' ? (
      <ProjectsApp />
    ) : area === 'today' ? (
      <TodayApp />
    ) : area === 'files' ? (
      <FilesApp />
    ) : (
      <App />
    )

  return (
    <>
      {page}
      <AppFooter />
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SessionGate>
      <AppShell />
    </SessionGate>
  </StrictMode>,
)
