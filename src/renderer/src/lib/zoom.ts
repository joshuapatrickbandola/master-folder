// The size of everything in the app, chosen in Settings or with Ctrl and +, - or 0.
import { useEffect } from 'react'

/** From the smallest to the biggest. 1 is the size in the design. */
const SIZES = [0.8, 0.9, 1, 1.1, 1.25, 1.5]

/** One size bigger for 1, or smaller for -1. Null if there is none. */
export function nextZoom(zoom: number, step: 1 | -1): number | null {
  const sizes = step === 1 ? SIZES : [...SIZES].reverse()
  return sizes.find((size) => (size - zoom) * step > 0) ?? null
}

/** The size that keys ask for, or null if they are not for this or there is no such size. */
export function zoomForKey(key: string, zoom: number): number | null {
  if (key === '0') return 1
  // The + is on the same key as =, and works with and without Shift.
  if (key === '+' || key === '=') return nextZoom(zoom, 1)
  return key === '-' ? nextZoom(zoom, -1) : null
}

/** Use it once, for the whole app. */
export function useZoomShortcuts(zoom: number, onChange: (zoom: number) => void): void {
  // Runs after every render, so the shortcuts always start from the size on screen.
  useEffect(() => {
    function handleKey(event: KeyboardEvent): void {
      if (!event.ctrlKey || event.altKey || event.metaKey) return
      const next = zoomForKey(event.key, zoom)
      if (next === null) return
      event.preventDefault()
      event.stopPropagation()
      if (next !== zoom) onChange(next)
    }

    // Before the page, so a text field cannot use the keys first.
    window.addEventListener('keydown', handleKey, true)
    return () => window.removeEventListener('keydown', handleKey, true)
  })
}
