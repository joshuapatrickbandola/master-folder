import { useRef, useState } from 'react'
import { ROOT_FOLDERS, type DocType } from '../../shared/types'
import styles from './App.module.css'
import FolderView from './components/FolderView'
import Home from './components/Home'
import Sidebar from './components/Sidebar'
import { docsOfType, findFolder } from './lib/tree'
import { useLibrary } from './lib/useLibrary'

/**
 * The open page. A null path is the page with the root folders. Documents are found
 * by id, because their path can change.
 */
type View =
  | { kind: 'home' }
  | { kind: 'folder'; path: string | null }
  | { kind: 'doc'; type: DocType; id: string }

function App(): React.JSX.Element | null {
  const { tree, state, error, refresh, updateState } = useLibrary()
  const [view, setView] = useState<View>({ kind: 'home' })
  const [actionError, setActionError] = useState<string | null>(null)
  const creating = useRef(false)

  function open(next: View): void {
    setView(next)
    setActionError(null)
  }

  async function createDoc(type: DocType, folder: string = ROOT_FOLDERS[type]): Promise<void> {
    // A double-click must not create two documents.
    if (creating.current) return
    creating.current = true
    try {
      const { doc } = await window.api.createDoc(type, folder)
      await refresh()
      open({ kind: 'doc', type, id: doc.id })
    } catch (problem) {
      console.error(problem)
      setActionError(
        `The document could not be created. Check that the "${folder}" folder still exists and that the disk has free space.`
      )
    } finally {
      creating.current = false
    }
  }

  const message = actionError ?? error
  // Wait for both, so the sidebar does not appear empty and then fill in.
  const ready = message !== null || (tree !== null && state !== null)
  if (!ready) return null

  // A page whose file or folder is gone falls back to Home.
  const folder = view.kind === 'folder' && view.path ? findFolder(tree ?? [], view.path) : null
  const showsFolders = view.kind === 'folder' && (view.path === null || folder !== null)
  const doc =
    view.kind === 'doc'
      ? docsOfType(tree ?? [], view.type).find(({ id }) => id === view.id)
      : undefined

  return (
    <div className={styles.app}>
      <Sidebar
        tree={tree ?? []}
        pins={state?.pins ?? []}
        currentPath={folder?.path ?? doc?.path ?? null}
        collapsed={state?.sidebarCollapsed ?? false}
        onToggle={() => updateState({ sidebarCollapsed: !state?.sidebarCollapsed })}
        onOpenHome={() => open({ kind: 'home' })}
        onCreate={createDoc}
        onOpenFolder={(path) => open({ kind: 'folder', path })}
        onOpenDoc={({ type, id }) => open({ kind: 'doc', type, id })}
      />

      <main className={styles.page}>
        {showsFolders ? (
          <FolderView
            tree={tree ?? []}
            folder={folder}
            pins={state?.pins ?? null}
            onOpenFolder={(path) => open({ kind: 'folder', path })}
            onOpen={(item) =>
              open(
                item.kind === 'folder'
                  ? { kind: 'folder', path: item.folder.path }
                  : { kind: 'doc', type: item.doc.type, id: item.doc.id }
              )
            }
            onCreateDoc={createDoc}
            onPinsChange={(pins) => updateState({ pins })}
            refresh={refresh}
            onError={setActionError}
          />
        ) : doc ? (
          // A placeholder until document pages are built.
          <div className={styles.placeholder}>
            <h1>{doc.title}</h1>
            <p>{doc.path}</p>
          </div>
        ) : (
          <Home onCreate={createDoc} />
        )}
      </main>

      {message && (
        <p role="alert" className={styles.error}>
          {message}
        </p>
      )}
    </div>
  )
}

export default App
