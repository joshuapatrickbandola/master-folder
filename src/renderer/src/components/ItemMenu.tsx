import { useCallback, useRef, useState } from 'react'
import type { MovedItem } from '../../../shared/api'
import { messageOf } from '../../../shared/messages'
import { ROOT_FOLDERS, type AppState, type DocType, type FolderNode } from '../../../shared/types'
import { FOLDER_COLORS } from '../lib/colors'
import { colorOf, withColor } from '../lib/folderColors'
import { isPinned, itemName, itemPath, moveTargets, togglePin, type Item } from '../lib/items'
import { deleteAndForget, keepDoc, renameDoc, saveAll } from '../lib/useDocument'
import ContextMenu, { type MenuEntry } from './ContextMenu'
import Dialog from './Dialog'
import styles from './Dialog.module.css'
import MoveDialog from './MoveDialog'
import NameDialog from './NameDialog'

const NEW_DOC_LABELS: Record<DocType, string> = {
  todo: 'New task',
  journal: 'New journal entry',
  lecture: 'New lecture note',
  plan: 'New plan'
}

/** What was right-clicked, and where the menu opens in window coordinates. */
export interface MenuTarget {
  x: number
  y: number
  /** Null for the empty space of a folder page. */
  item: Item | null
}

interface ItemMenuProps {
  /** Null while the menu is closed. */
  target: MenuTarget | null
  /** The four root folders. */
  tree: FolderNode[]
  /** The folder page that is open, for its empty space. */
  folder: FolderNode | null
  /** Null if it could not be loaded, which turns pins and colors off. */
  state: AppState | null
  onClose: () => void
  onOpen: (item: Item) => void
  onCreateDoc: (type: DocType, folder: string) => void
  onStateChange: (changes: Pick<Partial<AppState>, 'pins' | 'folderColors'>) => void
  /** A folder was renamed or moved, and the new folders are already loaded. */
  onFolderMoved: (from: string, to: string) => void
  /** Reads the folders again after a change. */
  refresh: () => Promise<void>
  /** Shows a problem, or clears the last one for null. */
  onError: (message: string | null) => void
}

type OpenDialog =
  { kind: 'new'; parent: string } | { kind: 'rename' | 'move' | 'delete'; item: Item }

