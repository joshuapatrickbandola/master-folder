import { mkdir, mkdtemp, readdir, readFile, rm, stat, utimes, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { UnreadableFileError } from './files'
import { ensureDataFolder } from './folders'
import {
  copyDataFolder,
  findDestination,
  readLocation,
  syncServiceOf,
  writeLocation
} from './location'

let base: string
let data: string

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'master-folder-'))
  data = join(base, 'home', 'Master Folder')
  await ensureDataFolder(data)
})

afterEach(() => rm(base, { recursive: true, force: true }))

async function folder(...names: string[]): Promise<string> {
  const path = join(base, ...names)
  await mkdir(path, { recursive: true })
  return path
}

describe('readLocation and writeLocation', () => {
  it('remembers the folder, and has none at first', async () => {
    const file = join(base, 'settings', 'settings.json')
    expect(await readLocation(file)).toBeNull()
    await writeLocation(file, data)
    expect(await readLocation(file)).toBe(data)
  })

  it('reports damaged settings instead of guessing', async () => {
    const file = join(base, 'settings.json')
    for (const text of ['{', '{"schemaVersion":1}', '{"schemaVersion":1,"dataFolder":"notes"}']) {
      await writeFile(file, text)
      await expect(readLocation(file)).rejects.toThrow(UnreadableFileError)
    }
  })
})

describe('findDestination', () => {
  it('uses an empty folder as it is', async () => {
    const empty = await folder('empty')
    expect(await findDestination(data, empty)).toMatchObject({ kind: 'free' })
    expect(await readdir(empty)).toEqual([])
  })

  it('makes a folder of its own next to other things', async () => {
    const picked = await folder('documents')
    await writeFile(join(picked, 'cv.txt'), 'mine')
    const found = await findDestination(data, picked)
    expect(found).toMatchObject({ kind: 'free' })
    expect(found).toHaveProperty('folder', expect.stringMatching(/documents.Master Folder$/))
    expect(await readdir(picked)).toEqual(['cv.txt'])
  })

  it('recognises a folder used before, picked itself or through its parent', async () => {
    const old = await folder('old', 'Master Folder')
    await ensureDataFolder(old)
    expect(await findDestination(data, old)).toMatchObject({ kind: 'used' })
    expect(await findDestination(data, join(base, 'old'))).toMatchObject({ kind: 'used' })
  })

  it('knows the current folder and anything inside it', async () => {
    expect(await findDestination(data, data)).toEqual({ kind: 'current' })
    expect(await findDestination(data, join(base, 'home'))).toEqual({ kind: 'current' })
    expect(await findDestination(data, join(data, 'Plans'))).toEqual({ kind: 'inside' })
  })

  it('does not take an unfinished copy for the real files', async () => {
    const partial = await folder('usb', 'Master Folder')
    await ensureDataFolder(partial)
    await writeFile(join(partial, '.unfinished-copy'), '')
    expect(await findDestination(data, join(base, 'usb'))).toMatchObject({ kind: 'taken' })
  })

  it('leaves other things with the same name alone', async () => {
    const other = await folder('other', 'Master Folder')
    await writeFile(join(other, 'song.mp3'), 'la')
    expect(await findDestination(data, join(base, 'other'))).toMatchObject({ kind: 'taken' })
    const picked = await folder('file')
    await writeFile(join(picked, 'Master Folder'), 'a file')
    expect(await findDestination(data, picked)).toMatchObject({ kind: 'taken' })
  })
})

describe('copyDataFolder', () => {
  it('copies everything with its dates, and keeps the original', async () => {
    const note = join('Journal', 'Été 2026', 'a.journal.json')
    await mkdir(join(data, 'Journal', 'Été 2026'))
    await mkdir(join(data, '.masterfolder', 'assets', 'x'), { recursive: true })
    await writeFile(join(data, note), 'text')
    await writeFile(join(data, '.masterfolder', 'assets', 'x', 'p.png'), Buffer.from([0, 255]))
    const date = new Date('2026-01-02T03:04:05Z')
    await utimes(join(data, note), date, date)

    const to = join(base, 'new', 'Master Folder')
    await copyDataFolder(data, to)
    expect(await readFile(join(to, note), 'utf8')).toBe('text')
    expect((await stat(join(to, note))).mtime).toEqual(date)
    expect(await readFile(join(to, '.masterfolder', 'assets', 'x', 'p.png'))).toHaveLength(2)
    expect((await readdir(to)).sort()).toEqual((await readdir(data)).sort())
    expect(await readFile(join(data, note), 'utf8')).toBe('text')
  })

  it('refuses a folder with something in it, and leaves that alone', async () => {
    const to = await folder('busy')
    await writeFile(join(to, 'Journal'), 'mine')
    await expect(copyDataFolder(data, to)).rejects.toThrow('not empty')
    expect(await readFile(join(to, 'Journal'), 'utf8')).toBe('mine')
  })

  it('removes an unfinished copy', async () => {
    const to = join(data, 'Plans', 'inside')
    await expect(copyDataFolder(data, to)).rejects.toThrow()
    expect(await readdir(join(data, 'Plans'))).toEqual([])
    expect((await readdir(data)).sort()).toEqual(['Journal', 'Lectures', 'Plans', 'To do'])
  })
})

it('recognises folders that are put online', () => {
  expect(syncServiceOf('C:\\Users\\a\\OneDrive\\Notes')).toBe('OneDrive')
  expect(syncServiceOf('C:\\Users\\a\\OneDrive - School')).toBe('OneDrive')
  expect(syncServiceOf('D:\\Dropbox (Personal)\\x')).toBe('Dropbox')
  expect(syncServiceOf('G:\\My Drive\\x')).toBe('Google Drive')
  expect(syncServiceOf('C:\\Users\\a\\iCloudDrive')).toBe('iCloud Drive')
  expect(syncServiceOf('C:\\Users\\a\\Master Folder')).toBeNull()
})
