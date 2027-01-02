import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { Doc, DocSummary, DocType, FolderNode } from '../../shared/types'
import { createDoc, readDoc, removeBlankDoc, saveDoc, type StoredDoc } from './documents'
import { ensureDataFolder, moveItem, scanFolders } from './folders'
import { addImage, readImage } from './images'
import { journalLock, lock } from './journalKey'
import {
  changePasscode,
  lockJournals,
  removePasscode,
  setPasscode,
  unlockJournals
} from './journals'
import { copyDataFolder } from './location'
import { saveOrRestore } from './recover'

const PASSCODE = 'correct horse'
const PNG = Buffer.from('\x89PNG\r\n\x1a\n and the rest', 'latin1')

let data: string

beforeEach(async () => {
  data = await mkdtemp(join(tmpdir(), 'master-folder-test-'))
  await ensureDataFolder(data)
})

afterEach(async () => {
  lock(data)
  await rm(data, { recursive: true, force: true })
})

async function write(
  title: string,
  text: string,
  type: DocType = 'journal',
  folder?: string
): Promise<StoredDoc> {
  const root = type === 'journal' ? 'Journal' : 'Lectures'
  const { path, doc } = await createDoc(data, type, folder ?? root)
  return saveDoc(data, path, { ...doc, title, content: { text } } as Doc)
}

const docsIn = (folder: FolderNode): DocSummary[] => [
  ...folder.docs,
  ...folder.folders.flatMap(docsIn)
]
const journals = async (): Promise<DocSummary[]> => docsIn((await scanFolders(data))[1])
const titles = async (): Promise<string[]> => (await journals()).map(({ title }) => title).sort()

/** Every name and all contents in the data folder, to look for what should be secret. */
async function everything(): Promise<string> {
  const files = await readdir(data, { recursive: true, withFileTypes: true })
  const texts = await Promise.all(
    files.map(async (file) =>
      file.isFile()
        ? file.name + (await readFile(join(file.parentPath, file.name), 'latin1'))
        : file.name
    )
  )
  return texts.join('\n')
}

it('encrypts journals, their names and their images, and nothing else', async () => {
  await mkdir(join(data, 'Journal', 'Trip'))
  const diary = await write('My diary', 'dear diary')
  await write('Beach', 'sandcastle', 'journal', 'Journal/Trip')
  const lecture = await write('Biology', 'mitochondria', 'lecture')
  const photo = await addImage(data, diary.doc.id, 'journal', 'me.png', PNG)
  const slide = await addImage(data, lecture.doc.id, 'lecture', 'slide.png', PNG)
  await setPasscode(data, PASSCODE)

  const text = await everything()
  for (const secret of ['diary', 'Beach', 'sandcastle', 'me.png', PASSCODE]) {
    expect(text).not.toContain(secret)
  }
  expect(text).toContain('mitochondria')
  expect(await journalLock(data)).toBe('unlocked')
  expect(await titles()).toEqual(['Beach', 'My diary'])
  expect((await readImage(data, photo)).bytes).toEqual(PNG)

  await lockJournals(data)
  expect(await journalLock(data)).toBe('locked')
  expect(await journals()).toEqual([])
  await expect(readImage(data, photo)).rejects.toThrow('locked')
  expect((await readImage(data, slide)).bytes).toEqual(PNG)
  await expect(createDoc(data, 'journal', 'Journal')).rejects.toThrow('locked')
  await expect(saveOrRestore(data, diary.path, diary.doc)).rejects.toThrow()
})

it('only unlocks with the passcode', async () => {
  const { doc } = await write('My diary', 'dear diary')
  await setPasscode(data, PASSCODE)
  await lockJournals(data)
  expect(await unlockJournals(data, 'wrong horse')).toBe(false)
  expect(await journalLock(data)).toBe('locked')
  expect(await unlockJournals(data, PASSCODE)).toBe(true)
  const [found] = await journals()
  expect(await readDoc(data, found.path)).toEqual(doc)
})

