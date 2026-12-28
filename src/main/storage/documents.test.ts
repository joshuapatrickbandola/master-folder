import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { DocType, TodoDoc } from '../../shared/types'
import { createDoc, oneAtATime, readDoc, removeBlankDoc, saveDoc } from './documents'
import { UnreadableFileError } from './files'
import { UnsafePathError } from './paths'

const JAN_27 = new Date(2027, 0, 27, 9, 30)
const JAN_28 = new Date(2027, 0, 28, 9, 30)

let data: string

beforeEach(async () => {
  data = await mkdtemp(join(tmpdir(), 'master-folder-test-'))
  await mkdir(join(data, 'To do', 'MATA 2627'), { recursive: true })
  for (const name of ['Journal', 'Lectures', 'Plans']) await mkdir(join(data, name))
})

afterEach(async () => {
  await rm(data, { recursive: true, force: true })
})

async function newTodo(folder = 'To do'): Promise<{ path: string; doc: TodoDoc }> {
  const { path, doc } = await createDoc(data, 'todo', folder, JAN_27)
  return { path, doc: doc as TodoDoc }
}

describe('createDoc', () => {
  it.each<[DocType, string, string, object]>([
    ['todo', 'To do', 'Untitled.todo.json', { items: [{ text: '', notes: '', done: false }] }],
    ['journal', 'Journal', 'Untitled.journal.json', { content: null }],
    ['lecture', 'Lectures', 'Untitled.lecture.json', { content: null }],
    ['plan', 'Plans', 'Untitled.plan.json', { nodes: [], edges: [] }]
  ])('creates a %s that opens again', async (type, folder, fileName, contents) => {
    const { path, doc } = await createDoc(data, type, folder, JAN_27)
    expect(path).toBe(`${folder}/${fileName}`)
    expect(doc).toMatchObject({ type, title: 'Untitled', subtitle: '', ...contents })
    expect(await readDoc(data, path)).toEqual(doc)
  })

  it('creates documents in nested folders', async () => {
    expect((await newTodo('To do/MATA 2627')).path).toBe('To do/MATA 2627/Untitled.todo.json')
  })

  it('gives documents made at the same moment their own names and ids', async () => {
    const made = await Promise.all([newTodo(), newTodo(), newTodo()])
    expect(made.map(({ path }) => path)).toEqual([
      'To do/Untitled.todo.json',
      'To do/Untitled (2).todo.json',
      'To do/Untitled (3).todo.json'
    ])
    expect(new Set(made.map(({ doc }) => doc.id)).size).toBe(3)
  })

  it('refuses the wrong root folder, unsafe paths and missing folders', async () => {
    await expect(createDoc(data, 'todo', 'Journal')).rejects.toThrow('cannot be created')
    await expect(createDoc(data, 'todo', 'To do/../..')).rejects.toThrow(UnsafePathError)
    await expect(createDoc(data, 'todo', 'To do/Missing')).rejects.toThrow('ENOENT')
  })
})

