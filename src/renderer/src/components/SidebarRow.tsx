import type { PathLabel } from '../lib/paths'
import FolderIcon from './FolderIcon'
import Icon, { type IconName } from './Icon'
import styles from './SidebarRow.module.css'

interface SidebarRowProps {
  /** A folder's own path, for the icon in its color. */
  icon: IconName | { folder: string }
  /** Plain text, or a path with its parent folders shown in grey. */
  label: string | PathLabel
  /** True for the page that is open. */
  current?: boolean
  onClick: () => void
  /** A right-click, or the menu key, on a row that has a menu. */
  onMenu?: (place: { x: number; y: number }) => void
}

function SidebarRow({ icon, label, current, onClick, onMenu }: SidebarRowProps): React.JSX.Element {
  const { parents, name, full } =
    typeof label === 'string' ? { parents: [], name: label, full: undefined } : label

  return (
    <button
      type="button"
      className={styles.row}
      title={full}
      aria-current={current ? 'page' : undefined}
      data-has-menu={onMenu ? '' : undefined}
      onClick={onClick}
      onContextMenu={(event) => {
        if (!onMenu) return
        event.preventDefault()
        onMenu({ x: event.clientX, y: event.clientY })
      }}
    >
      <span className={styles.icon}>
        {typeof icon === 'string' ? (
          <Icon name={icon} />
        ) : (
          <FolderIcon path={icon.folder} width={13} />
        )}
      </span>
      {parents.length > 0 && (
        <span className={styles.parents}>{parents.map((parent) => `${parent} / `).join('')}</span>
      )}
      <span className={styles.name}>{name}</span>
    </button>
  )
}

export default SidebarRow
