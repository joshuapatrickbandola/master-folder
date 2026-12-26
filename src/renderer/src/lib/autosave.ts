// Saves an open document shortly after each edit, one save at a time.
import type { OpenedDoc } from '../../../shared/api'
import type { Doc } from '../../../shared/types'

const SAVE_DELAY = 500
const RETRY_DELAY = 5000

export interface Autosave {
  /** Keeps the new contents and saves them once editing pauses. */
  edit: (doc: Doc) => void
  /** Saves now. Resolves to false if the edits could not be saved. */
  flush: () => Promise<boolean>
  /** The edits that are not on disk yet, or null. */
  unsaved: () => Doc | null
  /** Call this when the file was moved or renamed by something else. */
  setPath: (path: string) => void
  /** Drops the edits that are not on disk yet, for a document that was deleted. */
  discard: () => void
}

interface AutosaveOptions {
  path: string
  save: (path: string, doc: Doc) => Promise<OpenedDoc>
  onSaved: (saved: OpenedDoc) => void
  /** The edits are kept, and saving is tried again after a few seconds. */
  onError: (problem: unknown) => void
}

export function createAutosave({ path, save, onSaved, onError }: AutosaveOptions): Autosave {
  let waiting: Doc | null = null
  let saving: Doc | null = null
  let current: Promise<boolean> | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  function saveAfter(delay: number): void {
    clearTimeout(timer)
    timer = setTimeout(flush, delay)
  }

  function flush(): Promise<boolean> {
    clearTimeout(timer)
    current ??= saveAll().finally(() => {
      current = null
    })
    return current
  }

  /** Repeats until nothing is waiting, so edits made during a save are included. */
  async function saveAll(): Promise<boolean> {
    while (waiting) {
      saving = waiting
      waiting = null
      try {
        const saved = await save(path, saving)
        // The file name follows the title, so the next save may need a new path.
        path = saved.path
        onSaved(saved)
      } catch (problem) {
        // Newer edits already include these. After a discard there is nothing to keep.
        waiting ??= saving
        if (!waiting) return true
        saveAfter(RETRY_DELAY)
        onError(problem)
        return false
      } finally {
        saving = null
      }
    }
    return true
  }

  return {
    edit: (doc) => {
      waiting = doc
      saveAfter(SAVE_DELAY)
    },
    flush,
    unsaved: () => waiting ?? saving,
    setPath: (newPath) => {
      path = newPath
    },
    discard: () => {
      clearTimeout(timer)
      waiting = null
      saving = null
    }
  }
}
