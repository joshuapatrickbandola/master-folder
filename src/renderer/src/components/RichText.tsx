import { useState } from 'react'
import { getSchema, isTextSelection, type Extensions, type JSONContent } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import { editorExtensions } from '../lib/editorExtensions'
import { InsertImages } from '../lib/insertImages'
import styles from './RichText.module.css'
import TextToolbar from './TextToolbar'

// Just below the selected text, or above it near the bottom of the window.
const TOOLBAR_POSITION = {
  placement: 'bottom-start',
  offset: 18,
  flip: { padding: 8 },
  shift: { padding: 8 }
} as const

interface RichTextProps {
  /** The saved text, or null for a new document. Only read when the page opens. */
  content: unknown
  placeholder: string
  onChange: (content: JSONContent) => void
  /** Saves a copy of an image and returns its address. Only read when the page opens. */
  saveImage: (file: File) => Promise<string>
  /** Shows a problem, or clears the last one for null. Only read when the page opens. */
  onError: (message: string | null) => void
}

/** The writing area of a journal entry or lecture note. */
function RichText({
  content,
  placeholder,
  onChange,
  saveImage,
  onError
}: RichTextProps): React.JSX.Element {
  const [extensions] = useState(() => [
    ...editorExtensions(placeholder),
    InsertImages.configure({ save: saveImage, onError })
  ])
  const [isReadable] = useState(() => canRead(content, extensions))

  // Without an editor, nothing can be typed or saved over the original.
  if (!isReadable) {
    return (
      <p role="alert" className={styles.message}>
        The text of this document could not be shown. Its file has not been changed.
      </p>
    )
  }
  return (
    <WritingArea
      content={content as JSONContent | null}
      extensions={extensions}
      onChange={onChange}
    />
  )
}

interface WritingAreaProps {
  content: JSONContent | null
  extensions: Extensions
  onChange: (content: JSONContent) => void
}

function WritingArea({ content, extensions, onChange }: WritingAreaProps): React.JSX.Element {
  const editor = useEditor({
    extensions,
    content,
    editorProps: {
      attributes: {
        class: styles.content,
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': 'Text'
      }
    },
    onUpdate: ({ editor }) => onChange(editor.getJSON())
  })

  return (
    <>
      <BubbleMenu
        editor={editor}
        options={TOOLBAR_POSITION}
        // Not for a clicked image, which has no text to format.
        shouldShow={({ editor, state }) =>
          editor.isEditable && isTextSelection(state.selection) && !state.selection.empty
        }
      >
        <TextToolbar editor={editor} />
      </BubbleMenu>
      <EditorContent editor={editor} />
    </>
  )
}

/** The editor silently drops text it does not understand, so that is checked first. */
function canRead(content: unknown, extensions: Extensions): boolean {
  if (content === null) return true
  try {
    getSchema(extensions).nodeFromJSON(content).check()
    return true
  } catch (problem) {
    console.error(problem)
    return false
  }
}

export default RichText
