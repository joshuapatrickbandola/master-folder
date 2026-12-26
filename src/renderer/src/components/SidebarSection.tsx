import { Children, useState } from 'react'
import Icon from './Icon'
import styles from './SidebarSection.module.css'

interface SidebarSectionProps {
  title: string
  /** How many rows to show before "more". Shows every row if left out. */
  limit?: number
  /** The rows. A section without rows is hidden. */
  children: React.ReactNode
}

function SidebarSection({
  title,
  limit = Infinity,
  children
}: SidebarSectionProps): React.JSX.Element | null {
  const [expanded, setExpanded] = useState(false)
  const rows = Children.toArray(children)
  if (rows.length === 0) return null

  return (
    <section className={styles.section} aria-label={title}>
      <h2 className={styles.title}>{title}</h2>
      {expanded ? rows : rows.slice(0, limit)}
      {rows.length > limit && (
        <button
          type="button"
          className={styles.more}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? 'less' : 'more'}
          <span className={styles.arrow}>
            <Icon name="chevron-down" />
          </span>
        </button>
      )}
    </section>
  )
}

export default SidebarSection
