import { useEffect, useState } from 'react'
import type { Extensions, JSONContent } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'
import { NodeToolbar, Position } from '@xyflow/react'
import { canRead, canvasExtensions, CANVAS_TEXT_SIZE } from '../lib/editorExtensions'
import styles from './CanvasText.module.css'
import TextToolbar from './TextToolbar'

interface CanvasTextProps {
  /** The saved text, or null for a new item. */
  content: unknown
  /** While this is off, the text can only be looked at, and dragging it moves the item. */
  isTyping: boolean
  onChange: (content: JSONContent) => void
  /** The user clicked away or pressed Escape. */
  onDone: (isEmpty: boolean) => void
}

/** The text of an item on a plan's canvas, with a toolbar above it while typing. */
function CanvasText({ content, ...props }: CanvasTextProps): React.JSX.Element {
  const [extensions] = useState(() => canvasExtensions('Type something'))
  const [isReadable] = useState(() => canRead(content, extensions))

  // Without an editor, nothing can be typed or saved over the original.
  if (!isReadable) return <p className={styles.message}>This text could not be shown.</p>
  return <Editor content={content as JSONContent | null} extensions={extensions} {...props} />
}

interface EditorProps extends CanvasTextProps {
  content: JSONContent | null
  extensions: Extensions
}

function Editor({
  content,
  extensions,
  isTyping,
  onChange,
  onDone
}: EditorProps): React.JSX.Element {
  const editor = useEditor({
    extensions,
    content,
    editable: isTyping,
    editorProps: {
      attributes: { class: styles.content, 'aria-label': 'Text', 'aria-multiline': 'true' },
      handleKeyDown: (view, event) => {
        if (event.key === 'Escape') view.dom.blur()
        return event.key === 'Escape'
      }
    },
    onUpdate: ({ editor }) => onChange(editor.getJSON()),
    onBlur: ({ editor }) => onDone(editor.isEmpty)
  })

  useEffect(() => {
    editor.setEditable(isTyping, false)
    if (!isTyping) return
    editor.commands.setTextSelection(editor.state.doc.content.size)
    // The canvas hides a new item until it has measured it, and hidden text cannot get
    // the cursor. The wait also lets React finish mounting, which moves the text and
    // would take the cursor away again.
    let frame = requestAnimationFrame(function focus() {
      if (getComputedStyle(editor.view.dom).visibility === 'visible') editor.view.focus()
      else frame = requestAnimationFrame(focus)
    })
    return () => cancelAnimationFrame(frame)
  }, [editor, isTyping])

  return (
    <>
      <NodeToolbar isVisible={isTyping} position={Position.Top} align="start">
        <TextToolbar editor={editor} usualSize={CANVAS_TEXT_SIZE} />
      </NodeToolbar>
      <EditorContent
        editor={editor}
        // The canvas does not move the item while its text is selected.
        className={isTyping ? `${styles.typing} nodrag` : undefined}
      />
    </>
  )
}

export default CanvasText
