// Safe file names and paths. All storage code turns names and paths from the page
// into disk paths through this file.
import { lstat, realpath } from 'fs/promises'
import { dirname, isAbsolute, join, relative, sep } from 'path'
import { ROOT_FOLDERS, type DocType } from '../../shared/types'

const MAX_NAME_LENGTH = 120

// Characters Windows does not allow in names, plus control characters.
const FORBIDDEN = /[<>:"/\\|?*\p{Cc}]/u
const FORBIDDEN_ALL = new RegExp(FORBIDDEN.source, 'gu')

// Names Windows reserves for devices, with or without an extension.
const RESERVED = /^(con|prn|aux|nul|conin\$|conout\$|(com|lpt)[0-9¹²³])\s*(\.|$)/i

export class UnsafePathError extends Error {
  constructor(path: string) {
    super(`Path is not allowed: ${JSON.stringify(path)}`)
    this.name = 'UnsafePathError'
  }
}

/** Turns a title into a valid Windows file or folder name, without an extension. */
export function safeName(title: string, fallback: string): string {
  const cleaned = title
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .replace(FORBIDDEN_ALL, '-')
    .replace(/^[. ]+/, '')
  const name = [...cleaned]
    .slice(0, MAX_NAME_LENGTH)
    .join('')
    .replace(/[. ]+$/, '')
  if (!name) return fallback
  return RESERVED.test(name) ? `_${name}` : name
}

/**
 * Adds " (2)", " (3)" and so on until the name is free. Windows ignores case, so
 * this does too. When renaming, leave the item's current name out of `existing`.
 */
export function uniqueName(name: string, extension: string, existing: Iterable<string>): string {
  const taken = new Set([...existing].map((entry) => entry.toLowerCase()))
  let candidate = name + extension
  for (let n = 2; taken.has(candidate.toLowerCase()); n++) {
    candidate = `${name} (${n})${extension}`
  }
  return candidate
}

/** The file ending for a document type, such as ".todo.json". */
export function docExtension(type: DocType): string {
  return `.${type}.json`
}

/** The document type of a file name, or null if it is not a document. */
export function docTypeOf(fileName: string): DocType | null {
  const types = Object.keys(ROOT_FOLDERS) as DocType[]
  return types.find((type) => fileName.toLowerCase().endsWith(docExtension(type))) ?? null
}

/** True for "To do", "Journal", "Lectures" and "Plans", which must never change. */
export function isRootFolder(path: string): boolean {
  return (Object.values(ROOT_FOLDERS) as string[]).includes(path)
}

/**
 * Turns a path such as "To do/MATA 2627" into a full disk path. Throws unless it
 * is one of the four root folders or something inside them.
 */
export async function resolveInside(dataFolder: string, path: string): Promise<string> {
  const parts = path.split('/')
  if (!isRootFolder(parts[0]) || !parts.every(isPlainName)) throw new UnsafePathError(path)

  const fullPath = join(dataFolder, ...parts)
  // A link inside the data folder could still point somewhere else, so follow links.
  const realRoot = await realpath(dataFolder)
  if (!contains(realRoot, await realExisting(fullPath, path))) throw new UnsafePathError(path)
  return fullPath
}

function isPlainName(name: string): boolean {
  return name !== '' && !FORBIDDEN.test(name) && !RESERVED.test(name) && !/[. ]$/.test(name)
}

function contains(root: string, target: string): boolean {
  const rest = relative(root, target)
  return rest !== '..' && !rest.startsWith('..' + sep) && !isAbsolute(rest)
}

/** The real location of a path, or of its closest existing parent if it is new. */
async function realExisting(fullPath: string, path: string): Promise<string> {
  try {
    return await realpath(fullPath)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  // The entry exists but its target does not: a broken link.
  const entry = await lstat(fullPath).catch(() => null)
  if (entry) throw new UnsafePathError(path)
  return realExisting(dirname(fullPath), path)
}
