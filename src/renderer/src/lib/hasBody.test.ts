import { expect, it } from 'vitest'
import type { Doc } from '../../../shared/types'
import { hasBody } from './hasBody'

const doc = (contents: object): Doc =>
  ({ schemaVersion: 1, id: 'a', title: 'A', subtitle: '', ...contents }) as Doc

it('is true for a to-do once an item has text or notes', () => {
  const item = { id: '1', text: '', notes: '', done: false }
  expect(hasBody(doc({ type: 'todo', items: [] }))).toBe(false)
  expect(hasBody(doc({ type: 'todo', items: [item] }))).toBe(false)
  expect(hasBody(doc({ type: 'todo', items: [item, { ...item, notes: 'x' }] }))).toBe(true)
})

it('is true for a plan once it has an item', () => {
  expect(hasBody(doc({ type: 'plan', nodes: [], edges: [] }))).toBe(false)
  expect(hasBody(doc({ type: 'plan', nodes: [{ id: '1', kind: 'text' }], edges: [] }))).toBe(true)
})

it('is true for a note once it has text or an image', () => {
  const page = (...content: object[]): Doc =>
    doc({ type: 'journal', content: { type: 'doc', content } })
  expect(hasBody(doc({ type: 'lecture', content: null }))).toBe(false)
  expect(hasBody(page({ type: 'paragraph' }, { type: 'paragraph' }))).toBe(false)
  expect(hasBody(page({ type: 'image' }))).toBe(true)
  const line = { type: 'paragraph', content: [{ type: 'text', text: 'Hi' }] }
  expect(
    hasBody(page({ type: 'bulletList', content: [{ type: 'listItem', content: [line] }] }))
  ).toBe(true)
})
