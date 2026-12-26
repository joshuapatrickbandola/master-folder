import {
  copyFile,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  symlink,
  utimes,
  writeFile
} from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { setTimeout as wait } from 'timers/promises'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDoc, readDoc, saveDoc } from './documents'
import {
  createFolder,
  deleteItem,
  ensureDataFolder,
  moveItem,
  renameFolder,
  scanFolders
} from './folders'
import { UnsafePathError } from './paths'

let base: string
let data: string

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'master-folder-test-'))
  data = join(base, 'Master Folder')
  await ensureDataFolder(data)
})

afterEach(async () => {
  await rm(base, { recursive: true, force: true })
})

async function newTodo(folder = 'To do', title = 'Notes', day = 1): Promise<string> {
  const now = new Date(2027, 0, day)
  const { path, doc } = await createDoc(data, 'todo', folder, now)
  return (await saveDoc(data, path, { ...doc, title }, now)).path
}

describe('ensureDataFolder', () => {
  it('creates the four root folders and keeps what is already there', async () => {
    const path = await newTodo()
    await rm(join(data, 'Plans'), { recursive: true })
    await ensureDataFolder(data)
    expect((await readdir(data)).sort()).toEqual(['Journal', 'Lectures', 'Plans', 'To do'])
    expect((await readDoc(data, path)).title).toBe('Notes')
  })
})

describe('scanFolders', () => {
  it('returns the empty root folders in the order of the design', async () => {
    const tree = await scanFolders(data)
    expect(tree.map((folder) => folder.path)).toEqual(['To do', 'Journal', 'Lectures', 'Plans'])
    expect(tree.every((folder) => !folder.docs.length && !folder.folders.length)).toBe(true)
  })

  it('lists nested folders by name and documents by last edit', async () => {
    for (const name of ['MATA 10', 'mata 9', 'ALPHA']) await createFolder(data, 'To do', name)
    await createFolder(data, 'To do/ALPHA', 'TINDIG')
    await newTodo('To do/ALPHA/TINDIG', 'Old', 1)
    await newTodo('To do/ALPHA/TINDIG', 'New', 3)
    await newTodo('To do/ALPHA/TINDIG', 'Middle', 2)

    const [todo] = await scanFolders(data)
    expect(todo.folders.map(({ name }) => name)).toEqual(['ALPHA', 'mata 9', 'MATA 10'])
    const tindig = todo.folders[0].folders[0]
    expect(tindig.path).toBe('To do/ALPHA/TINDIG')
    expect(tindig.docs.map(({ title }) => title)).toEqual(['New', 'Middle', 'Old'])
    expect(tindig.docs[0]).toEqual({
      id: expect.any(String),
      type: 'todo',
      title: 'New',
      path: 'To do/ALPHA/TINDIG/New.todo.json',
      updatedAt: new Date(2027, 0, 3).toISOString()
    })
  })

  it('reports unreadable documents untouched and still lists the rest', async () => {
    const good = await newTodo()
    await writeFile(join(data, 'To do', 'broken.todo.json'), '{"half')
    await writeFile(join(data, 'To do', 'photo.png'), 'x')
    const [todo] = await scanFolders(data)
    expect(todo.docs.map(({ path }) => path)).toEqual([good])
    expect(todo.unreadable).toEqual(['To do/broken.todo.json'])
    expect(await readFile(join(data, 'To do', 'broken.todo.json'), 'utf8')).toBe('{"half')
  })

  it('shows changes made in File Explorer', async () => {
    await newTodo()
    await mkdir(join(data, 'To do', 'Made outside'))
    await rename(join(data, 'To do/Notes.todo.json'), join(data, 'To do/Made outside/a.todo.json'))
    const [todo] = await scanFolders(data)
    expect(todo.docs).toEqual([])
    expect(todo.folders[0].docs[0].path).toBe('To do/Made outside/a.todo.json')
  })

  it('does not follow links out of the data folder', async () => {
    await mkdir(join(base, 'outside'))
    await symlink(join(base, 'outside'), join(data, 'To do', 'link'), 'junction')
    expect((await scanFolders(data))[0].folders).toEqual([])
  })
})

