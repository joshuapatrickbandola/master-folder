// Scans, creates, renames, moves and deletes folders, and moves and deletes documents.
// Paths are relative to the data folder and use "/", such as "To do/MATA 2627".
import { randomUUID } from 'crypto'
import { mkdir, readdir, stat } from 'fs/promises'
import { join } from 'path'
import {
  DEFAULT_TITLE,
  ROOT_FOLDERS,
  type DocSummary,
  type DocType,
  type FolderNode
} from '../../shared/types'
import { oneAtATime, readDoc } from './documents'
import { renameWithRetry, writeJson } from './files'
import { docExtension, docTypeOf, isRootFolder, resolveInside, safeName, uniqueName } from './paths'

/** Creates the data folder and its four root folders if they are missing. */
export async function ensureDataFolder(dataFolder: string): Promise<void> {
  for (const name of Object.values(ROOT_FOLDERS)) {
    await mkdir(join(dataFolder, name), { recursive: true })
  }
}

/**
 * Reads the four root folders and everything inside them. The only files it changes
 * are documents copied in File Explorer, which get their own id.
 */
export function scanFolders(dataFolder: string): Promise<FolderNode[]> {
  return oneAtATime(async () => {
    const roots = Object.values(ROOT_FOLDERS)
    const tree = await Promise.all(roots.map((name) => scanFolder(dataFolder, name, name)))
    await separateCopies(dataFolder, tree)
    return tree
  })
}

/** Creates a folder and returns its path. */
export function createFolder(dataFolder: string, parent: string, name: string): Promise<string> {
  return oneAtATime(async () => {
    const fullParent = await resolveInside(dataFolder, parent)
    const folderName = uniqueName(safeName(name, 'New folder'), '', await readdir(fullParent))
    await mkdir(join(fullParent, folderName))
    return `${parent}/${folderName}`
  })
}

/** Renames a folder and returns its new path. An empty name changes nothing. */
export function renameFolder(dataFolder: string, path: string, name: string): Promise<string> {
  return oneAtATime(async () => {
    const item = await findItem(dataFolder, path)
    if (!item.isFolder) throw new Error(`"${path}" is not a folder`)

    const fullParent = await resolveInside(dataFolder, item.parent)
    const others = (await readdir(fullParent)).filter((entry) => !sameName(entry, item.name))
    const newName = uniqueName(safeName(name, item.name), '', others)
    if (newName === item.name) return path

    await renameWithRetry(item.fullPath, join(fullParent, newName))
    return `${item.parent}/${newName}`
  })
}

/**
 * Moves a document or folder into another folder and returns its new path. Items
 * stay within the root folder for their type, so a to-do cannot end up in Journal.
 */
export function moveItem(dataFolder: string, path: string, toFolder: string): Promise<string> {
  return oneAtATime(async () => {
    const item = await findItem(dataFolder, path)
    const fullTarget = await resolveInside(dataFolder, toFolder)
    if (!(await stat(fullTarget)).isDirectory()) throw new Error(`"${toFolder}" is not a folder`)

    const root = item.type ? ROOT_FOLDERS[item.type] : path.split('/')[0]
    if (toFolder.split('/')[0] !== root) throw new Error(`"${path}" can only move within "${root}"`)
    if (sameName(toFolder, item.parent)) return path
    if (`${toFolder}/`.toLowerCase().startsWith(`${path}/`.toLowerCase())) {
      throw new Error(`"${path}" cannot move into itself`)
    }

    const extension = item.type ? docExtension(item.type) : ''
    const baseName = item.name.slice(0, item.name.length - extension.length)
    const newName = uniqueName(baseName, extension, await readdir(fullTarget))
    await renameWithRetry(item.fullPath, join(fullTarget, newName))
    return `${toFolder}/${newName}`
  })
}

/**
 * Deletes a document, or a folder with everything in it. The caller passes the
 * function that sends it to the Recycle Bin, so nothing here erases files.
 */
export function deleteItem(
  dataFolder: string,
  path: string,
  sendToRecycleBin: (fullPath: string) => Promise<void>
): Promise<void> {
  return oneAtATime(async () => {
    const item = await findItem(dataFolder, path)
    await sendToRecycleBin(item.fullPath)
  })
}

