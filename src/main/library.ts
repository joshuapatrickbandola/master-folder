// Opens the folder with the user's files, and moves the app to another one when asked.
import { app, dialog, nativeTheme, type BrowserWindow } from 'electron'
import { stat } from 'fs/promises'
import { homedir } from 'os'
import { join } from 'path'
import { ensureDataFolder } from './storage/folders'
import {
  copyDataFolder,
  findDestination,
  readLocation,
  syncServiceOf,
  writeLocation
} from './storage/location'
import { readState } from './storage/state'

/** The folder in use. It changes when the user picks another one in Settings. */
export interface Library {
  folder: string
}

// In the home folder, not Documents, which Windows often syncs to OneDrive.
const USUAL_FOLDER = join(homedir(), 'Master Folder')

const settingsFile = (): string => join(app.getPath('userData'), 'settings.json')

/** Opens the folder used last time, or returns null if the user chooses to close the app. */
export async function openLibrary(): Promise<Library | null> {
  for (;;) {
    try {
      const chosen = await readLocation(settingsFile())
      // Making it again would hide that the files are missing, for example on a drive
      // that is not connected.
      if (chosen !== null && !(await stat(chosen)).isDirectory()) throw new Error('Not a folder')
      return await prepare(chosen ?? USUAL_FOLDER)
    } catch (error) {
      console.error(error)
      const { response } = await dialog.showMessageBox({
        type: 'warning',
        title: 'Master Folder',
        message: 'Master Folder could not open your files',
        detail: `${messageOf(error)}\n\nIf they are on another drive, connect it and try again. The usual folder is ${USUAL_FOLDER}`,
        buttons: ['Try again', 'Use the usual folder', 'Close'],
        cancelId: 2,
        noLink: true
      })
      if (response === 2) return null
      if (response === 1) {
        // Only for now. The setting is kept, so the files are found again next time.
        const library = await prepare(USUAL_FOLDER).catch(() => null)
        if (library) return library
      }
    }
  }
}

/** Lets the user pick another folder. Returns whether the app now uses it. */
export async function changeLibrary(library: Library, window: BrowserWindow): Promise<boolean> {
  const { filePaths } = await dialog.showOpenDialog(window, {
    title: 'Where should your files be kept?',
    buttonLabel: 'Choose',
    properties: ['openDirectory', 'createDirectory']
  })
  if (filePaths.length === 0) return false

  const destination = await findDestination(library.folder, filePaths[0])
  if (destination.kind === 'current') throw new Error('Your files are already kept there.')
  if (destination.kind === 'inside') {
    throw new Error('That folder is inside the one you use now. Choose one outside it.')
  }
  const { kind, folder } = destination
  if (kind === 'taken') {
    throw new Error(`"${folder}" already holds something else. Choose another folder.`)
  }

  const service = syncServiceOf(folder)
  const online = service
    ? `\n\nThis folder seems to be part of ${service}, which would put your files online.`
    : ''
  const { response } = await dialog.showMessageBox(window, {
    type: service ? 'warning' : 'question',
    title: 'Master Folder',
    message: kind === 'used' ? 'Use the files already in this folder?' : 'Keep your files here?',
    detail:
      kind === 'used'
        ? `${folder}\n\nThe app will show the files in that folder. The files you see now stay in ${library.folder}${online}`
        : `${folder}\n\nYour files will be copied there. The old folder is left as it is.${online}`,
    buttons: [kind === 'used' ? 'Use those files' : 'Copy my files', 'Cancel'],
    defaultId: service ? 1 : 0,
    cancelId: 1,
    noLink: true
  })
  if (response === 1) return false

  if (kind === 'free') await copyDataFolder(library.folder, folder)
  const next = await prepare(folder)
  await writeLocation(settingsFile(), folder)
  library.folder = next.folder
  return true
}

/** Gets a folder ready, and applies its theme, which decides the title bar too. */
async function prepare(folder: string): Promise<Library> {
  await ensureDataFolder(folder)
  try {
    nativeTheme.themeSource = (await readState(folder)).theme
  } catch (error) {
    // The page asks for the same file and shows the problem.
    console.error(error)
    nativeTheme.themeSource = 'light'
  }
  return { folder }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
