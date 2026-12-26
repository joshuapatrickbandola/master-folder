import type { PathLabel } from '../lib/paths'
import Icon, { type IconName } from './Icon'
import styles from './SidebarRow.module.css'

interface SidebarRowProps {
  icon: IconName
  /** Plain text, or a path with its parent folders shown in grey. */
  label: string | PathLabel
  /** True for the page that is open. */
  current?: boolean
  onClick: () => void
}

function SidebarRow({ icon, label, current, onClick }: SidebarRowProps): React.JSX.Element {
  const { parents, name, full } =
    typeof label === 'string' ? { parents: [], name: label, full: undefined } : label

  return (
    <button
      type="button"
      className={styles.row}
      title={full}
      aria-current={current ? 'page' : undefined}
      onClick={onClick}
    >
      <span className={styles.icon}>
        <Icon name={icon} width={icon === 'folder' ? 13 : undefined} />
      </span>
      {parents.length > 0 && (
        <span className={styles.parents}>{parents.map((parent) => `${parent} / `).join('')}</span>
      )}
      <span className={styles.name}>{name}</span>
    </button>
  )
}

export default SidebarRow
