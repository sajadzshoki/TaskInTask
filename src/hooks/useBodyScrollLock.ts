import { useEffect } from 'react'

/** Prevents the page behind a modal from scrolling (especially useful on iOS). */
export function useBodyScrollLock(locked = true): void {
  useEffect(() => {
    if (!locked) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [locked])
}
