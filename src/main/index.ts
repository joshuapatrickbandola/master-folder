import { app, BrowserWindow, dialog, screen } from 'electron'
import { homedir } from 'os'
import { join } from 'path'
import { electronApp, is, optimizer } from '@electron-toolkit/utils'
import { registerImageScheme, serveImages } from './imageProtocol'
import { registerApi } from './ipc'
import { ensureDataFolder } from './storage/folders'

// In the home folder, not Documents, which Windows often syncs to OneDrive.
const DATA_FOLDER = join(homedir(), 'Master Folder')

// The size of the design frames. Smaller screens get a window that fits.
const DESIGN_WIDTH = 1440
const DESIGN_HEIGHT = 1024

function createWindow(): void {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize

  const mainWindow = new BrowserWindow({
    title: 'Master Folder',
    width: Math.min(DESIGN_WIDTH, width),
    height: Math.min(DESIGN_HEIGHT, height),
    minWidth: 960,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  // The app is a single local page, so it never opens windows or leaves that page.
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mainWindow.webContents.on('will-navigate', (event) => {
    if (event.url !== mainWindow.webContents.getURL()) event.preventDefault()
  })

  // Development loads from the Vite server; the built app loads its local file.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

async function start(): Promise<void> {
  await app.whenReady()
  electronApp.setAppUserModelId('com.hoxxvii.masterfolder')

  // F12 opens DevTools in development; reload shortcuts are off in the built app.
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  try {
    await ensureDataFolder(DATA_FOLDER)
  } catch (error) {
    dialog.showErrorBox(
      'Master Folder could not open your files',
      `The folder "${DATA_FOLDER}" could not be created or opened.\n\n${error}`
    )
    app.quit()
    return
  }

  registerApi(DATA_FOLDER)
  serveImages(DATA_FOLDER)
  createWindow()
}

app.on('window-all-closed', () => {
  app.quit()
})

// Two running copies could overwrite each other's changes, so a second one only
// brings the first to the front.
if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    const [window] = BrowserWindow.getAllWindows()
    if (window?.isMinimized()) window.restore()
    window?.focus()
  })
  registerImageScheme()
  start()
} else {
  app.quit()
}
