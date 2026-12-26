import { useRef, useState } from 'react'
import { ROOT_FOLDERS, type DocType } from '../../shared/types'
import styles from './App.module.css'
import Home from './components/Home'
import Sidebar from './components/Sidebar'
import { docsOfType, findFolder } from './lib/tree'
import { useLibrary } from './lib/useLibrary'

/** The open page. Documents are found by id, because their path can change. */
type View =
  { kind: 'home' } | { kind: 'folder'; path: string } | { kind: 'doc'; type: DocType; id: string }

function App(): React.JSX.Element | null {
  const { tree, state, error, refresh, updateState } = useLibrary()
  const [view, setView] = useState<View>({ kind: 'home' })
  const [actionError, setActionError] = useState<string | null>(null)
  const creating = useRef(false)

  function open(next: View): void {
    setView(next)
    setActionError(null)
  }

  async function createDoc(type: DocType): Promise<void> {
    // A double-click must not create two documents.
    if (creating.current) return
    creating.current = true
    try {
      const { doc } = await window.api.createDoc(type, ROOT_FOLDERS[type])
      await refresh()
      open({ kind: 'doc', type, id: doc.id })
    } catch (problem) {
      console.error(problem)
      setActionError(
        `The document could not be created. Check that the "${ROOT_FOLDERS[type]}" folder still exists and that the disk has free space.`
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
  const folder = view.kind === 'folder' ? findFolder(tree ?? [], view.path) : null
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
        {folder || doc ? (
          // A placeholder until folder pages and documents are built.
          <div className={styles.placeholder}>
            <h1>{folder?.name ?? doc?.title}</h1>
            <p>{folder?.path ?? doc?.path}</p>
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
