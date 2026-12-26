import { useEffect, useRef } from 'react'
import { focusWhenVisible } from '../lib/focusWhenVisible'
import styles from './DocHeader.module.css'
import Icon from './Icon'

interface DocHeaderProps {
  title: string
  subtitle: string
  /** ISO 8601. An empty title falls back to this date. */
  createdAt: string
  /** The folder that holds the document, such as "To do/MATA 2627". */
  folder: string
  /** Puts the cursor in the title when the page opens. */
  hasCursor: boolean
  onEdit: (changes: { title?: string; subtitle?: string }) => void
  /** Asks where to move the document. */
  onMove: () => void
}

/** The title, subtitle and folder button at the top of every document. */
function DocHeader({
  title,
  subtitle,
  createdAt,
  folder,
  hasCursor,
  onEdit,
  onMove
}: DocHeaderProps): React.JSX.Element {
  const titleField = useRef<HTMLTextAreaElement>(null)
  const subtitleField = useRef<HTMLTextAreaElement>(null)
  const date = dateTitle(new Date(createdAt))
  const folderPath = folder.split('/').join(' / ')

  useEffect(() => {
    if (!hasCursor || !titleField.current) return
    // Typing replaces the date.
    titleField.current.select()
    return focusWhenVisible(titleField.current)
  }, [hasCursor])

  return (
    <header className={styles.header}>
      <textarea
        ref={titleField}
        className={styles.title}
        rows={1}
        aria-label="Title"
        placeholder={date}
        spellCheck={false}
        value={title}
        onChange={(event) => onEdit({ title: oneLine(event.target.value) })}
        onBlur={() => title.trim() === '' && onEdit({ title: date })}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return
          event.preventDefault()
          subtitleField.current?.focus()
        }}
      />
      <div className={styles.row}>
        <textarea
          ref={subtitleField}
          className={styles.subtitle}
          rows={1}
          aria-label="Subtitle"
          placeholder="Add a subtitle"
          value={subtitle}
          onChange={(event) => onEdit({ subtitle: oneLine(event.target.value) })}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.preventDefault()
          }}
        />
        <button
          type="button"
          className={styles.folder}
          title={`Move from ${folderPath}`}
          onClick={onMove}
        >
          <Icon name="folder" width={17} />
          <span className={styles.path}>{folderPath}</span>
        </button>
      </div>
    </header>
  )
}

/** Pasted text can hold line breaks, which a title and subtitle cannot. */
function oneLine(text: string): string {
  return text.replace(/\s*[\r\n]+\s*/g, ' ')
}

/** MM-DD-YYYY, the same as the storage code uses for new documents. */
function dateTitle(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${month}-${day}-${date.getFullYear()}`
}

export default DocHeader
