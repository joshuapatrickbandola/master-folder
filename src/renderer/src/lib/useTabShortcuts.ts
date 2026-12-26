// Ctrl+W and Ctrl+Tab for the document tabs, as in a browser.
import { useEffect } from 'react'

interface TabShortcuts {
  /** Closes the tab in front, if there is one. */
  onClose: () => void
  /** Goes one tab to the right for 1, or to the left for -1. */
  onMove: (step: 1 | -1) => void
}

/** Use it once, for the whole app. */
export function useTabShortcuts({ onClose, onMove }: TabShortcuts): void {
  // Runs after every render, so the shortcuts always use the tabs on screen.
  useEffect(() => {
    function handleKey(event: KeyboardEvent): void {
      if (!event.ctrlKey || event.altKey || event.metaKey) return
      const isClose = event.key.toLowerCase() === 'w' && !event.shiftKey
      if (!isClose && event.key !== 'Tab') return

      event.preventDefault()
      event.stopPropagation()
      // The page behind a dialog must stay as it is.
      if (document.querySelector('dialog[open]')) return
      if (!isClose) onMove(event.shiftKey ? -1 : 1)
      // Holding the keys down must not close every tab.
      else if (!event.repeat) onClose()
    }

    // Before the page, so a text field cannot use the keys first.
    window.addEventListener('keydown', handleKey, true)
    return () => window.removeEventListener('keydown', handleKey, true)
  })
}
