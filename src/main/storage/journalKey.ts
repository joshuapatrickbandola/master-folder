// The passcode for journals. A random key encrypts the journals, and the passcode encrypts
// that key. So another passcode does not change the journals, and without the passcode
// nobody can read them, not even this app.
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  scrypt,
  type ScryptOptions
} from 'crypto'
import { mkdir } from 'fs/promises'
import { dirname, join } from 'path'
import { ROOT_FOLDERS, type JournalLock } from '../../shared/types'
import { readJson, renameWithRetry, UnreadableFileError, writeJson } from './files'

const LOCK_FILE = 'journal-lock.json'
const KEY_LENGTH = 32
// Each guess takes about a third of a second and 128 MB, which slows down guessing.
const COST = { N: 2 ** 17, r: 8, p: 1 }

/** Encrypted data, with what is needed to decrypt and check it. All base64. */
export interface Sealed {
  iv: string
  tag: string
  data: string
}

interface LockFile {
  schemaVersion: 1
  salt: string
  N: number
  r: number
  p: number
  /** The key for the journals, encrypted with the passcode. */
  key: Sealed
}

/** What the encrypted data is, so that one kind cannot be passed off as another. */
type Purpose = 'key' | 'journal' | 'image'

export class JournalsLockedError extends Error {
  constructor() {
    super('Your journals are locked.')
    this.name = 'JournalsLockedError'
  }
}

/** The keys of unlocked data folders. Only kept in memory, until the app closes. */
const unlocked = new Map<string, { key: Buffer; lock: LockFile }>()

/** Two copies, because without this file the journals could never be read again. */
function lockFiles(dataFolder: string): string[] {
  return ['.masterfolder', ROOT_FOLDERS.journal].map((folder) =>
    join(dataFolder, folder, LOCK_FILE)
  )
}

/** Call it inside oneAtATime, or it may put back files that are being removed. */
export async function journalLock(dataFolder: string): Promise<JournalLock> {
  const open = unlocked.get(dataFolder)
  if (open) {
    // Puts back a copy that was removed or damaged while the app is open.
    await writeLocks(dataFolder, open.lock)
    return 'unlocked'
  }
  try {
    return (await readLocks(dataFolder)).length > 0 ? 'locked' : 'off'
  } catch (error) {
    // The journals cannot be opened, but everything else can. Unlocking shows the problem.
    console.error(error)
    return 'locked'
  }
}

/** The key if there is a passcode, or null if there is none. Throws while locked. */
export async function journalKey(dataFolder: string): Promise<Buffer | null> {
  const open = unlocked.get(dataFolder)
  if (open) return open.key
  if ((await readLocks(dataFolder)).length > 0) throw new JournalsLockedError()
  return null
}

/** The key, for data that is known to be encrypted. */
export function keyInUse(dataFolder: string): Buffer {
  const open = unlocked.get(dataFolder)
  if (!open) throw new JournalsLockedError()
  return open.key
}

/** Makes a new key, protected by a passcode, and leaves the journals unlocked. */
export async function startLock(dataFolder: string, passcode: string): Promise<void> {
  if ((await readLocks(dataFolder)).length > 0) throw new Error('There already is a passcode.')
  const key = randomBytes(KEY_LENGTH)
  const lock = await lockKey(key, passcode)
  await writeLocks(dataFolder, lock)
  unlocked.set(dataFolder, { key, lock })
}

/** Returns false if the passcode is wrong. */
export async function unlock(dataFolder: string, passcode: string): Promise<boolean> {
  for (const lock of await readLocks(dataFolder)) {
    const key = await unlockKey(lock, passcode)
    if (!key) continue
    unlocked.set(dataFolder, { key, lock })
    await writeLocks(dataFolder, lock)
    return true
  }
  return false
}

export async function changePasscode(
  dataFolder: string,
  passcode: string,
  next: string
): Promise<boolean> {
  if (!(await unlock(dataFolder, passcode))) return false
  const key = keyInUse(dataFolder)
  const lock = await lockKey(key, next)
  await writeLocks(dataFolder, lock)
  unlocked.set(dataFolder, { key, lock })
  return true
}

/** Forgets the key, so the passcode is needed again. */
export function lock(dataFolder: string): void {
  unlocked.get(dataFolder)?.key.fill(0)
  unlocked.delete(dataFolder)
}

