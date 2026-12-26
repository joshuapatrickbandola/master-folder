import { describe, expect, it } from 'vitest'
import type { TodoItem } from '../../../shared/types'
import { changeItem, insertAfter, isEmpty, newItem, removeItem, reorderItem } from './todoItems'

function item(id: string): TodoItem {
  return { id, text: `text ${id}`, notes: '', done: false }
}

function ids(items: TodoItem[]): string {
  return items.map(({ id }) => id).join('')
}

const items = [item('a'), item('b'), item('c')]

it('makes empty items with their own ids', () => {
  expect(newItem()).toMatchObject({ text: '', notes: '', done: false })
  expect(newItem().id).not.toBe(newItem().id)
})

it('adds an item below another one, or at the end', () => {
  expect(ids(insertAfter(items, 'a', item('x')))).toBe('axbc')
  expect(ids(insertAfter(items, 'c', item('x')))).toBe('abcx')
  expect(ids(insertAfter(items, null, item('x')))).toBe('abcx')
  expect(ids(insertAfter([], null, item('x')))).toBe('x')
})

it('changes one item and leaves the rest and the original list alone', () => {
  const changed = changeItem(items, 'b', { done: true, notes: 'soon' })
  expect(changed[1]).toEqual({ id: 'b', text: 'text b', notes: 'soon', done: true })
  expect([changed[0], changed[2]]).toEqual([items[0], items[2]])
  expect(items[1].done).toBe(false)
})

it('counts an item as empty only without text and notes', () => {
  expect(isEmpty({ ...newItem(), done: true })).toBe(true)
  expect(isEmpty({ ...newItem(), notes: 'note' })).toBe(false)
  expect(isEmpty({ ...newItem(), text: ' ' })).toBe(false)
})

it('removes an item', () => {
  expect(ids(removeItem(items, 'b'))).toBe('ac')
  expect(ids(removeItem(items, 'missing'))).toBe('abc')
})

describe('reorderItem', () => {
  it.each([
    ['a', 0, 'abc'],
    ['a', 1, 'bac'],
    ['a', 2, 'bca'],
    ['c', 0, 'cab'],
    ['b', 99, 'acb'],
    ['b', -1, 'bac'],
    ['missing', 0, 'abc']
  ])('moves %s to position %i', (id, position, expected) => {
    expect(ids(reorderItem(items, id, position))).toBe(expected)
  })
})
