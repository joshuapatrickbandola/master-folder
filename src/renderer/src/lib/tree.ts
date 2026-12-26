// Turns the folder tree from the disk into the lists shown on screen.
import type { DocSummary, DocType, FolderNode, Pin } from '../../../shared/types'

export type PinnedItem = { kind: 'doc'; doc: DocSummary } | { kind: 'folder'; folder: FolderNode }

/** Every document of one type, in any folder, with the most recently edited first. */
export function docsOfType(tree: FolderNode[], type: DocType): DocSummary[] {
  return allDocs(tree)
    .filter((doc) => doc.type === type)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.path.localeCompare(b.path))
}

/**
 * The pinned items in the order they were pinned. Missing items are left out but
 * stay pinned, so they return if they are restored from the Recycle Bin.
 */
export function pinnedItems(tree: FolderNode[], pins: Pin[]): PinnedItem[] {
  const docs = new Map(allDocs(tree).map((doc) => [doc.id, doc]))
  return pins.flatMap((pin): PinnedItem[] => {
    if (pin.kind === 'doc') {
      const doc = docs.get(pin.id)
      return doc ? [{ kind: 'doc', doc }] : []
    }
    const folder = findFolder(tree, pin.path)
    return folder ? [{ kind: 'folder', folder }] : []
  })
}

/** Finds a folder by its path, ignoring case as Windows does. */
export function findFolder(tree: FolderNode[], path: string): FolderNode | null {
  const wanted = path.toLowerCase()
  for (const folder of tree) {
    const current = folder.path.toLowerCase()
    if (current === wanted) return folder
    if (wanted.startsWith(`${current}/`)) return findFolder(folder.folders, path)
  }
  return null
}

function allDocs(tree: FolderNode[]): DocSummary[] {
  return tree.flatMap((folder) => [...folder.docs, ...allDocs(folder.folders)])
}