describe('documents with the same title', () => {
  const titles = async (): Promise<string[]> =>
    (await scanFolders(data))[0].docs.map(({ title }) => title).sort()

  it('get the number of their file name', async () => {
    for (let i = 0; i < 3; i++) await createDoc(data, 'todo', 'To do')
    expect(await titles()).toEqual(['Untitled', 'Untitled (2)', 'Untitled (3)'])
  })

  it('keep a title that ends in a number, and names given in File Explorer', async () => {
    const { path, doc } = await createDoc(data, 'todo', 'To do')
    const named = await saveDoc(data, path, { ...doc, title: 'Week: 1 (2)' })
    expect(await titles()).toEqual(['Week: 1 (2)'])
    const other = await createDoc(data, 'todo', 'To do')
    await saveDoc(data, other.path, { ...other.doc, title: 'week: 1 (2)' })
    expect(await titles()).toEqual(['Week: 1 (2)', 'week: 1 (2) (2)'])
    await rename(join(data, named.path), join(data, 'To do', 'Other (7).todo.json'))
    expect(await titles()).toEqual(['Week: 1 (2)', 'week: 1 (2) (2)'])
  })
})

describe('documents copied in File Explorer', () => {
  // Copies like File Explorer: the copy keeps the edit time but is created now.
  async function copyLater(from: string, to: string): Promise<void> {
    const { atime, mtime } = await stat(join(data, from))
    await wait(50)
    await copyFile(join(data, from), join(data, to))
    await utimes(join(data, to), atime, mtime)
  }

  async function idOf(path: string): Promise<string> {
    return (await readDoc(data, path)).id
  }

  it('gives only the copy a new id and changes nothing else', async () => {
    const path = await newTodo()
    const original = await readDoc(data, path)
    await copyLater(path, 'To do/A copy.todo.json')

    const [todo] = await scanFolders(data)
    const copy = await readDoc(data, 'To do/A copy.todo.json')
    expect(await readDoc(data, path)).toEqual(original)
    expect(copy).toEqual({ ...original, id: copy.id })
    expect(copy.id).not.toBe(original.id)
    expect(todo.docs.map(({ id }) => id).sort()).toEqual([original.id, copy.id].sort())

    await scanFolders(data)
    expect(await idOf('To do/A copy.todo.json')).toBe(copy.id)
  })

  it('still knows the original when it was edited after copying', async () => {
    const path = await newTodo()
    const original = await readDoc(data, path)
    await copyLater(path, 'To do/A copy.todo.json')
    await wait(50)
    const edited = await saveDoc(data, path, { ...original, title: 'Edited' })

    await scanFolders(data)
    expect(await idOf(edited.path)).toBe(original.id)
    expect(await idOf('To do/A copy.todo.json')).not.toBe(original.id)
  })

  it('separates several copies, including in other folders', async () => {
    const path = await newTodo()
    const id = await idOf(path)
    await createFolder(data, 'To do', 'A')
    const copies = ['To do/1.todo.json', 'To do/A/2.todo.json', 'To do/A/3.todo.json']
    for (const copy of copies) await copyLater(path, copy)

    await scanFolders(data)
    expect(await idOf(path)).toBe(id)
    expect(new Set([id, ...(await Promise.all(copies.map(idOf)))]).size).toBe(4)
  })
})

describe('createFolder', () => {
  it('cleans the name and numbers duplicates, ignoring case', async () => {
    expect(await createFolder(data, 'To do', 'MATA 26/27')).toBe('To do/MATA 26-27')
    expect(await createFolder(data, 'To do', 'mata 26/27')).toBe('To do/mata 26-27 (2)')
    expect(await createFolder(data, 'To do', ' ')).toBe('To do/New folder')
  })

  it('refuses places outside the root folders', async () => {
    for (const parent of ['', '..', 'Other', '.masterfolder']) {
      await expect(createFolder(data, parent, 'a')).rejects.toThrow(UnsafePathError)
    }
  })
})