describe('saveDoc', () => {
  it('saves changes and updates the edited time', async () => {
    const { path, doc } = await newTodo()
    const items = [{ id: 'a', text: 'Buy paper', notes: 'A4', done: true }]
    const result = await saveDoc(data, path, { ...doc, items }, JAN_28)
    expect(result.path).toBe(path)
    expect(result.doc).toEqual({ ...doc, items, updatedAt: JAN_28.toISOString() })
    expect(await readDoc(data, path)).toEqual(result.doc)
  })

  it('renames the file when the title changes, keeping the exact title', async () => {
    const { path, doc } = await newTodo('To do/MATA 2627')
    const result = await saveDoc(data, path, { ...doc, title: 'Week 1/2: what?' })
    expect(result.path).toBe('To do/MATA 2627/Week 1-2- what-.todo.json')
    expect((await readDoc(data, result.path)).title).toBe('Week 1/2: what?')
    expect(await readdir(join(data, 'To do', 'MATA 2627'))).toEqual(['Week 1-2- what-.todo.json'])
  })

  it('numbers the file when another document has the name', async () => {
    const first = await newTodo()
    const second = await newTodo()
    await saveDoc(data, first.path, { ...first.doc, title: 'Notes' })
    const result = await saveDoc(data, second.path, { ...second.doc, title: 'notes' })
    expect(result.path).toBe('To do/notes (2).todo.json')
    expect(await readdir(join(data, 'To do'))).toHaveLength(3)
  })

  it('can change only the capital letters of a title', async () => {
    const { path, doc } = await newTodo()
    const lower = await saveDoc(data, path, { ...doc, title: 'notes' })
    const upper = await saveDoc(data, lower.path, { ...lower.doc, title: 'Notes' })
    expect(upper.path).toBe('To do/Notes.todo.json')
    expect(await readdir(join(data, 'To do'))).toContain('Notes.todo.json')
  })

  it('goes back to Untitled when the title is empty', async () => {
    const { path, doc } = await newTodo()
    const named = await saveDoc(data, path, { ...doc, title: 'Notes' })
    const cleared = await saveDoc(data, named.path, { ...named.doc, title: '  ' }, JAN_28)
    expect(cleared.doc.title).toBe('Untitled')
    expect(cleared.path).toBe('To do/Untitled.todo.json')
  })

  it('keeps a name given in File Explorer when only the contents change', async () => {
    const { path, doc } = await newTodo()
    await rename(join(data, path), join(data, 'To do', 'My name.todo.json'))
    const result = await saveDoc(data, 'To do/My name.todo.json', { ...doc, subtitle: 'x' })
    expect(result.path).toBe('To do/My name.todo.json')
  })

  it('does not bring back a file that was deleted', async () => {
    const { path, doc } = await newTodo()
    await rm(join(data, path))
    await expect(saveDoc(data, path, doc)).rejects.toThrow('ENOENT')
    expect(await readdir(join(data, 'To do'))).toEqual(['MATA 2627'])
  })

  it('does not overwrite a different document, a damaged file or bad contents', async () => {
    const first = await newTodo()
    const second = await newTodo()
    const before = await readFile(join(data, first.path), 'utf8')
    await expect(saveDoc(data, first.path, second.doc)).rejects.toThrow('different document')
    const bad = { ...first.doc, items: [{ text: 1 }] } as unknown as TodoDoc
    await expect(saveDoc(data, first.path, bad)).rejects.toThrow('not valid')
    expect(await readFile(join(data, first.path), 'utf8')).toBe(before)

    await writeFile(join(data, first.path), '{"broken')
    await expect(saveDoc(data, first.path, first.doc)).rejects.toThrow(UnreadableFileError)
    expect(await readFile(join(data, first.path), 'utf8')).toBe('{"broken')
  })

  it('cannot change the type or creation time', async () => {
    const { path, doc } = await newTodo()
    const changed = { ...doc, createdAt: JAN_28.toISOString() }
    expect((await saveDoc(data, path, changed)).doc.createdAt).toBe(doc.createdAt)
  })

  it('saves the document as it was when called', async () => {
    const { path, doc } = await newTodo()
    const saving = saveDoc(data, path, doc)
    doc.subtitle = 'typed later'
    expect((await saving).doc.subtitle).toBe('')
  })
})

describe('readDoc', () => {
  it('reports contents that do not match the file ending', async () => {
    const { path, doc } = await newTodo()
    await writeFile(join(data, 'Plans', 'a.plan.json'), await readFile(join(data, path)))
    await writeFile(join(data, 'To do', 'b.todo.json'), JSON.stringify({ ...doc, items: 'none' }))
    await writeFile(join(data, 'To do', 'c.json'), JSON.stringify(doc))
    for (const bad of ['Plans/a.plan.json', 'To do/b.todo.json', 'To do/c.json']) {
      await expect(readDoc(data, bad)).rejects.toThrow(UnreadableFileError)
    }
  })
})

it('continues with later changes after one fails', async () => {
  const failing = oneAtATime(() => Promise.reject(new Error('failed')))
  const next = oneAtATime(async () => 'done')
  await expect(failing).rejects.toThrow('failed')
  expect(await next).toBe('done')
})

describe('removeBlankDoc', () => {
  it.each<[DocType, string]>([
    ['todo', 'To do'],
    ['journal', 'Journal'],
    ['lecture', 'Lectures'],
    ['plan', 'Plans']
  ])('removes a new %s', async (type, folder) => {
    const { path, doc } = await createDoc(data, type, folder, JAN_27)
    expect(await removeBlankDoc(data, path, doc.id)).toBe(true)
    expect((await readdir(join(data, folder))).filter((name) => name.endsWith('.json'))).toEqual([])
  })

  it('keeps a document with a title, a subtitle or something in it', async () => {
    const item = { id: '1', text: 'Milk', notes: '', done: false }
    for (const change of [{ title: 'Shopping' }, { subtitle: 'Today' }, { items: [item] }]) {
      const { path, doc } = await newTodo()
      const saved = await saveDoc(data, path, { ...doc, ...change }, JAN_28)
      expect(await removeBlankDoc(data, saved.path, doc.id)).toBe(false)
      expect(await readDoc(data, saved.path)).toEqual(saved.doc)
    }
  })

  it('keeps another document that has the path now', async () => {
    const { path, doc } = await newTodo()
    expect(await removeBlankDoc(data, path, 'other')).toBe(false)
    expect(await readDoc(data, path)).toEqual(doc)
  })
})
