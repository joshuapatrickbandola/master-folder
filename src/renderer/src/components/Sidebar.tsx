import {
  ROOT_FOLDERS,
  type AppState,
  type DocSummary,
  type DocType,
  type FolderNode,
  type Pin
} from '../../../shared/types'
import { docLabel, pinnedDocLabel, pinnedFolderLabel } from '../lib/paths'
import type { Item } from '../lib/items'
import { docsOfType, findFolder, pinnedItems } from '../lib/tree'
import Icon, { type IconName } from './Icon'
import styles from './Sidebar.module.css'
import SidebarRow from './SidebarRow'
import SidebarSection from './SidebarSection'

const ACTIONS: { type: DocType; label: string }[] = [
  { type: 'todo', label: 'Write a to do' },
  { type: 'journal', label: 'Journal your day' },
  { type: 'lecture', label: 'Type a lecture note' },
  { type: 'plan', label: 'Plan something' }
]

const ICONS: Record<DocType, IconName> = {
  todo: 'todo-small',
  journal: 'journal-small',
  lecture: 'lecture-small',
  plan: 'plan-small'
}

interface SidebarProps {
  tree: FolderNode[]
  pins: Pin[]
  /** The path of the open document or folder, or null on Home. */
  currentPath: string | null
  /** Hides the journals, and shows a row to unlock them instead. */
  journalsLocked: boolean
  collapsed: boolean
  theme: AppState['theme']
  onToggle: () => void
  onThemeChange: (theme: AppState['theme']) => void
  onOpenInfo: () => void
  onOpenSettings: () => void
  onOpenHome: () => void
  onCreate: (type: DocType) => void
  onOpenFolder: (path: string) => void
  onOpenDoc: (doc: DocSummary) => void
  onUnlockJournals: () => void
  /** A right-click on a file or folder. */
  onMenu: (place: { x: number; y: number }, item: Item) => void
}

function Sidebar({
  tree,
  pins,
  currentPath,
  journalsLocked,
  collapsed,
  theme,
  onToggle,
  onThemeChange,
  onOpenInfo,
  onOpenSettings,
  onOpenHome,
  onCreate,
  onOpenFolder,
  onOpenDoc,
  onUnlockJournals,
  onMenu
}: SidebarProps): React.JSX.Element {
  const otherTheme = theme === 'dark' ? 'light' : 'dark'
  const themeLabel = theme === 'dark' ? 'Light mode' : 'Dark mode'

  if (collapsed) {
    return (
      <button
        type="button"
        className={`${styles.iconButton} ${styles.reopen}`}
        aria-label="Show sidebar"
        title="Show sidebar"
        onClick={onToggle}
      >
        <Icon name="sidebar-toggle" />
      </button>
    )
  }

  return (
    <nav className={styles.sidebar} aria-label="Sidebar">
      <header className={styles.header}>
        <button type="button" className={styles.home} title="Home" onClick={onOpenHome}>
          <Icon name="folder" width={27} />
          <span>
            <span className={styles.appName}>Master Folder</span>
            <span className={styles.credit}>made by hoxxvii</span>
          </span>
        </button>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Hide sidebar"
          title="Hide sidebar"
          onClick={onToggle}
        >
          <Icon name="sidebar-toggle" />
        </button>
      </header>

      <div className={styles.sections}>
        <SidebarSection title="Actions">
          {ACTIONS.map(({ type, label }) => (
            <SidebarRow
              key={type}
              icon={ICONS[type]}
              label={label}
              onClick={() => onCreate(type)}
            />
          ))}
        </SidebarSection>

        <SidebarSection title="Folders">
          {Object.values(ROOT_FOLDERS).map((name) => (
            <SidebarRow
              key={name}
              icon={{ folder: name }}
              label={name}
              current={currentPath === name}
              onClick={() => onOpenFolder(name)}
              onMenu={(place) => {
                const folder = findFolder(tree, name)
                if (folder) onMenu(place, { kind: 'folder', folder })
              }}
            />
          ))}
        </SidebarSection>

        <SidebarSection title="Pinned">
          {pinnedItems(tree, pins).map((item) =>
            item.kind === 'doc' ? (
              <SidebarRow
                key={item.doc.id}
                icon={ICONS[item.doc.type]}
                label={pinnedDocLabel(item.doc.path, item.doc.title)}
                onClick={() => onOpenDoc(item.doc)}
                onMenu={(place) => onMenu(place, item)}
              />
            ) : (
              <SidebarRow
                key={item.folder.path}
                icon={{ folder: item.folder.path }}
                label={pinnedFolderLabel(item.folder.path)}
                current={currentPath === item.folder.path}
                onClick={() => onOpenFolder(item.folder.path)}
                onMenu={(place) => onMenu(place, item)}
              />
            )
          )}
        </SidebarSection>

        {(Object.keys(ROOT_FOLDERS) as DocType[]).map((type) => (
          <SidebarSection key={type} title={ROOT_FOLDERS[type]} limit={type === 'todo' ? 4 : 3}>
            {type === 'journal' && journalsLocked && (
              <SidebarRow icon={ICONS.journal} label="Unlock journals" onClick={onUnlockJournals} />
            )}
            {docsOfType(tree, type).map((doc) => (
              <SidebarRow
                key={doc.id}
                icon={ICONS[type]}
                label={docLabel(doc.path, doc.title)}
                current={currentPath === doc.path}
                onClick={() => onOpenDoc(doc)}
                onMenu={(place) => onMenu(place, { kind: 'doc', doc })}
              />
            ))}
          </SidebarSection>
        ))}
      </div>

      <footer className={styles.footer}>
        <button
          type="button"
          className={styles.iconButton}
          aria-label={themeLabel}
          title={themeLabel}
          onClick={() => onThemeChange(otherTheme)}
        >
          <Icon name="dark-mode" />
        </button>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Info"
          title="Info"
          onClick={onOpenInfo}
        >
          <Icon name="info" />
        </button>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Settings"
          title="Settings"
          onClick={onOpenSettings}
        >
          <Icon name="settings" />
        </button>
      </footer>
    </nav>
  )
}

export default Sidebar
