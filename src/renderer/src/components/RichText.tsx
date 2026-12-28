import { useEffect, useState } from 'react'
import { isNodeSelection, type Extensions, type JSONContent } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import { canRead, editorExtensions } from '../lib/editorExtensions'
import { focusWhenVisible } from '../lib/focusWhenVisible'
import { InsertImages } from '../lib/insertImages'
import styles from './RichText.module.css'
import TextToolbar from './TextToolbar'

// Just below the selected text, or above it near the bottom of the window. If the text
// fills the window, the toolbar goes over it, so that it can always be seen.
const TOOLBAR_GAP = 18
const TOOLBAR_POSITION = {
  placement: 'bottom-start',
  offset: TOOLBAR_GAP,
  flip: { padding: 8 },
  // The gap is added after this, so there has to be room for it.
  shift: {
    padding: { left: 8, right: 8, top: 8 + TOOLBAR_GAP, bottom: 8 + TOOLBAR_GAP },
    crossAxis: true
  }
} as const

interface RichTextProps {
  /** The saved text, or null for a new document. Only read when the page opens. */
  content: unknown
  /** Puts the cursor in the text when the page opens. */
  hasCursor: boolean
  placeholder: string
  onChange: (content: JSONContent) => void
  /** Saves a copy of an image and returns its address. Only read when the page opens. */
  saveImage: (file: File) => Promise<string>
  /** Shows a problem, or clears the last one for null. Only read when the page opens. */
  onError: (message: string | null) => void
  /** Holds the toolbar. It is outside the zoomed page, where its place would be wrong. */
  toolbarPlace: React.RefObject<HTMLElement | null>
}

/** The writing area of a journal entry or lecture note. */
function RichText({
  content,
  hasCursor,
  placeholder,
  onChange,
  saveImage,
  onError,
  toolbarPlace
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
      hasCursor={hasCursor}
      onChange={onChange}
      toolbarPlace={toolbarPlace}
    />
  )
}

interface WritingAreaProps {
  content: JSONContent | null
  extensions: Extensions
  hasCursor: boolean
  onChange: (content: JSONContent) => void
  toolbarPlace: React.RefObject<HTMLElement | null>
}

function WritingArea({
  content,
  extensions,
  hasCursor,
  onChange,
  toolbarPlace
}: WritingAreaProps): React.JSX.Element {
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

  useEffect(() => (hasCursor ? focusWhenVisible(editor.view.dom) : undefined), [hasCursor, editor])

  return (
    <>
      <BubbleMenu
        editor={editor}
        options={TOOLBAR_POSITION}
        appendTo={() => toolbarPlace.current ?? document.body}
        // Not for a clicked image, which has no text to format.
        shouldShow={({ editor, state: { doc, selection } }) =>
          editor.isEditable &&
          !isNodeSelection(selection) &&
          doc.textBetween(selection.from, selection.to) !== ''
        }
      >
        <TextToolbar editor={editor} />
      </BubbleMenu>
      <EditorContent editor={editor} />
    </>
  )
}

export default RichText
