import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { OpenedDoc } from '../../../shared/api'
import type { Doc } from '../../../shared/types'
import { createAutosave, type Autosave } from './autosave'

function doc(title: string): Doc {
  return {
    schemaVersion: 1,
    id: 'id',
    type: 'todo',
    title,
    subtitle: '',
    createdAt: '',
    updatedAt: '',
    items: []
  }
}

/** A save that finishes only when the test says so. */
interface PendingSave {
  path: string
  title: string
  finish: () => Promise<void>
  fail: () => Promise<void>
}

let saves: PendingSave[]
let saved: string[]
let errors: unknown[]
let autosave: Autosave

beforeEach(() => {
  vi.useFakeTimers()
  saves = []
  saved = []
  errors = []
  autosave = createAutosave({
    path: 'To do/a',
    save: (path, doc) =>
      new Promise<OpenedDoc>((resolve, reject) => {
        const settle = async (action: () => void): Promise<void> => {
          action()
          await vi.advanceTimersByTimeAsync(0)
        }
        saves.push({
          path,
          title: doc.title,
          finish: () => settle(() => resolve({ path: `To do/${doc.title}`, doc })),
          fail: () => settle(() => reject(new Error('Disk full')))
        })
      }),
    onSaved: ({ doc }) => saved.push(doc.title),
    onError: (problem) => errors.push(problem)
  })
})

afterEach(() => {
  vi.useRealTimers()
})

it('saves once, half a second after the last edit', async () => {
  autosave.edit(doc('a'))
  await vi.advanceTimersByTimeAsync(400)
  autosave.edit(doc('ab'))
  await vi.advanceTimersByTimeAsync(499)
  expect(saves).toHaveLength(0)
  await vi.advanceTimersByTimeAsync(1)
  expect(saves.map(({ title }) => title)).toEqual(['ab'])
})

it('saves at once when asked, and only once', async () => {
  autosave.edit(doc('a'))
  const done = autosave.flush()
  expect(saves).toHaveLength(1)
  await saves[0].finish()
  expect(await done).toBe(true)
  await vi.advanceTimersByTimeAsync(10_000)
  expect(saves).toHaveLength(1)
})

it('has nothing to save without an edit', async () => {
  expect(await autosave.flush()).toBe(true)
  expect(saves).toHaveLength(0)
})

it('waits for a running save, then saves the edits made during it', async () => {
  autosave.edit(doc('a'))
  const done = autosave.flush()
  autosave.edit(doc('b'))
  autosave.edit(doc('c'))
  await vi.advanceTimersByTimeAsync(1000)
  expect(saves).toHaveLength(1)

  await saves[0].finish()
  expect(saves.map(({ title }) => title)).toEqual(['a', 'c'])
  await saves[1].finish()
  expect(await done).toBe(true)
  expect(saved).toEqual(['a', 'c'])
})

it('uses the new path after a save or a move', async () => {
  autosave.edit(doc('new title'))
  autosave.flush()
  await saves[0].finish()
  autosave.edit(doc('again'))
  autosave.flush()
  expect(saves[1].path).toBe('To do/new title')
  await saves[1].finish()

  autosave.setPath('To do/Folder/again')
  autosave.edit(doc('again'))
  autosave.flush()
  expect(saves[2].path).toBe('To do/Folder/again')
})

it('keeps the edits after a failed save and tries again', async () => {
  autosave.edit(doc('a'))
  const done = autosave.flush()
  await saves[0].fail()
  expect(await done).toBe(false)
  expect(errors).toHaveLength(1)
  expect(autosave.unsaved()?.title).toBe('a')

  await vi.advanceTimersByTimeAsync(5000)
  expect(saves.map(({ title }) => title)).toEqual(['a', 'a'])
  await saves[1].finish()
  expect(autosave.unsaved()).toBeNull()
})

it('keeps the newest edits when an older save fails', async () => {
  autosave.edit(doc('a'))
  autosave.flush()
  autosave.edit(doc('b'))
  await saves[0].fail()
  expect(autosave.unsaved()?.title).toBe('b')
})

it('reports edits as unsaved until they are on disk', async () => {
  expect(autosave.unsaved()).toBeNull()
  autosave.edit(doc('a'))
  autosave.flush()
  expect(autosave.unsaved()?.title).toBe('a')
  await saves[0].finish()
  expect(autosave.unsaved()).toBeNull()
})

it('stops saving after a discard, even if a save was running', async () => {
  autosave.edit(doc('a'))
  autosave.discard()
  await vi.advanceTimersByTimeAsync(10_000)
  expect(saves).toHaveLength(0)

  autosave.edit(doc('b'))
  autosave.flush()
  autosave.discard()
  await saves[0].fail()
  await vi.advanceTimersByTimeAsync(10_000)
  expect(saves).toHaveLength(1)
  expect(errors).toHaveLength(0)
})
