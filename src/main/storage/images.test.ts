import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { addImage, readImage } from './images'
import { UnsafePathError } from './paths'

const ID = '11111111-2222-4333-8444-555555555555'
const PNG = Buffer.from('\x89PNG\r\n\x1a\n and the rest', 'latin1')

let data: string
let assets: string

beforeEach(async () => {
  data = await mkdtemp(join(tmpdir(), 'master-folder-test-'))
  assets = join(data, '.masterfolder', 'assets', ID)
})

afterEach(async () => {
  await rm(data, { recursive: true, force: true })
})

describe('addImage', () => {
  it('copies an image into the folder of its document', async () => {
    expect(await addImage(data, ID, 'lecture', 'My photo.png', PNG)).toBe(`${ID}/My photo.png`)
    expect(await readFile(join(assets, 'My photo.png'))).toEqual(PNG)
  })

  it('never replaces an image with the same name, even when added together', async () => {
    const paths = await Promise.all(
      [1, 2, 3].map(() => addImage(data, ID, 'lecture', 'a.png', PNG))
    )
    expect(paths).toEqual([`${ID}/a.png`, `${ID}/a (2).png`, `${ID}/a (3).png`])
  })

  it.each([
    ['jpg', '\xff\xd8\xff\xe0 and the rest'],
    ['gif', 'GIF89a and the rest'],
    ['webp', 'RIFF\x01\x02\x03\x04WEBP and the rest'],
    ['avif', '\x00\x00\x00\x20ftypavif and the rest']
  ])('recognises a %s by its contents, whatever its name', async (extension, contents) => {
    const path = await addImage(data, ID, 'lecture', 'wrong.png', Buffer.from(contents, 'latin1'))
    expect(path).toBe(`${ID}/wrong.${extension}`)
  })

  it.each([
    ['..\\..\\evil.png', `${ID}/evil.png`],
    ['../../evil.png', `${ID}/evil.png`],
    ['why? a|b.png', `${ID}/why- a-b.png`],
    ['', `${ID}/image.png`]
  ])('makes the name %j safe', async (name, expected) => {
    expect(await addImage(data, ID, 'lecture', name, PNG)).toBe(expected)
  })

  it('refuses files that are not images, and leaves nothing behind', async () => {
    await expect(
      addImage(data, ID, 'lecture', 'a.png', Buffer.from('<svg>text</svg>'))
    ).rejects.toThrow('not a PNG')
    await expect(addImage(data, ID, 'lecture', 'a.png', Buffer.alloc(0))).rejects.toThrow(
      'not a PNG'
    )
    expect(await readdir(data)).toEqual([])
  })

  it('refuses images over 50 MB', async () => {
    const large = Buffer.concat([PNG, Buffer.alloc(50 * 1024 * 1024)])
    await expect(addImage(data, ID, 'lecture', 'a.png', large)).rejects.toThrow('larger than 50 MB')
  })

  it('refuses a document id that is not a UUID', async () => {
    await expect(addImage(data, '..', 'lecture', 'a.png', PNG)).rejects.toThrow(UnsafePathError)
  })
})

describe('readImage', () => {
  it('returns the image and its type', async () => {
    const path = await addImage(data, ID, 'lecture', 'a.png', PNG)
    expect(await readImage(data, path)).toEqual({ bytes: PNG, mime: 'image/png' })
  })

  it.each([
    '../state.json',
    `${ID}`,
    `${ID}/../../state.json`,
    `${ID}/..\\..\\photo.png`,
    `${ID}/notes.json`,
    `../${ID}/a.png`,
    '/a.png',
    ''
  ])('refuses the path %j', async (path) => {
    await expect(readImage(data, path)).rejects.toThrow(UnsafePathError)
  })

  it('refuses a folder link that leads out of the assets folder', async () => {
    const outside = join(data, 'outside.png')
    await mkdir(outside)
    await writeFile(join(outside, 'a.png'), PNG)
    await mkdir(assets, { recursive: true })
    await symlink(outside, join(assets, 'link.png'), 'junction')
    await expect(readImage(data, `${ID}/link.png`)).rejects.toThrow(UnsafePathError)
  })

  it('fails for an image that is gone', async () => {
    await expect(readImage(data, `${ID}/gone.png`)).rejects.toThrow('ENOENT')
  })
})
