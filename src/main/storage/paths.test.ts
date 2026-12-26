import { mkdir, mkdtemp, rm, symlink, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  docExtension,
  docTypeOf,
  isRootFolder,
  resolveInside,
  safeName,
  uniqueName,
  UnsafePathError
} from './paths'

describe('safeName', () => {
  it.each([
    ['01-27-2027', '01-27-2027'],
    ['MATA 2627', 'MATA 2627'],
    ['Pagsusulit ñ é 日本 🎉', 'Pagsusulit ñ é 日本 🎉'],
    ['Week 1/2: what? <draft>', 'Week 1-2- what- -draft-'],
    ['a\\b|c*d"e', 'a-b-c-d-e'],
    ['  two\n lines\t', 'two lines'],
    ['ends with dots...', 'ends with dots'],
    ['../../secret', '-..-secret'],
    ['.masterfolder', 'masterfolder'],
    ['CON', '_CON'],
    ['nul.notes', '_nul.notes'],
    ['com1', '_com1'],
    ['Console', 'Console']
  ])('turns %j into %j', (title, expected) => {
    expect(safeName(title, 'fallback')).toBe(expected)
  })

  it.each(['', '   ', '...', ' . '])('uses the fallback for %j', (title) => {
    expect(safeName(title, '01-27-2027')).toBe('01-27-2027')
  })

  it('shortens long titles without splitting an emoji', () => {
    expect([...safeName('🎉'.repeat(300), 'x')]).toEqual(Array(120).fill('🎉'))
  })
})

describe('uniqueName', () => {
  it('keeps a free name', () => {
    expect(uniqueName('Notes', '.todo.json', ['Other.todo.json'])).toBe('Notes.todo.json')
  })

  it('numbers a taken name, ignoring case', () => {
    const existing = ['notes.TODO.json', 'Notes (2).todo.json']
    expect(uniqueName('Notes', '.todo.json', existing)).toBe('Notes (3).todo.json')
  })

  it('works for folders', () => {
    expect(uniqueName('TINDIG', '', ['TINDIG'])).toBe('TINDIG (2)')
  })
})

describe('document file names', () => {
  it('matches each type to its ending', () => {
    expect(docExtension('plan')).toBe('.plan.json')
    expect(docTypeOf('SSB Site Plan.plan.json')).toBe('plan')
    expect(docTypeOf('01-27-2027.todo.json')).toBe('todo')
  })

  it.each(['notes.json', 'todo.json', 'a.todo.json.tmp', 'photo.png'])('ignores %j', (name) => {
    expect(docTypeOf(name)).toBeNull()
  })
})

it('recognises only the four root folders', () => {
  expect(['To do', 'Journal', 'Lectures', 'Plans'].every(isRootFolder)).toBe(true)
  expect(['', 'To do/MATA 2627', 'Other', '.masterfolder'].some(isRootFolder)).toBe(false)
})

describe('resolveInside', () => {
  let base: string
  let data: string

  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), 'master-folder-test-'))
    data = join(base, 'data')
    await mkdir(join(data, 'To do', 'MATA 2627'), { recursive: true })
    await mkdir(join(base, 'outside'))
  })

  afterEach(async () => {
    await rm(base, { recursive: true, force: true })
  })

  it.each(['To do', 'To do/MATA 2627', 'To do/New/Deep/file.todo.json'])(
    'allows %j',
    async (path) => {
      expect(await resolveInside(data, path)).toBe(join(data, ...path.split('/')))
    }
  )

  it.each([
    '',
    '..',
    '../outside',
    'To do/../../outside',
    'To do/..',
    'To do/./a',
    'To do//a',
    'To do/',
    'To do\\..\\..\\outside',
    '/etc/passwd',
    'C:/Windows',
    'C:\\Windows',
    '//server/share',
    'To do/file.json:stream',
    'To do/NUL',
    'To do/trailing.',
    'To do/a\0b',
    '.masterfolder/state.json',
    'Other/file.todo.json'
  ])('rejects %j', async (path) => {
    await expect(resolveInside(data, path)).rejects.toThrow(UnsafePathError)
  })

  it('rejects links that lead outside the data folder', async () => {
    await writeFile(join(base, 'outside', 'private.todo.json'), '{}')
    await symlink(join(base, 'outside'), join(data, 'To do', 'link'), 'junction')
    for (const path of ['To do/link', 'To do/link/private.todo.json', 'To do/link/new.todo.json']) {
      await expect(resolveInside(data, path)).rejects.toThrow(UnsafePathError)
    }
  })

  it('rejects broken links', async () => {
    await symlink(join(base, 'missing'), join(data, 'To do', 'broken'), 'junction')
    await expect(resolveInside(data, 'To do/broken/a.todo.json')).rejects.toThrow(UnsafePathError)
  })
})
