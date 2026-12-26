import { useEffect, useRef } from 'react'
import { DEFAULT_TITLE } from '../../../shared/types'
import { focusWhenVisible } from '../lib/focusWhenVisible'
import styles from './DocHeader.module.css'
import FolderIcon from './FolderIcon'

interface DocHeaderProps {
  title: string
  subtitle: string
  /** The folder that holds the document, such as "To do/MATA 2627". */
  folder: string
  /** Something is written below, so an empty subtitle stops asking for one. */
  hasBody: boolean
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
  folder,
  hasBody,
  hasCursor,
  onEdit,
  onMove
}: DocHeaderProps): React.JSX.Element {
  const titleField = useRef<HTMLTextAreaElement>(null)
  const subtitleField = useRef<HTMLTextAreaElement>(null)
  const folderPath = folder.split('/').join(' / ')

  useEffect(() => {
    if (!hasCursor || !titleField.current) return
    // Typing replaces the default title.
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
        placeholder={DEFAULT_TITLE}
        spellCheck={false}
        value={title}
        onChange={(event) => onEdit({ title: oneLine(event.target.value) })}
        onBlur={() => title.trim() === '' && onEdit({ title: DEFAULT_TITLE })}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return
          event.preventDefault()
          subtitleField.current?.focus()
        }}
      />
      <div className={styles.row}>
        <textarea
          ref={subtitleField}
          className={hasBody ? `${styles.subtitle} ${styles.quiet}` : styles.subtitle}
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
          <FolderIcon path={folder} width={17} />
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

export default DocHeader
