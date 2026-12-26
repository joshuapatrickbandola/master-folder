// Copies images into .masterfolder/assets/<document id>/ and reads them back.
// Image paths look like "<document id>/photo.png".
import { mkdir, open, readdir, readFile, realpath, rm } from 'fs/promises'
import { join, parse, relative } from 'path'
import { oneAtATime } from './documents'
import { safeName, uniqueName, UnsafePathError } from './paths'

const ASSETS_FOLDER = join('.masterfolder', 'assets')
const MAX_SIZE_MB = 50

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
    const folder = join(dataFolder, ASSETS_FOLDER, docId)
    await mkdir(folder, { recursive: true })
    const baseName = safeName(parse(name).name, 'image')
    const fileName = uniqueName(baseName, extension, await readdir(folder))
    await writeNew(join(folder, fileName), bytes)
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
  const file = await realpath(join(folder, fileName))
  // A link in the folder could point to a file somewhere else.
  if (relative(await realpath(folder), file) !== parse(file).base) throw new UnsafePathError(path)
  return { bytes: await readFile(file), mime: type.mime }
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
