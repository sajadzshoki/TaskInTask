// Theme is a per-device preference, so it stays in localStorage.
// All application data lives in the server database.

export const THEME_STORAGE_KEY = 'personal-task-manager-theme-v1'

export type Theme = 'light' | 'dark'

export function loadTheme(): Theme | null {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY)
    if (value === 'light' || value === 'dark') return value
  } catch {
    // ignore
  }
  return null
}

export function saveTheme(theme: Theme): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // ignore
  }
}
