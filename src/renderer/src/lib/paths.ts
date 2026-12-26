// How document and folder paths are shown, such as "MATA 2627 / ... / 12-29-2026".
// Stored paths use "/", such as "To do/MATA 2627/12-29-2026.todo.json".

export interface PathLabel {
  /** Shown in grey before the name. */
  parents: string[]
  /** Shown in black. */
  name: string
  /** The whole path, for tooltips. */
  full: string
}

/** For the sidebar sections of one type, where the root folder is already clear. */
export function docLabel(path: string, title: string): PathLabel {
  const folders = foldersOf(path)
  return label(folders.slice(1), title, folders)
}

/** For pinned documents. The root folder is shown unless the document is directly in it. */
export function pinnedDocLabel(path: string, title: string): PathLabel {
  const folders = foldersOf(path)
  return label(folders.length > 1 ? folders : [], title, folders)
}

/** For pinned folders, which always show their root folder. */
export function pinnedFolderLabel(path: string): PathLabel {
  const folders = foldersOf(path)
  return label(folders, path.slice(path.lastIndexOf('/') + 1), folders)
}

function label(parents: string[], name: string, folders: string[]): PathLabel {
  return { parents: shorten(parents), name, full: [...folders, name].join(' / ') }
}

function foldersOf(path: string): string[] {
  return path.split('/').slice(0, -1)
}

/** Keeps the first and last folder when there are more than two. */
function shorten(folders: string[]): string[] {
  return folders.length > 2 ? [folders[0], '...', folders[folders.length - 1]] : folders
}
