import { expect, it } from 'vitest'
import { record, redo, startHistory, undo, type History } from './history'

/** Records each value in turn, with its group if it has one. */
function historyOf(...changes: [value: string, group?: string][]): History<string> {
  return changes.reduce(
    (history, [value, group]) => record(history, value, group),
    startHistory('start')
  )
}

/** Every version from the present back to the first one. */
function versions<T>(history: History<T>): T[] {
  const earlier = undo(history)
  return earlier === history ? [history.present] : [history.present, ...versions(earlier)]
}

it('undoes and redoes changes in order', () => {
  const history = historyOf(['a'], ['b'])
  expect(versions(history)).toEqual(['b', 'a', 'start'])
  const first = undo(undo(history))
  expect(redo(first).present).toBe('a')
  expect(redo(redo(first)).present).toBe('b')
})

it('stays the same when there is nothing to undo or redo', () => {
  const history = startHistory('start')
  expect(undo(history)).toBe(history)
  expect(redo(history)).toBe(history)
  expect(record(history, 'start')).toBe(history)
})

it('drops undone steps after a new change', () => {
  const history = record(undo(historyOf(['a'], ['b'])), 'c')
  expect(redo(history)).toBe(history)
  expect(versions(history)).toEqual(['c', 'a', 'start'])
})

it('joins changes in a row with the same group into one step', () => {
  expect(versions(historyOf(['h', 'note 1'], ['hi', 'note 1']))).toEqual(['hi', 'start'])
  expect(versions(historyOf(['h', 'note 1'], ['x', 'note 2']))).toEqual(['x', 'h', 'start'])
  expect(versions(historyOf(['h', 'note 1'], ['moved'], ['hi', 'note 1']))).toEqual([
    'hi',
    'moved',
    'h',
    'start'
  ])
})

it('drops a step that ends where it started', () => {
  const history = historyOf(['a'], ['ab', 'note 1'], ['a', 'note 1'])
  expect(versions(history)).toEqual(['a', 'start'])
  expect(redo(history)).toBe(history)
  expect(versions(historyOf(['a'], ['b'], ['a']))).toEqual(['a', 'b', 'a', 'start'])
})

it('starts a new step after an undo, even in the same group', () => {
  const history = undo(historyOf(['h', 'note 1'], ['moved']))
  expect(versions(record(history, 'hi', 'note 1'))).toEqual(['hi', 'h', 'start'])
})

it('keeps the last 100 steps', () => {
  let history = startHistory(0)
  for (let step = 1; step <= 150; step++) history = record(history, step)
  expect(versions(history)).toHaveLength(101)
  expect(versions(history).at(-1)).toBe(50)
})
