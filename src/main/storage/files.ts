// Reads and writes the app's JSON files. Paths must already be checked by resolveInside.
import { randomUUID } from 'crypto'
import { open, readFile, rename, rm } from 'fs/promises'
import { setTimeout as wait } from 'timers/promises'

// Antivirus and backup tools can hold a file for a moment, so replacing it is retried.
const BUSY_CODES = ['EPERM', 'EACCES', 'EBUSY']
const RETRY_DELAYS_MS = [20, 50, 100, 200]

/** The file exists but does not hold data this version of the app understands. */
export class UnreadableFileError extends Error {
  constructor(path: string, reason: string) {
    super(`Cannot read ${path}: ${reason}`)
    this.name = 'UnreadableFileError'
  }
}

export interface Versioned {
  schemaVersion: number
}

/** Reads a JSON file and checks its schema version. Never changes the file. */
export async function readJson(
  path: string,
  versions = [1]
): Promise<Versioned & Record<string, unknown>> {
  const text = await readFile(path, 'utf8')

  let data: unknown
  try {
    // Some editors add an invisible byte order mark, which JSON.parse rejects.
    data = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new UnreadableFileError(path, 'it is not valid JSON')
  }

  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new UnreadableFileError(path, 'it does not contain a document')
  }
  const version = (data as Record<string, unknown>).schemaVersion
  if (!versions.includes(version as number)) {
    throw new UnreadableFileError(path, `its schema version is ${JSON.stringify(version)}`)
  }
  return data as Versioned & Record<string, unknown>
}

const pendingWrites = new Map<string, Promise<void>>()

/**
 * Saves a JSON file by writing a temporary file and renaming it over the original,
 * so a crash cannot leave half a document. Saves to the same file run in order.
 */
export function writeJson(path: string, data: Versioned): Promise<void> {
  // Converted now, so edits made while waiting do not slip into this save.
  const text = JSON.stringify(data, null, 2) + '\n'

  const key = path.toLowerCase()
  const previous = pendingWrites.get(key) ?? Promise.resolve()
  const current = previous.catch(() => {}).then(() => replaceFile(path, text))
  pendingWrites.set(key, current)

  const forget = (): void => {
    if (pendingWrites.get(key) === current) pendingWrites.delete(key)
  }
  current.then(forget, forget)
  return current
}

async function replaceFile(path: string, text: string): Promise<void> {
  const temporary = `${path}.${randomUUID()}.tmp`
  try {
    const file = await open(temporary, 'wx')
    try {
      await file.writeFile(text, 'utf8')
      await file.sync()
    } finally {
      await file.close()
    }
    await renameWithRetry(temporary, path)
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => {})
    throw error
  }
}

/** Renames a file or folder, waiting briefly if another program is holding it. */
export async function renameWithRetry(from: string, to: string): Promise<void> {
  for (const delay of RETRY_DELAYS_MS) {
    try {
      return await rename(from, to)
    } catch (error) {
      if (!BUSY_CODES.includes((error as NodeJS.ErrnoException).code ?? '')) throw error
      await wait(delay)
    }
  }
  return rename(from, to)
}
