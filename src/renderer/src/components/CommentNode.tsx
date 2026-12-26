import { useEffect, useRef, useState } from 'react'
import { useReactFlow, useNodesStore, type NodeProps } from '@xyflow/react'
import { focusWhenVisible } from '../lib/focusWhenVisible'
import type { CommentNode as CommentNodeType } from '../lib/planCanvas'
import { useEnterToType } from '../lib/useEnterToType'
import styles from './CommentNode.module.css'

// How long a click waits for a second one before it closes the comment.
const DOUBLE_CLICK_MS = 250

/**
 * A comment on a plan's canvas. Click it to switch between its text and a small bubble
 * with its number, or double-click it to change the text.
 */
function CommentNode({ id, data, selected }: NodeProps<CommentNodeType>): React.JSX.Element {
  const { updateNodeData, deleteElements } = useReactFlow<CommentNodeType>()
  const [isTyping, setIsTyping] = useState(data.isNew ?? false)
  const field = useRef<HTMLTextAreaElement>(null)
  const closing = useRef<number>(undefined)
  const number = useNodesStore(
    ({ nodes }) => nodes.filter(({ type }) => type === 'comment').findIndex((n) => n.id === id) + 1
  )

  useEffect(() => {
    if (isTyping && field.current) return focusWhenVisible(field.current)
    return undefined
  }, [isTyping])

  useEffect(() => () => window.clearTimeout(closing.current), [])

  function toggle(event: React.MouseEvent): void {
    // The second click of a double-click.
    if (event.detail > 1) return
    if (data.collapsed) {
      updateNodeData(id, { collapsed: false })
      return
    }
    closing.current = window.setTimeout(
      () => updateNodeData(id, { collapsed: true }),
      DOUBLE_CLICK_MS
    )
  }

  function edit(): void {
    window.clearTimeout(closing.current)
    updateNodeData(id, { collapsed: false })
    setIsTyping(true)
  }

  useEnterToType(id, edit)

  function finish(): void {
    setIsTyping(false)
    // Without text there is nothing left to read.
    if (data.text.trim() === '') deleteElements({ nodes: [{ id }] })
  }

  const look = selected ? `${styles.comment} ${styles.selected}` : styles.comment
  if (isTyping) {
    return (
      <textarea
        ref={field}
        // The canvas does not move the comment while its text is selected.
        className={`${look} ${styles.field} nodrag`}
        rows={1}
        aria-label="Comment"
        placeholder="Type something"
        value={data.text}
        onFocus={({ target }) => target.setSelectionRange(target.value.length, target.value.length)}
        onChange={(event) => updateNodeData(id, { text: event.target.value })}
        onBlur={finish}
        onKeyDown={(event) => event.key === 'Escape' && event.currentTarget.blur()}
      />
    )
  }
  return (
    <div
      className={data.collapsed ? `${look} ${styles.bubble}` : look}
      aria-label={data.collapsed ? `Comment ${number}` : undefined}
      onClick={toggle}
      onDoubleClick={edit}
    >
      {data.collapsed ? number : data.text}
    </div>
  )
}

export default CommentNode
