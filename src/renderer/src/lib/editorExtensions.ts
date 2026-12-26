// What the text of a journal entry or lecture note can contain. Anything else in
// pasted text, such as links and headings, becomes plain text.
import type { Extensions } from '@tiptap/core'
import Highlight from '@tiptap/extension-highlight'
import Image from '@tiptap/extension-image'
import { FontSize, TextStyle } from '@tiptap/extension-text-style'
import { Placeholder } from '@tiptap/extensions'
import StarterKit from '@tiptap/starter-kit'

/** The text sizes in pixels. The default size is not saved with the text. */
export const TEXT_SIZES = [12, 14, 16, 20, 24, 32]
export const DEFAULT_TEXT_SIZE = 16

// Images saved by this app. Others would need the internet or fill the document's file.
const SAVED_IMAGE = 'img[src^="master-folder://images/"]'

const SavedImage = Image.extend({
  parseHTML() {
    return [{ tag: SAVED_IMAGE }]
  }
})

/** Text pasted from elsewhere keeps its size only if the toolbar offers that size too. */
const LimitedFontSize = FontSize.extend({
  addGlobalAttributes() {
    const sizes = TEXT_SIZES.filter((size) => size !== DEFAULT_TEXT_SIZE).map((size) => `${size}px`)
    return (this.parent?.() ?? []).map((group) => ({
      ...group,
      attributes: {
        fontSize: {
          ...group.attributes.fontSize,
          parseHTML: (element: HTMLElement) =>
            sizes.includes(element.style.fontSize) ? element.style.fontSize : null
        }
      }
    }))
  }
})

export function editorExtensions(placeholder: string): Extensions {
  return [
    // Also adds bold, italic, underline, bullet lists, and undo and redo.
    StarterKit.configure({
      blockquote: false,
      code: false,
      codeBlock: false,
      heading: false,
      horizontalRule: false,
      link: false,
      orderedList: false,
      strike: false
    }),
    TextStyle,
    LimitedFontSize,
    Highlight,
    SavedImage,
    Placeholder.configure({ placeholder })
  ]
}
