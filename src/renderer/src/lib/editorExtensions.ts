// What the text of a journal entry, lecture note or plan can contain. Anything else in
// pasted text, such as links and headings, becomes plain text.
import { getSchema, type Extensions } from '@tiptap/core'
import Highlight from '@tiptap/extension-highlight'
import Image from '@tiptap/extension-image'
import { FontSize, TextStyle } from '@tiptap/extension-text-style'
import { Placeholder } from '@tiptap/extensions'
import StarterKit from '@tiptap/starter-kit'

/** The text sizes in pixels. The usual size of a text is not saved with it. */
export const TEXT_SIZES = [12, 14, 16, 20, 24, 32]
export const DEFAULT_TEXT_SIZE = 16
export const CANVAS_TEXT_SIZE = 12

// Images saved by this app. Others would need the internet or fill the document's file.
const SAVED_IMAGE = 'img[src^="master-folder://images/"]'

const SavedImage = Image.extend({
  parseHTML() {
    return [{ tag: SAVED_IMAGE }]
  }
})

/** Text pasted from elsewhere keeps its size only if the toolbar offers that size too. */
const LimitedFontSize = FontSize.extend<{ types: string[]; usualSize: number }>({
  addOptions() {
    return { types: ['textStyle'], usualSize: DEFAULT_TEXT_SIZE }
  },
  addGlobalAttributes() {
    const { usualSize } = this.options
    const sizes = TEXT_SIZES.filter((size) => size !== usualSize).map((size) => `${size}px`)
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

/** For the text of a page. */
export function editorExtensions(placeholder: string): Extensions {
  return [...textExtensions(placeholder, DEFAULT_TEXT_SIZE), SavedImage]
}

/** For the text of an item on a plan's canvas, which is smaller and has no images. */
export function canvasExtensions(placeholder: string): Extensions {
  return textExtensions(placeholder, CANVAS_TEXT_SIZE)
}

/** The editor silently drops text it does not understand, so that is checked first. */
export function canRead(content: unknown, extensions: Extensions): boolean {
  if (content === null) return true
  try {
    getSchema(extensions).nodeFromJSON(content).check()
    return true
  } catch (problem) {
    console.error(problem)
    return false
  }
}

function textExtensions(placeholder: string, usualSize: number): Extensions {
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
    LimitedFontSize.configure({ usualSize }),
    Highlight.configure({ multicolor: true }),
    Placeholder.configure({ placeholder })
  ]
}