it('keeps working as usual while unlocked', async () => {
  await mkdir(join(data, 'Journal', 'Trip'))
  await setPasscode(data, PASSCODE)
  const { path, doc } = await createDoc(data, 'journal', 'Journal')
  expect(await removeBlankDoc(data, path, doc.id)).toBe(true)

  const one = await write('Day', 'sunny')
  await write('Day', 'rainy')
  expect(await titles()).toEqual(['Day', 'Day (2)'])
  const moved = await moveItem(data, one.path, 'Journal/Trip')
  const saved = await saveOrRestore(data, moved, { ...one.doc, title: 'Secret plans' })
  expect(saved.path).toBe(moved)
  await rm(join(data, moved))
  const again = await saveOrRestore(data, moved, saved.doc)
  const photo = await addImage(data, one.doc.id, 'journal', 'a.png', PNG)
  expect(await addImage(data, one.doc.id, 'journal', 'a.png', PNG)).toBe(`${one.doc.id}/a (2).png`)
  expect((await readImage(data, photo)).bytes).toEqual(PNG)
  expect((await readDoc(data, again.path)).title).toBe('Secret plans')
  expect(await everything()).not.toMatch(/Secret plans|sunny|rainy|a\.png/)
})

it('encrypts a journal that is added later, such as from a backup', async () => {
  const diary = await write('My diary', 'dear diary')
  const backup = await readFile(join(data, diary.path))
  await setPasscode(data, PASSCODE)
  await mkdir(join(data, 'Journal', 'Private trip'))
  await lockJournals(data)
  expect((await scanFolders(data))[1].folders).toEqual([])
  await writeFile(join(data, 'Journal', 'From backup.journal.json'), backup)
  expect(await journals()).toEqual([])
  await unlockJournals(data, PASSCODE)
  expect(await titles()).toEqual(['My diary', 'My diary (2)'])
  expect(await everything()).not.toMatch(/diary|backup/)
})

it('goes on after it was interrupted halfway', async () => {
  await write('One', 'first')
  const two = await write('Two', 'second')
  const plain = await readFile(join(data, two.path))
  await setPasscode(data, PASSCODE)
  // As if one file was encrypted but not renamed, and the other one not reached yet.
  const names = (await readdir(join(data, 'Journal'))).filter((name) =>
    name.endsWith('.journal.json')
  )
  await rename(join(data, 'Journal', names[0]), join(data, 'Journal', 'One.journal.json'))
  await rename(join(data, 'Journal', names[1]), join(data, 'Journal', 'Two.journal.json'))
  const twoIsIn = (await readDoc(data, 'Journal/Two.journal.json')).title === 'Two' ? 'Two' : 'One'
  await writeFile(join(data, 'Journal', `${twoIsIn}.journal.json`), plain)
  expect(await titles()).toEqual(['One', 'Two'])
  expect(await everything()).not.toMatch(/first|second|One|Two/)
})

it('changes the passcode without changing the journals', async () => {
  await write('My diary', 'dear diary')
  await setPasscode(data, PASSCODE)
  const [{ path }] = await journals()
  const before = await readFile(join(data, path), 'utf8')
  expect(await changePasscode(data, 'wrong horse', 'battery staple')).toBe(false)
  expect(await changePasscode(data, PASSCODE, 'battery staple')).toBe(true)
  expect(await readFile(join(data, path), 'utf8')).toBe(before)
  await lockJournals(data)
  expect(await unlockJournals(data, PASSCODE)).toBe(false)
  expect(await unlockJournals(data, 'battery staple')).toBe(true)
  expect(await titles()).toEqual(['My diary'])
})

