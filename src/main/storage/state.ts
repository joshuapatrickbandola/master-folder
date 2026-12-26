// Remembers pins, open tabs, theme and sidebar state in .masterfolder/state.json.
import { mkdir } from 'fs/promises'
import { join } from 'path'
import type { AppState } from '../../shared/types'
import { oneAtATime } from './documents'
import { readJson, renameWithRetry, UnreadableFileError, writeJson } from './files'

const APP_FOLDER = '.masterfolder'
const STATE_FILE = 'state.json'

export function defaultState(): AppState {
  return {
    schemaVersion: 1,
    pins: [],
    openTabs: [],
    activeTab: null,
    theme: 'light',
    sidebarCollapsed: false
  }
}

/**
 * Reads the app state, or the defaults on first start. A damaged file is set aside
 * under another name so the app can still open and nothing is lost.
 */
export async function readState(dataFolder: string, now = new Date()): Promise<AppState> {
  const file = join(dataFolder, APP_FOLDER, STATE_FILE)
  try {
    const data: unknown = await readJson(file)
    if (isState(data)) return data
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return defaultState()
    // A busy file is not damaged. Using defaults here would erase the real state later.
    if (!(error instanceof UnreadableFileError)) throw error
  }

  const time = now.toISOString().replace(/[:.]/g, '-')
  await renameWithRetry(file, join(dataFolder, APP_FOLDER, `state.damaged-${time}.json`))
  return defaultState()
}

/** Saves the app state. Saves run in the order they were asked for. */
export async function writeState(dataFolder: string, state: AppState): Promise<void> {
  if (!isState(state)) throw new Error('The new app state is not valid')
  // Copied now, so changes made while waiting do not slip into this save.
  const copy = structuredClone(state)
  await oneAtATime(async () => {
    await mkdir(join(dataFolder, APP_FOLDER), { recursive: true })
    await writeJson(join(dataFolder, APP_FOLDER, STATE_FILE), copy)
  })
}

/** Updates pins after a folder moves, including pins to folders inside it. */
export function movePinnedFolder(state: AppState, from: string, to: string): AppState {
  const oldPath = from.toLowerCase()
  const pins = state.pins.map((pin) => {
    if (pin.kind !== 'folder') return pin
    const path = pin.path.toLowerCase()
    if (path !== oldPath && !path.startsWith(`${oldPath}/`)) return pin
    return { ...pin, path: to + pin.path.slice(from.length) }
  })
  return { ...state, pins }
}

function isState(data: unknown): data is AppState {
  if (typeof data !== 'object' || data === null) return false
  const state = data as Record<string, unknown>
  return (
    state.schemaVersion === 1 &&
    Array.isArray(state.pins) &&
    state.pins.every(isPin) &&
    Array.isArray(state.openTabs) &&
    state.openTabs.every((id) => typeof id === 'string') &&
    (state.activeTab === null || typeof state.activeTab === 'string') &&
    (state.theme === 'light' || state.theme === 'dark') &&
    typeof state.sidebarCollapsed === 'boolean'
  )
}

function isPin(data: unknown): boolean {
  if (typeof data !== 'object' || data === null) return false
  const pin = data as Record<string, unknown>
  if (pin.kind === 'doc') return typeof pin.id === 'string'
  return pin.kind === 'folder' && typeof pin.path === 'string'
}
