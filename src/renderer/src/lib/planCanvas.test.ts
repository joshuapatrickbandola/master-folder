import { NodeChangeset } from '@xyflow/react'
import { expect, it } from 'vitest'
import type { PlanEdge, PlanNode } from '../../../shared/types'
import {
  newPlanNode,
  restore,
  toCanvasEdge,
  toCanvasNode,
  toPlanEdge,
  toPlanNode,
  typedItem,
  type CanvasNode
} from './planCanvas'
import { SHAPE_COLORS } from './colors'

const shape: PlanNode = {
  id: 'a',
  x: -5.5,
  y: 2,
  kind: 'shape',
  shape: 'pentagon',
  w: 90,
  h: 70,
  color: '#333333'
}
const notepad: PlanNode = {
  id: 'b',
  x: 1,
  y: 2,
  kind: 'notepad',
  w: 200,
  h: 130,
  content: { type: 'doc', content: [{ type: 'paragraph' }] }
}
const text: PlanNode = { id: 'c', x: 0, y: 0, kind: 'text', content: null }
const comment: PlanNode = { id: 'd', x: 9, y: 9, kind: 'comment', text: 'hi', collapsed: true }
const nodes = [shape, notepad, text, comment]

it.each(nodes)('keeps everything about a $kind', (node) => {
  expect(toPlanNode(toCanvasNode(node))).toEqual(node)
})

it('keeps the text of a shape, and leaves it out when there is none', () => {
  const labelled = { ...shape, text: 'Main gate\nopens at 7' }
  expect(toPlanNode(toCanvasNode(labelled))).toEqual(labelled)
  // A plan saved before shapes had text must not change just by being opened.
  expect(JSON.stringify(toPlanNode(toCanvasNode(shape)))).toBe(JSON.stringify(shape))
  expect(toPlanNode(toCanvasNode({ ...shape, text: '' }))).not.toHaveProperty('text')
})

it('does not save what is only true while the plan is open', () => {
  const open = { selected: true, dragging: true, measured: { width: 3, height: 3 } }
  for (const node of nodes) {
    expect(toPlanNode({ ...toCanvasNode(node), ...open })).toEqual(node)
  }
})

it('saves items moved and resized on the canvas', () => {
  const changes = new NodeChangeset<CanvasNode>([
    { id: 'a', type: 'position', position: { x: 7, y: 8 } },
    {
      id: 'a',
      type: 'dimensions',
      dimensions: { width: 300, height: 40 },
      setAttributes: true
    },
    // Sent when the size of a text is measured, which is not saved.
    { id: 'c', type: 'dimensions', dimensions: { width: 30, height: 14 } }
  ])
  const changed = changes.applyTo(nodes.map(toCanvasNode)).map(toPlanNode)
  expect(changed).toEqual([{ ...shape, x: 7, y: 8, w: 300, h: 40 }, notepad, text, comment])
})

it('keeps which sides a line connects', () => {
  const edge: PlanEdge = { id: 'e', from: 'a', fromSide: 'bottom', to: 'b', toSide: 'top' }
  expect(toPlanEdge({ ...toCanvasEdge(edge), selected: true })).toEqual(edge)
  // A line nobody moved must not change just by opening the plan.
  expect(JSON.stringify(toPlanEdge(toCanvasEdge(edge)))).toBe(JSON.stringify(edge))
})

it('keeps the corners of a line that was moved', () => {
  const edge: PlanEdge = {
    id: 'e',
    from: 'a',
    fromSide: 'right',
    to: 'b',
    toSide: 'left',
    bends: [
      { x: 50, y: 0 },
      { x: 50, y: 90 }
    ]
  }
  expect(toPlanEdge(toCanvasEdge(edge))).toEqual(edge)
})

it('makes new items at a place, with their own ids', () => {
  const place = { x: 3, y: 4 }
  const color = SHAPE_COLORS[0].value
  expect(newPlanNode({ kind: 'shape', shape: 'circle', color }, place)).toEqual({
    id: expect.any(String),
    ...place,
    kind: 'shape',
    shape: 'circle',
    w: 181,
    h: 125,
    color: '#aaaaaa'
  })
  expect(newPlanNode({ kind: 'notepad' }, place)).toMatchObject({ ...place, w: 150, h: 120 })
  expect(newPlanNode({ kind: 'text' }, place)).toMatchObject({ ...place, content: null })
  expect(newPlanNode({ kind: 'comment' }, place)).toMatchObject({ text: '', collapsed: false })
  expect(newPlanNode({ kind: 'text' }, place).id).not.toBe(newPlanNode({ kind: 'text' }, place).id)
})

it('knows which changes are part of typing in an item', () => {
  const typed: PlanNode = { ...comment, text: 'hi there' }
  const empty: PlanNode = { ...comment, text: '' }
  expect(typedItem(nodes, [shape, notepad, text, typed])).toBe('d')
  expect(typedItem([shape], [{ ...shape, text: 'Gate' }])).toBe('a')
  expect(typedItem([shape], [shape, notepad])).toBe('b')
  expect(typedItem([shape, empty], [shape])).toBe('d')
})

it('knows which changes are not part of typing', () => {
  expect(typedItem(nodes, [shape, notepad, text])).toBeNull()
  expect(typedItem([], [shape])).toBeNull()
  expect(typedItem(nodes, [shape, notepad, text, { ...comment, collapsed: false }])).toBeNull()
  expect(typedItem(nodes, [{ ...shape, x: 1 }, notepad, text, comment])).toBeNull()
  expect(
    typedItem(
      [text, comment],
      [
        { ...text, content: {} },
        { ...comment, text: 'a' }
      ]
    )
  ).toBeNull()
  expect(typedItem(nodes, nodes)).toBeNull()
})

it('puts back an earlier version, and leaves what is the same alone', () => {
  const shown = [shape, comment].map((node) => ({ ...toCanvasNode(node), selected: true }))
  const moved = { ...shape, x: 50 }
  const restored = restore([moved, comment, text], shown, toCanvasNode, toPlanNode)
  expect(restored.map(toPlanNode)).toEqual([moved, comment, text])
  expect(restored[0].selected).toBe(true)
  expect(restored[1]).toBe(shown[1])
})
