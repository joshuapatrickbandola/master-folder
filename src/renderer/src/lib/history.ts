// The undo and redo steps of a plan. Each function returns a new history.

export interface History<T> {
  /** Earlier versions, oldest first. */
  past: T[]
  present: T
  /** Versions that were undone, the next one to redo first. */
  future: T[]
  /** What the last change was part of, or null if it stands alone. */
  group: string | null
}

const MAX_STEPS = 100

export function startHistory<T>(present: T): History<T> {
  return { past: [], present, future: [], group: null }
}

/**
 * Adds a change as a step that can be undone. Changes in a row with the same group,
 * such as the letters typed into one notepad, become a single step. If they end where they
 * started, there is nothing to undo, so the step is dropped.
 */
export function record<T>(history: History<T>, next: T, group: string | null = null): History<T> {
  if (next === history.present) return history
  const continues = group !== null && group === history.group
  if (continues && next === history.past.at(-1)) return { ...undo(history), future: [] }
  const past = continues ? history.past : [...history.past, history.present].slice(-MAX_STEPS)
  return { past, present: next, future: [], group }
}

/** Returns the same history if there is nothing to undo. */
export function undo<T>(history: History<T>): History<T> {
  const { past, present, future } = history
  if (past.length === 0) return history
  return {
    past: past.slice(0, -1),
    present: past[past.length - 1],
    future: [present, ...future],
    group: null
  }
}

/** Returns the same history if there is nothing to redo. */
export function redo<T>(history: History<T>): History<T> {
  const { past, present, future } = history
  if (future.length === 0) return history
  return { past: [...past, present], present: future[0], future: future.slice(1), group: null }
}
