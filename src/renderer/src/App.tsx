import { useCallback, useEffect, useRef, useState } from 'react'
import { ROOT_FOLDERS, type DocType } from '../../shared/types'
import styles from './App.module.css'
import DocPage from './components/DocPage'
import FolderPage from './components/FolderPage'
import Home from './components/Home'
import InfoDialog from './components/InfoDialog'
import ItemMenu, { type MenuTarget } from './components/ItemMenu'
import Message from './components/Message'
import PasscodeDialog, { type PasscodeTask } from './components/PasscodeDialog'
import SettingsDialog from './components/SettingsDialog'
import Sidebar from './components/Sidebar'
import TabStrip from './components/TabStrip'
import { FolderColorsContext } from './lib/folderColors'
import type { Item } from './lib/items'
import { closeTab, nextTab, openTab, tabDocs, type Tabs } from './lib/tabs'
import { findFolder } from './lib/tree'
import { removeIfBlank, startNewDoc, useSaveBeforeClosing } from './lib/useDocument'
import { useLibrary } from './lib/useLibrary'
import { useTabShortcuts } from './lib/useTabShortcuts'
import { useZoomShortcuts } from './lib/zoom'

/** The page behind the tabs. A null path is the page with the root folders. */
type View = { kind: 'home' } | { kind: 'folder'; path: string | null }

/** The dialog that asks for the passcode, and what to do once the journals are open. */
interface PasscodeRequest {
  task: PasscodeTask
  onDone?: () => void
}

const NO_COLORS = {}

const isInJournal = (path: string | null): boolean =>
  path?.split('/')[0].toLowerCase() === ROOT_FOLDERS.journal.toLowerCase()

