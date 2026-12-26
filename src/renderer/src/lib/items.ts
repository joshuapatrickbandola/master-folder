// Helpers for the documents and folders shown on a folder page.
import { ROOT_FOLDERS, type DocSummary, type FolderNode, type Pin } from '../../../shared/types'

export type Item = { kind: 'doc'; doc: DocSummary } | { kind: 'folder'; folder: FolderNode }

export function itemPath(item: Item): string {
  return item.kind === 'doc' ? item.doc.path : item.folder.path
}

export function itemName(item: Item): string {
  return item.kind === 'doc' ? item.doc.title : item.folder.name
}

export function isPinned(pins: Pin[], item: Item): boolean {
  return pins.some((pin) => isPinOf(pin, item))
}

/** Pins an item at the end of the list, or removes its pin. */
export function togglePin(pins: Pin[], item: Item): Pin[] {
  if (isPinned(pins, item)) return pins.filter((pin) => !isPinOf(pin, item))
  const pin: Pin =
    item.kind === 'doc'
      ? { kind: 'doc', id: item.doc.id }
      : { kind: 'folder', path: item.folder.path }
  return [...pins, pin]
}

/**
 * The folders an item can move to, in the order they appear on disk: every folder
 * in the root folder for its type, except where it is now and, for a folder, itself
 * and the folders inside it.
 */
export function moveTargets(tree: FolderNode[], item: Item): FolderNode[] {
  const path = itemPath(item)
  const root = item.kind === 'doc' ? ROOT_FOLDERS[item.doc.type] : path.split('/')[0]
  const parent = path.slice(0, path.lastIndexOf('/'))

  function collect(folders: FolderNode[]): FolderNode[] {
    return folders
      .filter((folder) => folder.path !== path)
      .flatMap((folder) => [folder, ...collect(folder.folders)])
  }
  return collect(tree.filter((folder) => folder.name === root)).filter(
    (folder) => folder.path !== parent
  )
}

function isPinOf(pin: Pin, item: Item): boolean {
  if (pin.kind === 'doc') return item.kind === 'doc' && pin.id === item.doc.id
  return item.kind === 'folder' && pin.path.toLowerCase() === item.folder.path.toLowerCase()
}
