import { readFile } from 'fs/promises'
import { join } from 'path'
import { expect, it } from 'vitest'
import { UnreadableFileError } from '../main/storage/files'
import { UnsafePathError } from '../main/storage/paths'
import { messageOf } from './messages'

/** How a problem in the main process arrives on the page. */
const sent = (error: Error): Error =>
  new Error(`Error invoking remote method 'api:readDoc': ${error.name}: ${error.message}`)

it('explains problems with files without codes or paths', async () => {
  const missing = await readFile(join(__dirname, 'missing.json')).catch((error) => error)
  expect(messageOf(missing)).toBe('The file or folder no longer exists.')
  expect(messageOf(sent(missing))).toBe('The file or folder no longer exists.')
  expect(messageOf(sent(new Error("EPERM: operation not permitted, rename 'a' -> 'b'")))).toMatch(
    /^The file or folder may be open in another program/
  )
  expect(messageOf(new Error('ENOSPC: no space left on device, write'))).toBe('The disk is full.')
  expect(messageOf(new Error('EIO: i/o error, read'))).toBe('Windows reported a problem (EIO).')
})

it('names a file that cannot be read, without its folder', () => {
  const file = 'C:\\Users\\me\\Master Folder\\Plans\\Trip: a.plan.json'
  const reasons = ['it is not valid JSON', 'it is not a valid plan document']
  for (const reason of [...reasons, 'its schema version is undefined']) {
    expect(messageOf(sent(new UnreadableFileError(file, reason)))).toBe(
      '"Trip: a.plan.json" is damaged, or was not made by Master Folder. It has not been changed.'
    )
  }
  expect(messageOf(new UnreadableFileError(file, 'its schema version is 2'))).toBe(
    '"Trip: a.plan.json" was made by a newer version of Master Folder. It has not been changed.'
  )
})

it('keeps messages that are already plain, as sentences', () => {
  expect(messageOf(sent(new Error('Your files are already kept there.')))).toBe(
    'Your files are already kept there.'
  )
  expect(messageOf('The image is larger than 25 MB')).toBe('The image is larger than 25 MB.')
  expect(messageOf(sent(new UnsafePathError('../x')))).toBe('That name or place cannot be used.')
})
