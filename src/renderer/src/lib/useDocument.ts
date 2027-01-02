// Loads an open document, and saves its edits even after its tab is left or closed.
import { useCallback, useEffect, useRef, useState } from 'react'
import { messageOf } from '../../../shared/messages'
import { ROOT_FOLDERS, type Doc, type DocSummary } from '../../../shared/types'
import { createAutosave, type Autosave } from './autosave'

export interface OpenDocument {
  /** Null until it is loaded, or if it could not be read. */
  doc: Doc | null
  /** Why the document could not be read, in plain text, or null. */
  error: string | null
  /** Changes part of the document and saves it. */
  edit: (changes: Partial<Doc>) => void
}

interface Entry {
  autosave: Autosave
  /** Where the document was last seen on disk. */
  path: string
  /** Changes the document on its open page. Null while it is not shown. */
  edit: OpenDocument['edit'] | null
}

// Kept outside the page, so edits that could not be saved survive a change of tab.
const entries = new Map<string, Entry>()

// The documents made since the app started that are removed if they are still blank when
// their tab or the app closes. Any other document stays, even if it is blank.
const newDocs = new Set<string>()

/** Call this for a document that was just created. */
export function startNewDoc(id: string): void {
  newDocs.add(id)
}

/** Keeps a new document even if it stays blank, because it was moved or pinned. */
export function keepDoc(id: string): void {
  newDocs.delete(id)
}

export function keepAllDocs(): void {
  newDocs.clear()
}

/** Removes a new document if nothing was written in it. Returns whether it did. */
export async function removeIfBlank(id: string): Promise<boolean> {
  const entry = entries.get(id)
  if (!newDocs.delete(id) || !entry) return false
  try {
    return (await entry.autosave.flush()) && (await window.api.removeBlankDoc(entry.path, id))
  } catch (problem) {
    // It stays as a blank document, which does no harm.
    console.error(problem)
    return false
  }
}

interface UseDocumentOptions {
  id: string
  /** From the latest scan, so it follows a move or rename. */
  path: string
  /** Scans the disk again, which updates the sidebar and tabs after a save. */
  refresh: () => Promise<void>
  /** Shows a problem with saving, or clears it for null. */
  onSaveError: (message: string | null) => void
}

/** Give the component a key with the document's id, so each document starts fresh. */
export function useDocument({ id, path, refresh, onSaveError }: UseDocumentOptions): OpenDocument {
  const [doc, setDoc] = useState<Doc | null>(null)
  const [error, setError] = useState<string | null>(null)
  const latest = useRef<Doc | null>(null)

  // Runs before the document is read below, so a moved document is found.
  useEffect(() => {
    const entry = entries.get(id)
    if (entry) {
      entry.path = path
      entry.autosave.setPath(path)
    } else {
      entries.set(id, createEntry(path, refresh, onSaveError))
    }
  }, [id, path, refresh, onSaveError])

  const edit = useCallback<OpenDocument['edit']>(
    (changes) => {
      if (!latest.current) return
      const next = { ...latest.current, ...changes } as Doc
      latest.current = next
      setDoc(next)
      entries.get(id)?.autosave.edit(next)
    },
    [id]
  )

  useEffect(() => {
    let active = true
    const entry = entries.get(id)
    if (!entry) return

    async function load(entry: Entry): Promise<void> {
      // A save from the last visit must finish first, or an older version is read.
      await entry.autosave.flush()
      const loaded = entry.autosave.unsaved() ?? (await window.api.readDoc(entry.path))
      if (!active) return
      latest.current = loaded
      setDoc(loaded)
      entry.edit = edit
    }
    load(entry).catch((problem) => {
      console.error(problem)
      if (active) setError(messageOf(problem))
    })

    return () => {
      active = false
      entry.edit = null
      entry.autosave.flush()
    }
  }, [id, edit])

  return { doc, error, edit }
}

/** Saves all edits now. Returns false if some could not be saved. */
export async function saveAll(): Promise<boolean> {
  const results = await Promise.all([...entries.values()].map((entry) => entry.autosave.flush()))
  return results.every(Boolean)
}

/**
 * Gives a document another title. If it is open, or has edits that could not be saved, the
 * title is added to those, or the next save would bring the old title back.
 */
export async function renameDoc({ id, path }: DocSummary, title: string): Promise<void> {
  const entry = entries.get(id)
  if (entry?.edit) {
    entry.edit({ title })
    await entry.autosave.flush()
    return
  }
  await entry?.autosave.flush()
  const unsaved = entry?.autosave.unsaved()
  if (entry && unsaved) {
    entry.autosave.edit({ ...unsaved, title })
    await entry.autosave.flush()
    return
  }
  const doc = await window.api.readDoc(path)
  await window.api.saveDoc(path, { ...doc, title })
}

/**
 * Deletes a document or folder. Edits inside it that could not be saved are dropped, or
 * the next try would bring the document back.
 */
export async function deleteAndForget(path: string): Promise<void> {
  // Also starts the wait for the next try again, so none happens during the delete.
  await saveAll()
  await window.api.deleteItem(path)
  for (const entry of entries.values()) {
    if (`${entry.path}/`.startsWith(`${path}/`)) entry.autosave.discard()
  }
}

/** Locks the journals and loads the page again. Throws if some could not be saved. */
export async function lockJournals(): Promise<void> {
  // While locked, they could not be saved or removed.
  if (!(await saveAll())) {
    throw new Error('Your last changes could not be saved, so your journals were not locked.')
  }
  const journals = [...entries].filter(([, { path }]) =>
    path.startsWith(`${ROOT_FOLDERS.journal}/`)
  )
  await Promise.all(journals.map(([id]) => removeIfBlank(id)))
  await window.api.lockJournals()
  keepAllDocs()
  // Nothing else clears everything the page remembers, such as photos it has shown.
  window.location.reload()
}

/** Saves the last edits, and removes blank new documents, before the window closes. Use it once, for the whole app. */
export function useSaveBeforeClosing(): void {
  useEffect(() => {
    let leaving = false

    async function saveAndClose(): Promise<void> {
      if (
        !(await saveAll()) &&
        !window.confirm('Your last changes could not be saved. Close anyway and lose them?')
      ) {
        return
      }
      await Promise.all([...newDocs].map(removeIfBlank))
      leaving = true
      window.close()
    }

    function handleClose(event: BeforeUnloadEvent): void {
      const isUnsaved = [...entries.values()].some((entry) => entry.autosave.unsaved())
      if (leaving || (!isUnsaved && newDocs.size === 0)) return
      // Keeps the window open until everything is saved and blank documents are removed.
      event.preventDefault()
      saveAndClose()
    }

    window.addEventListener('beforeunload', handleClose)
    return () => window.removeEventListener('beforeunload', handleClose)
  }, [])
}

function createEntry(
  path: string,
  refresh: () => Promise<void>,
  onSaveError: (message: string | null) => void
): Entry {
  const entry: Entry = {
    path,
    edit: null,
    autosave: createAutosave({
      path,
      save: async (path, doc) => {
        const saved = await window.api.saveDoc(path, doc)
        // Finishes the scan first, so a new file name is known when the save is done.
        await refresh()
        return saved
      },
      onSaved: (saved) => {
        entry.path = saved.path
        onSaveError(null)
      },
      onError: (problem) => {
        console.error(problem)
        onSaveError(
          `Your last changes are not saved yet. Trying again every few seconds. ${messageOf(problem)}`
        )
      }
    })
  }
  return entry
}
