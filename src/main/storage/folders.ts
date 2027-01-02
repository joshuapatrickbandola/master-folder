// Scans, creates, renames, moves and deletes folders, and moves and deletes documents.
// Paths are relative to the data folder and use "/", such as "To do/MATA 2627".
import { randomUUID } from 'crypto'
import { mkdir, readdir, stat } from 'fs/promises'
import { join } from 'path'
import {
  DEFAULT_TITLE,
  ROOT_FOLDERS,
  type Doc,
  type DocSummary,
  type DocType,
  type FolderNode
} from '../../shared/types'
import { isSecretName, keyFor, oneAtATime, readDoc, readStored, writeDoc } from './documents'
import { renameWithRetry } from './files'
import { journalLock } from './journalKey'
import { sealJournals } from './journals'
import { docExtension, docTypeOf, isRootFolder, resolveInside, safeName, uniqueName } from './paths'

/** Creates the data folder and its four root folders if they are missing. */
export async function ensureDataFolder(dataFolder: string): Promise<void> {
  for (const name of Object.values(ROOT_FOLDERS)) {
    await mkdir(join(dataFolder, name), { recursive: true })
  }
}

/**
 * Reads the four root folders and everything inside them. The only files it changes
 * are documents copied in File Explorer, which get their own id, and journals that should
 * be encrypted but are not. While journals are locked, they are left out.
 */
export function scanFolders(dataFolder: string): Promise<FolderNode[]> {
  return oneAtATime(async () => {
    const lock = await journalLock(dataFolder)
    const found: Found = { isLocked: lock === 'locked', hasOpenJournal: false }
    const scan = (name: string): Promise<FolderNode> => scanFolder(dataFolder, name, name, found)
    const roots = Object.values(ROOT_FOLDERS)
    const tree = await Promise.all(roots.map(scan))
    // Such as one from a backup, or one that was in use when the passcode was set.
    if (lock === 'unlocked' && found.hasOpenJournal) {
      await sealJournals(dataFolder)
      tree[roots.indexOf(ROOT_FOLDERS.journal)] = await scan(ROOT_FOLDERS.journal)
    }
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

interface Found {
  isLocked: boolean
  /** There is a journal that is not encrypted, or whose name can be read. */
  hasOpenJournal: boolean
}

async function scanFolder(
  dataFolder: string,
  path: string,
  name: string,
  found: Found
): Promise<FolderNode> {
  const node: FolderNode = { name, path, folders: [], docs: [], unreadable: [] }
  const entries = await readdir(join(dataFolder, path), { withFileTypes: true })
  const secret: Doc[] = []

  // Links are neither files nor directories here, so they are skipped.
  await Promise.all(
    entries.map(async (entry) => {
      const entryPath = `${path}/${entry.name}`
      if (entry.isDirectory()) {
        // The names of folders can be private too.
        if (found.isLocked && path === ROOT_FOLDERS.journal) return
        const folder = await scanFolder(dataFolder, entryPath, entry.name, found).catch(
          ignoreMissing
        )
        if (folder) node.folders.push(folder)
      } else if (entry.isFile() && docTypeOf(entry.name)) {
        if (found.isLocked && docTypeOf(entry.name) === 'journal') return
        try {
          const stored = await readStored(dataFolder, entryPath).catch(ignoreMissing)
          if (!stored) return
          node.docs.push(summarise(entryPath, stored.doc))
          if (stored.isSealed) secret.push(stored.doc)
          if (stored.doc.type === 'journal' && !(stored.isSealed && isSecretName(entryPath))) {
            found.hasOpenJournal = true
          }
        } catch {
          node.unreadable.push(entryPath)
        }
      }
    })
  )

  numberSecret(node.docs, secret)
  node.folders.sort((a, b) => byName(a.name, b.name))
  node.docs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || byName(a.path, b.path))
  node.unreadable.sort(byName)
  return node
}

function summarise(path: string, { id, type, title, updatedAt }: Doc): DocSummary {
  return { id, type, title: title + copyNumber(path, title, type), path, updatedAt }
}

/** The " (2)" that a file name got because another document has the same title. */
function copyNumber(path: string, title: string, type: DocType): string {
  const name = path.slice(path.lastIndexOf('/') + 1, -docExtension(type).length)
  const wanted = safeName(title, DEFAULT_TITLE)
  const rest = name.toLowerCase().startsWith(wanted.toLowerCase()) ? name.slice(wanted.length) : ''
  return /^ \(\d+\)$/.test(rest) ? rest : ''
}

/**
 * Adds " (2)" to encrypted journals with the same title, as their file names do not have
 * it. The oldest one keeps the title as it is.
 */
function numberSecret(docs: DocSummary[], secret: Doc[]): void {
  const seen = new Map<string, number>()
  for (const { id, title } of secret.sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const name = title.toLowerCase()
    const count = (seen.get(name) ?? 0) + 1
    seen.set(name, count)
    const doc = docs.find((doc) => doc.id === id)
    if (doc && count > 1) doc.title = `${title} (${count})`
  }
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
        const key = await keyFor(dataFolder, copy.type)
        await writeDoc(await resolveInside(dataFolder, doc.path), copy, key)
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
