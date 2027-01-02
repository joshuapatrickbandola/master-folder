// Copies images into .masterfolder/assets/<document id>/ and reads them back.
// Image paths look like "<document id>/photo.png". The images of encrypted journals are
// encrypted too, and have another name on the disk.
import { mkdir, open, readdir, readFile, realpath, rm, unlink } from 'fs/promises'
import { join, parse, relative } from 'path'
import type { DocType } from '../../shared/types'
import { keyFor, oneAtATime } from './documents'
import { journalKey, seal, secretName, unseal } from './journalKey'
import { safeName, uniqueName, UnsafePathError } from './paths'

const ASSETS_FOLDER = join('.masterfolder', 'assets')
const MAX_SIZE_MB = 50
const SECRET_EXTENSION = '.secret'

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/** The image types the app can show, by file extension. */
const TYPES: Record<string, { mime: string; matches: (bytes: Buffer) => boolean }> = {
  '.png': { mime: 'image/png', matches: (bytes) => hasText(bytes, 1, 'PNG\r\n') },
  '.jpg': { mime: 'image/jpeg', matches: (bytes) => bytes.readUIntBE(0, 3) === 0xffd8ff },
  '.gif': { mime: 'image/gif', matches: (bytes) => hasText(bytes, 0, 'GIF8') },
  '.webp': {
    mime: 'image/webp',
    matches: (bytes) => hasText(bytes, 0, 'RIFF') && hasText(bytes, 8, 'WEBP')
  },
  '.avif': { mime: 'image/avif', matches: (bytes) => hasText(bytes, 4, 'ftypavif') }
}

/**
 * Saves a copy of an image for a document and returns its path. The original file
 * is not needed afterwards.
 */
export async function addImage(
  dataFolder: string,
  docId: string,
  docType: DocType,
  name: string,
  data: Uint8Array
): Promise<string> {
  if (!UUID.test(docId)) throw new UnsafePathError(docId)
  if (data.byteLength > MAX_SIZE_MB * 1024 * 1024) {
    throw new Error(`The image is larger than ${MAX_SIZE_MB} MB`)
  }
  const bytes = Buffer.from(data)
  // The contents decide the type, because a file can have the wrong extension.
  const extension = bytes.length < 12 ? undefined : extensionOf(bytes)
  if (!extension) throw new Error('The file is not a PNG, JPEG, GIF, WebP or AVIF image')

  return oneAtATime(async () => {
    const key = await keyFor(dataFolder, docType)
    const folder = join(dataFolder, ASSETS_FOLDER, docId)
    await mkdir(folder, { recursive: true })
    const baseName = safeName(parse(name).name, 'image')
    const taken = [...(await readdir(folder)), ...(key ? await secretNames(folder, key) : [])]
    const fileName = uniqueName(baseName, extension, taken)
    if (key) await writeSecret(folder, fileName, bytes, key)
    else await writeNew(join(folder, fileName), bytes)
    return `${docId}/${fileName}`
  })
}

/** Reads a saved image. Throws for a path outside the assets folder. */
export async function readImage(
  dataFolder: string,
  path: string
): Promise<{ bytes: Buffer; mime: string }> {
  const [docId, fileName, ...rest] = path.split('/')
  const type = TYPES[parse(fileName ?? '').ext.toLowerCase()]
  if (!UUID.test(docId) || rest.length > 0 || !type || fileName.includes('\\')) {
    throw new UnsafePathError(path)
  }

  const folder = join(dataFolder, ASSETS_FOLDER, docId)
  try {
    return { bytes: await readInside(folder, fileName), mime: type.mime }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    const key = await journalKey(dataFolder)
    if (!key) throw error
    const secret = openSecret(await readInside(folder, secretFile(folder, fileName, key)), key)
    return { bytes: secret.bytes, mime: type.mime }
  }
}

/** Encrypts the images in the folder of a document. */
export async function sealImages(dataFolder: string, docId: string, key: Buffer): Promise<void> {
  if (!UUID.test(docId)) return
  const folder = join(dataFolder, ASSETS_FOLDER, docId)
  for (const name of await readdir(folder).catch(ifMissing)) {
    if (!TYPES[parse(name).ext.toLowerCase()]) continue
    const bytes = await readInside(folder, name)
    await writeSecret(folder, name, bytes, key)
    await unlink(join(folder, name))
  }
}

