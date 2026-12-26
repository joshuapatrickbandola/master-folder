import { useEffect, useRef, useState } from 'react'
import type { TodoItem } from '../../../shared/types'
import {
  changeItem,
  insertAfter,
  isEmpty,
  newItem,
  removeItem,
  reorderItem
} from '../lib/todoItems'
import { focusWhenVisible } from '../lib/focusWhenVisible'
import Icon from './Icon'
import styles from './TodoList.module.css'

interface TodoListProps {
  items: TodoItem[]
  /** Puts the cursor in the first item when the page opens. */
  hasCursor: boolean
  onChange: (items: TodoItem[]) => void
}

/** The items of a to-do document, with their notes beside them. */
function TodoList({ items, hasCursor, onChange }: TodoListProps): React.JSX.Element {
  const rows = useRef<HTMLUListElement>(null)
  const focusNext = useRef<string | null>(null)
  /** The row being dragged, and the position it would land on. */
  const [drag, setDrag] = useState<{ id: string; position: number } | null>(null)

  useEffect(() => {
    const field = rows.current?.querySelector('textarea')
    return hasCursor && field ? focusWhenVisible(field) : undefined
  }, [hasCursor])

  // A row that was just added or moved to exists only after the list is drawn again.
  useEffect(() => {
    if (focusNext.current === null) return
    const row = [...(rows.current?.children ?? [])].find(
      (element) => (element as HTMLElement).dataset.id === focusNext.current
    )
    focusNext.current = null
    const field = row?.querySelector('textarea')
    field?.focus()
    field?.setSelectionRange(field.value.length, field.value.length)
  }, [items])

  function add(afterId: string | null): void {
    const item = newItem()
    focusNext.current = item.id
    onChange(insertAfter(items, afterId, item))
  }

  function handleKey(event: React.KeyboardEvent<HTMLTextAreaElement>, item: TodoItem): void {
    // Enter and Backspace also choose and correct text while typing some languages.
    if (event.nativeEvent.isComposing) return
    const index = items.indexOf(item)

    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      add(item.id)
    } else if (event.key === 'Backspace' && isEmpty(item)) {
      event.preventDefault()
      focusNext.current = (items[index - 1] ?? items[index + 1])?.id ?? null
      onChange(removeItem(items, item.id))
    } else if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault()
      onChange(reorderItem(items, item.id, index + (event.key === 'ArrowUp' ? -1 : 1)))
    }
  }

  /** The position a dragged row would get if it were dropped at this height. */
  function positionAt(y: number, id: string): number {
    const others = [...(rows.current?.children ?? [])].filter(
      (row) => (row as HTMLElement).dataset.id !== id
    )
    return others.filter((row) => {
      const { top, height } = row.getBoundingClientRect()
      return y > top + height / 2
    }).length
  }

  /** Follows the pointer over the whole window until the button is released. */
  function startDrag(event: React.PointerEvent, id: string, index: number): void {
    if (event.button !== 0) return
    event.preventDefault()
    let position = index
    setDrag({ id, position })

    function follow(event: PointerEvent): void {
      position = positionAt(event.clientY, id)
      setDrag({ id, position })
    }
    function finish(event: PointerEvent): void {
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
      setDrag(null)
      if (event.type === 'pointerup' && position !== index) {
        onChange(reorderItem(items, id, position))
      }
    }
    window.addEventListener('pointermove', follow)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
  }

  function dropMark(index: number): string {
    if (!drag) return ''
    const from = items.findIndex((item) => item.id === drag.id)
    if (index === from) return styles.dragged
    if (index !== drag.position) return ''
    return drag.position < from ? styles.dropAbove : styles.dropBelow
  }

  return (
    <section aria-label="Items">
      <div className={styles.columns} aria-hidden="true">
        <span>ITEM</span>
        <span>NOTES</span>
      </div>

      <ul ref={rows} className={styles.rows}>
        {items.map((item, index) => (
          <li
            key={item.id}
            data-id={item.id}
            className={`${styles.row} ${item.done ? styles.done : ''} ${dropMark(index)}`}
          >
            <div
              className={styles.handle}
              title="Drag to reorder"
              onPointerDown={(event) => startDrag(event, item.id, index)}
            />
            <div className={styles.item}>
              <button
                type="button"
                role="checkbox"
                aria-checked={item.done}
                aria-label={`Done: ${item.text || 'empty item'}`}
                className={styles.check}
                onClick={() => onChange(changeItem(items, item.id, { done: !item.done }))}
              />
              <textarea
                className={styles.text}
                rows={1}
                aria-label="Item"
                value={item.text}
                onChange={(event) =>
                  onChange(
                    changeItem(items, item.id, {
                      text: event.target.value.replace(/\s*[\r\n]+\s*/g, ' ')
                    })
                  )
                }
                onKeyDown={(event) => handleKey(event, item)}
              />
            </div>
            <textarea
              className={styles.notes}
              rows={1}
              aria-label="Notes"
              value={item.notes}
              onChange={(event) =>
                onChange(changeItem(items, item.id, { notes: event.target.value }))
              }
              onKeyDown={(event) => handleKey(event, item)}
            />
          </li>
        ))}
      </ul>

      <button type="button" className={styles.add} onClick={() => add(null)}>
        <Icon name="add" />
        Add an item
      </button>
    </section>
  )
}

export default TodoList
