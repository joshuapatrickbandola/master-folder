import { useState } from 'react'
import { ROOT_FOLDERS, type DocType, type FolderNode } from '../../../shared/types'
import { itemName, itemPath, type Item } from '../lib/items'
import styles from './FolderPage.module.css'
import Icon from './Icon'

// What the hint calls a document in each root folder.
const DOC_NAMES: Record<DocType, string> = {
  todo: 'task',
  journal: 'journal entry',
  lecture: 'lecture note',
  plan: 'plan'
}

interface FolderPageProps {
  /** The four root folders. */
  tree: FolderNode[]
  /** The open folder, or null for the page that shows the root folders. */
  folder: FolderNode | null
  /** Opens a folder, or the page with the root folders for null. */
  onOpenFolder: (path: string | null) => void
  onOpen: (item: Item) => void
  /** A right-click on an item, or on empty space for null. */
  onMenu: (event: React.MouseEvent, item: Item | null) => void
}

function FolderPage({
  tree,
  folder,
  onOpenFolder,
  onOpen,
  onMenu
}: FolderPageProps): React.JSX.Element {
  const [selected, setSelected] = useState<string | null>(null)

  const parts = folder ? folder.path.split('/') : []
  const type = (Object.keys(ROOT_FOLDERS) as DocType[]).find(
    (key) => ROOT_FOLDERS[key] === parts[0]
  )
  const folders = folder?.folders ?? [...tree].sort((a, b) => a.name.localeCompare(b.name))
  const items: Item[] = [
    ...(folder?.docs ?? []).map((doc): Item => ({ kind: 'doc', doc })),
    ...folders.map((folder): Item => ({ kind: 'folder', folder }))
  ]

  function openMenu(event: React.MouseEvent, item: Item | null): void {
    event.preventDefault()
    event.stopPropagation()
    setSelected(item && itemPath(item))
    onMenu(event, item)
  }

  return (
    <div
      className={styles.page}
      onClick={() => setSelected(null)}
      onContextMenu={(event) => openMenu(event, null)}
    >
      <header className={styles.header}>
        <h1 className={styles.breadcrumb}>
          {folder && (
            <span className={styles.parent}>
              <button type="button" onClick={() => onOpenFolder(null)}>
                Master Folder
              </button>
              {' / '}
            </span>
          )}
          {parts.slice(0, -1).map((part, index) => (
            <span key={index} className={styles.parent}>
              <button
                type="button"
                onClick={() => onOpenFolder(parts.slice(0, index + 1).join('/'))}
              >
                {part}
              </button>
              {' / '}
            </span>
          ))}
          {folder?.name ?? 'Master Folder'}
        </h1>
        {type && (
          <p className={styles.hint}>
            Right click anywhere to add a {DOC_NAMES[type]} or a folder.
          </p>
        )}
      </header>

      <div className={styles.items}>
        {items.map((item) => {
          const path = itemPath(item)
          return (
            <button
              key={path}
              type="button"
              className={styles.item}
              title={itemName(item)}
              aria-pressed={selected === path}
              onClick={(event) => {
                event.stopPropagation()
                setSelected(path)
              }}
              onDoubleClick={() => onOpen(item)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                onOpen(item)
              }}
              onContextMenu={(event) => openMenu(event, item)}
            >
              {item.kind === 'doc' ? (
                <span className={`${styles.icon} ${styles.docIcon}`}>
                  <Icon name={item.doc.type} width={82} />
                </span>
              ) : (
                <span className={styles.icon}>
                  <Icon name="folder" />
                </span>
              )}
              <span className={styles.label}>{itemName(item)}</span>
            </button>
          )
        })}

        {folder?.unreadable.map((path) => (
          <div
            key={path}
            className={`${styles.item} ${styles.unreadable}`}
            title="This file is damaged or was made by a newer version. It has not been changed."
          >
            <span className={`${styles.icon} ${styles.docIcon}`}>
              <Icon name={type ?? 'todo'} width={82} />
            </span>
            <span className={styles.label}>
              Cannot open {path.slice(path.lastIndexOf('/') + 1)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export default FolderPage
