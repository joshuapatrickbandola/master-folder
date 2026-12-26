import { chmod, mkdtemp, readdir, readFile, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readJson, UnreadableFileError, writeJson, type Versioned } from './files'

let folder: string
let file: string

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'master-folder-test-'))
  file = join(folder, 'note.todo.json')
})

afterEach(async () => {
  await rm(folder, { recursive: true, force: true })
})

function doc(title: string): Versioned & { title: string } {
  return { schemaVersion: 1, title }
}

describe('writeJson', () => {
  it('saves data that reads back the same', async () => {
    await writeJson(file, doc('Pagsusulit ñ 日本 🎉'))
    expect(await readJson(file)).toEqual(doc('Pagsusulit ñ 日本 🎉'))
  })

  it('replaces the old version and leaves no temporary file', async () => {
    await writeJson(file, doc('a much longer first title'))
    await writeJson(file, doc('b'))
    expect(await readJson(file)).toEqual(doc('b'))
    expect(await readdir(folder)).toEqual(['note.todo.json'])
  })

  it('keeps the last of many overlapping saves', async () => {
    await Promise.all(Array.from({ length: 25 }, (_, n) => writeJson(file, doc(`save ${n}`))))
    expect(await readJson(file)).toEqual(doc('save 24'))
    expect(await readdir(folder)).toEqual(['note.todo.json'])
  })

  it('saves the data as it was when called', async () => {
    const data = doc('before')
    const saving = writeJson(file, data)
    data.title = 'after'
    await saving
    expect(await readJson(file)).toEqual(doc('before'))
  })

  // Windows refuses to replace a read-only file. Other systems allow it.
  it.runIf(process.platform === 'win32')(
    'keeps the original when a save fails, then can save again',
    async () => {
      await writeJson(file, doc('original'))
      await chmod(file, 0o444)
      await expect(writeJson(file, doc('new'))).rejects.toThrow()
      expect(await readJson(file)).toEqual(doc('original'))
      expect(await readdir(folder)).toEqual(['note.todo.json'])

      await chmod(file, 0o666)
      await writeJson(file, doc('new'))
      expect(await readJson(file)).toEqual(doc('new'))
    }
  )

  it('does not recreate a folder that is gone', async () => {
    await expect(writeJson(join(folder, 'gone', 'a.todo.json'), doc('a'))).rejects.toThrow('ENOENT')
    expect(await readdir(folder)).toEqual([])
  })
})

describe('readJson', () => {
  it.each([
    ['an empty file', ''],
    ['half a document', '{"schemaVersion":1,"title":"cut o'],
    ['plain text', 'hello'],
    ['a list', '[]'],
    ['null', 'null'],
    ['no schema version', '{"title":"a"}'],
    ['a newer schema version', '{"schemaVersion":2}']
  ])('reports %s and leaves it untouched', async (_, text) => {
    await writeFile(file, text)
    await expect(readJson(file)).rejects.toThrow(UnreadableFileError)
    expect(await readFile(file, 'utf8')).toBe(text)
  })

  it('accepts a byte order mark', async () => {
    await writeFile(file, '\uFEFF{"schemaVersion":1}')
    expect(await readJson(file)).toEqual({ schemaVersion: 1 })
  })

  it('reports a missing file as missing, not unreadable', async () => {
    await expect(readJson(file)).rejects.toMatchObject({ code: 'ENOENT' })
  })
})
