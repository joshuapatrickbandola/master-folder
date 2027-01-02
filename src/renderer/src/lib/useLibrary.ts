// Loads the folder tree and app state, and keeps them up to date.
import { useCallback, useEffect, useRef, useState } from 'react'
import { messageOf } from '../../../shared/messages'
import type { AppState, FolderNode, JournalLock } from '../../../shared/types'

export interface Library {
  /** Null until the first scan finishes. */
  tree: FolderNode[] | null
  /** Whether the journals in the tree are hidden. Null until the first scan finishes. */
  lock: JournalLock | null
  /** Null until it is loaded, or if it could not be read. */
  state: AppState | null
  /** The latest problem in plain text, or null. */
  error: string | null
  /** Scans the disk again. Call it after changing a document or folder. */
  refresh: () => Promise<void>
  /** Changes part of the app state and saves it. */
  updateState: (changes: Partial<Omit<AppState, 'schemaVersion'>>) => void
}

export function useLibrary(): Library {
  const [tree, setTree] = useState<FolderNode[] | null>(null)
  const [lock, setLock] = useState<JournalLock | null>(null)
  const [state, setState] = useState<AppState | null>(null)
  // Kept apart, so a successful scan does not hide a problem with the app state.
  const [scanError, setScanError] = useState<string | null>(null)
  const [stateError, setStateError] = useState<string | null>(null)
  const latestState = useRef<AppState | null>(null)
  const latestScan = useRef(0)

  const refresh = useCallback(() => {
    const scan = ++latestScan.current
    // A slow scan must not replace the result of a newer one.
    const isLatest = (): boolean => scan === latestScan.current
    return Promise.all([window.api.scanFolders(), window.api.journalLock()]).then(
      ([result, lock]) => {
        if (!isLatest()) return
        setTree(result)
        setLock(lock)
        setScanError(null)
      },
      (problem) => {
        console.error(problem)
        if (isLatest()) setScanError(`Your files could not be read. ${messageOf(problem)}`)
      }
    )
  }, [])

  const updateState = useCallback<Library['updateState']>((changes) => {
    // Saving before the state is loaded would replace the user's pins and tabs.
    if (!latestState.current) return
    const next = { ...latestState.current, ...changes }
    latestState.current = next
    setState(next)
    window.api.writeState(next).then(
      () => setStateError(null),
      (problem) => {
        console.error(problem)
        setStateError(`Your pins and open tabs could not be saved. ${messageOf(problem)}`)
      }
    )
  }, [])

  useEffect(() => {
    let active = true
    window.api
      .readState()
      .then((loaded) => {
        if (!active) return
        latestState.current = loaded
        setState(loaded)
      })
      .catch((problem) => {
        console.error(problem)
        if (active) {
          setStateError(`Your pins and open tabs could not be loaded. ${messageOf(problem)}`)
        }
      })
    return () => {
      active = false
    }
  }, [])

  // Files may have changed in File Explorer while another window was in front.
  useEffect(() => {
    refresh()
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [refresh])

  return { tree, lock, state, error: stateError ?? scanError, refresh, updateState }
}
