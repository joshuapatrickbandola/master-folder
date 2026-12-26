// The rules for changing the items of a to-do list. Each returns a new list.
import type { TodoItem } from '../../../shared/types'

export function newItem(): TodoItem {
  return { id: crypto.randomUUID(), text: '', notes: '', done: false }
}

/** Adds an item below another one, or at the end for null. */
export function insertAfter(items: TodoItem[], id: string | null, item: TodoItem): TodoItem[] {
  const index = items.findIndex((other) => other.id === id)
  if (index === -1) return [...items, item]
  return [...items.slice(0, index + 1), item, ...items.slice(index + 1)]
}

export function changeItem(
  items: TodoItem[],
  id: string,
  changes: Partial<Omit<TodoItem, 'id'>>
): TodoItem[] {
  return items.map((item) => (item.id === id ? { ...item, ...changes } : item))
}

/** Only a row with no text and no notes is removed by Backspace. */
export function isEmpty(item: TodoItem): boolean {
  return item.text === '' && item.notes === ''
}

export function removeItem(items: TodoItem[], id: string): TodoItem[] {
  return items.filter((item) => item.id !== id)
}

/** Moves an item so that it ends up at the given position, counted from 0. */
export function reorderItem(items: TodoItem[], id: string, position: number): TodoItem[] {
  const item = items.find((other) => other.id === id)
  if (!item) return items
  const others = removeItem(items, id)
  const index = Math.max(0, Math.min(position, others.length))
  return [...others.slice(0, index), item, ...others.slice(index)]
}