it('turns everything back when the passcode is removed', async () => {
  const diary = await write('My diary', 'dear diary')
  const photo = await addImage(data, diary.doc.id, 'journal', 'me.png', PNG)
  await setPasscode(data, PASSCODE)
  await write('My diary', 'later')
  expect(await removePasscode(data, 'wrong horse')).toBe(false)
  expect(await journalLock(data)).toBe('unlocked')
  expect(await removePasscode(data, PASSCODE)).toBe(true)
  expect(await journalLock(data)).toBe('off')
  const names = (await readdir(join(data, 'Journal'))).sort()
  expect(names).toEqual(['My diary (2).journal.json', 'My diary.journal.json'])
  expect(await readdir(join(data, '.masterfolder', 'assets', diary.doc.id))).toEqual(['me.png'])
  expect((await readImage(data, photo)).bytes).toEqual(PNG)
  expect((await everything()).includes('dear diary')).toBe(true)
  expect(await titles()).toEqual(['My diary', 'My diary (2)'])
  await setPasscode(data, 'battery staple')
  expect(await titles()).toEqual(['My diary', 'My diary (2)'])
})

it('survives the loss of or damage to one passcode file, but never acts as if it is off', async () => {
  await write('My diary', 'dear diary')
  await setPasscode(data, PASSCODE)
  const main = join(data, '.masterfolder', 'journal-lock.json')
  const copy = join(data, 'Journal', 'journal-lock.json')
  for (const [lost, kept] of [
    [main, copy],
    [copy, main]
  ]) {
    await lockJournals(data)
    await rm(lost)
    expect(await unlockJournals(data, PASSCODE)).toBe(true)
    expect(await readFile(lost, 'utf8')).toBe(await readFile(kept, 'utf8'))
    await lockJournals(data)
    await writeFile(lost, '{')
    expect(await unlockJournals(data, PASSCODE)).toBe(true)
  }
  await lockJournals(data)
  await rm(main)
  await writeFile(copy, '{')
  expect(await journalLock(data)).toBe('locked')
  expect(await scanFolders(data)).toHaveLength(4)
  await expect(unlockJournals(data, PASSCODE)).rejects.toThrow('not valid JSON')
  await expect(createDoc(data, 'journal', 'Journal')).rejects.toThrow('not valid JSON')
})

it('leaves a damaged or changed journal alone, and shows the others', async () => {
  await write('Good', 'fine')
  await setPasscode(data, PASSCODE)
  const bad = await write('Bad', 'oops')
  const file = JSON.parse(await readFile(join(data, bad.path), 'utf8'))
  const bytes = Buffer.from(file.sealed.data, 'base64')
  bytes[5] ^= 1
  file.sealed.data = bytes.toString('base64')
  await writeFile(join(data, bad.path), JSON.stringify(file))
  const tree = (await scanFolders(data))[1]
  expect(tree.docs.map(({ title }) => title)).toEqual(['Good'])
  expect(tree.unreadable).toEqual([bad.path])
  expect(await removePasscode(data, PASSCODE)).toBe(true)
  expect(JSON.parse(await readFile(join(data, bad.path), 'utf8'))).toEqual(file)
})

it('refuses a short passcode and a second one', async () => {
  await expect(setPasscode(data, '12345')).rejects.toThrow('at least 6')
  expect(await journalLock(data)).toBe('off')
  await setPasscode(data, PASSCODE)
  await expect(setPasscode(data, 'battery staple')).rejects.toThrow('already')
  await expect(changePasscode(data, PASSCODE, '12345')).rejects.toThrow('at least 6')
  expect(await unlockJournals(data, PASSCODE)).toBe(true)
})

it('asks for the passcode again in a copy of the data folder', async () => {
  const diary = await write('My diary', 'dear diary')
  const photo = await addImage(data, diary.doc.id, 'journal', 'me.png', PNG)
  await setPasscode(data, PASSCODE)
  const copy = `${data}-copy`
  try {
    await copyDataFolder(data, copy)
    expect(await journalLock(copy)).toBe('locked')
    expect(await unlockJournals(copy, PASSCODE)).toBe(true)
    const [found] = (await scanFolders(copy))[1].docs
    expect(await readDoc(copy, found.path)).toEqual(diary.doc)
    expect((await readImage(copy, photo)).bytes).toEqual(PNG)
  } finally {
    lock(copy)
    await rm(copy, { recursive: true, force: true })
  }
})