function App(): React.JSX.Element | null {
  const { tree, lock, state, error, refresh, updateState } = useLibrary()
  const [view, setView] = useState<View>({ kind: 'home' })
  const [actionError, setActionError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  // Used only if the app state could not be loaded, so documents still open.
  const [unsavedTabs, setUnsavedTabs] = useState<Tabs>({ openTabs: [], activeTab: null })
  /** The document that was just created, until another page opens. */
  const [newDoc, setNewDoc] = useState<string | null>(null)
  const [openDialog, setOpenDialog] = useState<'info' | 'settings' | null>(null)
  const [passcode, setPasscode] = useState<PasscodeRequest | null>(null)
  const [menu, setMenu] = useState<MenuTarget | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])
  const creating = useRef(false)
  useSaveBeforeClosing()

  /** Does something with the journals, after asking for the passcode if they are locked. */
  function withJournals(action: () => void): void {
    if (lock === 'locked') setPasscode({ task: 'unlock', onDone: action })
    else action()
  }

  const tabs: Tabs = state ?? unsavedTabs
  // Creating a document takes a moment, and the tabs can change in the meantime.
  const latestTabs = useRef(tabs)
  useEffect(() => {
    latestTabs.current = tabs
  })

  function setTabs({ openTabs, activeTab }: Tabs): void {
    if (state) updateState({ openTabs, activeTab })
    else setUnsavedTabs({ openTabs, activeTab })
    setActionError(null)
    setNewDoc(null)
  }

  function openDoc(id: string): void {
    setTabs(openTab(latestTabs.current, id))
  }

  function openView(next: View): void {
    setView(next)
    setTabs({ ...latestTabs.current, activeTab: null })
  }

  function openFolder(path: string | null): void {
    const open = (): void => openView({ kind: 'folder', path })
    if (isInJournal(path)) withJournals(open)
    else open()
  }

  function openMenu(place: { x: number; y: number }, item: Item | null): void {
    const open = (): void => setMenu({ ...place, item })
    // The menu can add a journal, and the folder looks empty while it is locked.
    if (item?.kind === 'folder' && isInJournal(item.folder.path)) withJournals(open)
    else open()
  }

  function openItem(item: Item): void {
    if (item.kind === 'folder') openFolder(item.folder.path)
    else openDoc(item.doc.id)
  }

  /** Stays on a folder page when that folder, or one around it, gets a new path. */
  function followFolder(from: string, to: string): void {
    setView((view) => {
      if (view.kind !== 'folder' || !view.path) return view
      const isInside = `${view.path}/`.toLowerCase().startsWith(`${from}/`.toLowerCase())
      return isInside ? { kind: 'folder', path: to + view.path.slice(from.length) } : view
    })
  }

  function createDoc(type: DocType, folder?: string): void {
    if (type === 'journal') withJournals(() => addDoc(type, folder))
    else addDoc(type, folder)
  }

  async function addDoc(type: DocType, folder: string = ROOT_FOLDERS[type]): Promise<void> {
    // A double-click must not create two documents.
    if (creating.current) return
    creating.current = true
    try {
      const { doc } = await window.api.createDoc(type, folder)
      startNewDoc(doc.id)
      await refresh()
      openDoc(doc.id)
      setNewDoc(doc.id)
    } catch (problem) {
      console.error(problem)
      setActionError(
        `The document could not be created. Check that the "${folder}" folder still exists and that the disk has free space.`
      )
    } finally {
      creating.current = false
    }
  }

  const docs = tabDocs(tree ?? [], tabs.openTabs)
  const shownTabs = docs.map(({ id }) => id)
  const doc = docs.find(({ id }) => id === tabs.activeTab)

  async function close(id: string): Promise<void> {
    const next = closeTab(tabs, id, shownTabs)
    if (next.activeTab === null && docs.length === 1) setView({ kind: 'home' })
    setTabs(next)
    if (await removeIfBlank(id)) await refresh()
  }

  useTabShortcuts({
    onClose: () => doc && close(doc.id),
    onMove: (step) => {
      const next = nextTab(doc?.id ?? null, shownTabs, step)
      if (next) openDoc(next)
    }
  })

  const zoom = state?.zoom ?? 1
  const setZoom = (zoom: number): void => updateState({ zoom })
  useZoomShortcuts(zoom, setZoom)

  const message = actionError ?? saveError ?? error
  // Wait for both, so the sidebar does not appear empty and then fill in.
  const ready = message !== null || (tree !== null && state !== null)
  if (!ready) return null

  // A page whose file or folder is gone, or locked, falls back to Home.
  const isHidden = view.kind === 'folder' && lock === 'locked' && isInJournal(view.path)
  const folder =
    view.kind === 'folder' && view.path && !isHidden ? findFolder(tree ?? [], view.path) : null
  const showsFolders = view.kind === 'folder' && (view.path === null || folder !== null)

  const page = doc ? (
    <DocPage
      key={doc.id}
      summary={doc}
      isNew={doc.id === newDoc}
      tree={tree ?? []}
      zoom={state && (state.pageZoom ?? 1)}
      onZoomChange={(pageZoom) => updateState({ pageZoom })}
      refresh={refresh}
      onError={setActionError}
      onSaveError={setSaveError}
    />
  ) : showsFolders ? (
    <FolderPage
      key={folder?.path ?? ''}
      tree={tree ?? []}
      folder={folder}
      onOpenFolder={openFolder}
      onOpen={openItem}
      onMenu={openMenu}
    />
  ) : (
    <Home onCreate={createDoc} />
  )

  return (
    <FolderColorsContext value={state?.folderColors ?? NO_COLORS}>
      <div className={styles.app}>
        <Sidebar
          tree={tree ?? []}
          pins={state?.pins ?? []}
          journalsLocked={lock === 'locked'}
          currentPath={doc?.path ?? folder?.path ?? null}
          collapsed={state?.sidebarCollapsed ?? false}
          theme={state?.theme ?? 'light'}
          onToggle={() => updateState({ sidebarCollapsed: !state?.sidebarCollapsed })}
          onThemeChange={(theme) => updateState({ theme })}
          onOpenInfo={() => setOpenDialog('info')}
          onOpenSettings={() => setOpenDialog('settings')}
          onOpenHome={() => openView({ kind: 'home' })}
          onCreate={createDoc}
          onOpenFolder={openFolder}
          onOpenDoc={({ id }) => openDoc(id)}
          onUnlockJournals={() => setPasscode({ task: 'unlock' })}
          onMenu={openMenu}
        />

        <main className={styles.page}>
          {docs.length > 0 ? (
            <TabStrip docs={docs} active={doc?.id ?? null} onSelect={openDoc} onClose={close}>
              {page}
            </TabStrip>
          ) : (
            page
          )}
        </main>

        <ItemMenu
          target={menu}
          tree={tree ?? []}
          folder={folder}
          state={state}
          onClose={closeMenu}
          onOpen={openItem}
          onCreateDoc={createDoc}
          onStateChange={updateState}
          onFolderMoved={followFolder}
          refresh={refresh}
          onError={setActionError}
        />

        {openDialog === 'info' && <InfoDialog onClose={() => setOpenDialog(null)} />}
        {openDialog === 'settings' && !passcode && (
          <SettingsDialog
            zoom={state && zoom}
            onZoomChange={setZoom}
            lock={lock}
            onPasscode={(task) => setPasscode({ task })}
            onClose={() => setOpenDialog(null)}
          />
        )}
        {passcode && (
          <PasscodeDialog
            task={passcode.task}
            refresh={refresh}
            onDone={() => {
              setPasscode(null)
              passcode.onDone?.()
            }}
            onClose={() => setPasscode(null)}
          />
        )}

        {message && <Message key={message} text={message} onClose={() => setActionError(null)} />}
      </div>
    </FolderColorsContext>
  )
}

export default App
