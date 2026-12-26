import { mkdir, mkdtemp, readdir, rename, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { Doc, TodoDoc } from '../../shared/types'
import { createDoc, readDoc } from './documents'
import { UnreadableFileError } from './files'
import { ensureDataFolder } from './folders'
import { saveOrRestore } from './recover'

let data: string

beforeEach(async () => {
  data = await mkdtemp(join(tmpdir(), 'master-folder-test-'))
  await ensureDataFolder(data)
  await mkdir(join(data, 'To do', 'Week 1'))
})

afterEach(() => rm(data, { recursive: true, force: true }))

const newTodo = (): ReturnType<typeof createDoc> => createDoc(data, 'todo', 'To do/Week 1')

it('saves as usual while the file is there', async () => {
  const { path, doc } = await newTodo()
  const saved = await saveOrRestore(data, path, { ...doc, subtitle: 'x' } as Doc)
  expect(saved.path).toBe(path)
  expect((await readDoc(data, path)).subtitle).toBe('x')
})

it('makes the file again if it was deleted', async () => {
  const { path, doc } = await newTodo()
  await rm(join(data, path))
  const saved = await saveOrRestore(data, path, { ...doc, title: 'Plan: A', subtitle: 'typed' })
  expect(saved.path).toBe('To do/Week 1/Plan- A.todo.json')
  expect(await readDoc(data, saved.path)).toEqual(saved.doc)
  expect(saved.doc).toMatchObject({ id: doc.id, subtitle: 'typed', createdAt: doc.createdAt })
})

it('makes its folder again too, but never replaces another file', async () => {
  const { path, doc } = await newTodo()
  await rm(join(data, 'To do', 'Week 1'), { recursive: true })
  expect((await saveOrRestore(data, path, doc)).path).toBe(path)

  await rm(join(data, path))
  await writeFile(join(data, path), 'something else')
  await expect(saveOrRestore(data, path, doc)).rejects.toThrow(UnreadableFileError)
  await rm(join(data, path))
  const other = await newTodo()
  await expect(saveOrRestore(data, path, doc)).rejects.toThrow('different document')
  expect((await readDoc(data, other.path)).id).toBe(other.doc.id)
})

it('follows a file that was moved, instead of making a second one', async () => {
  const { path, doc } = await newTodo()
  await writeFile(join(data, 'To do', 'broken.todo.json'), '{')
  await rename(join(data, path), join(data, 'To do', 'Moved.todo.json'))
  const saved = await saveOrRestore(data, path, { ...doc, subtitle: 'x' } as Doc)
  expect(saved.path).toBe('To do/Moved.todo.json')
  expect(saved.doc.subtitle).toBe('x')
  expect(await readdir(join(data, 'To do', 'Week 1'))).toEqual([])
})

it('makes nothing if the whole folder is gone, such as an unplugged drive', async () => {
  const { path, doc } = await newTodo()
  await rm(data, { recursive: true })
  await expect(saveOrRestore(data, path, doc)).rejects.toThrow()
  await expect(readdir(data)).rejects.toThrow()
})

it('leaves nothing behind if the contents are not valid', async () => {
  const { path, doc } = await newTodo()
  await rm(join(data, path))
  const bad = { ...doc, items: [{ text: 1 }] } as unknown as TodoDoc
  await expect(saveOrRestore(data, path, bad)).rejects.toThrow(UnreadableFileError)
  expect(await readdir(join(data, 'To do', 'Week 1'))).toEqual([])
})
