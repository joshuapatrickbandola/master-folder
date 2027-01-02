// Encrypts the journals that are already there when a passcode is set, and turns them back
// into normal files when it is removed. Each file is replaced in one step, so a journal is
// always there, encrypted or not, even if the computer stops halfway.
import { readdir } from 'fs/promises'
import { join, relative, sep } from 'path'
import {
  DEFAULT_TITLE,
  ROOT_FOLDERS,
  type Doc,
  type DocType,
  type JournalLock
} from '../../shared/types'
import { isSecretName, oneAtATime, readStored, secretFileName, writeDoc } from './documents'
import { renameWithRetry } from './files'
import { sealImages, unsealImages } from './images'
import * as lock from './journalKey'
import { docExtension, docTypeOf, resolveInside, safeName, uniqueName } from './paths'

const MIN_LENGTH = 6

export function readLock(dataFolder: string): Promise<JournalLock> {
  return oneAtATime(() => lock.journalLock(dataFolder))
}

/** Sets a passcode and encrypts every journal. */
export function setPasscode(dataFolder: string, passcode: string): Promise<void> {
  return oneAtATime(async () => {
    checkLength(passcode)
    await lock.startLock(dataFolder, passcode)
    const failed = await sealJournals(dataFolder)
    if (failed === 0) return
    throw new Error(
      `The passcode is set, but ${failed} ${failed === 1 ? 'file is' : 'files are'} not encrypted yet. Close other programs that may be using them. Master Folder tries again by itself.`
    )
  })
}

/** Returns false if the passcode is wrong. */
export function unlockJournals(dataFolder: string, passcode: string): Promise<boolean> {
  return oneAtATime(() => lock.unlock(dataFolder, passcode))
}

export function lockJournals(dataFolder: string): Promise<void> {
  return oneAtATime(async () => lock.lock(dataFolder))
}

export function changePasscode(
  dataFolder: string,
  passcode: string,
  next: string
): Promise<boolean> {
  return oneAtATime(async () => {
    checkLength(next)
    return lock.changePasscode(dataFolder, passcode, next)
  })
}

/** Decrypts every journal and removes the passcode. Returns false if the passcode is wrong. */
export function removePasscode(dataFolder: string, passcode: string): Promise<boolean> {
  return oneAtATime(async () => {
    if (!(await lock.unlock(dataFolder, passcode))) return false
    const key = lock.keyInUse(dataFolder)
    // If anything fails here, the passcode stays and the next scan encrypts the rest again.
    for (const path of await docPaths(dataFolder, 'journal')) {
      const stored = await readStored(dataFolder, path).catch(ignoreUnreadable)
      if (!stored) continue
      const fullPath = await resolveInside(dataFolder, path)
      if (stored.isSealed) await writeDoc(fullPath, stored.doc, null)
      if (isSecretName(path)) await renameIn(dataFolder, path, stored.doc.title)
    }
    await unsealImages(dataFolder, key)
    await lock.endLock(dataFolder)
    return true
  })
}

/**
 * Encrypts the journals that are not encrypted yet, with their images, and hides their
 * names. Returns how many failed. Call it inside oneAtATime, with the journals unlocked.
 */
export async function sealJournals(dataFolder: string): Promise<number> {
  const key = lock.keyInUse(dataFolder)
  // An image can be pasted from a lecture note, which must stay readable.
  const lectures = new Set<string>()
  for (const path of await docPaths(dataFolder, 'lecture')) {
    const stored = await readStored(dataFolder, path).catch(() => null)
    if (stored) lectures.add(stored.doc.id)
  }

  let failed = 0
  for (const path of await docPaths(dataFolder, 'journal')) {
    try {
      const stored = await readStored(dataFolder, path).catch(ignoreUnreadable)
      if (!stored) continue
      for (const id of imageFolders(stored.doc)) {
        if (!lectures.has(id)) await sealImages(dataFolder, id, key)
      }
      const fullPath = await resolveInside(dataFolder, path)
      if (!stored.isSealed) await writeDoc(fullPath, stored.doc, key)
      if (!isSecretName(path)) await renameIn(dataFolder, path, null)
    } catch (error) {
      console.error(error)
      failed++
    }
  }
  return failed
}

function checkLength(passcode: string): void {
  if (passcode.length < MIN_LENGTH) {
    throw new Error(`Use at least ${MIN_LENGTH} characters for the passcode.`)
  }
}

/** The folders with images that a document uses: its own, and those it was copied from. */
function imageFolders(doc: Doc): Set<string> {
  const addresses = JSON.stringify(doc).matchAll(/master-folder:\/\/images\/([0-9a-f-]{36})\//gi)
  return new Set([doc.id, ...[...addresses].map((match) => match[1].toLowerCase())])
}

/** Gives a file the name for its title, or a name that says nothing for null. */
async function renameIn(dataFolder: string, path: string, title: string | null): Promise<void> {
  const folder = await resolveInside(dataFolder, path.slice(0, path.lastIndexOf('/')))
  const name =
    title === null
      ? secretFileName()
      : uniqueName(safeName(title, DEFAULT_TITLE), docExtension('journal'), await readdir(folder))
  await renameWithRetry(await resolveInside(dataFolder, path), join(folder, name))
}

/** The paths of all documents of a type. */
async function docPaths(dataFolder: string, type: DocType): Promise<string[]> {
  const root = await resolveInside(dataFolder, ROOT_FOLDERS[type])
  const files = await readdir(root, { recursive: true, withFileTypes: true })
  return files
    .filter((file) => file.isFile() && docTypeOf(file.name) === type)
    .map((file) => relative(dataFolder, join(file.parentPath, file.name)).split(sep).join('/'))
}

/** A damaged file stays as it is. A busy one is a real problem. */
function ignoreUnreadable(error: unknown): null {
  if (error instanceof Error && error.name === 'UnreadableFileError') return null
  throw error
}
