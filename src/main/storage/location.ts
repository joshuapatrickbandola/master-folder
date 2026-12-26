// Where the data folder is. The user can change it, so it is kept in the app's own
// settings file, and the files can be copied to a new place.
import { cp, mkdir, readdir, realpath, rm, rmdir, stat, writeFile } from 'fs/promises'
import { basename, dirname, isAbsolute, join, relative, sep } from 'path'
import { ROOT_FOLDERS } from '../../shared/types'
import { oneAtATime } from './documents'
import { readJson, UnreadableFileError, writeJson } from './files'

const FOLDER_NAME = 'Master Folder'
const APP_FOLDER = '.masterfolder'
// Present until a copy is complete. If the computer stops halfway, the files copied so far
// are not mistaken for all of them.
const UNFINISHED = '.unfinished-copy'

/** Reads where the user keeps the data folder, or null if they never changed it. */
export async function readLocation(settingsFile: string): Promise<string | null> {
  try {
    const { dataFolder } = await readJson(settingsFile)
    if (typeof dataFolder === 'string' && isAbsolute(dataFolder)) return dataFolder
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
  throw new UnreadableFileError(settingsFile, 'it does not contain a folder')
}

export async function writeLocation(settingsFile: string, dataFolder: string): Promise<void> {
  await mkdir(dirname(settingsFile), { recursive: true })
  await writeJson(settingsFile, { schemaVersion: 1, dataFolder } as { schemaVersion: 1 })
}

export type Destination =
  /** Empty or new, so the files can be copied there. */
  | { kind: 'free'; folder: string }
  /** Already holds files of this app, such as a folder used before. */
  | { kind: 'used'; folder: string }
  /** The folder that is in use now. */
  | { kind: 'current' }
  /** Inside the folder that is in use now. */
  | { kind: 'inside' }
  /** Holds something else under the name this app would use. */
  | { kind: 'taken'; folder: string }

/**
 * Decides which folder to use when the user picks one. A folder with other things in it
 * gets a "Master Folder" inside, so nothing is mixed up. Changes nothing on the disk.
 */
export async function findDestination(current: string, picked: string): Promise<Destination> {
  const from = await realpath(current)
  const to = await realpath(picked)
  if (isSame(from, to)) return { kind: 'current' }
  if (isInside(from, to)) return { kind: 'inside' }
  if (await isDataFolder(to)) return { kind: 'used', folder: to }
  if ((await readdir(to)).length === 0) return { kind: 'free', folder: to }

  const folder = join(to, FOLDER_NAME)
  if (isSame(from, folder)) return { kind: 'current' }
  if (await isDataFolder(folder)) return { kind: 'used', folder }
  const entries = await entriesOf(folder)
  return { kind: entries === null || entries.length === 0 ? 'free' : 'taken', folder }
}

/**
 * Copies everything to an empty or new folder, and compares the two before it is done. The
 * original is never changed. If something goes wrong, the unfinished copy is removed.
 */
export function copyDataFolder(from: string, to: string): Promise<void> {
  // No save can run in the meantime, or the copy could miss it.
  return oneAtATime(async () => {
    const isNew = (await mkdir(to, { recursive: true })) !== undefined
    if ((await readdir(to)).length > 0) throw new Error(`"${to}" is not empty`)

    const names = await readdir(from)
    try {
      await writeFile(join(to, UNFINISHED), '')
      for (const name of names) {
        await cp(join(from, name), join(to, name), {
          recursive: true,
          force: false,
          errorOnExist: true,
          // The lists show what was edited last, which comes from the files.
          preserveTimestamps: true
        })
      }
      const original = await contentsOf(from)
      const copy = (await contentsOf(to)).filter((line) => !line.startsWith(`${UNFINISHED} `))
      if (original.join('\n') !== copy.join('\n')) throw new Error('The copy is not complete')
      await rm(join(to, UNFINISHED))
    } catch (error) {
      // The folder was empty before, so these can only be the copies.
      for (const name of [...names, UNFINISHED]) {
        await rm(join(to, name), { recursive: true, force: true })
      }
      if (isNew) await rmdir(to)
      throw error
    }
  })
}

/** The name of the service that puts this folder online, or null if none is recognised. */
export function syncServiceOf(folder: string): string | null {
  const names = folder.split(/[\\/]/)
  if (names.some((name) => /^OneDrive( - .+)?$/i.test(name))) return 'OneDrive'
  if (names.some((name) => /^Dropbox( \(.+\))?$/i.test(name))) return 'Dropbox'
  if (names.some((name) => /^(Google Drive|My Drive)$/i.test(name))) return 'Google Drive'
  if (names.some((name) => /^iCloud ?Drive$/i.test(name))) return 'iCloud Drive'
  return null
}

async function isDataFolder(folder: string): Promise<boolean> {
  const entries = await entriesOf(folder)
  if (entries === null || entries.includes(UNFINISHED)) return false
  return (
    entries.includes(APP_FOLDER) ||
    Object.values(ROOT_FOLDERS).every((name) => entries.includes(name))
  )
}

async function entriesOf(folder: string): Promise<string[] | null> {
  try {
    return await readdir(folder)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    // A file has this name, so the folder cannot be made.
    if ((error as NodeJS.ErrnoException).code === 'ENOTDIR') return [basename(folder)]
    throw error
  }
}

/** Every file and folder inside, with the sizes of the files, in a fixed order. */
async function contentsOf(folder: string): Promise<string[]> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true })
  const lines = await Promise.all(
    entries.map(async (entry) => {
      const path = join(entry.parentPath, entry.name)
      const size = entry.isFile() ? (await stat(path)).size : 'folder'
      return `${relative(folder, path)} ${size}`
    })
  )
  return lines.sort()
}

function isSame(a: string, b: string): boolean {
  return relative(a, b) === ''
}

function isInside(outer: string, inner: string): boolean {
  const path = relative(outer, inner)
  return path !== '' && path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path)
}
