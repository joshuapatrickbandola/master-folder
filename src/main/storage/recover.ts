// Saves an open document even if its file was moved or deleted in File Explorer.
import { mkdir, readdir, rm } from 'fs/promises'
import { join, relative, sep } from 'path'
import { ROOT_FOLDERS, type Doc } from '../../shared/types'
import { dateTitle, oneAtATime, readDoc, saveDoc, type StoredDoc } from './documents'
import { writeJson } from './files'
import { docExtension, docTypeOf, resolveInside, safeName, uniqueName } from './paths'

/**
 * Saves a document, wherever its file is now. If the file no longer exists, a new one is
 * made in the same folder, so that nothing the user typed is lost. Use the returned path
 * from then on.
 */
export async function saveOrRestore(
  dataFolder: string,
  path: string,
  doc: Doc
): Promise<StoredDoc> {
  // Copied now, so edits made while waiting do not slip into this save.
  const edited = structuredClone(doc)
  try {
    return await saveDoc(dataFolder, path, edited)
  } catch (error) {
    if (!isMissing(error)) throw error
  }
  // A second copy of a document that was only moved would be confusing.
  const moved = await findDoc(dataFolder, edited)
  return moved ? saveDoc(dataFolder, moved, edited) : restoreDoc(dataFolder, path, edited)
}

/** Looks for a document by its id, in the root folder for its type. */
async function findDoc(dataFolder: string, { id, type }: Doc): Promise<string | null> {
  const root = await resolveInside(dataFolder, ROOT_FOLDERS[type])
  const files = await readdir(root, { recursive: true, withFileTypes: true })
  for (const file of files) {
    if (!file.isFile() || docTypeOf(file.name) !== type) continue
    const path = relative(dataFolder, join(file.parentPath, file.name)).split(sep).join('/')
    // A damaged file cannot be this document.
    const found = await readDoc(dataFolder, path).catch(() => null)
    if (found?.id === id) return path
  }
  return null
}

function restoreDoc(dataFolder: string, path: string, edited: Doc): Promise<StoredDoc> {
  return oneAtATime(async () => {
    const root = ROOT_FOLDERS[edited.type]
    if (path.split('/')[0] !== root) throw new Error(`"${path}" is not in "${root}"`)
    // If the root folder is gone too, the drive may not be connected. Then this fails, and
    // the app tries again later.
    await readdir(await resolveInside(dataFolder, root))

    const folder = path.slice(0, path.lastIndexOf('/'))
    const fullFolder = await resolveInside(dataFolder, folder)
    await mkdir(fullFolder, { recursive: true })

    const date = dateTitle(new Date(edited.createdAt))
    const title = edited.title.trim() ? edited.title : date
    const doc: Doc = { ...edited, title, updatedAt: new Date().toISOString() }
    const extension = docExtension(doc.type)
    const name = uniqueName(safeName(title, date), extension, await readdir(fullFolder))
    await writeJson(join(fullFolder, name), doc)

    const newPath = `${folder}/${name}`
    try {
      return { path: newPath, doc: await readDoc(dataFolder, newPath) }
    } catch (error) {
      // The new contents are not valid, so this file would only be in the way.
      await rm(join(fullFolder, name), { force: true })
      throw error
    }
  })
}

function isMissing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === 'ENOENT'
}