/**
 * Ends the use of a passcode, once nothing is encrypted anymore. The file is set aside and
 * not erased, because an encrypted journal may still be in the Recycle Bin or a backup.
 */
export async function endLock(dataFolder: string, now = new Date()): Promise<void> {
  const time = now.toISOString().replace(/[:.]/g, '-')
  const [main, copy] = lockFiles(dataFolder)
  const aside = join(dirname(main), `journal-lock.removed-${time}`)
  // The copy goes first. If this stops halfway, there still is a passcode.
  await renameWithRetry(copy, `${aside}-copy.json`).catch(ignoreMissing)
  await renameWithRetry(main, `${aside}.json`).catch(ignoreMissing)
  lock(dataFolder)
}

export function seal(key: Buffer, purpose: Purpose, bytes: Buffer): Sealed {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(purpose))
  const data = Buffer.concat([cipher.update(bytes), cipher.final()])
  return {
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    data: data.toString('base64')
  }
}

/** Throws if the key is wrong or anything was changed. */
export function unseal(key: Buffer, purpose: Purpose, { iv, tag, data }: Sealed): Buffer {
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'), {
    authTagLength: 16
  })
  decipher.setAAD(Buffer.from(purpose))
  decipher.setAuthTag(Buffer.from(tag, 'base64'))
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()])
}

/** A name that is always the same for a text, and says nothing about it without the key. */
export function secretName(key: Buffer, text: string): string {
  return createHmac('sha256', key).update(text).digest('hex').slice(0, 32)
}

export function isSealed(value: unknown): value is Sealed {
  if (typeof value !== 'object' || value === null) return false
  const { iv, tag, data } = value as Record<string, unknown>
  return [iv, tag, data].every((part) => typeof part === 'string')
}

/** The copies that can be used. Throws if there are copies, but all are damaged. */
async function readLocks(dataFolder: string): Promise<LockFile[]> {
  const locks: LockFile[] = []
  let problem: unknown = null
  for (const path of lockFiles(dataFolder)) {
    try {
      const data: unknown = await readJson(path)
      if (!isLockFile(data)) throw new UnreadableFileError(path, 'it is not a passcode file')
      locks.push(data)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue
      problem = error
    }
  }
  // Without this, the app would act as if there never was a passcode.
  if (locks.length === 0 && problem) throw problem
  return locks
}

async function writeLocks(dataFolder: string, lock: LockFile): Promise<void> {
  for (const path of lockFiles(dataFolder)) {
    const current = await readJson(path).catch(() => null)
    if (JSON.stringify(current) === JSON.stringify(lock)) continue
    await mkdir(dirname(path), { recursive: true })
    await writeJson(path, lock)
  }
}

async function lockKey(key: Buffer, passcode: string): Promise<LockFile> {
  const salt = randomBytes(16)
  const sealed = seal(await derive(passcode, salt, COST), 'key', key)
  return { schemaVersion: 1, salt: salt.toString('base64'), ...COST, key: sealed }
}

/** Returns null if the passcode is wrong. */
async function unlockKey(
  { salt, N, r, p, key }: LockFile,
  passcode: string
): Promise<Buffer | null> {
  const secret = await derive(passcode, Buffer.from(salt, 'base64'), { N, r, p })
  try {
    return unseal(secret, 'key', key)
  } catch {
    return null
  }
}

function derive(passcode: string, salt: Buffer, cost: typeof COST): Promise<Buffer> {
  const options: ScryptOptions = { ...cost, maxmem: 256 * cost.N * cost.r }
  return new Promise((resolve, reject) => {
    // The same letters can be typed in two ways, such as é.
    scrypt(passcode.normalize('NFC'), salt, KEY_LENGTH, options, (error, secret) =>
      error ? reject(error) : resolve(secret)
    )
  })
}

function isLockFile(data: unknown): data is LockFile {
  const { salt, N, r, p, key } = data as Record<string, unknown>
  return (
    typeof salt === 'string' &&
    [N, r, p].every(Number.isInteger) &&
    (N as number) <= 2 ** 20 &&
    (r as number) <= 32 &&
    isSealed(key)
  )
}

function ignoreMissing(error: unknown): void {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
}
