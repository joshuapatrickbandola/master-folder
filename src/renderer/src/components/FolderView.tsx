import { useCallback, useRef, useState } from 'react'
import { messageOf } from '../../../shared/messages'
import { ROOT_FOLDERS, type AppState, type DocType, type FolderNode } from '../../../shared/types'
import { FOLDER_COLORS } from '../lib/colors'
import { colorOf, withColor } from '../lib/folderColors'
import { isPinned, itemName, itemPath, moveTargets, togglePin, type Item } from '../lib/items'
import { deleteAndForget } from '../lib/useDocument'
import ContextMenu, { type MenuEntry } from './ContextMenu'
import Dialog from './Dialog'
import styles from './Dialog.module.css'
import FolderPage from './FolderPage'
import MoveDialog from './MoveDialog'
import NameDialog from './NameDialog'

const NEW_DOC_LABELS: Record<DocType, string> = {
  todo: 'New task',
  journal: 'New journal entry',
  lecture: 'New lecture note',
  plan: 'New plan'
}

interface FolderViewProps {
  /** The four root folders. */
  tree: FolderNode[]
  /** The open folder, or null for the page that shows the root folders. */
  folder: FolderNode | null
  /** Null if it could not be loaded, which turns pins and colors off. */
  state: AppState | null
  onOpenFolder: (path: string | null) => void
  onOpen: (item: Item) => void
  onCreateDoc: (type: DocType, folder: string) => void
  onStateChange: (changes: Pick<Partial<AppState>, 'pins' | 'folderColors'>) => void
  /** Reads the folders again after a change. */
  refresh: () => Promise<void>
  /** Shows a problem, or clears the last one for null. */
  onError: (message: string | null) => void
}

type OpenDialog =
  { kind: 'new'; parent: string } | { kind: 'rename' | 'move' | 'delete'; item: Item }

/** A folder page with its right-click menu, its dialogs and the changes they make. */
function FolderView({
  tree,
  folder,
  state,
  onOpenFolder,
  onOpen,
  onCreateDoc,
  onStateChange,
  refresh,
  onError
}: FolderViewProps): React.JSX.Element {
  const [menu, setMenu] = useState<{ x: number; y: number; entries: MenuEntry[] } | null>(null)
  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  const busy = useRef(false)
  const closeMenu = useCallback(() => setMenu(null), [])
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

  /** Takes over the new paths of pinned and colored folders after a rename or move. */
  function keepPaths({ pins, folderColors }: AppState): void {
    onStateChange({ pins, folderColors })
  }

  function rename(item: Item, name: string): void {
    if (name === itemName(item)) return closeDialog()
    run(`"${itemName(item)}" could not be renamed.`, async () => {
      if (item.kind === 'folder') {
        keepPaths((await window.api.renameFolder(item.folder.path, name)).state)
      } else {
        const doc = await window.api.readDoc(item.doc.path)
        await window.api.saveDoc(item.doc.path, { ...doc, title: name })
      }
    })
  }

  function move(item: Item, toFolder: string): void {
    run(`"${itemName(item)}" could not be moved.`, async () => {
      const { state } = await window.api.moveItem(itemPath(item), toFolder)
      // Documents are pinned by id, so only a folder's path matters.
      if (item.kind === 'folder') keepPaths(state)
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
      if (!folder) return [open, ...colors]
      return [
        open,
        { label: 'Rename', onSelect: () => setDialog({ kind: 'rename', item }) },
        { label: 'Move', onSelect: () => setDialog({ kind: 'move', item }) },
        ...(state
          ? [
              {
                label: isPinned(state.pins, item) ? 'Unpin' : 'Pin to sidebar',
                onSelect: () => onStateChange({ pins: togglePin(state.pins, item) })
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

  return (
    <>
      <FolderPage
        key={folder?.path ?? ''}
        tree={tree}
        folder={folder}
        onOpenFolder={onOpenFolder}
        onOpen={onOpen}
        onMenu={(place, item) => {
          const entries = menuEntries(item)
          setMenu(entries.length > 0 ? { ...place, entries } : null)
        }}
      />

      {menu && <ContextMenu {...menu} onClose={closeMenu} />}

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

export default FolderView
