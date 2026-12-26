// Answers requests from the page. The storage code checks every path it is given.
import { ipcMain, nativeTheme, shell } from 'electron'
import { API_METHODS, apiChannel, type Api, type MovedItem } from '../shared/api'
import { imageUrl } from './imageProtocol'
import { createDoc, readDoc, saveDoc } from './storage/documents'
import { createFolder, deleteItem, moveItem, renameFolder, scanFolders } from './storage/folders'
import { addImage } from './storage/images'
import { movePinnedFolder, readState, writeState } from './storage/state'

export function registerApi(dataFolder: string): void {
  /** Updates pinned folder paths after a rename or move. */
  async function withPins(oldPath: string, change: Promise<string>): Promise<MovedItem> {
    const path = await change
    const state = await readState(dataFolder)
    if (path === oldPath) return { path, state }

    const updated = movePinnedFolder(state, oldPath, path)
    await writeState(dataFolder, updated)
    return { path, state: updated }
  }

  const api: Api = {
    scanFolders: () => scanFolders(dataFolder),

    createDoc: (type, folder) => createDoc(dataFolder, type, folder),
    readDoc: (path) => readDoc(dataFolder, path),
    saveDoc: (path, doc) => saveDoc(dataFolder, path, doc),
    addImage: async (docId, name, data) => imageUrl(await addImage(dataFolder, docId, name, data)),

    createFolder: (parent, name) => createFolder(dataFolder, parent, name),
    renameFolder: (path, name) => withPins(path, renameFolder(dataFolder, path, name)),
    moveItem: (path, toFolder) => withPins(path, moveItem(dataFolder, path, toFolder)),
    deleteItem: (path) => deleteItem(dataFolder, path, (fullPath) => shell.trashItem(fullPath)),

    readState: () => readState(dataFolder),
    writeState: (state) => {
      // The page and the title bar both follow this.
      nativeTheme.themeSource = state.theme
      return writeState(dataFolder, state)
    }
  }

  for (const method of API_METHODS) {
    const answer = api[method] as (...args: unknown[]) => Promise<unknown>
    ipcMain.handle(apiChannel(method), (_event, ...args) => answer(...args))
  }
}
