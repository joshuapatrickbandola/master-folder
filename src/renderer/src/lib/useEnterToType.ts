// Lets Enter do the same as a double-click on an item of a plan.
import { useEffect } from 'react'
import { useReactFlow } from '@xyflow/react'
import { isBusy } from './keys'

/** Starts typing in the item that has keyboard focus, or in the only selected one. */
export function useEnterToType(id: string, startTyping: () => void): void {
  const { getNodes } = useReactFlow()

  // Runs after every render, so it always calls the latest function.
  useEffect(() => {
    function handleKey(event: KeyboardEvent): void {
      if (event.key !== 'Enter' || event.repeat || isBusy()) return
      const focused = document.activeElement
      if (focused === document.body) {
        const selected = getNodes().filter((node) => node.selected)
        if (selected.length !== 1 || selected[0].id !== id) return
      } else if (!focused?.matches('.react-flow__node') || focused.getAttribute('data-id') !== id) {
        return
      }
      // Otherwise the new text field would also get the Enter.
      event.preventDefault()
      startTyping()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  })
}
