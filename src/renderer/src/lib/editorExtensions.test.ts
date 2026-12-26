import { getSchema } from '@tiptap/core'
import { expect, it } from 'vitest'
import { editorExtensions } from './editorExtensions'

const schema = getSchema(editorExtensions('Placeholder'))

it('allows only the formatting in the design', () => {
  expect(Object.keys(schema.marks).sort()).toEqual([
    'bold',
    'highlight',
    'italic',
    'textStyle',
    'underline'
  ])
  expect(Object.keys(schema.nodes).sort()).toEqual([
    'bulletList',
    'doc',
    'hardBreak',
    'image',
    'listItem',
    'paragraph',
    'text'
  ])
})

it('reads back a saved document unchanged', () => {
  const text = (text: string, ...marks: object[]): object => ({ type: 'text', marks, text })
  const paragraph = (...content: object[]): object => ({ type: 'paragraph', content })
  const saved = {
    type: 'doc',
    content: [
      paragraph(
        text('Large', { type: 'textStyle', attrs: { fontSize: '24px' } }, { type: 'bold' }),
        text('pink', { type: 'highlight', attrs: { color: '#ffb8d2' } })
      ),
      {
        type: 'bulletList',
        content: [{ type: 'listItem', content: [paragraph(text('item', { type: 'italic' }))] }]
      },
      {
        type: 'image',
        attrs: {
          src: 'master-folder://images/id/a.png',
          alt: null,
          title: null,
          width: null,
          height: null
        }
      }
    ]
  }
  const doc = schema.nodeFromJSON(saved)
  doc.check()
  expect(doc.toJSON()).toEqual(saved)
})

it('reads a highlight from before there were colors as the usual yellow', () => {
  const text = { type: 'text', text: 'old', marks: [{ type: 'highlight' }] }
  const doc = schema.nodeFromJSON({
    type: 'doc',
    content: [{ type: 'paragraph', content: [text] }]
  })
  expect(doc.firstChild?.firstChild?.marks[0].attrs).toEqual({ color: null })
})
