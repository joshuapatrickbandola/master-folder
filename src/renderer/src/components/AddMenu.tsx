import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ShapeKind } from '../../../shared/types'
import type { NewItem } from '../lib/planCanvas'
import styles from './AddMenu.module.css'
import ColorDots from './ColorDots'

interface AddMenuProps {
  /** Where the canvas was clicked, in window coordinates. */
  x: number
  y: number
  /** The color of new shapes. */
  color: string
  onColorChange: (color: string) => void
  onAdd: (item: NewItem) => void
  onClose: () => void
}

// The size with every row open, so the menu does not have to move when one opens.
const WIDTH = 326
const HEIGHT = 94
const EDGE = 8

// The small shapes of the design.
const SHAPES: { shape: ShapeKind; name: string; width: number; height: number; path: string }[] = [
  { shape: 'square', name: 'Square', width: 17, height: 17, path: 'M0 0H17V17H0Z' },
  { shape: 'triangle', name: 'Triangle', width: 20, height: 18, path: 'M9.96 0L19.92 17.25H0Z' },
  {
    shape: 'circle',
    name: 'Circle',
    width: 17,
    height: 17,
    path: 'M8.5 0A8.5 8.5 0 0 1 8.5 17A8.5 8.5 0 0 1 8.5 0Z'
  },
  {
    shape: 'pentagon',
    name: 'Pentagon',
    width: 19,
    height: 18,
    path: 'M9.04 0L18.07 6.56L14.62 17.18H3.45L0 6.56Z'
  },
  {
    shape: 'diamond',
    name: 'Diamond',
    width: 24,
    height: 17,
    path: 'M0 8.21L12.11 0L23.51 8.21L12.11 16.41Z'
  }
]

/** What can be added to a plan, shown where its canvas was clicked. */
function AddMenu({ x, y, color, onColorChange, onAdd, onClose }: AddMenuProps): React.JSX.Element {
  const menu = useRef<HTMLDivElement>(null)
  const [showsShapes, setShowsShapes] = useState(false)
  const [showsColors, setShowsColors] = useState(false)

  // Keyboard focus moves into the menu, then back to where it was.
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
    // Caught on the way in, because the canvas keeps some of these events to itself.
    document.addEventListener('pointerdown', closeOutside, true)
    document.addEventListener('wheel', closeOutside, true)
    window.addEventListener('blur', onClose)
    window.addEventListener('resize', onClose)
    return () => {
      document.removeEventListener('pointerdown', closeOutside, true)
      document.removeEventListener('wheel', closeOutside, true)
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
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const buttons = [...(menu.current?.querySelectorAll('button') ?? [])]
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const next = current === -1 && step === -1 ? buttons.length - 1 : current + step
    buttons[(next + buttons.length) % buttons.length]?.focus()
  }

  function add(item: NewItem): void {
    onClose()
    onAdd(item)
  }

  return (
    <div
      ref={menu}
      role="menu"
      aria-label="Add to the plan"
      tabIndex={-1}
      className={styles.menu}
      style={{
        left: Math.max(EDGE, Math.min(x, window.innerWidth - WIDTH - EDGE)),
        top: Math.max(EDGE, Math.min(y, window.innerHeight - HEIGHT - EDGE))
      }}
      onKeyDown={handleKey}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div className={styles.row}>
        <button
          type="button"
          role="menuitem"
          aria-expanded={showsShapes}
          className={styles.button}
          onClick={() => {
            setShowsShapes(!showsShapes)
            setShowsColors(false)
          }}
        >
          Shapes
        </button>
        <button
          type="button"
          role="menuitem"
          className={styles.button}
          onClick={() => add({ kind: 'notepad' })}
        >
          Notepad
        </button>
        <button
          type="button"
          role="menuitem"
          className={styles.button}
          onClick={() => add({ kind: 'text' })}
        >
          Text
        </button>
        <button
          type="button"
          role="menuitem"
          className={styles.button}
          onClick={() => add({ kind: 'comment' })}
        >
          Comment
        </button>
      </div>

      {showsShapes && (
        <div className={`${styles.row} ${styles.shapes}`}>
          {SHAPES.map(({ shape, name, width, height, path }) => (
            <button
              key={shape}
              type="button"
              role="menuitem"
              aria-label={name}
              title={name}
              className={styles.shape}
              onClick={() => add({ kind: 'shape', shape, color })}
            >
              <svg width={width} height={height} fill="var(--bblack-2)">
                <path d={path} />
              </svg>
            </button>
          ))}
          <button
            type="button"
            role="menuitem"
            aria-label="Color"
            title="Color"
            aria-expanded={showsColors}
            className={styles.shape}
            onClick={() => setShowsColors(!showsColors)}
          >
            <span className={styles.dot} />
          </button>
        </div>
      )}

      {showsColors && (
        <div className={styles.colors}>
          <ColorDots color={color} onChange={onColorChange} />
        </div>
      )}
    </div>
  )
}

export default AddMenu