interface Item {
  fullPath: string
  parent: string
  name: string
  isFolder: boolean
  /** Null for folders. */
  type: ReturnType<typeof docTypeOf>
}

/** Finds a folder or document that may be changed. Throws for root folders. */
async function findItem(dataFolder: string, path: string): Promise<Item> {
  const fullPath = await resolveInside(dataFolder, path)
  if (isRootFolder(path)) throw new Error(`"${path}" is a root folder and cannot be changed`)

  const isFolder = (await stat(fullPath)).isDirectory()
  const slash = path.lastIndexOf('/')
  const name = path.slice(slash + 1)
  const type = isFolder ? null : docTypeOf(name)
  if (!isFolder && !type) throw new Error(`"${path}" is not a Master Folder document`)
  return { fullPath, parent: path.slice(0, slash), name, isFolder, type }
}

async function scanFolder(dataFolder: string, path: string, name: string): Promise<FolderNode> {
  const node: FolderNode = { name, path, folders: [], docs: [], unreadable: [] }
  const entries = await readdir(join(dataFolder, path), { withFileTypes: true })

  // Links are neither files nor directories here, so they are skipped.
  await Promise.all(
    entries.map(async (entry) => {
      const entryPath = `${path}/${entry.name}`
      if (entry.isDirectory()) {
        const folder = await scanFolder(dataFolder, entryPath, entry.name).catch(ignoreMissing)
        if (folder) node.folders.push(folder)
      } else if (entry.isFile() && docTypeOf(entry.name)) {
        try {
          const doc = await summarise(dataFolder, entryPath).catch(ignoreMissing)
          if (doc) node.docs.push(doc)
        } catch {
          node.unreadable.push(entryPath)
        }
      }
    })
  )

  node.folders.sort((a, b) => byName(a.name, b.name))
  node.docs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || byName(a.path, b.path))
  node.unreadable.sort(byName)
  return node
}

async function summarise(dataFolder: string, path: string): Promise<DocSummary> {
  const { id, type, title, updatedAt } = await readDoc(dataFolder, path)
  return { id, type, title: title + copyNumber(path, title, type), path, updatedAt }
}

/** The " (2)" that a file name got because another document has the same title. */
function copyNumber(path: string, title: string, type: DocType): string {
  const name = path.slice(path.lastIndexOf('/') + 1, -docExtension(type).length)
  const wanted = safeName(title, DEFAULT_TITLE)
  const rest = name.toLowerCase().startsWith(wanted.toLowerCase()) ? name.slice(wanted.length) : ''
  return /^ \(\d+\)$/.test(rest) ? rest : ''
}

/** Gives documents that share an id with another document a new one. */
async function separateCopies(dataFolder: string, tree: FolderNode[]): Promise<void> {
  const byId = new Map<string, DocSummary[]>()
  for (const doc of allDocs(tree)) byId.set(doc.id, [...(byId.get(doc.id) ?? []), doc])

  for (const docs of byId.values()) {
    if (docs.length === 1) continue
    const ages = await Promise.all(docs.map((doc) => copyAge(join(dataFolder, doc.path))))
    const original = docs[ages.indexOf(Math.min(...ages))]
    for (const doc of docs.filter((doc) => doc !== original)) {
      try {
        const copy = await readDoc(dataFolder, doc.path)
        copy.id = randomUUID()
        await writeJson(await resolveInside(dataFolder, doc.path), copy)
        doc.id = copy.id
      } catch {
        // A busy or read-only copy keeps the shared id until a later scan.
      }
    }
  }
}

/**
 * How long after its last edit a file was created. This is about zero for a file
 * saved by the app, and more for a copy, which keeps the edit time of the original.
 */
async function copyAge(fullPath: string): Promise<number> {
  const info = await stat(fullPath).catch(() => null)
  return info ? info.birthtimeMs - info.mtimeMs : Infinity
}

function allDocs(folders: FolderNode[]): DocSummary[] {
  return folders.flatMap((folder) => [...folder.docs, ...allDocs(folder.folders)])
}

/** Something deleted in File Explorer during a scan is left out, not an error. */
function ignoreMissing(error: unknown): null {
  if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
  throw error
}

function byName(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
}

function sameName(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase()
}
