// Everything the page can ask the main process to do, available as window.api.
// Paths are relative to the data folder and use "/", such as "To do/MATA 2627".
import type { AppState, Doc, DocType, FolderNode, JournalLock } from './types'

export interface OpenedDoc {
  /** Changes when the title changes, so always keep the latest one. */
  path: string
  doc: Doc
}

export interface MovedItem {
  path: string
  /** The app state with the paths of pinned and colored folders updated. */
  state: AppState
}

export interface AppInfo {
  version: string
  /** The full path of the folder with the user's files. */
  dataFolder: string
}

export interface Api {
  /** The four root folders with everything inside them. */
  scanFolders(): Promise<FolderNode[]>

  createDoc(type: DocType, folder: string): Promise<OpenedDoc>
  readDoc(path: string): Promise<Doc>
  saveDoc(path: string, doc: Doc): Promise<OpenedDoc>
  /**
   * Removes a document that nothing was written in, without the Recycle Bin. Returns false,
   * and changes nothing, if there is something in it.
   */
  removeBlankDoc(path: string, id: string): Promise<boolean>
  /** Saves a copy of an image for a document and returns the address that shows it. */
  addImage(docId: string, docType: DocType, name: string, data: Uint8Array): Promise<string>

  /** Returns the path of the new folder. */
  createFolder(parent: string, name: string): Promise<string>
  renameFolder(path: string, name: string): Promise<MovedItem>
  /** Moves a document or folder within its own root folder. */
  moveItem(path: string, toFolder: string): Promise<MovedItem>
  /** Sends a document or folder to the Recycle Bin. */
  deleteItem(path: string): Promise<void>

  journalLock(): Promise<JournalLock>
  /** Sets a passcode for all journals, and encrypts them. */
  setPasscode(passcode: string): Promise<void>
  /** These three return false, and change nothing, if the passcode is wrong. */
  unlockJournals(passcode: string): Promise<boolean>
  changePasscode(passcode: string, next: string): Promise<boolean>
  /** Turns all journals back into normal files. */
  removePasscode(passcode: string): Promise<boolean>
  /** Save everything first, because journals cannot be saved while they are locked. */
  lockJournals(): Promise<void>

  readState(): Promise<AppState>
  writeState(state: AppState): Promise<void>

  appInfo(): Promise<AppInfo>
  /** Shows the data folder in File Explorer. */
  openDataFolder(): Promise<void>
  /**
   * Lets the user pick another data folder and copies the files there. Returns whether the
   * folder changed, after which the page has to load everything again.
   */
  changeDataFolder(): Promise<boolean>
}

// A record, so TypeScript reports a function that is missing from this list.
const METHODS: Record<keyof Api, true> = {
  scanFolders: true,
  createDoc: true,
  readDoc: true,
  saveDoc: true,
  removeBlankDoc: true,
  addImage: true,
  createFolder: true,
  renameFolder: true,
  moveItem: true,
  deleteItem: true,
  journalLock: true,
  setPasscode: true,
  unlockJournals: true,
  changePasscode: true,
  removePasscode: true,
  lockJournals: true,
  readState: true,
  writeState: true,
  appInfo: true,
  openDataFolder: true,
  changeDataFolder: true
}

export const API_METHODS = Object.keys(METHODS) as (keyof Api)[]

/** The message name that carries a request from the page to the main process. */
export function apiChannel(method: keyof Api): string {
  return `api:${method}`
}