describe('renameFolder', () => {
  it('renames a folder and keeps its contents', async () => {
    await createFolder(data, 'To do', 'Old')
    await newTodo('To do/Old')
    expect(await renameFolder(data, 'To do/Old', 'New')).toBe('To do/New')
    expect((await readDoc(data, 'To do/New/Notes.todo.json')).title).toBe('Notes')
    expect(await readdir(join(data, 'To do'))).toEqual(['New'])
  })

  it('handles taken names, capital letters and empty names', async () => {
    await createFolder(data, 'To do', 'A')
    await createFolder(data, 'To do', 'B')
    expect(await renameFolder(data, 'To do/B', 'a')).toBe('To do/a (2)')
    expect(await renameFolder(data, 'To do/A', 'a')).toBe('To do/a')
    expect(await renameFolder(data, 'To do/a', '  ')).toBe('To do/a')
    expect((await readdir(join(data, 'To do'))).sort()).toEqual(['a', 'a (2)'])
  })
})

describe('moveItem', () => {
  it('moves documents and folders', async () => {
    await createFolder(data, 'To do', 'A')
    await createFolder(data, 'To do', 'B')
    await newTodo()
    expect(await moveItem(data, 'To do/Notes.todo.json', 'To do/A')).toBe('To do/A/Notes.todo.json')
    expect(await moveItem(data, 'To do/A', 'To do/B')).toBe('To do/B/A')
    expect((await readDoc(data, 'To do/B/A/Notes.todo.json')).title).toBe('Notes')
  })

  it('numbers a moved item instead of replacing another', async () => {
    await createFolder(data, 'To do', 'A')
    await newTodo()
    await newTodo('To do/A')
    expect(await moveItem(data, 'To do/Notes.todo.json', 'To do/A')).toBe(
      'To do/A/Notes (2).todo.json'
    )
    expect(await readdir(join(data, 'To do', 'A'))).toHaveLength(2)
  })

  it('does nothing when the item is already there', async () => {
    const path = await newTodo()
    expect(await moveItem(data, path, 'To do')).toBe(path)
  })

  it('refuses another root folder, itself, and a document as the target', async () => {
    const path = await newTodo()
    await createFolder(data, 'To do', 'A')
    await createFolder(data, 'To do/A', 'Inner')
    await createFolder(data, 'To do', 'AB')
    await expect(moveItem(data, path, 'Journal')).rejects.toThrow('only move within "To do"')
    await expect(moveItem(data, 'To do/A', 'Journal')).rejects.toThrow('only move within "To do"')
    await expect(moveItem(data, 'To do/A', 'To do/A')).rejects.toThrow('into itself')
    await expect(moveItem(data, 'To do/A', 'To do/a/Inner')).rejects.toThrow('into itself')
    await expect(moveItem(data, 'To do/A', path)).rejects.toThrow('not a folder')
    expect(await moveItem(data, 'To do/A', 'To do/AB')).toBe('To do/AB/A')
  })
})

describe('deleteItem', () => {
  it('passes the full path to the Recycle Bin and erases nothing itself', async () => {
    const path = await newTodo()
    const recycle = vi.fn(async () => {})
    await deleteItem(data, path, recycle)
    expect(recycle).toHaveBeenCalledExactlyOnceWith(join(data, 'To do', 'Notes.todo.json'))
    expect(await readdir(join(data, 'To do'))).toEqual(['Notes.todo.json'])
  })

  it('reports a Recycle Bin failure', async () => {
    const path = await newTodo()
    const recycle = (): Promise<void> => Promise.reject(new Error('bin failed'))
    await expect(deleteItem(data, path, recycle)).rejects.toThrow('bin failed')
  })
})

it('never changes root folders, other files or anything outside', async () => {
  await writeFile(join(data, 'To do', 'photo.png'), 'x')
  const recycle = vi.fn(async () => {})
  for (const root of ['To do', 'Journal', 'Lectures', 'Plans']) {
    await expect(renameFolder(data, root, 'x')).rejects.toThrow('root folder')
    await expect(moveItem(data, root, 'To do')).rejects.toThrow('root folder')
    await expect(deleteItem(data, root, recycle)).rejects.toThrow('root folder')
  }
  await expect(deleteItem(data, 'To do/photo.png', recycle)).rejects.toThrow('not a Master Folder')
  for (const path of ['', '..', 'To do/..', 'To do/', '.masterfolder']) {
    await expect(deleteItem(data, path, recycle)).rejects.toThrow(UnsafePathError)
  }
  expect(recycle).not.toHaveBeenCalled()
})