/** Decrypts all images. */
export async function unsealImages(dataFolder: string, key: Buffer): Promise<void> {
  const assets = join(dataFolder, ASSETS_FOLDER)
  for (const docId of await readdir(assets).catch(ifMissing)) {
    if (!UUID.test(docId)) continue
    const folder = join(assets, docId)
    for (const file of await readdir(folder)) {
      if (!file.endsWith(SECRET_EXTENSION)) continue
      const secret = tryOpenSecret(await readInside(folder, file), key)
      // Damaged, or from a passcode that was removed. It is left as it is.
      if (!secret) continue
      const path = join(folder, secret.name)
      await writeChecked(path, secret.bytes)
      await unlink(join(folder, file))
    }
  }
}

/** Reads a file in a folder, and not one somewhere else that a link points to. */
async function readInside(folder: string, name: string): Promise<Buffer> {
  const file = await realpath(join(folder, name))
  if (relative(await realpath(folder), file) !== parse(file).base) throw new UnsafePathError(name)
  return readFile(file)
}

interface SecretImage {
  name: string
  bytes: Buffer
}

// On the disk: 12 bytes to start the encryption, 16 to check it, and then the encrypted
// data, which is the name of the image, a line break and the image itself.
function secretFile(folder: string, name: string, key: Buffer): string {
  return secretName(key, `${parse(folder).base}/${name}`.toLowerCase()) + SECRET_EXTENSION
}

async function writeSecret(
  folder: string,
  name: string,
  bytes: Buffer,
  key: Buffer
): Promise<void> {
  const sealed = seal(key, 'image', Buffer.concat([Buffer.from(`${name}\n`), bytes]))
  const parts = [sealed.iv, sealed.tag, sealed.data].map((part) => Buffer.from(part, 'base64'))
  const path = join(folder, secretFile(folder, name, key))
  // Left from an earlier try that was interrupted.
  await rm(path, { force: true })
  await writeNew(path, Buffer.concat(parts))
  if (!openSecret(await readFile(path), key).bytes.equals(bytes)) {
    throw new Error('Encrypting an image failed')
  }
}

function openSecret(file: Buffer, key: Buffer): SecretImage {
  const [iv, tag, data] = [file.subarray(0, 12), file.subarray(12, 28), file.subarray(28)].map(
    (part) => part.toString('base64')
  )
  const opened = unseal(key, 'image', { iv, tag, data })
  const end = opened.indexOf('\n')
  return { name: opened.toString('utf8', 0, end), bytes: opened.subarray(end + 1) }
}

function tryOpenSecret(file: Buffer, key: Buffer): SecretImage | null {
  try {
    return openSecret(file, key)
  } catch {
    return null
  }
}

/** The real names of the encrypted images in a folder. */
async function secretNames(folder: string, key: Buffer): Promise<string[]> {
  const files = (await readdir(folder)).filter((name) => name.endsWith(SECRET_EXTENSION))
  const images = await Promise.all(
    files.map(async (name) => tryOpenSecret(await readFile(join(folder, name)), key))
  )
  return images.flatMap((image) => image?.name ?? [])
}

/** Writes a file, or checks that it is there already with the same contents. */
async function writeChecked(path: string, bytes: Buffer): Promise<void> {
  await writeNew(path, bytes).catch((error) => {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
  })
  if (!(await readFile(path)).equals(bytes)) throw new Error(`"${parse(path).base}" already exists`)
}

function ifMissing(error: unknown): string[] {
  if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
  throw error
}

function extensionOf(bytes: Buffer): string | undefined {
  return Object.keys(TYPES).find((extension) => TYPES[extension].matches(bytes))
}

function hasText(bytes: Buffer, start: number, text: string): boolean {
  return bytes.toString('latin1', start, start + text.length) === text
}

/** Writes a file that does not exist yet, and removes it again if that fails. */
async function writeNew(path: string, bytes: Buffer): Promise<void> {
  const file = await open(path, 'wx')
  try {
    await file.writeFile(bytes)
    await file.sync()
  } catch (error) {
    await file.close()
    await rm(path, { force: true }).catch(() => {})
    throw error
  }
  await file.close()
}
