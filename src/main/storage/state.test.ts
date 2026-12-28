import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AppState } from '../../shared/types'
import { defaultState, moveFolderState, readState, writeState } from './state'

let data: string
let appFolder: string

beforeEach(async () => {
  data = await mkdtemp(join(tmpdir(), 'master-folder-test-'))
  appFolder = join(data, '.masterfolder')
})

afterEach(async () => {
  await rm(data, { recursive: true, force: true })
})

const example: AppState = {
  schemaVersion: 1,
  pins: [
    { kind: 'doc', id: 'a' },
    { kind: 'folder', path: 'To do/MATA 2627' }
  ],
  openTabs: ['a', 'b'],
  activeTab: 'b',
  theme: 'dark',
  sidebarCollapsed: true
}

describe('readState and writeState', () => {
  it('starts with defaults and writes nothing', async () => {
    expect(await readState(data)).toEqual(defaultState())
    expect(await readdir(data)).toEqual([])
  })

  it('reads back what was saved', async () => {
    await writeState(data, example)
    expect(await readState(data)).toEqual(example)
    expect(await readdir(appFolder)).toEqual(['state.json'])
  })

  it.each([
    ['half a file', '{"schemaVersion":1,"pins":['],
    ['a newer version', '{"schemaVersion":2}'],
    ['missing settings', '{"schemaVersion":1}'],
    ['a bad size', JSON.stringify({ ...example, zoom: 40 })],
    ['a bad page size', JSON.stringify({ ...example, pageZoom: '1' })],
    ['a bad pin', JSON.stringify({ ...example, pins: [{ kind: 'folder' }] })]
  ])('sets %s aside and starts with defaults', async (_, text) => {
    await mkdir(appFolder)
    await writeFile(join(appFolder, 'state.json'), text)
    const now = new Date('2027-01-27T09:30:00.000Z')
    expect(await readState(data, now)).toEqual(defaultState())
    const kept = 'state.damaged-2027-01-27T09-30-00-000Z.json'
    expect(await readdir(appFolder)).toEqual([kept])
    expect(await readFile(join(appFolder, kept), 'utf8')).toBe(text)
  })

  it('keeps the size of the app and of pages', async () => {
    const sizes = { zoom: 1.25, pageZoom: 0.9 }
    await writeState(data, { ...example, ...sizes })
    expect(await readState(data)).toEqual({ ...example, ...sizes })
  })

  it('does not treat a file it cannot open as damaged', async () => {
    // A folder in the file's place gives a disk error, as a locked file would.
    await mkdir(join(appFolder, 'state.json'), { recursive: true })
    await expect(readState(data)).rejects.toThrow()
    expect(await readdir(appFolder)).toEqual(['state.json'])
  })

  it('refuses to save an invalid state', async () => {
    await writeState(data, example)
    const bad = { ...example, theme: 'blue' } as unknown as AppState
    await expect(writeState(data, bad)).rejects.toThrow('not valid')
    expect(await readState(data)).toEqual(example)
  })

  it('saves the state as it was when called', async () => {
    const state = structuredClone(example)
    const saving = writeState(data, state)
    state.openTabs.push('c')
    await saving
    expect(await readState(data)).toEqual(example)
  })

  it('keeps the last of many overlapping saves', async () => {
    const saves = Array.from({ length: 25 }, (_, n) => ({ ...example, openTabs: [`tab ${n}`] }))
    await Promise.all(saves.map((state) => writeState(data, state)))
    expect((await readState(data)).openTabs).toEqual(['tab 24'])
  })
})

describe('moveFolderState', () => {
  it('updates the folder and folders inside it, and nothing else', () => {
    const paths = ['To do/A', 'To do/A/Inner', 'To do/AB', 'To do', 'Journal/A']
    const pins: AppState['pins'] = paths.map((path) => ({ kind: 'folder', path }))
    const state: AppState = { ...example, pins: [{ kind: 'doc', id: 'To do/A' }, ...pins] }
    const before = structuredClone(state)

    expect(moveFolderState(state, 'To do/A', 'To do/B/New').pins).toEqual([
      { kind: 'doc', id: 'To do/A' },
      { kind: 'folder', path: 'To do/B/New' },
      { kind: 'folder', path: 'To do/B/New/Inner' },
      { kind: 'folder', path: 'To do/AB' },
      { kind: 'folder', path: 'To do' },
      { kind: 'folder', path: 'Journal/A' }
    ])
    expect(state).toEqual(before)
    expect(moveFolderState(state, 'To do/A', 'To do/B')).not.toHaveProperty('folderColors')
  })

  it('updates the colors of the folder and folders inside it', () => {
    const folderColors = { 'To do/A': '#ffb8d2', 'To do/A/In': '#b5ecb0', 'To do/AB': '#aaaaaa' }
    expect(
      moveFolderState({ ...example, folderColors }, 'to do/a', 'To do/C').folderColors
    ).toEqual({ 'To do/C': '#ffb8d2', 'To do/C/In': '#b5ecb0', 'To do/AB': '#aaaaaa' })
  })
})
