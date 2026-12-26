import { useEffect, useState } from 'react'
import { useEditorState, type Editor } from '@tiptap/react'
import { HIGHLIGHT_COLORS } from '../lib/colors'
import { DEFAULT_TEXT_SIZE, TEXT_SIZES } from '../lib/editorExtensions'
import Icon from './Icon'
import styles from './TextToolbar.module.css'

interface TextToolbarProps {
  editor: Editor
  /** The size of text that has no size of its own. */
  usualSize?: number
}

type Menu = 'size' | 'colour'

// Enough for the highlight colors, which is the taller menu.
const MENU_SPACE = 195

/** The buttons for formatting selected text. The editor decides where it appears. */
function TextToolbar({
  editor,
  usualSize = DEFAULT_TEXT_SIZE
}: TextToolbarProps): React.JSX.Element {
  const [menu, setMenu] = useState<Menu | null>(null)
  /** Near the bottom of the window, menus open above the toolbar instead of below it. */
  const [opensUp, setOpensUp] = useState(false)
  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive('bold'),
      italic: editor.isActive('italic'),
      underline: editor.isActive('underline'),
      list: editor.isActive('bulletList'),
      highlight: editor.isActive('highlight'),
      highlightColor: (editor.getAttributes('highlight').color ?? null) as string | null,
      size: parseInt(editor.getAttributes('textStyle').fontSize) || usualSize
    })
  })

  // A menu left open would still be there for the next selection.
  useEffect(() => {
    const close = (): void => setMenu(null)
    editor.on('selectionUpdate', close)
    editor.on('blur', close)
    return () => {
      editor.off('selectionUpdate', close)
      editor.off('blur', close)
    }
  }, [editor])

  // The keyboard stays in the text, so Escape is caught for the whole page.
  useEffect(() => {
    if (!menu) return
    function closeOnEscape(event: KeyboardEvent): void {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setMenu(null)
    }
    document.addEventListener('keydown', closeOnEscape, true)
    return () => document.removeEventListener('keydown', closeOnEscape, true)
  }, [menu])

  function toggleMenu(name: Menu, button: HTMLElement): void {
    setMenu(menu === name ? null : name)
    setOpensUp(button.getBoundingClientRect().bottom + MENU_SPACE > window.innerHeight)
  }

  function setSize(size: number): void {
    const change = editor.chain().focus()
    if (size === usualSize) change.unsetFontSize().run()
    else change.setFontSize(`${size}px`).run()
    setMenu(null)
  }

  function setHighlight(color: string | null): void {
    // Removed first, because the usual yellow would keep the color that was there.
    const change = editor.chain().focus().unsetHighlight()
    if (color) change.setHighlight({ color }).run()
    else change.setHighlight().run()
    setMenu(null)
  }

  function removeHighlight(): void {
    editor.chain().focus().unsetHighlight().run()
    setMenu(null)
  }

  const menuPosition = opensUp ? { top: 'auto', bottom: 'calc(100% + 8px)' } : undefined

  return (
    <div
      role="toolbar"
      aria-label="Text formatting"
      className={styles.toolbar}
      // Keeps the text selected while the toolbar is used.
      onMouseDown={(event) => event.preventDefault()}
    >
      <button
        type="button"
        className={`${styles.button} ${styles.bold}`}
        aria-label="Bold"
        title="Bold (Ctrl+B)"
        aria-pressed={active.bold}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        B
      </button>
      <button
        type="button"
        className={`${styles.button} ${styles.italic}`}
        aria-label="Italic"
        title="Italic (Ctrl+I)"
        aria-pressed={active.italic}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        I
      </button>
      <button
        type="button"
        className={`${styles.button} ${styles.underline}`}
        aria-label="Underline"
        title="Underline (Ctrl+U)"
        aria-pressed={active.underline}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
      >
        U
      </button>
      <button
        type="button"
        className={styles.button}
        aria-label="Bullet list"
        title="Bullet list"
        aria-pressed={active.list}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <Icon name="bullet-list" />
      </button>

      <div className={styles.group}>
        <button
          type="button"
          className={`${styles.button} ${styles.size}`}
          aria-label={`Text size: ${active.size}px`}
          title="Text size"
          aria-haspopup="menu"
          aria-expanded={menu === 'size'}
          onClick={(event) => toggleMenu('size', event.currentTarget)}
        >
          {active.size}px
        </button>
        {menu === 'size' && (
          <div role="menu" aria-label="Text size" className={styles.menu} style={menuPosition}>
            {TEXT_SIZES.map((size) => (
              <button
                key={size}
                type="button"
                role="menuitemradio"
                aria-checked={size === active.size}
                className={styles.option}
                onClick={() => setSize(size)}
              >
                {size}px
              </button>
            ))}
          </div>
        )}
      </div>

      <div className={styles.group}>
        <button
          type="button"
          className={styles.button}
          aria-label="Highlight"
          title="Highlight"
          aria-haspopup="menu"
          aria-expanded={menu === 'colour'}
          onClick={(event) => toggleMenu('colour', event.currentTarget)}
        >
          <span className={styles.dot} style={{ background: active.highlightColor ?? undefined }} />
        </button>
        {menu === 'colour' && (
          <div role="menu" aria-label="Highlight" className={styles.menu} style={menuPosition}>
            {HIGHLIGHT_COLORS.map(({ value, name }) => (
              <button
                key={name}
                type="button"
                role="menuitemradio"
                aria-checked={active.highlight && active.highlightColor === value}
                className={styles.option}
                onClick={() => setHighlight(value)}
              >
                <span className={styles.dot} style={{ background: value ?? undefined }} />
                {name}
              </button>
            ))}
            <button
              type="button"
              role="menuitemradio"
              aria-checked={!active.highlight}
              className={styles.option}
              onClick={removeHighlight}
            >
              <span className={`${styles.dot} ${styles.none}`} />
              None
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export default TextToolbar
