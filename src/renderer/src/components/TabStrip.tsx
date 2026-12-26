import { useEffect, useRef } from 'react'
import type { DocSummary } from '../../../shared/types'
import { pinnedDocLabel } from '../lib/paths'
import Icon from './Icon'
import styles from './TabStrip.module.css'

interface TabStripProps {
  /** The open documents, from left to right. */
  docs: DocSummary[]
  /** The id of the document in front, or null on Home and folder pages. */
  active: string | null
  onSelect: (id: string) => void
  onClose: (id: string) => void
  /** The page below the tabs. */
  children: React.ReactNode
}

/** The tabs of the open documents, with the page below them. */
function TabStrip({ docs, active, onSelect, onClose, children }: TabStripProps): React.JSX.Element {
  const activeTab = useRef<HTMLDivElement>(null)

  // Shows the whole tab when it opens or comes to the front outside the visible part.
  useEffect(() => {
    activeTab.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active])

  return (
    <div className={styles.frame}>
      <nav
        className={styles.strip}
        aria-label="Open documents"
        // A mouse wheel scrolls up and down, so it is turned sideways here.
        onWheel={(event) => {
          event.currentTarget.scrollLeft += event.deltaY
        }}
      >
        {docs.map(({ id, path, title }) => {
          const { full } = pinnedDocLabel(path, title)
          const isActive = id === active
          return (
            <div
              key={id}
              ref={isActive ? activeTab : undefined}
              className={`${styles.tab} ${isActive ? styles.active : ''}`}
            >
              {isActive && (
                <button
                  type="button"
                  className={styles.close}
                  aria-label={`Close ${full}`}
                  onClick={() => onClose(id)}
                >
                  <Icon name="close" />
                </button>
              )}
              <button
                type="button"
                className={styles.label}
                title={full}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelect(id)}
              >
                {full}
              </button>
            </div>
          )
        })}
      </nav>
      {/* The key makes each document start at the top instead of where the last one was. */}
      <div key={active} className={styles.surface}>
        {children}
      </div>
    </div>
  )
}

export default TabStrip