/** The right-click menu of files and folders, its dialogs and the changes they make. */
function ItemMenu({
  target,
  tree,
  folder,
  state,
  onClose,
  onOpen,
  onCreateDoc,
  onStateChange,
  onFolderMoved,
  refresh,
  onError
}: ItemMenuProps): React.JSX.Element {
  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  const busy = useRef(false)
  const closeDialog = useCallback(() => setDialog(null), [])

  /** Closes the dialog, makes a change on disk and shows the result. */
  async function run(failure: string, change: () => Promise<unknown>): Promise<void> {
    setDialog(null)
    // A second change could use a path that the first one is replacing.
    if (busy.current) return
    busy.current = true
    onError(null)
    try {
      await change()
    } catch (problem) {
      console.error(problem)
      onError(`${failure} ${messageOf(problem)}`)
    } finally {
      await refresh()
      busy.current = false
    }
  }

  /** Renames or moves a folder, along with its pins, its color and its open page. */
  async function changeFolder(from: string, change: () => Promise<MovedItem>): Promise<void> {
    // The documents inside may be open, and their last edits belong in the old place.
    await saveAll()
    const { path, state } = await change()
    onStateChange({ pins: state.pins, folderColors: state.folderColors })
    await refresh()
    onFolderMoved(from, path)
  }

  function rename(item: Item, name: string): void {
    if (name === itemName(item)) return closeDialog()
    run(`"${itemName(item)}" could not be renamed.`, async () => {
      if (item.kind === 'folder') {
        const { path } = item.folder
        await changeFolder(path, () => window.api.renameFolder(path, name))
      } else {
        await renameDoc(item.doc, name)
      }
    })
  }

  function move(item: Item, toFolder: string): void {
    run(`"${itemName(item)}" could not be moved.`, async () => {
      const path = itemPath(item)
      if (item.kind === 'folder') {
        await changeFolder(path, () => window.api.moveItem(path, toFolder))
      } else {
        keepDoc(item.doc.id)
        await saveAll()
        await window.api.moveItem(path, toFolder)
      }
    })
  }

  function colorEntry(path: string, { folderColors = {} }: AppState): MenuEntry {
    return {
      colors: FOLDER_COLORS,
      color: colorOf(folderColors, path),
      onChange: (color) => onStateChange({ folderColors: withColor(folderColors, path, color) })
    }
  }

  function menuEntries(item: Item | null): MenuEntry[] {
    if (item) {
      const open: MenuEntry = { label: 'Open', onSelect: () => onOpen(item) }
      const colors: MenuEntry[] =
        item.kind === 'folder' && state ? ['divider', colorEntry(item.folder.path, state)] : []
      // The four root folders are fixed, apart from their color.
      if (!itemPath(item).includes('/')) return [open, ...colors]
      return [
        open,
        { label: 'Rename', onSelect: () => setDialog({ kind: 'rename', item }) },
        { label: 'Move', onSelect: () => setDialog({ kind: 'move', item }) },
        ...(state
          ? [
              {
                label: isPinned(state.pins, item) ? 'Unpin' : 'Pin to sidebar',
                onSelect: () => {
                  if (item.kind === 'doc') keepDoc(item.doc.id)
                  onStateChange({ pins: togglePin(state.pins, item) })
                }
              }
            ]
          : []),
        'divider',
        { label: 'Delete', onSelect: () => setDialog({ kind: 'delete', item }) },
        ...colors
      ]
    }

    const type = (Object.keys(ROOT_FOLDERS) as DocType[]).find(
      (key) => ROOT_FOLDERS[key] === folder?.path.split('/')[0]
    )
    if (!folder || !type) return []
    return [
      { label: NEW_DOC_LABELS[type], onSelect: () => onCreateDoc(type, folder.path) },
      { label: 'New folder', onSelect: () => setDialog({ kind: 'new', parent: folder.path }) }
    ]
  }

  const entries = target ? menuEntries(target.item) : []

  return (
    <>
      {target && entries.length > 0 && (
        <ContextMenu x={target.x} y={target.y} entries={entries} onClose={onClose} />
      )}

      {dialog?.kind === 'new' && (
        <NameDialog
          title="New folder"
          confirmLabel="Create"
          initialName="New folder"
          onConfirm={(name) =>
            run('The folder could not be created.', () =>
              window.api.createFolder(dialog.parent, name)
            )
          }
          onClose={closeDialog}
        />
      )}
      {dialog?.kind === 'rename' && (
        <NameDialog
          title="Rename"
          confirmLabel="Rename"
          initialName={itemName(dialog.item)}
          onConfirm={(name) => rename(dialog.item, name)}
          onClose={closeDialog}
        />
      )}
      {dialog?.kind === 'move' && (
        <MoveDialog
          item={dialog.item}
          targets={moveTargets(tree, dialog.item)}
          onConfirm={(toFolder) => move(dialog.item, toFolder)}
          onClose={closeDialog}
        />
      )}
      {dialog?.kind === 'delete' && (
        <Dialog
          title={`Delete "${itemName(dialog.item)}"?`}
          confirmLabel="Delete"
          onConfirm={() =>
            run(`"${itemName(dialog.item)}" could not be deleted.`, () =>
              deleteAndForget(itemPath(dialog.item))
            )
          }
          onClose={closeDialog}
        >
          <p className={styles.text}>
            {dialog.item.kind === 'folder' ? 'The folder and everything inside it' : 'It'} will go
            to the Recycle Bin. You can restore it from there.
          </p>
        </Dialog>
      )}
    </>
  )
}

export default ItemMenu
