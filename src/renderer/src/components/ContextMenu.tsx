import { useEffect, useLayoutEffect, useRef } from 'react'
import type { ColorChoice } from '../lib/colors'
import ColorDots from './ColorDots'
import styles from './ContextMenu.module.css'

export type MenuEntry =
  | { label: string; onSelect: () => void }
  | { colors: ColorChoice[]; color: string | null; onChange: (color: string | null) => void }
  | 'divider'

interface ContextMenuProps {
  /** Where the pointer was, in window coordinates. */
  x: number
  y: number
  entries: MenuEntry[]
  onClose: () => void
}

const EDGE = 8

function ContextMenu({ x, y, entries, onClose }: ContextMenuProps): React.JSX.Element {
  const menu = useRef<HTMLDivElement>(null)

  // Opens at the pointer, or as close as it can while staying inside the window.
  useLayoutEffect(() => {
    const element = menu.current
    if (!element) return
    const { width, height } = element.getBoundingClientRect()
    element.style.left = `${Math.max(EDGE, Math.min(x, window.innerWidth - width - EDGE))}px`
    element.style.top = `${Math.max(EDGE, Math.min(y, window.innerHeight - height - EDGE))}px`
  }, [x, y, entries])

  // Keyboard focus moves into the menu, then back to where it was. A layout effect gives
  // it back before a dialog opened from the menu takes over.
  useLayoutEffect(() => {
    const before = document.activeElement
    menu.current?.focus()
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus()
    }
  }, [])

  useEffect(() => {
    function closeOutside(event: Event): void {
      if (!menu.current?.contains(event.target as Node)) onClose()
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('scroll', closeOutside, true)
    window.addEventListener('blur', onClose)
    window.addEventListener('resize', onClose)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('scroll', closeOutside, true)
      window.removeEventListener('blur', onClose)
      window.removeEventListener('resize', onClose)
    }
  }, [onClose])

  function handleKey(event: React.KeyboardEvent): void {
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault()
      onClose()
      return
    }
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const items = [...(menu.current?.querySelectorAll('button') ?? [])]
    const current = items.indexOf(document.activeElement as HTMLButtonElement)
    const next = current === -1 && step === -1 ? items.length - 1 : current + step
    items[(next + items.length) % items.length]?.focus()
  }

  return (
    <div
      ref={menu}
      role="menu"
      tabIndex={-1}
      className={styles.menu}
      onKeyDown={handleKey}
      onContextMenu={(event) => event.preventDefault()}
    >
      {entries.map((entry, index) =>
        entry === 'divider' ? (
          <div key={index} role="separator" className={styles.divider} />
        ) : 'colors' in entry ? (
          <ColorDots
            key={index}
            label="Folder color"
            choices={entry.colors}
            color={entry.color}
            onChange={(color) => {
              onClose()
              entry.onChange(color)
            }}
            isPlain
          />
        ) : (
          <button
            key={index}
            type="button"
            role="menuitem"
            className={styles.item}
            onClick={() => {
              onClose()
              entry.onSelect()
            }}
          >
            {entry.label}
          </button>
        )
      )}
    </div>
  )
}

export default ContextMenu
