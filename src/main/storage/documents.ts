// Creates, opens and saves documents. Paths are relative to the data folder and
// use "/", such as "To do/MATA 2627/01-27-2027.todo.json".
import { randomUUID } from 'crypto'
import { readdir } from 'fs/promises'
import { join } from 'path'
import { ROOT_FOLDERS, type Doc, type DocType } from '../../shared/types'
import { readJson, renameWithRetry, UnreadableFileError, writeJson } from './files'
import { docExtension, docTypeOf, resolveInside, safeName, uniqueName } from './paths'

export interface StoredDoc {
  path: string
  doc: Doc
}

let lastChange: Promise<unknown> = Promise.resolve()

/**
 * Runs changes to the data folder one at a time, so two of them cannot pick the
 * same free name or move a file while it is being saved. Do not nest calls.
 */
export function oneAtATime<T>(change: () => Promise<T>): Promise<T> {
  const current = lastChange.then(change)
  lastChange = current.catch(() => {})
  return current
}

/** Creates a document titled with today's date in a folder of its own type. */
export function createDoc(
  dataFolder: string,
  type: DocType,
  folder: string,
  now = new Date()
): Promise<StoredDoc> {
  return oneAtATime(async () => {
    const fullFolder = await resolveInside(dataFolder, folder)
    if (folder.split('/')[0] !== ROOT_FOLDERS[type]) {
      throw new Error(`A ${type} document cannot be created in "${folder}"`)
    }
    const doc = newDoc(type, now)
    const extension = docExtension(type)
    const fileName = uniqueName(doc.title, extension, await readdir(fullFolder))
    await writeJson(join(fullFolder, fileName), doc)
    return { path: `${folder}/${fileName}`, doc }
  })
}

/** Opens a document. Throws UnreadableFileError if its contents are not valid. */
export async function readDoc(dataFolder: string, path: string): Promise<Doc> {
  const fullPath = await resolveInside(dataFolder, path)
  const data: unknown = await readJson(fullPath)
  const type = docTypeOf(path)
  if (!isDoc(data) || data.type !== type) {
    throw new UnreadableFileError(fullPath, `it is not a valid ${type ?? 'Master Folder'} document`)
  }
  return data
}

/**
 * Saves a document over its existing file. If the title changed, the file is
 * renamed to match, so use the returned path from then on.
 */
export function saveDoc(
  dataFolder: string,
  path: string,
  doc: Doc,
  now = new Date()
): Promise<StoredDoc> {
  // Copied now, so edits made while waiting do not slip into this save.
  const edited = structuredClone(doc)

  return oneAtATime(async () => {
    // Reading first stops a save from bringing back a file that was moved or
    // deleted in File Explorer, or replacing a different document.
    const saved = await readDoc(dataFolder, path)
    if (saved.id !== edited.id) throw new Error(`"${path}" now holds a different document`)

    const next: unknown = {
      ...edited,
      type: saved.type,
      createdAt: saved.createdAt,
      updatedAt: now.toISOString(),
      title: edited.title.trim() ? edited.title : dateTitle(new Date(saved.createdAt))
    }
    if (!isDoc(next)) throw new Error(`The new contents of "${path}" are not valid`)

    await writeJson(await resolveInside(dataFolder, path), next)
    if (next.title === saved.title) return { path, doc: next }
    return { path: await renameToTitle(dataFolder, path, next), doc: next }
  })
}

/** Today's date as MM-DD-YYYY, in the computer's time zone. */
export function dateTitle(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${month}-${day}-${date.getFullYear()}`
}

function newDoc(type: DocType, now: Date): Doc {
  const base = {
    schemaVersion: 1 as const,
    id: randomUUID(),
    title: dateTitle(now),
    subtitle: '',
    createdAt: now.toISOString(),
    updatedAt: now.toISOString()
  }
  switch (type) {
    case 'todo':
      // One empty item, so the first task can be typed right away.
      return { ...base, type, items: [{ id: randomUUID(), text: '', notes: '', done: false }] }
    case 'plan':
      return { ...base, type, nodes: [], edges: [] }
    default:
      return { ...base, type, content: null }
  }
}

async function renameToTitle(dataFolder: string, path: string, doc: Doc): Promise<string> {
  const slash = path.lastIndexOf('/')
  const folder = path.slice(0, slash)
  const oldName = path.slice(slash + 1)
  const fullFolder = await resolveInside(dataFolder, folder)

  const others = (await readdir(fullFolder)).filter(
    (name) => name.toLowerCase() !== oldName.toLowerCase()
  )
  const wanted = safeName(doc.title, dateTitle(new Date(doc.createdAt)))
  const newName = uniqueName(wanted, docExtension(doc.type), others)
  if (newName === oldName) return path

  try {
    await renameWithRetry(join(fullFolder, oldName), join(fullFolder, newName))
  } catch {
    // The contents are already saved, so a file that stays busy keeps its old name.
    return path
  }
  return `${folder}/${newName}`
}

function isDoc(data: unknown): data is Doc {
  if (!isRecord(data)) return false
  const texts = [data.id, data.title, data.subtitle, data.createdAt, data.updatedAt]
  if (!texts.every(isText) || !data.id) return false
  if (Number.isNaN(Date.parse(data.createdAt as string))) return false
  if (Number.isNaN(Date.parse(data.updatedAt as string))) return false

  switch (data.type) {
    case 'todo':
      return isListOf(
        data.items,
        (item) => [item.id, item.text, item.notes].every(isText) && typeof item.done === 'boolean'
      )
    case 'journal':
    case 'lecture':
      return 'content' in data
    case 'plan':
      return (
        isListOf(
          data.nodes,
          (node) =>
            [node.id, node.kind].every(isText) && Number.isFinite(node.x) && Number.isFinite(node.y)
        ) &&
        isListOf(data.edges, (edge) =>
          [edge.id, edge.from, edge.fromSide, edge.to, edge.toSide].every(isText)
        )
      )
    default:
      return false
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isText(value: unknown): value is string {
  return typeof value === 'string'
}

function isListOf(value: unknown, check: (item: Record<string, unknown>) => boolean): boolean {
  return Array.isArray(value) && value.every((item) => isRecord(item) && check(item))
}
