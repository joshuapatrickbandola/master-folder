import type { Doc } from '../../../shared/types'
import { isEmpty } from './todoItems'

/** Whether anything has been written or added below the header of a document. */
export function hasBody(doc: Doc): boolean {
  switch (doc.type) {
    case 'todo':
      // A new to-do already has one empty item.
      return doc.items.some((item) => !isEmpty(item))
    case 'plan':
      return doc.nodes.length > 0
    default:
      return hasContent(doc.content)
  }
}

/** Looks for text or an image in rich text. Empty lines do not count. */
function hasContent(node: unknown): boolean {
  if (typeof node !== 'object' || node === null) return false
  const { type, content } = node as { type?: unknown; content?: unknown }
  if (type === 'text' || type === 'image') return true
  return Array.isArray(content) && content.some(hasContent)
}
