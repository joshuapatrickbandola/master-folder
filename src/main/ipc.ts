// Answers requests from the page. The storage code checks every path it is given.
import { app, BrowserWindow, ipcMain, nativeTheme, shell } from 'electron'
import { API_METHODS, apiChannel, type Api, type MovedItem } from '../shared/api'
import type { AppState } from '../shared/types'
import { imageUrl } from './imageProtocol'
import { changeLibrary, type Library } from './library'
import { createDoc, readDoc, removeBlankDoc } from './storage/documents'
import { createFolder, deleteItem, moveItem, renameFolder, scanFolders } from './storage/folders'
import { addImage } from './storage/images'
import {
  changePasscode,
  lockJournals,
  readLock,
  removePasscode,
  setPasscode,
  unlockJournals
} from './storage/journals'
import { saveOrRestore } from './storage/recover'
import { moveFolderState, readState, writeState } from './storage/state'

export function registerApi(library: Library): void {
  /** Updates the pins and colors of folders after a rename or move. */
  async function withState(oldPath: string, change: Promise<string>): Promise<MovedItem> {
    const path = await change
    const state = await readState(library.folder)
    if (path === oldPath) return { path, state }

    const updated = moveFolderState(state, oldPath, path)
    await writeState(library.folder, updated)
    return { path, state: updated }
  }

  function applyZoom({ zoom = 1 }: AppState): void {
    for (const window of BrowserWindow.getAllWindows()) window.webContents.setZoomFactor(zoom)
  }

  const api: Api = {
    scanFolders: () => scanFolders(library.folder),

    createDoc: (type, folder) => createDoc(library.folder, type, folder),
    readDoc: (path) => readDoc(library.folder, path),
    saveDoc: (path, doc) => saveOrRestore(library.folder, path, doc),
    removeBlankDoc: (path, id) => removeBlankDoc(library.folder, path, id),
    addImage: async (docId, docType, name, data) =>
      imageUrl(await addImage(library.folder, docId, docType, name, data)),

    createFolder: (parent, name) => createFolder(library.folder, parent, name),
    renameFolder: (path, name) => withState(path, renameFolder(library.folder, path, name)),
    moveItem: (path, toFolder) => withState(path, moveItem(library.folder, path, toFolder)),
    deleteItem: (path) => deleteItem(library.folder, path, (fullPath) => shell.trashItem(fullPath)),

    journalLock: () => readLock(library.folder),
    setPasscode: (passcode) => setPasscode(library.folder, passcode),
    unlockJournals: (passcode) => unlockJournals(library.folder, passcode),
    changePasscode: (passcode, next) => changePasscode(library.folder, passcode, next),
    removePasscode: (passcode) => removePasscode(library.folder, passcode),
    lockJournals: () => lockJournals(library.folder),

    readState: async () => {
      const state = await readState(library.folder)
      // The page waits for the state, so it is never seen in another size first.
      applyZoom(state)
      return state
    },
    writeState: (state) => {
      // The page and the title bar both follow this.
      nativeTheme.themeSource = state.theme
      applyZoom(state)
      return writeState(library.folder, state)
    },

    appInfo: async () => ({ version: app.getVersion(), dataFolder: library.folder }),
    openDataFolder: async () => {
      const problem = await shell.openPath(library.folder)
      if (problem) throw new Error(problem)
    },
    changeDataFolder: () => changeLibrary(library, BrowserWindow.getAllWindows()[0])
  }

  for (const method of API_METHODS) {
    const answer = api[method] as (...args: unknown[]) => Promise<unknown>
    ipcMain.handle(apiChannel(method), (_event, ...args) => answer(...args))
  }
}
