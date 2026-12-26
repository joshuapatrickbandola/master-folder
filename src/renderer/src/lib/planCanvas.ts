// Turns the items of a saved plan into what the canvas library works with, and back.
import type { Edge, Node } from '@xyflow/react'
import type { PlanEdge, PlanNode, Point, ShapeKind, Side } from '../../../shared/types'

/** Just added, so the user can type in it straight away. Not saved. */
type New = { isNew?: boolean }

type TextData = { content: unknown } & New

export type ShapeNode = Node<{ shape: ShapeKind; color: string; text: string }, 'shape'>
export type NotepadNode = Node<TextData, 'notepad'>
export type TextNode = Node<TextData, 'text'>
export type CommentNode = Node<{ text: string; collapsed: boolean } & New, 'comment'>
export type CanvasNode = ShapeNode | NotepadNode | TextNode | CommentNode

/** The first color is used for new shapes. */
export const SHAPE_COLORS = ['#aaaaaa', '#333333', '#ffec9f', '#9fedff']

const SHAPE_SIZE = { w: 181, h: 125 }
const NOTEPAD_SIZE = { w: 150, h: 120 }
// Comments stay on top, also when what they are about is selected and comes forward.
const COMMENT_LAYER = 2000

/** What to add to a plan. A shape also needs its kind and color. */
export type NewItem =
  { kind: 'shape'; shape: ShapeKind; color: string } | { kind: 'notepad' | 'text' | 'comment' }

/** Makes an empty item with its top left corner at the given place. */
export function newPlanNode(item: NewItem, { x, y }: { x: number; y: number }): PlanNode {
  const base = { id: crypto.randomUUID(), x, y }
  switch (item.kind) {
    case 'shape':
      return { ...base, ...item, ...SHAPE_SIZE }
    case 'notepad':
      return { ...base, kind: 'notepad', ...NOTEPAD_SIZE, content: null }
    case 'text':
      return { ...base, kind: 'text', content: null }
    case 'comment':
      return { ...base, kind: 'comment', text: '', collapsed: false }
  }
}

export function toCanvasNode(node: PlanNode): CanvasNode {
  const base = { id: node.id, position: { x: node.x, y: node.y } }
  switch (node.kind) {
    case 'shape': {
      const data = { shape: node.shape, color: node.color, text: node.text ?? '' }
      return { ...base, type: 'shape', width: node.w, height: node.h, data }
    }
    case 'notepad': {
      const data = { content: node.content }
      return { ...base, type: 'notepad', width: node.w, height: node.h, data }
    }
    case 'text':
      return { ...base, type: 'text', data: { content: node.content } }
    case 'comment': {
      const data = { text: node.text, collapsed: node.collapsed }
      return { ...base, type: 'comment', zIndex: COMMENT_LAYER, data }
    }
  }
}

/** Leaves out what is not saved, such as whether the item is selected. */
export function toPlanNode(node: CanvasNode): PlanNode {
  const base = { id: node.id, x: node.position.x, y: node.position.y }
  switch (node.type) {
    case 'shape': {
      const { shape, color, text } = node.data
      const saved = { ...base, kind: node.type, shape, ...sizeOf(node, SHAPE_SIZE), color }
      return text === '' ? saved : { ...saved, text }
    }
    case 'notepad': {
      const { content } = node.data
      return { ...base, kind: 'notepad', ...sizeOf(node, NOTEPAD_SIZE), content }
    }
    case 'text':
      return { ...base, kind: 'text', content: node.data.content }
    case 'comment': {
      const { text, collapsed } = node.data
      return { ...base, kind: 'comment', text, collapsed }
    }
  }
}

function sizeOf(node: CanvasNode, usual: { w: number; h: number }): { w: number; h: number } {
  return { w: node.width ?? usual.w, h: node.height ?? usual.h }
}

/** The handles of a shape are named after its sides. */
export function toCanvasEdge({ id, from, fromSide, to, toSide, bends }: PlanEdge): Edge {
  const ends = { source: from, sourceHandle: fromSide, target: to, targetHandle: toSide }
  return { id, ...ends, data: { bends } }
}

export function toPlanEdge(edge: Edge): PlanEdge {
  const { id, source, sourceHandle, target, targetHandle, data } = edge
  const bends = data?.bends as Point[] | undefined
  return {
    id,
    from: source,
    fromSide: sourceHandle as Side,
    to: target,
    toSide: targetHandle as Side,
    ...(bends && { bends })
  }
}
